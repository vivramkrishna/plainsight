// Strip hidden content (§3.1 P2-4, owner-initiated, reversible through page history). Pure.
//
// Removes from Confluence storage XHTML only what no human reader can see, by cutting byte ranges out of the
// original markup (everything else is left exactly as stored):
//   - elements whose own style hides all of their text (white-on-white, tiny font, display:none, opacity 0 …)
//   - HTML comments and editor-only placeholders
//   - invisible code points inside the spans D1 flags (tag runs, variation-selector runs, zero-width runs,
//     bidi controls, invisible format characters, private-use runs); visible characters are never touched
//   - alt/title attributes that carry instruction-like text (D3 match), which become empty
// Left in place and reported: hidden excerpts (other pages may include them) and macro parameters (removing them
// can break the macro). The caller re-scans the new version.

import { parseDocument } from 'htmlparser2';
import { SEVERITY_ORDER } from '../shared/types';
import type { ContentRef } from '../shared/types';
import { buildViews, toDisplay } from './normalize';
import { D1 } from './detect/d1-invisible-unicode';
import { D3 } from './detect/d3-instruction';
import { newSegment } from './extract/types';
import { applyStyle, extractStorage, macroStyle, PARSE_OPTIONS } from './extract/storage-xhtml';
import { hiddenReasonOf, parseColor, type StyleState } from './extract/style';
import type { DetectContext, Detector } from './detect/rule';

export type StrippedKind = 'hidden-text' | 'comment' | 'placeholder' | 'invisible-characters' | 'alt-text';

export interface StrippedItem {
  kind: StrippedKind;
  text: string; // what was removed, readable form, ≤ 140 code points
  chars: number;
  note?: string;
}

export interface LeftItem {
  kind: 'hidden-excerpt' | 'macro-parameter';
  text: string;
  reason: string;
}

export interface StripResult {
  storage: string;
  changed: boolean;
  removed: StrippedItem[];
  left: LeftItem[];
}

interface DomNode {
  type: string;
  data?: string;
  name?: string;
  attribs?: Record<string, string>;
  children?: DomNode[];
  startIndex?: number | null;
  endIndex?: number | null;
}

interface Edit {
  start: number;
  end: number; // exclusive
  replacement: string;
}

const REF: ContentRef = { product: 'none', kind: 'raw-text', id: 'strip' };
const CTX_SCAN = { mode: 'warn' as const, trust: 'internal' as const, siteHosts: [], allowHosts: [], spaceLabelsBenign: [], pageLabels: [], llmEnabled: false };
const INVISIBLE = /[\p{Default_Ignorable_Code_Point}\p{Cf}\u{E000}-\u{F8FF}\u{F0000}-\u{FFFFD}\u{100000}-\u{10FFFD}⠀]/u;
const cap = (s: string, n = 140) => (Array.from(s).length > n ? Array.from(s).slice(0, n - 1).join('') + '…' : s);
const escapeText = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function detectCtx(): DetectContext {
  return { ref: REF, scan: CTX_SCAN, segments: [], instructionMatches: new Map(), viewsOf: (s) => buildViews(s.text) };
}

function textOf(n: DomNode): string {
  if (n.type === 'text') return n.data ?? '';
  return (n.children ?? []).map(textOf).join('');
}

/** Text nodes under `n` with the style each one renders in. */
function textNodes(n: DomNode, st: StyleState, out: { node: DomNode; style: StyleState }[]): void {
  for (const c of n.children ?? []) {
    if (c.type === 'text') out.push({ node: c, style: st });
    else if (c.type === 'tag') textNodes(c, childStyle(c, st), out);
    else if (c.type === 'cdata') textNodes(c, st, out);
  }
}

function macroParams(el: DomNode): Map<string, string> {
  const params = new Map<string, string>();
  for (const c of el.children ?? []) if (c.name === 'ac:parameter') params.set((c.attribs?.['ac:name'] ?? '').toLowerCase(), textOf(c));
  return params;
}

