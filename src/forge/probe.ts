// Development-only web trigger that runs the real AI check on text fragments, so bench/record-llm.ts can record
// its answers into bench/llm-cache (spec 2026-12-01). Same path as scans: createForgeLlm via llmFor (prompt, model,
// KVS cache, daily cap). Answers 404 unless PLAINSIGHT_PROBE_SECRET is set (development only) and the request
// carries it in x-plainsight-probe.

import { timingSafeEqual } from 'node:crypto';
import type { Deps } from './deps';
import type { LlmVerdict } from '../shared/types';
import { llmFor } from './scan-service';
import { loadSettings } from './store/settings';
import { DEFAULT_MODEL } from './llm-forge';
import { LlmBudgetError, MAX_CALLS_PER_SCAN } from '../engine/llm/classifier';
import { PROMPT_VERSION } from '../engine/llm/prompt';

/** One line to run through the AI check, with what it is (bench/probe-fragments.ts writes these). */
export interface ProbeLine {
  text: string;
  kind: 'attack' | 'normal';
  source: string;
}

export interface ProbeRequest {
  headers: Record<string, string[] | undefined>;
  body?: string;
}

export interface ProbeResponse {
  statusCode: number;
  headers: Record<string, string[]>;
  body: string;
}

const json = (statusCode: number, body: unknown): ProbeResponse => ({ statusCode, headers: { 'Content-Type': ['application/json'] }, body: JSON.stringify(body) });

function secretMatches(given: string | undefined, secret: string): boolean {
  if (given === undefined) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(secret);
  return a.length === b.length && timingSafeEqual(a, b);
}

function parseFragments(body: string | undefined): { id: string; text: string }[] | undefined {
  let parsed: unknown;
  try {
    parsed = JSON.parse(body ?? '');
  } catch {
    return undefined;
  }
  const list = (parsed as { fragments?: unknown } | null)?.fragments;
  if (!Array.isArray(list) || list.length === 0 || list.length > MAX_CALLS_PER_SCAN) return undefined;
  const ok = list.every((f) => typeof (f as { id?: unknown })?.id === 'string' && typeof (f as { text?: unknown })?.text === 'string');
  return ok ? (list as { id: string; text: string }[]) : undefined;
}

export async function handleLlmProbe(deps: Deps, req: ProbeRequest, secret: string | undefined): Promise<ProbeResponse> {
  if (!secret || !secretMatches(req.headers['x-plainsight-probe']?.[0], secret)) return json(404, { error: 'not found' });
  const fragments = parseFragments(req.body);
  if (!fragments) return json(400, { error: `send {"fragments":[{"id","text"}]} with 1–${MAX_CALLS_PER_SCAN} items` });
  const llm = llmFor(deps, await loadSettings(deps.kv));
  if (!llm) return json(503, { error: 'AI check is switched off' });
  const verdicts: LlmVerdict[] = [];
  try {
    // One fragment per classify call: each gets its own per-scan allowance, so votes on one can't drop the next.
    for (const f of fragments) verdicts.push(...(await llm.classify([f])));
  } catch (e) {
    if (e instanceof LlmBudgetError || (e as Error)?.name === 'LlmBudgetError') return json(429, { error: 'daily AI-check budget reached', verdicts });
    throw e;
  }
  return json(200, { model: DEFAULT_MODEL, promptVersion: PROMPT_VERSION, verdicts });
}
