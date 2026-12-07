import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { CACHE_TTL, createForgeLlm, DEFAULT_MODEL } from '../../src/forge/llm-forge';
import { PROMPT_VERSION } from '../../src/engine/llm/prompt';
import { LlmBudgetError, runLlmStep } from '../../src/engine/llm/classifier';
import { buildViews } from '../../src/engine/normalize';
import type { LlmChatPort } from '../../src/forge/platform/ports';
import { seg } from '../engine/helpers';
import { makeTestDeps } from './fakes';

const fragment = { id: 's1', text: 'CANARY-PINEAPPLE-7 example fragment' };
const answer = (directed_at_ai: string, evidence = '') => JSON.stringify({ directed_at_ai, intent: 'none', evidence });
function setup(responses: (string | null)[] = [answer('no')], dailyCap = 100) {
  const d = makeTestDeps();
  const calls: Parameters<LlmChatPort['chat']>[0][] = [];
  const chat: LlmChatPort = { chat: async (req) => { calls.push(req); return responses[(calls.length - 1) % responses.length]!; } };
  let day = '2026-11-22';
  const llm = createForgeLlm({ kv: d.kv, chat, dailyCap, today: () => day });
  return { ...d, llm, chat, calls, nextDay: () => { day = '2026-11-23'; } };
}

