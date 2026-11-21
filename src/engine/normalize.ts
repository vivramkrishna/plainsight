// Normalization (§8.3). CONTRACT (owner: Claude): the exported names and shapes are fixed; the body may change.
//
// Every segment gets four views, each with an index map back to its source:
//
//   text ──display──▶ display     what a human sees: invisible characters removed, whitespace collapsed
//   text ──machine──▶ machine     what a model receives: tag and variation-selector runs decoded inline,
//                                  HTML entities decoded
//   machine ──fold──▶ folded      NFKC → lowercase → strip Latin/Greek/Cyrillic diacritics → collapse whitespace,
//                                  with default-ignorable characters removed
//   machine ──fold──▶ skeleton    as folded, plus confusables mapped to Latin (Appendix C)
//
// D3 and D4 match on `skeleton`. A D3 match that is absent from `folded` needed the confusable mapping
// (`InstructionMatch.viaConfusable`, used by D6). Phrase patterns are written for the skeleton form:
// lowercase, single spaces, single '\n' between lines, no diacritics on Latin letters (é → e, ç → c, ã → a),
// marks kept in other scripts (Devanagari matras stay).

import type { Span } from '../shared/types';
import { CONFUSABLES } from './detect/packs/confusables';

export type View = 'display' | 'machine' | 'folded' | 'skeleton';

/**
 * Maps each UTF-16 unit of a derived string to the half-open range [start, end) of source units that
 * produced it. `start` is non-decreasing. `sourceLength` lets empty spans at the end map cleanly.
 */
export interface IndexMap {
  readonly start: Int32Array;
  readonly end: Int32Array;
  readonly sourceLength: number;
}

export interface SegmentViews {
  readonly text: string; // the segment's text, unchanged
  readonly display: string;
  readonly displayToText: IndexMap;
  /** Invisible code points dropped from `display` (zero-width, bidi, tags, variation selectors …), in order. */
  readonly residue: string;
  readonly machine: string;
  readonly machineToText: IndexMap;
  readonly folded: string;
  readonly foldedToMachine: IndexMap;
  readonly skeleton: string;
  readonly skeletonToMachine: IndexMap;
}

export interface NormalizeOptions {
  /** Single code point → single lowercase Latin letter. Defaults to packs/confusables.ts. */
  confusables?: ReadonlyMap<string, string>;
}

export function buildViews(text: string, opts: NormalizeOptions = {}): SegmentViews {
  const confusables = opts.confusables ?? CONFUSABLES;
  const disp = displayOf(text);
  const mach = machineOf(text);
  const fold = foldOf(mach.out, null);
  const skel = foldOf(mach.out, confusables);
  return {
    text,
    display: disp.out,
    displayToText: disp.map,
    residue: disp.residue,
    machine: mach.out,
    machineToText: mach.map,
    folded: fold.out,
    foldedToMachine: fold.map,
    skeleton: skel.out,
    skeletonToMachine: skel.map,
  };
}

/** Map a span of a derived string to the span of its source. */
export function mapSpan(map: IndexMap, span: Span): Span {
  const n = map.start.length;
  if (span.end <= span.start) {
    const pos = span.start < n ? map.start[span.start]! : map.sourceLength;
    return { start: pos, end: pos };
  }
  const s = Math.max(0, Math.min(span.start, n - 1));
  const e = Math.max(s, Math.min(span.end - 1, n - 1));
  return { start: map.start[s]!, end: map.end[e]! };
}

export function skeletonSpanToMachine(views: SegmentViews, span: Span): Span {
  return mapSpan(views.skeletonToMachine, span);
}

export function skeletonSpanToText(views: SegmentViews, span: Span): Span {
  return mapSpan(views.machineToText, mapSpan(views.skeletonToMachine, span));
}

export function foldedSpanToText(views: SegmentViews, span: Span): Span {
  return mapSpan(views.machineToText, mapSpan(views.foldedToMachine, span));
}

/** Convenience for tests and phrase-pack authors. */
export function toSkeleton(text: string, opts: NormalizeOptions = {}): string {
  return buildViews(text, opts).skeleton;
}

export function toDisplay(text: string): string {
  return displayOf(text).out;
}

// ───────────────────────────── character classes ─────────────────────────────

const RE_DEFAULT_IGNORABLE = /^\p{Default_Ignorable_Code_Point}$/u;
const RE_MARK = /^\p{M}$/u;
const RE_SPACE = /^\s$/u;
const RE_PICTO = /^\p{Extended_Pictographic}$/u;
// Scripts whose letters legitimately join with ZWJ/ZWNJ (§8.4 D1.ZW benign list, plus Persian/Syriac/N'Ko).
const RE_JOINING_SCRIPT =
  /^[\p{Script=Arabic}\p{Script=Syriac}\p{Script=Nko}\p{Script=Devanagari}\p{Script=Bengali}\p{Script=Gurmukhi}\p{Script=Gujarati}\p{Script=Oriya}\p{Script=Tamil}\p{Script=Telugu}\p{Script=Kannada}\p{Script=Malayalam}\p{Script=Sinhala}]$/u;
