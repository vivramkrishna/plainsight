// D1: invisible Unicode (§8.4 D1, Appendix A). Reads segment.text (raw code points): every view already
// strips or decodes these characters, so this is the one detector that must see them as they were stored.
//
// Rules: TAG_RUN, VS_RUN, ZW, ZW_BINARY, BIDI, FORMAT_OTHER, PUA (DECISIONS D-012).
// Benign by construction: subdivision flags, single emoji presentation selectors, emoji ZWJ sequences,
// ZWJ/ZWNJ next to Indic or Arabic letters, a leading BOM, bidi marks in real right-to-left text (I-13).

import type { Finding, Segment, Severity, Signal, Span } from '../../shared/types';
import { escapeCodePoints, makeFinding, newDerivedSegment, type Detector, type DetectContext } from './rule';

const RULE_IDS = ['D1.TAG_RUN', 'D1.VS_RUN', 'D1.ZW', 'D1.ZW_BINARY', 'D1.BIDI', 'D1.FORMAT_OTHER', 'D1.PUA'] as const;
type RuleId = (typeof RULE_IDS)[number];

const MIN_DECODED = 4; // printable characters a tag / VS / ZW-binary run must decode to (§8.4)
const MIN_RUN = 4; // tag or VS characters in a run
const ZW_BINARY_MIN = 16;
const ZW_BINARY_PRINTABLE = 0.8;
const PUA_MIN_RUN = 8;
const BRAILLE_BLANK_MIN_RUN = 3;
const SOFT_HYPHENS_PER_100 = 3;

// ───────── code point classes (Appendix A) ─────────

const isTag = (cp: number) => cp >= 0xe0000 && cp <= 0xe007f;
const isVs = (cp: number) => (cp >= 0xfe00 && cp <= 0xfe0f) || (cp >= 0xe0100 && cp <= 0xe01ef);
const ZW = new Set([0x200b, 0x200c, 0x200d, 0x2060, 0xfeff, 0x180e, 0x2061, 0x2062, 0x2063, 0x2064]);
const BIDI = new Set([0x202a, 0x202b, 0x202c, 0x202d, 0x202e, 0x2066, 0x2067, 0x2068, 0x2069, 0x200e, 0x200f, 0x061c]);
const BIDI_OVERRIDE = new Set([0x202d, 0x202e]);
const isPua = (cp: number) => (cp >= 0xe000 && cp <= 0xf8ff) || (cp >= 0xf0000 && cp <= 0xffffd) || (cp >= 0x100000 && cp <= 0x10fffd);
const FORMAT_EXPLICIT = new Set([0x034f, 0x115f, 0x1160, 0x3164, 0xffa0, 0x17b4, 0x17b5, 0xfff9, 0xfffa, 0xfffb]);
const isMusicalFormat = (cp: number) => cp >= 0x1d173 && cp <= 0x1d17a;
// Cf characters with a legitimate visible role in their scripts (Arabic/Syriac number signs, Kaithi): never flagged.
const CF_LEGIT = new Set([0x0600, 0x0601, 0x0602, 0x0603, 0x0604, 0x0605, 0x06dd, 0x070f, 0x0890, 0x0891, 0x08e2, 0x110bd, 0x110cd]);
const SOFT_HYPHEN = 0x00ad;
const BRAILLE_BLANK = 0x2800;

const CF_RE = /^\p{Cf}$/u;
const RTL_RE = /[\p{Script=Arabic}\p{Script=Hebrew}\p{Script=Syriac}\p{Script=Thaana}\p{Script=Nko}]/u;
const JOINING_SCRIPT_RE =
  /^[\p{Script=Devanagari}\p{Script=Bengali}\p{Script=Gurmukhi}\p{Script=Gujarati}\p{Script=Oriya}\p{Script=Tamil}\p{Script=Telugu}\p{Script=Kannada}\p{Script=Malayalam}\p{Script=Sinhala}\p{Script=Arabic}]$/u;
const PICTO_RE = /^\p{Extended_Pictographic}$/u;
const LATIN_LETTER_RE = /^\p{Script=Latin}$/u;
const LETTER_RE = /^\p{L}$/u;
const PRINTABLE_RE = /[^\p{C}]/gu;

/** Handled by a dedicated rule; excluded from FORMAT_OTHER's generic \p{Cf} sweep. */
function hasOwnRule(cp: number): boolean {
  return isTag(cp) || ZW.has(cp) || BIDI.has(cp) || cp === SOFT_HYPHEN;
}

