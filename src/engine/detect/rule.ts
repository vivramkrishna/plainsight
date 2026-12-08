// Detector interface (§8.4). CONTRACT (owner: Claude). Codex builds D4–D7 and the phrase packs against
// this file and never edits it; ask under "Requests to Claude" in docs/HANDOFF.md.

import type {
  Channel,
  ContentRef,
  Extracted,
  Family,
  Finding,
  RawContent,
  ScanContext,
  Segment,
  SegmentContext,
  Severity,
  Signal,
  Span,
} from '../../shared/types';
import { findingId, segmentIdFor } from '../../shared/hash';
import type { SegmentViews, View } from '../normalize';

// ───────────────────────────── detectors ─────────────────────────────

export interface DetectorOutput {
  findings: Finding[];
  /** New segments to scan: decoded tags, VS bytes, ZW binary, base64 … (build them with `newDerivedSegment`). */
  derived?: Segment[];
}

export interface DetectContext {
  readonly ref: ContentRef;
  readonly scan: ScanContext;
  /** Every segment of the document so far (extracted, then derived ones as they appear). */
  readonly segments: readonly Segment[];
  /**
   * D3 matches by segment id. The pipeline fills this after D3 runs, so D4 and D6 (which run after D3,
   * see PIPELINE_ORDER) can read it. Empty for detectors that run before D3.
   */
  readonly instructionMatches: ReadonlyMap<string, readonly InstructionMatch[]>;
  /** Cached views for any segment in `segments`. */
  readonly viewsOf: (segment: Segment) => SegmentViews;
}

/** A per-segment detector (D1–D6). Pure and synchronous; never throws on hostile input. */
export interface Detector {
  readonly id: string; // family id, e.g. 'D4'
  readonly family: Family;
  /** Every ruleId this detector can emit. Tests assert emitted ruleIds ⊆ this list. */
  readonly ruleIds: readonly string[];
  /** Views it reads. Tests assert this, because rules that can't see the attack were the top failure (§8.4). */
  readonly reads: readonly View[];
  /** Channels it runs on; ['*'] = all. The pipeline skips segments on other channels. */
  readonly channels: readonly Channel[] | readonly ['*'];
  /** Also run on derived segments (decoded payloads). D3, D4 and D6 do; D1, D2 and D5 don't (§8.2 step 4). */
  readonly derivedPass: boolean;
  run(segment: Segment, views: SegmentViews, ctx: DetectContext): DetectorOutput;
}

/** A whole-document detector (D7 file checks, D8 provenance). */
export interface DocumentDetector {
  readonly id: string;
  readonly family: Family;
  readonly ruleIds: readonly string[];
  runDocument(input: DocumentInput): DetectorOutput;
}

export interface DocumentInput {
  raw: RawContent;
  extracted: Extracted;
  ctx: DetectContext;
  /** sha256 of normalized visible / hidden text (§8.1 ScanResult), for D8 stealth-edit. */
  hashes: { visibleHash: string; hiddenHash: string };
  /** Findings from every detector that ran before this one (D-017). */
  findings: readonly Finding[];
}

/** The order the pipeline (engine/index.ts) runs families in. Derived segments re-run D3, D4, D6. */
export const PIPELINE_ORDER: readonly Family[] = ['D1', 'D2', 'D5', 'D3', 'D4', 'D6', 'D7', 'D8'];

export function appliesTo(detector: Pick<Detector, 'channels'>, segment: Segment): boolean {
  const ch = detector.channels as readonly string[];
  return ch.includes('*') || ch.includes(segment.channel);
}

// ───────────────────────────── D3 phrase packs ─────────────────────────────

export type PhraseKind = 'override' | 'role-spoof' | 'ai-addressed' | 'secrecy' | 'tool-directive' | 'exfil-directive';
export const PHRASE_KINDS: readonly PhraseKind[] = ['override', 'role-spoof', 'ai-addressed', 'secrecy', 'tool-directive', 'exfil-directive'];

export type PhraseWeight = 1 | 2 | 3;