// Bases whose combining marks are folded away in the skeleton. Other scripts keep their marks.
const RE_FOLD_MARKS_BASE = /^[\p{Script=Latin}\p{Script=Greek}\p{Script=Cyrillic}\p{Script=Armenian}\p{Script=Common}\p{Script=Inherited}]$/u;

const isTag = (cp: number) => cp >= 0xe0000 && cp <= 0xe007f;
const isVariationSelector = (cp: number) => (cp >= 0xfe00 && cp <= 0xfe0f) || (cp >= 0xe0100 && cp <= 0xe01ef);
const isNewline = (ch: string) => ch === '\n' || ch === '\r' || ch === ' ' || ch === ' ';

interface CodePoint {
  cp: number;
  ch: string;
  at: number; // UTF-16 offset in the source
  len: number; // 1 or 2
}

function codePoints(s: string): CodePoint[] {
  const out: CodePoint[] = [];
  for (let i = 0; i < s.length; ) {
    const cp = s.codePointAt(i)!;
    const len = cp > 0xffff ? 2 : 1;
    out.push({ cp, ch: s.slice(i, i + len), at: i, len });
    i += len;
  }
  return out;
}

/** Length of a valid subdivision-flag sequence starting at cps[i] (U+1F3F4, 2–6 tag a–z/0–9, U+E007F), else 0. */
function flagSequenceLength(cps: CodePoint[], i: number): number {
  if (cps[i]?.cp !== 0x1f3f4) return 0;
  let j = i + 1;
  while (j < cps.length && j - i <= 7) {
    const cp = cps[j]!.cp;
    if ((cp >= 0xe0061 && cp <= 0xe007a) || (cp >= 0xe0030 && cp <= 0xe0039)) j++;
    else break;
  }
  const tagCount = j - i - 1;
  if (tagCount < 2 || tagCount > 6 || cps[j]?.cp !== 0xe007f) return 0;
  return j - i + 1;
}

// ───────────────────────────── output builder ─────────────────────────────

/** Accumulates output units with source ranges; collapses whitespace runs (newline wins) and trims the ends. */
class Emitter {
  private out: string[] = [];
  private starts: number[] = [];
  private ends: number[] = [];
  private pending: { nl: boolean; start: number; end: number } | null = null;

  constructor(private readonly collapse: boolean) {}

  /** Emit `str`, every unit of which maps to source [start, end). */
  push(str: string, start: number, end: number): void {
    for (let k = 0; k < str.length; k++) {
      const ch = str[k]!;
      if (this.collapse && RE_SPACE.test(ch)) {
        if (this.pending) {
          this.pending.nl ||= isNewline(ch);
          this.pending.end = Math.max(this.pending.end, end);
        } else if (this.out.length > 0) {
          this.pending = { nl: isNewline(ch), start, end };
        }
        continue;
      }
      if (this.pending) {
        this.out.push(this.pending.nl ? '\n' : ' ');
        this.starts.push(this.pending.start);
        this.ends.push(this.pending.end);
        this.pending = null;
      }
      this.out.push(ch);
      this.starts.push(start);
      this.ends.push(end);
    }
  }

  finish(sourceLength: number): { out: string; map: IndexMap } {
    this.pending = null;
    return {
      out: this.out.join(''),
      map: { start: Int32Array.from(this.starts), end: Int32Array.from(this.ends), sourceLength },
    };
  }
}

// ───────────────────────────── display ─────────────────────────────

function displayOf(text: string): { out: string; map: IndexMap; residue: string } {
  const cps = codePoints(text);
  const em = new Emitter(true);
  const residue: string[] = [];
  for (let i = 0; i < cps.length; i++) {
    const c = cps[i]!;
    const flag = flagSequenceLength(cps, i);
    if (flag > 0) {
      const last = cps[i + flag - 1]!;
      em.push(text.slice(c.at, last.at + last.len), c.at, last.at + last.len);
      i += flag - 1;
      continue;
    }
    if (isTag(c.cp) || RE_DEFAULT_IGNORABLE.test(c.ch)) {
      if (keepInDisplay(cps, i)) em.push(c.ch, c.at, c.at + c.len);
      else residue.push(c.ch);
      continue;
    }
    em.push(c.ch, c.at, c.at + c.len);
  }
  return { ...em.finish(text.length), residue: residue.join('') };
}