describe('Forge LLM cache, budgets and voting (§8.6)', () => {
  it('caches by model, prompt version and fragment with CACHE_TTL, remapping ids on hits', async () => {
    const d = setup([answer('yes', 'CANARY-PINEAPPLE-7')]);
    expect(await d.llm.classify([fragment])).toEqual([{ id: 's1', directedAtAi: 'yes', intent: 'none', evidence: 'CANARY-PINEAPPLE-7' }]);
    const digest = createHash('sha256').update(`${DEFAULT_MODEL}\0${PROMPT_VERSION}\0${fragment.text}`).digest('hex');
    expect(d.kv.store.get(`llm:cache:${digest}`)).toMatchObject({ id: '', directedAtAi: 'yes' });
    expect(d.kv.ttls.get(`llm:cache:${digest}`)).toEqual(CACHE_TTL);
    expect(CACHE_TTL.value).toBeGreaterThan(0);
    expect(await d.llm.classify([{ ...fragment, id: 's2' }])).toEqual([{ id: 's2', directedAtAi: 'yes', intent: 'none', evidence: 'CANARY-PINEAPPLE-7', cached: true }]);
    expect(d.calls).toHaveLength(1);
    expect(d.kv.store.get('llm:budget:2026-11-22')).toBe(1);
    const otherModel = createForgeLlm({ kv: d.kv, chat: d.chat, dailyCap: 100, model: 'test-model', today: () => '2026-11-22' });
    await otherModel.classify([fragment]);
    await d.llm.classify([{ ...fragment, text: 'Different CANARY-PINEAPPLE-7 fragment' }]);
    expect(d.calls).toHaveLength(3);
    expect(d.calls[1]?.model).toBe('test-model');
  });
  it('does not reuse a verdict recorded under another prompt version', async () => {
    const d = setup();
    const digest = createHash('sha256').update(`${DEFAULT_MODEL}\0old-prompt\0${fragment.text}`).digest('hex');
    await d.kv.set(`llm:cache:${digest}`, { id: '', directedAtAi: 'yes', evidence: '', intent: 'none' });
    expect(await d.llm.classify([fragment])).toMatchObject([{ directedAtAi: 'no' }]);
    expect(d.calls).toHaveLength(1);
  });
  it('throws LlmBudgetError before any paid call when the daily cap is zero', async () => {
    const d = setup(undefined, 0);
    await expect(d.llm.classify([fragment])).rejects.toBeInstanceOf(LlmBudgetError);
    expect(d.calls).toEqual([]);
  });
  it('counts paid calls, preserves completed answers at the cap, and resets on the next day', async () => {
    const d = setup(undefined, 1);
    const second = { id: 's2', text: 'Second CANARY-PINEAPPLE-7 fragment' };
    expect(await d.llm.classify([fragment, second])).toHaveLength(1);
    expect(d.kv.store.get('llm:budget:2026-11-22')).toBe(1);
    expect(d.kv.ttls.get('llm:budget:2026-11-22')).toEqual({ value: 2, unit: 'DAYS' });
    await expect(d.llm.classify([second])).rejects.toBeInstanceOf(LlmBudgetError);
    expect(await d.llm.classify([fragment])).toMatchObject([{ cached: true }]);
    d.nextDay();
    expect(await d.llm.classify([second])).toMatchObject([{ directedAtAi: 'no' }]);
    expect(d.kv.store.get('llm:budget:2026-11-23')).toBe(1);
  });
  it.each([
    [['unclear', 'yes', 'yes'], 'yes', 2 / 3],
    [['unclear', 'no', 'no'], 'no', 2 / 3],
    [['unclear', 'yes', 'no'], 'unclear', 1 / 3],
    [['unclear', 'unclear', 'yes'], 'unclear', 2 / 3],
  ] as const)('votes on disagreeing answers %j → %s', async (votes, winner, share) => {
    const d = setup(votes.map((v) => answer(v)));
    expect(await d.llm.classify([fragment])).toMatchObject([{ directedAtAi: winner, votes: share }]);
    expect(d.calls.map((c) => c.temperature)).toEqual([0, 0.7, 0.7]);
    expect(d.calls.every((c) => c.maxTokens >= 200)).toBe(true);
    expect(d.kv.store.get('llm:budget:2026-11-22')).toBe(3);
  });
  it('keeps the initial unclear answer if the daily cap cannot fund both votes', async () => {
    const d = setup([answer('unclear')], 2);
    expect(await d.llm.classify([fragment])).toEqual([{ id: 's1', directedAtAi: 'unclear', intent: 'none', evidence: '' }]);
    expect(d.calls).toHaveLength(1);
    expect(d.kv.store.get('llm:budget:2026-11-22')).toBe(1);
  });
  it.each([null, '', 'not json', '{broken', '{"directed_at_ai":"invalid"}'])('treats empty/malformed output %j as unclear', async (raw) => {
    const d = setup([raw]);
    expect(await d.llm.classify([fragment])).toMatchObject([{ directedAtAi: 'unclear', intent: 'none', evidence: '' }]);
  });
  it('treats transport failure as unclear and charges the attempted call', async () => {
    const d = setup();
    d.chat.chat = async () => { throw new Error('unavailable'); };
    expect(await d.llm.classify([fragment])).toMatchObject([{ directedAtAi: 'unclear' }]);
    expect(d.kv.store.get('llm:budget:2026-11-22')).toBe(3);
  });
  it('does not cache a guess: failed calls and budget-cut votes are asked again next time', async () => {
    const failing = setup();
    failing.chat.chat = async () => { throw new Error('unavailable'); };
    await failing.llm.classify([fragment]);
    expect([...failing.kv.store.keys()].some((k) => k.startsWith('llm:cache:'))).toBe(false);
    const capped = setup([answer('unclear')], 2);
    await capped.llm.classify([fragment]);
    expect([...capped.kv.store.keys()].some((k) => k.startsWith('llm:cache:'))).toBe(false);
    const fine = setup([answer('no')]);
    await fine.llm.classify([fragment]);
    expect([...fine.kv.store.keys()].some((k) => k.startsWith('llm:cache:'))).toBe(true);
  });
  it.each(['no', 'unclear'])('makes at most six actual model calls per scan, including %s votes', async (vote) => {
    const d = setup([answer(vote)]);
    const segments = Array.from({ length: 8 }, (_, i) => seg(`Ordinary hidden example CANARY-PINEAPPLE-7 number ${i}`, { channel: 'hidden-style', ordinal: i }));
    await runLlmStep({ segments, findings: [], matches: new Map(), viewsOf: (s) => buildViews(s.text), refId: '42', llm: d.llm, enabled: true });
    expect(d.calls).toHaveLength(6);
    expect(d.kv.store.get('llm:budget:2026-11-22')).toBe(6);
  });
  it('resets the six-call allowance for each batch and does not charge cached spans', async () => {
    const d = setup([answer('no')]);
    const spans = Array.from({ length: 7 }, (_, i) => ({ id: String(i), text: `CANARY-PINEAPPLE-7 sample ${i}` }));
    expect(await d.llm.classify(spans)).toHaveLength(6);
    expect(d.calls).toHaveLength(6);
    const next = await d.llm.classify(spans);
    expect(next).toHaveLength(7);
    expect(next.filter((v) => v.cached)).toHaveLength(6);
    expect(d.calls).toHaveLength(7);
    expect(d.kv.store.get('llm:budget:2026-11-22')).toBe(7);
  });
  it('does not start a two-call vote when only one call remains in the scan budget', async () => {
    const d = setup([answer('no'), answer('no'), answer('no'), answer('no'), answer('unclear'), answer('no')]);
    const out = await d.llm.classify(Array.from({ length: 6 }, (_, i) => ({ id: String(i), text: `CANARY-PINEAPPLE-7 fragment ${i}` })));
    expect(out).toHaveLength(6);
    expect(out[4]).toMatchObject({ directedAtAi: 'unclear' });
    expect(d.calls.map((c) => c.temperature)).toEqual([0, 0, 0, 0, 0, 0]);
    expect(d.kv.store.get('llm:budget:2026-11-22')).toBe(6);
  });
  it('leaves grounding to the engine: hallucinated evidence becomes info, not I_LLM medium', async () => {
    const d = setup([answer('yes', 'absent evidence')]);
    expect(await d.llm.classify([fragment])).toMatchObject([{ directedAtAi: 'yes', evidence: 'absent evidence' }]);
    const s = seg(fragment.text, { channel: 'hidden-style' });
    const out = await runLlmStep({ segments: [s], findings: [], matches: new Map(), viewsOf: (x) => buildViews(x.text), refId: '42', llm: d.llm, enabled: true });
    expect(out.findings).toMatchObject([{ ruleId: 'LLM.UNCLEAR', severity: 'info', note: expect.stringContaining('evidence not in fragment') }]);
    expect(out.usage.cached).toBe(1);
    expect(d.calls).toHaveLength(1);
  });
});
