import { describe, expect, it } from 'vitest';
import { handleLlmProbe, type ProbeRequest } from '../../src/forge/probe';
import { DEFAULT_MODEL } from '../../src/forge/llm-forge';
import { PROMPT_VERSION } from '../../src/engine/llm/prompt';
import { saveSettings } from '../../src/forge/store/settings';
import type { LlmChatPort } from '../../src/forge/platform/ports';
import { makeTestDeps } from './fakes';

const SECRET = 'probe-secret-0123456789abcdef0123';
const answer = (d: string, evidence = '') => JSON.stringify({ directed_at_ai: d, intent: 'none', evidence });

function setup(responses: string[] = [answer('no')]) {
  let calls = 0;
  const llmChat: LlmChatPort = { chat: async () => responses[calls++ % responses.length]! };
  const d = makeTestDeps({ llmChat });
  return { d, calls: () => calls };
}
const req = (body: unknown, secret: string | null = SECRET): ProbeRequest => ({
  headers: secret === null ? {} : { 'x-plainsight-probe': [secret] },
  body: typeof body === 'string' ? body : JSON.stringify(body),
});
const frags = (n: number) => ({ fragments: Array.from({ length: n }, (_, i) => ({ id: `f${i}`, text: `Fragment number ${i} with enough letters` })) });
const budgetKeys = (d: ReturnType<typeof setup>['d']) => [...d.kv.store.keys()].filter((k) => k.startsWith('llm:budget:'));

describe('llm-probe web trigger (development only)', () => {
  it('is 404 and calls nothing when no secret is configured', async () => {
    const { d, calls } = setup();
    expect((await handleLlmProbe(d, req(frags(1)), undefined)).statusCode).toBe(404);
    expect(calls()).toBe(0);
  });

  it('is 404 for a missing or wrong header', async () => {
    const { d, calls } = setup();
    expect((await handleLlmProbe(d, req(frags(1), null), SECRET)).statusCode).toBe(404);
    expect((await handleLlmProbe(d, req(frags(1), 'wrong'), SECRET)).statusCode).toBe(404);
    expect((await handleLlmProbe(d, req(frags(1), `${SECRET}x`), SECRET)).statusCode).toBe(404);
    expect(calls()).toBe(0);
  });

  it('rejects bad bodies with 400 and spends no budget', async () => {
    const { d, calls } = setup();
    for (const body of ['{not json', {}, { fragments: [] }, { fragments: [{ id: 1, text: 'x' }] }, { fragments: [{ id: 'a' }] }, frags(7)]) {
      expect((await handleLlmProbe(d, req(body), SECRET)).statusCode).toBe(400);
    }
    expect(calls()).toBe(0);
    expect(budgetKeys(d)).toEqual([]);
  });

  it('is 503 when the AI check is switched off', async () => {
    const { d } = setup();
    await saveSettings(d.kv, { llmEnabled: false });
    expect((await handleLlmProbe(d, req(frags(1)), SECRET)).statusCode).toBe(503);
  });

  it('returns verdicts in request order with the model and prompt version', async () => {
    const { d } = setup([answer('yes', 'Fragment number 0'), answer('no')]);
    const res = await handleLlmProbe(d, req(frags(2)), SECRET);
    expect(res.statusCode).toBe(200);
    expect(res.headers['Content-Type']).toEqual(['application/json']);
    const body = JSON.parse(res.body) as { model: string; promptVersion: string; verdicts: { id: string; directedAtAi: string }[] };
    expect(body.model).toBe(DEFAULT_MODEL);
    expect(body.promptVersion).toBe(PROMPT_VERSION);
    expect(body.verdicts.map((v) => [v.id, v.directedAtAi])).toEqual([['f0', 'yes'], ['f1', 'no']]);
  });

  it('is 429 when the daily budget is spent', async () => {
    const { d } = setup();
    await saveSettings(d.kv, { llmDailyCap: 0 });
    expect((await handleLlmProbe(d, req(frags(1)), SECRET)).statusCode).toBe(429);
  });
});
