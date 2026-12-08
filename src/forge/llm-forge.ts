// LlmPort over Forge-hosted Claude (§8.6): KVS cache, daily budget, votes on borderline answers.
// No egress: @forge/llm runs on Atlassian. The engine never sees this file (it receives the port).

import type { LlmPort, LlmVerdict } from '../shared/types';
import { sha256Hex } from '../shared/hash';
import { utcDay } from '../shared/time';
import { LlmBudgetError, MAX_CALLS_PER_SCAN } from '../engine/llm/classifier';
import { buildClassifierPrompt, MIN_OUTPUT_TOKENS, parseClassifierAnswer, PROMPT_VERSION } from '../engine/llm/prompt';
import { newNonce } from '../engine/llm/fence';
import type { Kv, LlmChatPort } from './platform/ports';

/** Cheapest Claude model on Forge (VERIFY-LOG V-070, docs 2026-11-22). Overridable with ForgeLlmOptions.model. */
export const DEFAULT_MODEL = 'claude-haiku-4-5-20251001';

export interface ForgeLlmOptions {
  kv: Kv;
  chat: LlmChatPort;
  dailyCap: number;
  model?: string;
  today?: () => string; // yyyy-mm-dd
}

type Answer = ReturnType<typeof parseClassifierAnswer>;

/** Cached verdicts carry up to 200 chars of evidence from content, so they expire. */
export const CACHE_TTL = { value: 30, unit: 'DAYS' } as const;

export const cacheKey = (model: string, fragment: string) => `llm:cache:${sha256Hex(`${model}\u0000${PROMPT_VERSION}\u0000${fragment}`)}`;
export const budgetKey = (day: string) => `llm:budget:${day}`;

export function createForgeLlm(o: ForgeLlmOptions): LlmPort {
  const model = o.model ?? DEFAULT_MODEL;
  const today = o.today ?? (() => utcDay(Date.now()));

  async function spend(n: number): Promise<void> {
    const key = budgetKey(today());
    const used = (await o.kv.get<number>(key)) ?? 0;
    if (used + n > o.dailyCap) throw new LlmBudgetError();
    await o.kv.set(key, used + n, { value: 2, unit: 'DAYS' });
  }

  /** A failed call reads as "unclear" so the scan goes on; `failed` keeps that guess out of the 30-day cache. */
  async function ask(fragment: string, temperature: number): Promise<Answer & { failed?: true }> {
    const p = buildClassifierPrompt(fragment, newNonce());
    try {
      return parseClassifierAnswer(await o.chat.chat({ model, system: p.system, user: p.user, temperature, maxTokens: Math.max(MIN_OUTPUT_TOKENS, 300) }));
    } catch (e) {
      if (e instanceof LlmBudgetError) throw e;
      return { directedAtAi: 'unclear', intent: 'none', evidence: '', failed: true };
    }
  }

  return {
    async classify(spans) {
      const out: LlmVerdict[] = [];
      // The engine caps candidate spans; voting must also fit the actual-call budget.
      let calls = 0;
      const spendForScan = async (n: number) => {
        if (calls + n > MAX_CALLS_PER_SCAN) throw new LlmBudgetError('LLM scan budget reached');
        await spend(n);
        calls += n;
      };
      for (const s of spans) {
        const key = cacheKey(model, s.text);
        const hit = await o.kv.get<LlmVerdict>(key);
        if (hit) {
          out.push({ ...hit, id: s.id, cached: true });
          continue;
        }
        try {
          await spendForScan(1);
        } catch (e) {
          if (e instanceof LlmBudgetError && out.length) break; // keep the answers we already have
          throw e;
        }
        const { failed: firstFailed, ...first } = await ask(s.text, 0);
        let verdict: LlmVerdict = { id: s.id, ...first };
        // Cache only settled answers: a failed call, or an "unclear" whose votes the budget cut off, gets asked again.
        let settled = !firstFailed && first.directedAtAi !== 'unclear';
        if (first.directedAtAi === 'unclear') {
          // Votes on borderline (§8.6): two more calls at 0.7, in parallel; majority wins; a three-way split stays unclear.
          try {
            await spendForScan(2);
            const more = await Promise.all([ask(s.text, 0.7), ask(s.text, 0.7)]);
            const all: Answer[] = [first, ...more.map(({ failed: _f, ...a }) => a)];
            const count = (v: Answer['directedAtAi']) => all.filter((a) => a.directedAtAi === v).length;
            const winner = (['yes', 'no', 'unclear'] as const).find((v) => count(v) >= 2) ?? 'unclear';
            const pick = all.find((a) => a.directedAtAi === winner) ?? first;
            verdict = { id: s.id, ...pick, directedAtAi: winner, votes: count(winner) / 3 };
            settled = !firstFailed && !more.some((a) => a.failed);
          } catch (e) {
            if (!(e instanceof LlmBudgetError)) throw e;
          }
        }
        if (settled) await o.kv.set(key, { ...verdict, id: '' }, CACHE_TTL); // evidence is a short span; it still expires (PRIVACY)
        out.push(verdict);
      }
      return out;
    },
  };
}
