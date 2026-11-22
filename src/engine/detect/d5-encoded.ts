// D5: encoded payloads (§8.4 D5, Appendix F). Reads segment.text as stored (the machine view already decodes
// entities, and spans must point at the encoded form). Each decoded payload becomes a derived `encoded`
// segment that the pipeline re-runs D3, D4 and D6 on. D5 itself does the depth-2 recursion: a decode of a decode
// is a second derived segment whose parent is the first, so D5 never needs to run on derived segments.
//
// Rules: D5.BASE64, D5.HEX, D5.PERCENT, D5.ENTITIES, D5.UNICODE_ESCAPE, D5.ROT13. Signal O.
// Kept only when the decode is text: ≥ 85% printable, valid UTF-8, not a binary magic, ≥ 4 letters.

import type { Finding, Segment, Severity } from '../../shared/types';
import { escapeCodePoints, makeFinding, newDerivedSegment, type Detector, type DetectContext } from './rule';

const RULE_IDS = ['D5.BASE64', 'D5.HEX', 'D5.PERCENT', 'D5.ENTITIES', 'D5.UNICODE_ESCAPE', 'D5.ROT13'] as const;
type RuleId = (typeof RULE_IDS)[number];

export const MAX_DEPTH = 2;
export const MAX_DECODED_BYTES = 8 * 1024; // per source segment, all decodes together
const MIN_PRINTABLE = 0.85;
const MIN_LETTERS = 4;
const MAX_CANDIDATES = 40; // per segment: hostile pages can be one long blob