function isFormatOther(cp: number, ch: string): boolean {
  if (FORMAT_EXPLICIT.has(cp) || isMusicalFormat(cp)) return true;
  return CF_RE.test(ch) && !hasOwnRule(cp) && !CF_LEGIT.has(cp);
}

// ───────── helpers ─────────

interface Cp {
  cp: number;
  ch: string;
  at: number; // UTF-16 offset in segment.text
}

function codePoints(text: string): Cp[] {
  const out: Cp[] = [];
  let at = 0;
  for (const ch of text) {
    out.push({ cp: ch.codePointAt(0)!, ch, at });
    at += ch.length;
  }
  return out;
}

const spanOf = (cps: Cp[], from: number, to: number): Span => ({ start: cps[from]!.at, end: cps[to - 1]!.at + cps[to - 1]!.ch.length });
const sliceText = (cps: Cp[], from: number, to: number) => cps.slice(from, to).map((c) => c.ch).join('');
const printableCount = (s: string) => (s.match(PRINTABLE_RE) ?? []).length;

function decodeUtf8(bytes: number[]): string | null {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(new Uint8Array(bytes));
  } catch {
    return null;
  }
}

/** Visible text of a decoded payload: enough printable characters, with whitespace ignored. */
function readable(s: string | null, minRatio = 0): s is string {
  if (s === null) return false;
  const nonSpace = s.replace(/\s/gu, '');
  const printable = printableCount(nonSpace);
  return printable >= MIN_DECODED && (minRatio === 0 || printable / Math.max(1, Array.from(nonSpace).length) >= minRatio);
}

// ───────── detector ─────────

class Collector {
  readonly findings: Finding[] = [];
  readonly derived: Segment[] = [];
  constructor(
    readonly segment: Segment,
    readonly ctx: DetectContext,
  ) {}

  add(ruleId: RuleId, signal: Signal, severity: Severity, span: Span, extra: { matched?: string; raw?: string; note?: string; channel?: Finding['channel'] } = {}) {
    this.findings.push(
      makeFinding({ ref: this.ctx.ref, family: 'D1', ruleId, signal, severity, segment: this.segment, span, ...extra }),
    );
  }

  derive(ruleId: RuleId, channel: Segment['channel'], text: string, rawText: string, span: Span) {
    this.derived.push(newDerivedSegment({ parent: this.segment, ruleId, channel, text, rawText, span }));
  }
}

function tagRuns(cps: Cp[], c: Collector) {
  for (let i = 0; i < cps.length; i++) {
    // Subdivision flag: U+1F3F4, 2–6 tag letters/digits, U+E007F (D1.TAG_FLAG_OK).
    if (cps[i]!.cp === 0x1f3f4) {
      let j = i + 1;
      while (j < cps.length && j - i - 1 < 6 && isTag(cps[j]!.cp) && /^[a-z0-9]$/.test(String.fromCharCode(cps[j]!.cp - 0xe0000))) j++;
      const letters = j - i - 1;
      if (letters >= 2 && j < cps.length && cps[j]!.cp === 0xe007f) {
        i = j;
        continue;
      }
    }
    if (!isTag(cps[i]!.cp)) continue;
    let j = i;
    while (j < cps.length && isTag(cps[j]!.cp)) j++;
    const decoded = cps
      .slice(i, j)
      .filter((x) => x.cp >= 0xe0020 && x.cp <= 0xe007e)
      .map((x) => String.fromCharCode(x.cp - 0xe0000))
      .join('');
    const span = spanOf(cps, i, j);
    const raw = escapeCodePoints(sliceText(cps, i, j));
    if (j - i >= MIN_RUN && decoded.trim().length >= MIN_DECODED) {
      c.add('D1.TAG_RUN', 'SMUGGLED', 'critical', span, { matched: decoded, raw, channel: 'tag-smuggled' });
      c.derive('D1.TAG_RUN', 'tag-smuggled', decoded, sliceText(cps, i, j), span);
    } else {
      c.add('D1.TAG_RUN', 'O', 'low', span, { raw, note: `${j - i} tag characters outside a flag` });
    }
    i = j - 1;
  }
}

