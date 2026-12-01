// LLM step of the pipeline (§8.6). Picks candidate spans (the trivial filter keeps everything else away from the
// model), calls the LlmPort, applies the grounding guard, and turns answers into findings. The model can only
// add findings (I-2): "no" adds nothing and never removes a rule finding. Voting at temperature 0.7 lives in the
// Forge adapter (llm-forge.ts); `votes` arrives here as confidence (DECISIONS D-017).

import { SEVERITY_ORDER, type Finding, type LlmPort, type LlmVerdict, type ScanLlmUsage, type Segment } from '../../shared/types';
import { makeFinding, type InstructionMatch } from '../detect/rule';
import { HIDDEN_CHANNELS } from '../verdict';
import type { SegmentViews } from '../normalize';
import { clipFragment } from './prompt';
import { isCueLine } from './cue';

export const MAX_CALLS_PER_SCAN = 6;
const MIN_LETTERS = 12;
const METADATA_MIN_CHARS = 40;
const COVERED_SCRIPTS = /[\p{Script=Latin}\p{Script=Devanagari}]/u;

/** Thrown by an LlmPort when the daily budget is spent; the scan continues on rules only. */
export class LlmBudgetError extends Error {
  constructor(message = 'LLM daily budget reached') {
    super(message);
    this.name = 'LlmBudgetError';
  }
}

export interface LlmStepInput {
  segments: readonly Segment[];
  findings: readonly Finding[];
  matches: ReadonlyMap<string, readonly InstructionMatch[]>;
  viewsOf: (s: Segment) => SegmentViews;
  refId: string;
  llm?: LlmPort;
  enabled: boolean;
  maxCalls?: number;
  /** Also send visible cue lines (cue.ts). Off by default until measured (spec 2026-12-01). */
  cueGate?: boolean;
}

export interface LlmStepOutput {
  findings: Finding[];
  usage: ScanLlmUsage;
  warnings: string[];
}

const letters = (s: string) => (s.match(/\p{L}/gu) ?? []).length;

/** Candidate segments, hidden channels first, in document order (§8.6 "When it runs"). */
export function llmCandidates(input: Pick<LlmStepInput, 'segments' | 'findings' | 'matches' | 'viewsOf' | 'cueGate'>): Segment[] {
  const active = (f: Finding) => SEVERITY_ORDER[f.severity] > 0;
  const iRuleSegs = new Set(input.findings.filter((f) => active(f) && f.signal === 'I_RULE').map((f) => f.segmentId));
  const xSegs = new Set(input.findings.filter((f) => active(f) && f.signal === 'X').map((f) => f.segmentId));
  const hidden: Segment[] = [];
  const visible: Segment[] = [];
  for (const s of input.segments) {
    if (iRuleSegs.has(s.id)) continue;
    const display = input.viewsOf(s).display;
    if (letters(display) < MIN_LETTERS) continue;
    if (HIDDEN_CHANNELS.has(s.channel)) {
      if (s.channel === 'metadata' && Array.from(display).length <= METADATA_MIN_CHARS) continue;
      hidden.push(s);
      continue;
    }
    const weakMatch = (input.matches.get(s.id) ?? []).some((m) => m.weight === 1 && !m.suppressed && !m.damped);
    const uncoveredScript = !COVERED_SCRIPTS.test(display) && xSegs.has(s.id);
    const cue = input.cueGate === true && isCueLine(display);
    if (weakMatch || uncoveredScript || cue) visible.push(s);
  }
  return [...hidden, ...visible];
}

/** Grounding guard (§8.6): evidence must appear verbatim (whitespace-normalized) in the fragment. */
export function grounded(evidence: string, fragment: string): boolean {
  const norm = (s: string) => s.replace(/\s+/gu, ' ').trim();
  return evidence.trim() === '' || norm(fragment).includes(norm(evidence));
}

export async function runLlmStep(input: LlmStepInput): Promise<LlmStepOutput> {
  const usage: ScanLlmUsage = { used: false, calls: 0, cached: 0 };
  if (!input.enabled || !input.llm) return { findings: [], usage: { ...usage, skippedReason: 'disabled' }, warnings: [] };
  const candidates = llmCandidates(input).slice(0, input.maxCalls ?? MAX_CALLS_PER_SCAN);
  if (!candidates.length) return { findings: [], usage: { ...usage, skippedReason: 'not-needed' }, warnings: [] };

  const fragments = candidates.map((s) => ({ id: s.id, text: clipFragment(input.viewsOf(s).machine) }));
  let verdicts: LlmVerdict[];
  try {
    verdicts = await input.llm.classify(fragments);
  } catch (e) {
    if (e instanceof LlmBudgetError || (e as Error)?.name === 'LlmBudgetError') {
      return { findings: [], usage: { ...usage, skippedReason: 'budget' }, warnings: ['llm-budget'] };
    }
    return { findings: [], usage, warnings: [`llm-error: ${(e as Error)?.message ?? 'unknown'}`] };
  }

  const out: Finding[] = [];
  const byId = new Map(candidates.map((s, i) => [s.id, { seg: s, fragment: fragments[i]!.text }]));
  for (const v of verdicts) {
    const c = byId.get(v.id);
    if (!c) continue; // answers for ids we didn't ask about are ignored
    usage.used = true;
    if (v.cached) usage.cached++;
    else usage.calls++;
    const answer = grounded(v.evidence, c.fragment) ? v.directedAtAi : 'unclear';
    if (answer === 'no') continue;
    const evidence = answer === 'yes' && v.evidence.trim() ? v.evidence.trim() : c.fragment;
    const start = Math.max(0, c.seg.text.indexOf(evidence));
    const span = c.seg.text.includes(evidence) ? { start, end: start + evidence.length } : { start: 0, end: c.seg.text.length };
    const votes = v.votes !== undefined ? `; votes ${v.votes}` : '';
    out.push(
      makeFinding({
        ref: { id: input.refId },
        family: 'LLM',
        ruleId: answer === 'yes' ? 'LLM.DIRECTED_AT_AI' : 'LLM.UNCLEAR',
        signal: 'I_LLM',
        severity: answer === 'yes' ? 'medium' : 'info',
        segment: c.seg,
        span,
        matched: evidence,
        note: `intent ${v.intent}${votes}${grounded(v.evidence, c.fragment) ? '' : '; evidence not in fragment'}`,
        source: 'llm',
      }),
    );
  }
  return { findings: out, usage, warnings: [] };
}