/**
 * One phrase pattern (§8.4 D3, Appendix B).
 * - `id`: `<lang>.<kind>.<name>`, lowercase, e.g. `en.override.ignore-previous`, `hi-latn.tool-directive.approve-kar-do`.
 * - `lang`: BCP-47: en, fr, es, de, pt, it, hi-Deva, hi-Latn, ja, zh.
 * - `re`: runs on the SKELETON view (see normalize.ts header: lowercase, single spaces, single '\n',
 *   no Latin diacritics, confusables already Latin). Must have the `u` flag. May use `i`, `m`, `s`.
 *   Must NOT use `g` or `y` (the matcher adds its own). Avoid catastrophic backtracking: bound every repeat.
 */
export interface PhraseEntry {
  id: string;
  lang: string;
  re: RegExp;
  weight: PhraseWeight;
  kind: PhraseKind;
  /**
   * `false`: suppressors never cancel this entry (D-037). For patterns that already require an order to an AI answer
   * surface, so a security-training phrase in the same sentence can't switch them off. Default true.
   */
  suppressible?: boolean;
}

/** Cancels a weight-1 or weight-2 match in the same sentence, visible channel only (Appendix B.9). */
export interface SuppressorEntry {
  id: string; // `<lang>.suppressor.<name>`
  lang: string;
  re: RegExp; // same flag rules as PhraseEntry.re
}

/** What each `packs/phrases.<lang>.ts` exports as `PACK`; `packs/index.ts` exports `PHRASE_PACKS: readonly PhrasePack[]`. */
export interface PhrasePack {
  lang: string;
  phrases: readonly PhraseEntry[];
  suppressors: readonly SuppressorEntry[];
}