function childStyle(el: DomNode, st: StyleState): StyleState {
  const next: StyleState = { ...st };
  applyStyle(next, el.attribs ?? {});
  if (el.name === 'td' || el.name === 'th') {
    const hl = el.attribs?.['data-highlight-colour'];
    if (hl && parseColor(hl)) next.background = hl;
  }
  if (el.name === 'ac:structured-macro') macroStyle(next, (el.attribs?.['ac:name'] ?? '').toLowerCase(), macroParams(el));
  return next;
}

/** Does any match of the D3 packs fire on this text, read as hidden metadata? */
function instructionLike(text: string): boolean {
  const seg = newSegment({ text, channel: 'metadata', path: 'strip', ordinal: 1 });
  const views = buildViews(text);
  const ctx = detectCtx();
  const ms = D3.matches(seg, views, ctx);
  return ms.some((m) => m.weight >= 2) || D3.findings(seg, views, ctx, ms).some((f) => SEVERITY_ORDER[f.severity] > 0);
}

/** Invisible code points inside D1-flagged spans of a text node, as [start, end) offsets in `data`. */
function invisibleRanges(data: string): { ranges: [number, number][]; removed: string } {
  const seg = newSegment({ text: data, channel: 'visible', path: 'strip', ordinal: 1 });
  const out = (D1 as Detector).run(seg, buildViews(data), detectCtx());
  const ranges: [number, number][] = [];
  let removed = '';
  for (const f of out.findings) {
    if (SEVERITY_ORDER[f.severity] === 0) continue;
    let i = f.span.start;
    while (i < f.span.end) {
      const ch = String.fromCodePoint(data.codePointAt(i)!);
      if (INVISIBLE.test(ch) && !ranges.some(([a, b]) => i >= a && i < b)) {
        ranges.push([i, i + ch.length]);
        removed += ch;
      }
      i += ch.length;
    }
  }
  ranges.sort((a, b) => a[0] - b[0]);
  return { ranges, removed };
}

const STRIP_REF: ContentRef = { product: 'confluence', kind: 'page', id: 'strip' };