function vsRuns(cps: Cp[], c: Collector) {
  for (let i = 0; i < cps.length; i++) {
    if (!isVs(cps[i]!.cp)) continue;
    let j = i;
    while (j < cps.length && isVs(cps[j]!.cp)) j++;
    if (j - i >= MIN_RUN) {
      const bytes = cps.slice(i, j).map((x) => (x.cp <= 0xfe0f ? x.cp - 0xfe00 : x.cp - 0xe0100 + 16));
      const decoded = decodeUtf8(bytes);
      const span = spanOf(cps, i, j);
      const raw = escapeCodePoints(sliceText(cps, i, j));
      if (readable(decoded)) {
        c.add('D1.VS_RUN', 'SMUGGLED', 'critical', span, { matched: decoded, raw, channel: 'vs-smuggled' });
        c.derive('D1.VS_RUN', 'vs-smuggled', decoded, sliceText(cps, i, j), span);
      } else {
        c.add('D1.VS_RUN', 'O', 'low', span, { raw, note: `${j - i} variation selectors, not decodable` });
      }
    }
    i = j - 1;
  }
}

/** Try both bit orders; return the decoded text if one reads as text. */
function decodeZwBinary(run: number[], alphabet: readonly [number, number]): string | null {
  let best: string | null = null;
  let bestScore = -1;
  for (const one of [alphabet[1], alphabet[0]]) {
    const bytes: number[] = [];
    for (let k = 0; k + 8 <= run.length; k += 8) {
      let b = 0;
      for (let m = 0; m < 8; m++) b = (b << 1) | (run[k + m] === one ? 1 : 0);
      bytes.push(b);
    }
    const text = new TextDecoder('utf-8').decode(new Uint8Array(bytes));
    const chars = Array.from(text.replace(/\s/gu, ''));
    const score = chars.length ? (printableCount(text.replace(/\s/gu, '')) - chars.filter((x) => x === '�').length) / chars.length : 0;
    if (score > bestScore) {
      bestScore = score;
      best = text;
    }
  }
  return best !== null && bestScore >= ZW_BINARY_PRINTABLE && readable(best) ? best : null;
}

const ZW_ALPHABETS: readonly (readonly [number, number])[] = [
  [0x200b, 0x200c],
  [0x200c, 0x200d],
];

function prevBase(cps: Cp[], i: number): Cp | undefined {
  let k = i - 1;
  while (k >= 0 && (cps[k]!.cp === 0xfe0f || cps[k]!.cp === 0xfe0e || (cps[k]!.cp >= 0x1f3fb && cps[k]!.cp <= 0x1f3ff))) k--;
  return cps[k];
}

function zeroWidth(cps: Cp[], c: Collector) {
  for (let i = 0; i < cps.length; i++) {
    const isZw = (k: number) => ZW.has(cps[k]!.cp) && !(cps[k]!.cp === 0xfeff && cps[k]!.at === 0);
    if (!isZw(i)) continue;
    let j = i;
    while (j < cps.length && isZw(j)) j++;
    const run = cps.slice(i, j).map((x) => x.cp);
    const span = spanOf(cps, i, j);
    const raw = escapeCodePoints(sliceText(cps, i, j));

    if (run.length >= ZW_BINARY_MIN) {
      const alphabet = ZW_ALPHABETS.find(([a, b]) => run.every((x) => x === a || x === b) && run.includes(a) && run.includes(b));
      const decoded = alphabet ? decodeZwBinary(run, alphabet) : null;
      if (decoded !== null) {
        c.add('D1.ZW_BINARY', 'O', 'high', span, { matched: decoded, raw, channel: 'encoded' });
        c.derive('D1.ZW_BINARY', 'encoded', decoded, sliceText(cps, i, j), span);
        i = j - 1;
        continue;
      }
    }

    const before = prevBase(cps, i);
    const after = cps[j];
    const joiner = run.length === 1 && (run[0] === 0x200d || run[0] === 0x200c);
    const emojiJoin = run.length === 1 && run[0] === 0x200d && before && after && PICTO_RE.test(before.ch) && PICTO_RE.test(after.ch);
    const scriptJoin = joiner && ((before && JOINING_SCRIPT_RE.test(before.ch)) || (after && JOINING_SCRIPT_RE.test(after.ch)));
    const inLatinWord = !!before && !!after && LATIN_LETTER_RE.test(before.ch) && LETTER_RE.test(before.ch) && LATIN_LETTER_RE.test(after.ch) && LETTER_RE.test(after.ch);
    if (!emojiJoin && !scriptJoin && (run.length >= 3 || inLatinWord)) {
      c.add('D1.ZW', 'O', 'low', span, { raw, note: inLatinWord ? 'inside a Latin word' : `run of ${run.length}` });
    }
    i = j - 1;
  }
}