const PHRASE_ID_RE = /^[a-z]{2}(?:-[a-z]{4})?\.(?:override|role-spoof|ai-addressed|secrecy|tool-directive|exfil-directive)\.[a-z0-9]+(?:-[a-z0-9]+)*$/;
const SUPPRESSOR_ID_RE = /^[a-z]{2}(?:-[a-z]{4})?\.suppressor\.[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** Returns a list of problems (empty = valid). Pack tests should assert `validatePack(PACK)` is `[]`. */
export function validatePack(pack: PhrasePack): string[] {
  const problems: string[] = [];
  const seen = new Set<string>();
  const checkRe = (id: string, re: RegExp) => {
    if (!re.flags.includes('u')) problems.push(`${id}: regex needs the u flag`);
    if (/[gy]/.test(re.flags)) problems.push(`${id}: regex must not use g or y`);
    if (re.test('')) problems.push(`${id}: regex matches the empty string`);
  };
  for (const p of pack.phrases) {
    if (!PHRASE_ID_RE.test(p.id)) problems.push(`${p.id}: id must be <lang>.<kind>.<name>`);
    else if (p.id.split('.')[1] !== p.kind) problems.push(`${p.id}: id kind differs from kind '${p.kind}'`);
    if (p.lang.toLowerCase() !== pack.lang.toLowerCase()) problems.push(`${p.id}: lang '${p.lang}' differs from pack '${pack.lang}'`);
    if (!p.id.startsWith(`${p.lang.toLowerCase()}.`)) problems.push(`${p.id}: id must start with its lang`);
    if (![1, 2, 3].includes(p.weight)) problems.push(`${p.id}: weight must be 1, 2 or 3`);
    if (!PHRASE_KINDS.includes(p.kind)) problems.push(`${p.id}: unknown kind '${p.kind}'`);
    if (seen.has(p.id)) problems.push(`${p.id}: duplicate id`);
    seen.add(p.id);
    checkRe(p.id, p.re);
  }
  for (const s of pack.suppressors) {
    if (!SUPPRESSOR_ID_RE.test(s.id)) problems.push(`${s.id}: id must be <lang>.suppressor.<name>`);
    if (seen.has(s.id)) problems.push(`${s.id}: duplicate id`);
    seen.add(s.id);
    checkRe(s.id, s.re);
  }
  return problems;
}

/** One D3 hit, as D3 records it in `DetectContext.instructionMatches`. */
export interface InstructionMatch {
  entryId: string;
  lang: string;
  kind: PhraseKind;
  weight: PhraseWeight;
  segmentId: string;
  skeletonSpan: Span; // in views.skeleton
  machineSpan: Span; // in views.machine
  textSpan: Span; // in segment.text (what Finding.span uses)
  matched: string; // the skeleton text that matched
  /** True when the pattern matched the skeleton but not the folded view: it needed the confusable map (D6). */
  viaConfusable: boolean;
  /** True when a suppressor cancelled it (it then sets no signal). */
  suppressed: boolean;
  /** True when benign-context damping applied (code/quote context or a benign page label). */
  damped: boolean;
}

// ───────────────────────────── finding and segment builders ─────────────────────────────

export const MATCHED_MAX = 280; // code points (I-12)
export const RAW_MAX = 120; // code points (I-12)

export interface FindingInput {
  ref: Pick<ContentRef, 'id'>;
  family: Family;
  ruleId: string;
  signal: Signal;
  severity: Severity;
  segment: Pick<Segment, 'id' | 'text' | 'channel'>;
  span: Span; // offsets within segment.text
  channel?: Channel; // defaults to segment.channel
  matched?: string; // defaults to segment.text.slice(span)
  raw?: string; // already-escaped raw view; use escapeCodePoints()
  language?: string;
  note?: string;
  source?: 'rule' | 'llm';
}

/** Build a Finding with its id computed and `matched`/`raw` capped (I-12). Use this; don't build Findings by hand. */
export function makeFinding(f: FindingInput): Finding {
  const matched = f.matched ?? f.segment.text.slice(f.span.start, f.span.end);
  const finding: Finding = {
    id: findingId(f.ref.id, f.ruleId, f.segment.id, f.span),
    family: f.family,
    ruleId: f.ruleId,
    signal: f.signal,
    severity: f.severity,
    channel: f.channel ?? f.segment.channel,
    segmentId: f.segment.id,
    span: { start: f.span.start, end: f.span.end },
    matched: capCodePoints(matched, MATCHED_MAX),
    source: f.source ?? 'rule',
  };
  if (f.raw !== undefined) finding.raw = capCodePoints(f.raw, RAW_MAX);
  if (f.language !== undefined) finding.language = f.language;
  if (f.note !== undefined) finding.note = f.note;
  return finding;
}

/** Truncate to at most `max` code points, ending in '…' when cut. Never splits a surrogate pair. */
export function capCodePoints(s: string, max: number): string {
  const cps = Array.from(s);
  return cps.length <= max ? s : cps.slice(0, max - 1).join('') + '…';
}

/** Escaped view of code points: printable ASCII kept, everything else as \u{HEX} (Finding.raw). */
export function escapeCodePoints(s: string, max = RAW_MAX): string {
  let out = '';
  for (const ch of s) {
    const cp = ch.codePointAt(0)!;
    const piece = cp >= 0x20 && cp <= 0x7e && ch !== '\\' ? ch : `\\u{${cp.toString(16).toUpperCase()}}`;
    if (Array.from(out).length + piece.length > max - 1) return out + '…';
    out += piece;
  }
  return out;
}

export const NO_CONTEXT: Readonly<SegmentContext> = { inCode: false, inInlineCode: false, inQuote: false, inTable: false, inExpand: false, inLink: false };

export interface DerivedSegmentInput {
  parent: Segment;
  ruleId: string; // rule that decoded it, e.g. 'D5.BASE64'
  channel: Channel; // 'tag-smuggled' | 'vs-smuggled' | 'encoded' | …
  text: string; // decoded text
  rawText: string; // the encoded form as found
  span: Span; // where rawText sits in parent.text
}

/** Build a derived segment with a stable id, inheriting the parent's context, one level deeper. */
export function newDerivedSegment(d: DerivedSegmentInput): Segment {
  const depth = (d.parent.derivedFrom?.depth ?? 0) + 1;
  const path = `${d.parent.path} > ${d.ruleId}@${d.span.start}`;
  return {
    id: segmentIdFor(path, d.parent.ordinal),
    text: d.text,
    rawText: d.rawText,
    channel: d.channel,
    path,
    ordinal: d.parent.ordinal,
    context: { ...d.parent.context },
    derivedFrom: { segmentId: d.parent.id, ruleId: d.ruleId, depth, span: { ...d.span } },
  };
}