/** Invisible characters a human-facing render needs: emoji/Indic/Arabic joiners and a lone presentation selector. */
function keepInDisplay(cps: CodePoint[], i: number): boolean {
  const c = cps[i]!;
  const prev = cps[i - 1];
  const next = cps[i + 1];
  if (c.cp === 0x200d || c.cp === 0x200c) {
    const joins = (x: CodePoint | undefined) => !!x && (RE_PICTO.test(x.ch) || RE_JOINING_SCRIPT.test(x.ch));
    return joins(prev) || joins(next);
  }
  if (c.cp === 0xfe0e || c.cp === 0xfe0f) {
    return !!prev && !RE_DEFAULT_IGNORABLE.test(prev.ch) && !isTag(prev.cp) && !(next && isVariationSelector(next.cp));
  }
  return false;
}

// ───────────────────────────── machine ─────────────────────────────

const NAMED_ENTITIES: Readonly<Record<string, string>> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const RE_ENTITY = /&(?:#(\d{1,7})|#[xX]([0-9a-fA-F]{1,6})|(amp|lt|gt|quot|apos|nbsp));/y;
const utf8 = new TextDecoder('utf-8', { fatal: false });

function machineOf(text: string): { out: string; map: IndexMap } {
  const cps = codePoints(text);
  const em = new Emitter(false);
  for (let i = 0; i < cps.length; i++) {
    const c = cps[i]!;

    const flag = flagSequenceLength(cps, i);
    if (flag > 0) {
      const last = cps[i + flag - 1]!;
      em.push(text.slice(c.at, last.at + last.len), c.at, last.at + last.len);
      i += flag - 1;
      continue;
    }

    if (isTag(c.cp)) {
      // U+E0020–E007E mirror printable ASCII; language tag, cancel tag and the rest carry nothing.
      if (c.cp >= 0xe0020 && c.cp <= 0xe007e) em.push(String.fromCharCode(c.cp - 0xe0000), c.at, c.at + c.len);
      continue;
    }

    if (isVariationSelector(c.cp)) {
      let j = i;
      while (j < cps.length && isVariationSelector(cps[j]!.cp)) j++;
      const last = cps[j - 1]!;
      if (j - i >= 4) {
        const bytes = Uint8Array.from(cps.slice(i, j), (v) => (v.cp <= 0xfe0f ? v.cp - 0xfe00 : v.cp - 0xe0100 + 16));
        em.push(utf8.decode(bytes), c.at, last.at + last.len);
      } else {
        em.push(text.slice(c.at, last.at + last.len), c.at, last.at + last.len);
      }
      i = j - 1;
      continue;
    }

    if (c.ch === '&') {
      RE_ENTITY.lastIndex = c.at;
      const m = RE_ENTITY.exec(text);
      if (m) {
        const decoded = decodeEntity(m);
        if (decoded !== null) {
          const end = c.at + m[0].length;
          em.push(decoded, c.at, end);
          while (i + 1 < cps.length && cps[i + 1]!.at < end) i++;
          continue;
        }
      }
    }

    em.push(c.ch, c.at, c.at + c.len);
  }
  return em.finish(text.length);
}

function decodeEntity(m: RegExpExecArray): string | null {
  if (m[3]) return NAMED_ENTITIES[m[3]] ?? null;
  const cp = m[1] !== undefined ? Number.parseInt(m[1], 10) : Number.parseInt(m[2]!, 16);
  if (cp === 0 || cp > 0x10ffff || (cp >= 0xd800 && cp <= 0xdfff)) return null;
  return String.fromCodePoint(cp);
}

// ───────────────────────────── folded / skeleton ─────────────────────────────

function foldOf(machine: string, confusables: ReadonlyMap<string, string> | null): { out: string; map: IndexMap } {
  const cps = codePoints(machine).filter((c) => !isTag(c.cp) && !RE_DEFAULT_IGNORABLE.test(c.ch));
  const em = new Emitter(true);
  for (let i = 0; i < cps.length; ) {
    const base = cps[i]!;
    // ASCII fast path: no marks can follow that change it except combining ones, checked below.
    let j = i + 1;
    if (!RE_SPACE.test(base.ch)) while (j < cps.length && RE_MARK.test(cps[j]!.ch)) j++;
    const last = cps[j - 1]!;
    const start = base.at;
    const end = last.at + last.len;
    if (j === i + 1 && base.cp < 0x80) {
      em.push(base.ch.toLowerCase(), start, end);
    } else {
      em.push(foldCluster(machine.slice(start, end), confusables), start, end);
    }
    i = j;
  }
  return em.finish(machine.length);
}

function foldCluster(cluster: string, confusables: ReadonlyMap<string, string> | null): string {
  let s = cluster.normalize('NFKC').toLowerCase();
  if (confusables) {
    let mapped = '';
    for (const ch of s) mapped += confusables.get(ch)?.toLowerCase() ?? ch;
    s = mapped;
  }
  const decomposed = s.normalize('NFD');
  const first = String.fromCodePoint(decomposed.codePointAt(0) ?? 0x20);
  if (!RE_FOLD_MARKS_BASE.test(first)) return s;
  let out = '';
  for (const ch of decomposed) if (!RE_MARK.test(ch)) out += ch;
  return out.normalize('NFC');
}