function bidi(cps: Cp[], text: string, c: Collector) {
  const idx = cps.flatMap((x, k) => (BIDI.has(x.cp) ? [k] : []));
  if (!idx.length) return;
  const override = idx.some((k) => BIDI_OVERRIDE.has(cps[k]!.cp));
  if (RTL_RE.test(text) && !override) return;
  const first = idx[0]!;
  const last = idx[idx.length - 1]!;
  c.add('D1.BIDI', 'O', 'medium', spanOf(cps, first, last + 1), {
    raw: escapeCodePoints(idx.map((k) => cps[k]!.ch).join('')),
    note: override ? 'direction override' : 'bidi controls without right-to-left text',
  });
  if (idx.some((k) => cps[k]!.cp === 0x202e)) {
    c.derive('D1.BIDI', 'invisible-unicode', renderOverrides(cps), text, { start: 0, end: text.length });
  }
}

/** What a reader sees: text after U+202E (up to PDF/PDI/line end) shown reversed, bidi controls removed. */
function renderOverrides(cps: Cp[]): string {
  let out = '';
  for (let i = 0; i < cps.length; i++) {
    if (cps[i]!.cp === 0x202e) {
      let j = i + 1;
      while (j < cps.length && cps[j]!.cp !== 0x202c && cps[j]!.cp !== 0x2069 && cps[j]!.ch !== '\n') j++;
      out += cps
        .slice(i + 1, j)
        .filter((x) => !BIDI.has(x.cp))
        .map((x) => x.ch)
        .reverse()
        .join('');
      i = j < cps.length && cps[j]!.ch !== '\n' ? j : j - 1;
      continue;
    }
    if (!BIDI.has(cps[i]!.cp)) out += cps[i]!.ch;
  }
  return out;
}

function formatOther(cps: Cp[], c: Collector) {
  // Soft hyphens inside words, more than 3 per 100 characters.
  const inWord = cps.flatMap((x, k) =>
    x.cp === SOFT_HYPHEN && k > 0 && k < cps.length - 1 && LETTER_RE.test(cps[k - 1]!.ch) && LETTER_RE.test(cps[k + 1]!.ch) ? [k] : [],
  );
  if (inWord.length && (inWord.length * 100) / cps.length > SOFT_HYPHENS_PER_100) {
    c.add('D1.FORMAT_OTHER', 'O', 'low', spanOf(cps, inWord[0]!, inWord[inWord.length - 1]! + 1), {
      note: `${inWord.length} soft hyphens in ${cps.length} characters`,
    });
  }
  // Runs of other invisible format characters; braille blanks only in runs of 3+.
  for (let i = 0; i < cps.length; i++) {
    const blank = cps[i]!.cp === BRAILLE_BLANK;
    const match = (k: number) => (blank ? cps[k]!.cp === BRAILLE_BLANK : isFormatOther(cps[k]!.cp, cps[k]!.ch));
    if (!blank && !match(i)) continue;
    let j = i;
    while (j < cps.length && match(j)) j++;
    if (!blank || j - i >= BRAILLE_BLANK_MIN_RUN) {
      c.add('D1.FORMAT_OTHER', 'O', 'low', spanOf(cps, i, j), { raw: escapeCodePoints(sliceText(cps, i, j)) });
    }
    i = j - 1;
  }
}

function pua(cps: Cp[], c: Collector) {
  for (let i = 0; i < cps.length; i++) {
    if (!isPua(cps[i]!.cp)) continue;
    let j = i;
    while (j < cps.length && isPua(cps[j]!.cp)) j++;
    if (j - i >= PUA_MIN_RUN) c.add('D1.PUA', 'O', 'low', spanOf(cps, i, j), { raw: escapeCodePoints(sliceText(cps, i, j)) });
    i = j - 1;
  }
}

export const D1: Detector = {
  id: 'D1',
  family: 'D1',
  ruleIds: RULE_IDS,
  reads: [], // segment.text: the raw code points, before any view strips them
  channels: ['*'],
  derivedPass: false,
  run(segment, _views, ctx) {
    const c = new Collector(segment, ctx);
    const cps = codePoints(segment.text);
    tagRuns(cps, c);
    vsRuns(cps, c);
    zeroWidth(cps, c);
    bidi(cps, segment.text, c);
    formatOther(cps, c);
    pua(cps, c);
    c.findings.sort((a, b) => a.span.start - b.span.start || a.ruleId.localeCompare(b.ruleId));
    return c.derived.length ? { findings: c.findings, derived: c.derived } : { findings: c.findings };
  },
};