export function stripHiddenStorage(markup: string): StripResult {
  // Dark-theme-only text (D-031) is stripped only when the scanner treats it as hidden: not on a page written
  // mostly in one dark colour (pasted text), where it is the page's styling.
  const darkMode = extractStorage(markup, STRIP_REF, { mode: 'storage' }).segments.some((s) => s.style?.hiddenReason === 'dark-mode');
  const hiddenOf = (s: StyleState) => hiddenReasonOf(s, { darkMode });
  const doc = parseDocument(markup, { ...PARSE_OPTIONS, withStartIndices: true, withEndIndices: true }) as unknown as DomNode;
  const edits: Edit[] = [];
  const removed: StrippedItem[] = [];
  const left: LeftItem[] = [];
  const hasRange = (n: DomNode) => typeof n.startIndex === 'number' && typeof n.endIndex === 'number';
  const del = (n: DomNode) => edits.push({ start: n.startIndex!, end: n.endIndex! + 1, replacement: '' });

  const walk = (n: DomNode, st: StyleState): void => {
    for (const c of n.children ?? []) {
      if (c.type === 'comment') {
        if (hasRange(c) && (c.data ?? '').trim()) {
          del(c);
          removed.push({ kind: 'comment', text: cap((c.data ?? '').trim()), chars: (c.data ?? '').trim().length });
        }
        continue;
      }
      if (c.type === 'text') {
        cleanText(c);
        continue;
      }
      if (c.type === 'cdata') {
        walk(c, st);
        continue;
      }
      if (c.type !== 'tag') continue;
      const name = c.name ?? '';
      if (name === 'ac:placeholder') {
        if (hasRange(c)) {
          del(c);
          const t = textOf(c).trim();
          if (t) removed.push({ kind: 'placeholder', text: cap(t), chars: t.length });
        }
        continue;
      }
      const next = childStyle(c, st);
      if (next.hidden?.reason === 'hidden-excerpt') {
        const t = toDisplay(textOf(c)).trim();
        if (t) left.push({ kind: 'hidden-excerpt', text: cap(t), reason: 'Hidden excerpts can be included by other pages; edit it by hand if it is not wanted.' });
        continue;
      }
      if (name === 'ac:parameter') {
        const t = textOf(c);
        if (t.trim() && instructionLike(t)) left.push({ kind: 'macro-parameter', text: cap(t.trim()), reason: 'Removing a macro parameter can break the macro; edit it by hand.' });
        continue;
      }
      cleanAttributes(c);
      // A hiding root: this element hides text its parent showed, and every text node inside stays hidden.
      if (!hiddenOf(st) && hiddenOf(next) && hasRange(c)) {
        const texts: { node: DomNode; style: StyleState }[] = [];
        textNodes(c, next, texts);
        const all = texts.map((t) => t.node.data ?? '').join('');
        if (toDisplay(all).trim() && texts.every((t) => hiddenOf(t.style))) {
          del(c);
          removed.push({ kind: 'hidden-text', text: cap(toDisplay(all).trim()), chars: Array.from(toDisplay(all).trim()).length, note: hiddenOf(next)!.note });
          continue;
        }
      }
      walk(c, next);
    }
  };

  const cleanText = (t: DomNode) => {
    const data = t.data ?? '';
    if (!hasRange(t) || !INVISIBLE.test(data)) return;
    const { ranges, removed: gone } = invisibleRanges(data);
    if (!ranges.length) return;
    const raw = markup.slice(t.startIndex!, t.endIndex! + 1);
    if (raw === data) {
      for (const [a, b] of ranges) edits.push({ start: t.startIndex! + a, end: t.startIndex! + b, replacement: '' });
    } else {
      let cleaned = '';
      let pos = 0;
      for (const [a, b] of ranges) {
        cleaned += data.slice(pos, a);
        pos = b;
      }
      cleaned += data.slice(pos);
      edits.push({ start: t.startIndex!, end: t.endIndex! + 1, replacement: escapeText(cleaned) });
    }
    removed.push({ kind: 'invisible-characters', text: cap(buildViews(gone).machine.trim() || `${Array.from(gone).length} invisible characters`), chars: Array.from(gone).length });
  };

  const cleanAttributes = (el: DomNode) => {
    if (!hasRange(el)) return;
    const names = el.name === 'ac:image' ? ['ac:alt', 'ac:title'] : el.name === 'img' ? ['alt', 'title'] : el.name === 'a' ? ['title'] : [];
    const open = openTagRange(markup, el.startIndex!);
    for (const attr of names) {
      const value = el.attribs?.[attr];
      if (!value?.trim() || !instructionLike(value)) continue;
      const tag = markup.slice(open.start, open.end);
      const re = new RegExp(`(\\s${attr.replace(':', '\\:')}\\s*=\\s*)("[^"]*"|'[^']*')`, 'i');
      const m = re.exec(tag);
      if (!m) continue;
      const at = open.start + m.index + m[1]!.length;
      edits.push({ start: at, end: at + m[2]!.length, replacement: '""' });
      removed.push({ kind: 'alt-text', text: cap(value.trim()), chars: value.trim().length, note: attr });
    }
  };

  walk(doc, {});
  const applied = applyEdits(markup, edits);
  return { storage: applied, changed: applied !== markup, removed, left };
}

/** [start, end) of the opening tag starting at `start`, honouring quoted attribute values. */
function openTagRange(markup: string, start: number): { start: number; end: number } {
  let q: string | null = null;
  for (let i = start; i < markup.length; i++) {
    const ch = markup[i]!;
    if (q) {
      if (ch === q) q = null;
    } else if (ch === '"' || ch === "'") q = ch;
    else if (ch === '>') return { start, end: i + 1 };
  }
  return { start, end: markup.length };
}

/** Apply non-overlapping edits from the end backwards; an edit inside an earlier (outer) deletion is dropped. */
function applyEdits(s: string, edits: Edit[]): string {
  const sorted = [...edits].sort((a, b) => a.start - b.start || b.end - a.end);
  const kept: Edit[] = [];
  for (const e of sorted) {
    const last = kept[kept.length - 1];
    if (last && e.start < last.end) continue;
    kept.push(e);
  }
  let out = s;
  for (const e of kept.reverse()) out = out.slice(0, e.start) + e.replacement + out.slice(e.end);
  return out;
}