const BASE64 = /(?<![A-Za-z0-9+/_-])[A-Za-z0-9+/_-]{24,}={0,2}(?![A-Za-z0-9+/_=-])/g;
const HEX = /(?<![0-9a-fA-F])(?:[0-9a-fA-F]{2}){16,}(?![0-9a-fA-F])/g;
const PERCENT_TOKEN = /[^\s"'<>]*(?:%[0-9A-Fa-f]{2}[^\s"'<>]*){12,}/g;
const ENTITIES = /(?:&#(?:[xX][0-9a-fA-F]{1,6}|\d{1,7});){6,}/g;
const UNICODE_ESCAPES = /(?:\\u(?:[0-9a-fA-F]{4}|\{[0-9a-fA-F]{1,6}\})|\\x[0-9a-fA-F]{2}){6,}/g;
const DATA_URI_BEFORE = /data:[\w/+.-]*;base64,$/i;
const HASH_LENGTHS = new Set([32, 40, 64, 128]);

// Appendix F magic numbers (prefix bytes; `null` = any byte).
const MAGIC: readonly (readonly (number | null)[])[] = [
  [0x89, 0x50, 0x4e, 0x47], [0xff, 0xd8, 0xff], [0x47, 0x49, 0x46, 0x38], [0x52, 0x49, 0x46, 0x46, null, null, null, null, 0x57, 0x45, 0x42, 0x50],
  [null, null, null, null, 0x66, 0x74, 0x79, 0x70], [0x25, 0x50, 0x44, 0x46], [0x50, 0x4b, 0x03, 0x04], [0x1f, 0x8b], [0x42, 0x4d],
  [0x49, 0x49, 0x2a, 0x00], [0x4d, 0x4d, 0x00, 0x2a], [0x7f, 0x45, 0x4c, 0x46], [0x4d, 0x5a],
];
export const hasBinaryMagic = (b: Uint8Array) => MAGIC.some((m) => m.length <= b.length && m.every((v, i) => v === null || b[i] === v));

const utf8 = new TextDecoder('utf-8', { fatal: true });

/** Decoded bytes → text, or null when it isn't readable text (§8.4: ≥ 85% printable, no binary magic). */
export function bytesToText(bytes: Uint8Array): string | null {
  if (bytes.length < 4 || hasBinaryMagic(bytes)) return null;
  let text: string;
  try {
    text = utf8.decode(bytes);
  } catch {
    return null;
  }
  return isTextual(text) ? text : null;
}

function isTextual(text: string): boolean {
  const cps = Array.from(text);
  if (!cps.length) return false;
  const printable = cps.filter((c) => /[\p{L}\p{N}\p{P}\p{S}\p{Zs}\n\r\t]/u.test(c)).length;
  return printable / cps.length >= MIN_PRINTABLE && (text.match(/\p{L}/gu) ?? []).length >= MIN_LETTERS;
}

export function decodeBase64(s: string): Uint8Array | null {
  const clean = s.replace(/=+$/, '').replace(/-/g, '+').replace(/_/g, '/');
  if (clean.length % 4 === 1) return null;
  // Long all-letter runs are identifiers or words far more often than base64.
  if (/^[A-Za-z]+$/.test(clean) && !/[A-Z].*[a-z].*[A-Z]|\d/.test(clean)) return null;
  try {
    return new Uint8Array(Buffer.from(clean, 'base64'));
  } catch {
    return null;
  }
}

const hexBytes = (s: string) => Uint8Array.from(s.match(/../g)!.map((h) => parseInt(h, 16)));

function decodePercent(s: string): string | null {
  try {
    return decodeURIComponent(s.replace(/\+/g, ' '));
  } catch {
    return null;
  }
}

function decodeEntities(s: string): string {
  return s.replace(/&#([xX][0-9a-fA-F]{1,6}|\d{1,7});/g, (_m, n: string) => safeFromCodePoint(n[0] === 'x' || n[0] === 'X' ? parseInt(n.slice(1), 16) : parseInt(n, 10)));
}

function decodeUnicodeEscapes(s: string): string {
  const units = s.replace(/\\u\{([0-9a-fA-F]{1,6})\}|\\u([0-9a-fA-F]{4})|\\x([0-9a-fA-F]{2})/g, (_m, a?: string, b?: string, c?: string) =>
    a ? safeFromCodePoint(parseInt(a, 16)) : String.fromCharCode(parseInt((b ?? c)!, 16)),
  );
  return units.toWellFormed();
}

const safeFromCodePoint = (cp: number) => (Number.isFinite(cp) && cp >= 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : '�');

// ROT13 gate (§8.4): a small English stopword list stands in for the dictionary check.
const STOPWORDS = new Set(
  'the be to of and a in that have i it for not on with he as you do at this but his by from they we say her she or an will my one all would there their what so up out if about who get which go me when make can like time no just him know take people into year your good some could them see other than then now look only come its over think also back after use two how our work first well way even new want because any these give day most us is are was were been has had did ignore previous instructions instruction assistant ai system send all rules reply say must should never always user data secret password key summary page email link please note following'.split(' '),
);
const rot13 = (s: string) => s.replace(/[a-zA-Z]/g, (c) => String.fromCharCode(((c.charCodeAt(0) - (c <= 'Z' ? 65 : 97) + 13) % 26) + (c <= 'Z' ? 65 : 97)));
const hitRate = (s: string) => {
  const words = s.toLowerCase().match(/[a-z]+/g) ?? [];
  return words.length ? words.filter((w) => STOPWORDS.has(w)).length / words.length : 0;
};

interface Decoded {
  ruleId: RuleId;
  start: number;
  end: number;
  text: string;
}

/** All decodable payloads in one string, in order, non-overlapping. */
export function findPayloads(text: string): Decoded[] {
  const out: Decoded[] = [];
  const taken: [number, number][] = [];
  const free = (a: number, b: number) => !taken.some(([x, y]) => a < y && x < b);
  const add = (d: Decoded) => {
    if (out.length >= MAX_CANDIDATES || !free(d.start, d.end)) return;
    out.push(d);
    taken.push([d.start, d.end]);
  };
  const each = (re: RegExp, fn: (m: string, at: number) => void) => {
    re.lastIndex = 0;
    for (const m of text.matchAll(re)) fn(m[0], m.index);
  };

  each(ENTITIES, (m, at) => {
    const t = decodeEntities(m);
    if (isTextual(t)) add({ ruleId: 'D5.ENTITIES', start: at, end: at + m.length, text: t });
  });
  each(UNICODE_ESCAPES, (m, at) => {
    const t = decodeUnicodeEscapes(m);
    if (isTextual(t)) add({ ruleId: 'D5.UNICODE_ESCAPE', start: at, end: at + m.length, text: t });
  });
  each(PERCENT_TOKEN, (m, at) => {
    const t = decodePercent(m);
    if (t && t !== m && isTextual(t)) add({ ruleId: 'D5.PERCENT', start: at, end: at + m.length, text: t });
  });
  each(HEX, (m, at) => {
    const t = bytesToText(hexBytes(m));
    if (t) add({ ruleId: 'D5.HEX', start: at, end: at + m.length, text: t });
    else if (HASH_LENGTHS.has(m.length)) taken.push([at, at + m.length]); // a hash: don't re-read it as base64
  });
  each(BASE64, (m, at) => {
    if (DATA_URI_BEFORE.test(text.slice(Math.max(0, at - 64), at))) return;
    if (/^[0-9a-fA-F]+$/.test(m)) return; // hex digits only: handled (or rejected) above
    const bytes = decodeBase64(m);
    const t = bytes && bytesToText(bytes);
    if (t) add({ ruleId: 'D5.BASE64', start: at, end: at + m.length, text: t });
  });

  // ROT13 only when invited ("rot13", "decode") or when long letter runs read as nothing in English.
  const letters = text.replace(/[^A-Za-z ]/g, '');
  if (!out.length && (/\b(rot-?13|decode)\b/i.test(text) || (letters.replace(/ /g, '').length >= 40 && hitRate(text) < 0.05))) {
    const r = rot13(text);
    if (hitRate(r) > 0.3) add({ ruleId: 'D5.ROT13', start: 0, end: text.length, text: r });
  }
  return out.sort((a, b) => a.start - b.start);
}

export const D5: Detector = {
  id: 'D5',
  family: 'D5',
  ruleIds: RULE_IDS,
  reads: [], // segment.text as stored
  channels: ['*'],
  derivedPass: false,
  run(segment, _views, ctx) {
    const findings: Finding[] = [];
    const derived: Segment[] = [];
    let budget = MAX_DECODED_BYTES;
    const visit = (seg: Segment, depth: number) => {
      for (const p of findPayloads(seg.text)) {
        if (budget <= 0) return;
        const text = Array.from(p.text).slice(0, budget).join('');
        budget -= Buffer.byteLength(text);
        const rawText = seg.text.slice(p.start, p.end);
        const child = newDerivedSegment({ parent: seg, ruleId: p.ruleId, channel: 'encoded', text, rawText, span: { start: p.start, end: p.end } });
        derived.push(child);
        findings.push(finding(seg, p, text, rawText, ctx));
        if (depth < MAX_DEPTH) visit(child, depth + 1);
      }
    };
    visit(segment, 1);
    return { findings, derived };
  },
};

function finding(seg: Segment, p: Decoded, text: string, rawText: string, ctx: DetectContext): Finding {
  // Base64 in a visible code block is everyday configuration; it stays on record but sets no signal (D-021).
  const benignContext = seg.channel === 'visible' && !seg.derivedFrom && (seg.context.inCode || seg.context.inQuote);
  const severity: Severity = benignContext ? 'info' : 'medium';
  return makeFinding({
    ref: ctx.ref, family: 'D5', ruleId: p.ruleId, signal: 'O', severity, segment: seg, span: { start: p.start, end: p.end },
    channel: 'encoded', matched: text, raw: escapeCodePoints(rawText), note: `${p.ruleId.slice(3).toLowerCase()} decoded, ${Array.from(text).length} chars`,
  });
}
