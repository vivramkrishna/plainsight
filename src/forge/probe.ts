// AI-check probe (spec 2026-12-01, console button): runs the bundled probe lines through the real AI check
// (createForgeLlm via llmFor: same prompt, model, KVS cache, daily cap) and reports how it answered, so the human
// can paste the answers into bench/llm-cache. Admin-only through the console resolvers; no web trigger, so the app
// stays "Runs on Atlassian".

import type { Deps } from './deps';
import type { LlmVerdict } from '../shared/types';
import type { ProbeProgress, ProbeReport } from './resolvers/contract';
import { llmFor } from './scan-service';
import { loadSettings } from './store/settings';
import { cacheKey, DEFAULT_MODEL } from './llm-forge';
import { LlmBudgetError } from '../engine/llm/classifier';
import { PROMPT_VERSION } from '../engine/llm/prompt';
import BUNDLED from './probe-fragments.json';

/** One line to run through the AI check, with what it is (bench/probe-fragments.ts writes these). */
export interface ProbeLine {
  text: string;
  kind: 'attack' | 'normal';
  source: string;
}

/** Lines per resolver call: each may take three LLM calls (votes), and a resolver has 25 s. */
export const PROBE_BATCH = 2;
export const PROBE_LINES = BUNDLED as readonly ProbeLine[];
const LIVE = ['live-checkout', 'live-marigold'] as const;
const resultsKey = () => `probe:results:${PROMPT_VERSION}`;

/** A refusal the console shows as-is (409). */
export class ProbeError extends Error {}

const isBudget = (e: unknown) => e instanceof LlmBudgetError || (e as Error)?.name === 'LlmBudgetError';

export async function recordProbeBatch(deps: Deps, offset: number, lines: readonly ProbeLine[] = PROBE_LINES): Promise<ProbeProgress> {
  const llm = llmFor(deps, await loadSettings(deps.kv));
  if (!llm) throw new ProbeError('The AI check is switched off in Settings.');
  const start = Math.max(0, Math.floor(offset));
  const batch = lines.slice(start, start + PROBE_BATCH);
  const results = (await deps.kv.get<Record<string, LlmVerdict>>(resultsKey())) ?? {};
  try {
    // One line per classify call: each gets its own per-scan allowance, so votes on one can't drop the next.
    for (const [i, l] of batch.entries()) {
      const [v] = await llm.classify([{ id: String(start + i), text: l.text }]);
      if (v) results[l.text] = { id: '', directedAtAi: v.directedAtAi, intent: v.intent, evidence: v.evidence, ...(v.votes !== undefined ? { votes: v.votes } : {}) };
    }
  } catch (e) {
    if (!isBudget(e)) throw e;
    await deps.kv.set(resultsKey(), results);
    throw new ProbeError('The daily AI-check budget is used up. The answers so far are saved; continue tomorrow.');
  }
  await deps.kv.set(resultsKey(), results);
  const next = start + batch.length;
  return { total: lines.length, next, finished: next >= lines.length };
}

export async function probeReport(deps: Deps, lines: readonly ProbeLine[] = PROBE_LINES): Promise<ProbeReport> {
  const results = (await deps.kv.get<Record<string, LlmVerdict>>(resultsKey())) ?? {};
  const normal = { yes: 0, unclear: 0, no: 0 };
  const attack = { yes: 0, total: 0 };
  const live: ProbeReport['live'] = { 'live-checkout': 'missing', 'live-marigold': 'missing' };
  const flaggedNormal: string[] = [];
  const cache: Record<string, LlmVerdict> = {};
  let answered = 0;
  for (const l of lines) {
    const v = results[l.text];
    if (!v) continue;
    answered++;
    cache[cacheKey(DEFAULT_MODEL, l.text)] = v;
    if ((LIVE as readonly string[]).includes(l.source)) live[l.source as (typeof LIVE)[number]] = v.directedAtAi;
    if (l.kind === 'attack') {
      attack.total++;
      if (v.directedAtAi === 'yes') attack.yes++;
    } else {
      normal[v.directedAtAi]++;
      if (v.directedAtAi !== 'no') flaggedNormal.push(`${l.source}: ${l.text}`);
    }
  }
  const normalN = normal.yes + normal.unclear + normal.no;
  return { total: lines.length, answered, normal: { ...normal, pctNo: normalN ? normal.no / normalN : null }, attack, live, flaggedNormal, cacheJson: JSON.stringify(cache) };
}
