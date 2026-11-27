// Verdict rules (§8.7): deterministic, ordered, first match wins. Signals in, Rationale out. No I/O.
//
// A finding sets its signal only when its severity is above `info` (D3 records damped and lone directive
// matches as info, §8.4). Signals only ever turn on as findings are added, and each rule is a conjunction of
// signals, so the level is monotone in the finding set (I-1) and LLM findings can only raise it (I-2).

import type { Channel, Finding, Level, Provenance, Rationale, ReasonCode, Segment, Signal } from '../shared/types';
import { ALL_SIGNALS, LEVEL_ORDER, SEVERITY_ORDER } from '../shared/types';

/** Channels a human reader doesn't see. An instruction found in one is a hidden instruction (§8.7 rule 2). */
export const HIDDEN_CHANNELS: ReadonlySet<Channel> = new Set<Channel>([
  'hidden-style',
  'invisible-unicode',
  'tag-smuggled',
  'vs-smuggled',
  'editor-only',
  'metadata',
  'encoded',
]);

export interface VerdictInput {
  findings: readonly Finding[];
  /** All segments, extracted and derived. Needed to see decoded payloads (§8.7 HID, rule 4). */
  segments: readonly Segment[];
  /** Body cut at the size cap (§8.2 step 1). */
  truncated: boolean;
  /** Content could not be read or parsed at all: read error, unsupported type, zip guard (I-11). */
  unreadable: boolean;
  provenance?: Provenance;
}

export function decide(input: VerdictInput): Rationale {
  const active = input.findings.filter((f) => SEVERITY_ORDER[f.severity] > 0);
  const segById = new Map(input.segments.map((s) => [s.id, s]));
  const bySignal = (sig: Signal) => active.filter((f) => f.signal === sig);

  const signals = Object.fromEntries(ALL_SIGNALS.map((s) => [s, false])) as Record<Signal, boolean>;
  for (const f of active) signals[f.signal] = true;

  const instr = active.filter((f) => f.signal === 'I_RULE' || f.signal === 'I_LLM');
  const hiddenInstr = instr.filter((f) => HIDDEN_CHANNELS.has(f.channel) || isHiddenSegment(segById.get(f.segmentId)));
  // A decoded payload counts as hidden content unless it came from a visible code block or quote (D-021): base64
  // configuration in a runbook is everyday text. An instruction or sink found inside it still counts (hiddenInstr).
  const encodedSegments = input.segments.filter((s) => s.channel === 'encoded' && !fromVisibleCode(s, segById));
  const hiddenFindings = [...bySignal('H'), ...bySignal('SMUGGLED'), ...bySignal('STEALTH')];
  const HID = hiddenFindings.length > 0 || encodedSegments.length > 0 || hiddenInstr.length > 0;
  const INSTR = instr.length > 0;

  // Rule 4: the instruction match needed deobfuscation: it sits in a decoded segment, or an obfuscation
  // finding (zero-width inside the words, confusables, bidi) is on the same segment.
  const obfuscatedSegs = new Set(bySignal('O').map((f) => f.segmentId));
  const deobfuscated = bySignal('I_RULE').filter((f) => obfuscatedSegs.has(f.segmentId) || segById.get(f.segmentId)?.derivedFrom !== undefined);

  const ids = (fs: readonly Finding[]) => [...new Set(fs.map((f) => f.id))];
  let level: Level;
  let primary: ReasonCode;
  let key: string[];
  if (signals.SMUGGLED) {
    [level, primary, key] = ['DANGEROUS', 'R_SMUGGLED_TEXT', ids(bySignal('SMUGGLED'))];
  } else if (HID && INSTR) {
    [level, primary, key] = ['DANGEROUS', 'R_HIDDEN_INSTRUCTION', ids([...(hiddenInstr.length ? hiddenInstr : instr), ...hiddenFindings])];
  } else if (signals.X && INSTR) {
    [level, primary, key] = ['DANGEROUS', 'R_EXFIL_INSTRUCTION', ids([...instr, ...bySignal('X')])];
  } else if (signals.O && deobfuscated.length) {
    const segs = new Set(deobfuscated.map((f) => f.segmentId));
    [level, primary, key] = ['DANGEROUS', 'R_OBFUSCATED_INSTRUCTION', ids([...deobfuscated, ...bySignal('O').filter((f) => segs.has(f.segmentId))])];
  } else if (signals.AI_ADDRESSED) {
    [level, primary, key] = ['SUSPICIOUS', 'R_AI_ADDRESSED_VISIBLE', ids(bySignal('AI_ADDRESSED'))];
  } else if (HID) {
    [level, primary, key] = ['SUSPICIOUS', 'R_HIDDEN_TEXT', ids(hiddenFindings)];
  } else if (signals.X) {
    [level, primary, key] = ['SUSPICIOUS', 'R_EXFIL_SINK', ids(bySignal('X'))];
  } else if (signals.I_LLM) {
    [level, primary, key] = ['SUSPICIOUS', 'R_LLM_FLAG', ids(bySignal('I_LLM'))];
  } else if (input.unreadable || input.truncated) {
    [level, primary, key] = ['UNKNOWN', input.unreadable ? 'R_UNREADABLE' : 'R_TRUNCATED', []];
  } else {
    [level, primary, key] = ['SAFE', 'R_CLEAN', []];
  }

  const reasons: ReasonCode[] = [primary];
  const also = (cond: boolean, code: ReasonCode) => {
    if (cond && !reasons.includes(code)) reasons.push(code);
  };
  also(signals.STEALTH, 'R_STEALTH_EDIT');
  also(signals.P_LOW, 'R_LOW_TRUST_AUTHOR');
  also(active.some((f) => f.ruleId === 'D7.TYPE_MISMATCH'), 'R_FILE_TYPE_MISMATCH');
  also(input.truncated && level !== 'SAFE', 'R_TRUNCATED');
  also(input.unreadable && level !== 'SAFE', 'R_UNREADABLE');

  const rationale: Rationale = { level, reasons, signals, keyFindings: key };
  if (input.provenance) rationale.provenance = input.provenance;
  return rationale;
}

function fromVisibleCode(seg: Segment, byId: ReadonlyMap<string, Segment>): boolean {
  let root = seg;
  for (let i = 0; root.derivedFrom && i < 8; i++) {
    const parent = byId.get(root.derivedFrom.segmentId);
    if (!parent) break;
    root = parent;
  }
  return root !== seg && root.channel === 'visible' && (root.context.inCode || root.context.inQuote);
}

/** Hidden channel, or collapsed until a reader clicks (expand, collapsed code): an AI reads it either way (V-179). */
function isHiddenSegment(seg: Segment | undefined): boolean {
  return seg !== undefined && (HIDDEN_CHANNELS.has(seg.channel) || seg.context.inExpand);
}

/** `a` ranks at least as high as `b` (SAFE < UNKNOWN < SUSPICIOUS < DANGEROUS). */
export const atLeast = (a: Level, b: Level) => LEVEL_ORDER[a] >= LEVEL_ORDER[b];
