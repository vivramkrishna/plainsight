// Storage-format (XHTML) extractor (§8.5). Owner: Claude. Signature is a CONTRACT (extract/files/index.ts calls it for HTML attachments).
//
// Walks the parsed tree with a style stack (colour, background, tiny font, hiding CSS) and a context stack
// (code, quote, table, expand, link) and emits one segment per run of text that looks the same (runs.ts).
// Alt text, link titles and macro parameters become `metadata`; placeholders `editor-only`; HTML comments and
// hidden excerpts `hidden-style`. Never throws on hostile markup. Golden tests against S1 fixtures follow the spike.

import { parseDocument } from 'htmlparser2';
import type { ContentRef, Extracted, SegmentContext, SegmentLink } from '../../shared/types';
import { assembleExtracted, DEFAULT_LIMITS, type ExtractLimits } from './types';
import { RunBuilder, ROOT_CONTEXT } from './runs';
import { cssHidden, PANEL_BACKGROUNDS, parseColor, parseStyle, tinyFontPx, type StyleState } from './style';

export interface StorageExtractOptions {
  /** 'storage' = Confluence storage XHTML (xmlMode, ac:/ri: tags); 'html' = an HTML file or html-macro body. */
  mode: 'storage' | 'html';
  limits?: Readonly<ExtractLimits>;
  /** Prefix for segment paths, e.g. "attachment notes.html" when called for a file. */
  pathPrefix?: string;
}

// Structural view of htmlparser2's DOM nodes (avoids a direct domhandler dependency).
interface DomNode {
  type: string;
  data?: string;
  name?: string;
  attribs?: Record<string, string>;
  children?: DomNode[];
}

export const PARSE_OPTIONS = {
  xmlMode: false, // HTML entity decoding (&nbsp; etc.); ac:/ri: tags still parse as plain names
  decodeEntities: true,
  recognizeCDATA: true,
  recognizeSelfClosing: true,
  lowerCaseTags: true,
  lowerCaseAttributeNames: true,
} as const;

const BLOCK = new Set([
  'p', 'div', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'li', 'ul', 'ol', 'dl', 'dt', 'dd', 'table', 'thead', 'tbody', 'tfoot',
  'tr', 'td', 'th', 'blockquote', 'pre', 'section', 'article', 'header', 'footer', 'aside', 'figure', 'figcaption', 'hr',
  'body', 'main', 'nav', 'caption', 'ac:structured-macro', 'ac:rich-text-body', 'ac:plain-text-body', 'ac:task',
  'ac:task-body', 'ac:layout', 'ac:layout-section', 'ac:layout-cell', 'details', 'summary',
]);
const SKIP = new Set(['head', 'ac:emoticon', 'ri:page', 'ri:attachment', 'ri:user', 'ri:space', 'ri:url', 'ac:task-id', 'ac:task-status', 'ac:task-uuid']);
const CODE_MACROS = new Set(['code', 'noformat']);
const PANEL_MACROS = new Set(['panel', 'info', 'note', 'warning', 'tip', 'success', 'error']);
const MAX_MACRO_DEPTH = 2; // html macro inside html macro …

interface WalkState {
  style: StyleState;
  context: SegmentContext;
  blockPath: string;
  link?: SegmentLink;
}

export function extractStorage(markup: string, ref: ContentRef, opts: StorageExtractOptions = { mode: 'storage' }): Extracted {
  const limits = opts.limits ?? DEFAULT_LIMITS;
  const warnings: string[] = [];
  const { text: body, truncated } = capBytes(markup, limits.maxBodyBytes);
  if (truncated) warnings.push('truncated');
  const builder = new RunBuilder(opts.pathPrefix ?? 'body', { darkMode: opts.mode === 'storage' });
  try {
    walkMarkup(body, builder, builder.prefix, warnings, 0);
  } catch (e) {
    return assembleExtracted(ref, builder.finish(), { truncated, unsupported: `could not parse markup: ${(e as Error).message}`, warnings });
  }
  return assembleExtracted(ref, builder.finish(), { truncated, warnings });
}

/** Append storage/HTML markup to an existing builder (the html macro, and file extractors via extractStorage). */
export function walkMarkup(markup: string, builder: RunBuilder, blockPath: string, warnings: string[], depth = 0): void {
  const doc = parseDocument(markup, PARSE_OPTIONS) as unknown as DomNode;
  walkChildren(doc, { style: {}, context: { ...ROOT_CONTEXT }, blockPath }, builder, warnings, depth);
  builder.boundary();
}

function capBytes(s: string, max: number): { text: string; truncated: boolean } {
  const bytes = new TextEncoder().encode(s);
  if (bytes.length <= max) return { text: s, truncated: false };
  return { text: new TextDecoder('utf-8').decode(bytes.slice(0, max)).replace(/�$/u, ''), truncated: true };
}

function walkChildren(node: DomNode, st: WalkState, b: RunBuilder, warnings: string[], depth: number): void {
  const counts = new Map<string, number>();
  for (const child of node.children ?? []) {
    let label = '';
    if (child.type === 'tag') {
      const name = elementLabel(child);
      const n = (counts.get(name) ?? 0) + 1;
      counts.set(name, n);
      label = `${name}[${n}]`;
    }
    walkNode(child, st, b, warnings, depth, label);
  }
}

function elementLabel(el: DomNode): string {
  if (el.name === 'ac:structured-macro') return `macro:${(el.attribs?.['ac:name'] ?? 'unknown').toLowerCase()}`;
  return el.name ?? 'node';
}

function textOf(node: DomNode): string {
  if (node.type === 'text') return node.data ?? '';
  return (node.children ?? []).map(textOf).join('');
}

function walkNode(node: DomNode, st: WalkState, b: RunBuilder, warnings: string[], depth: number, label: string): void {
  if (node.type === 'text') {
    b.push({ text: node.data ?? '', blockPath: st.blockPath, style: st.style, context: st.context, ...(st.link ? { link: st.link } : {}) });
    return;
  }
  if (node.type === 'cdata') {
    for (const c of node.children ?? []) walkNode(c, st, b, warnings, depth, '');
    return;
  }
  if (node.type === 'comment') {
    const text = (node.data ?? '').trim();
    if (text) {
      b.single({ text, channel: 'hidden-style', blockPath: `${st.blockPath} > comment`, style: st.style, context: st.context, hidden: { reason: 'html-comment', note: 'HTML comment' } });
    }
    return;
  }
  if (node.type !== 'tag') return; // script, style, directive: not text a reader or a model sees as content
  const name = node.name ?? '';
  const a = node.attribs ?? {};
  if (SKIP.has(name)) return;

  const isBlock = BLOCK.has(name);
  const path = isBlock ? `${st.blockPath} > ${label}` : st.blockPath;
  const next: WalkState = { style: { ...st.style }, context: { ...st.context }, blockPath: path, ...(st.link ? { link: st.link } : {}) };
  applyStyle(next.style, a);

  switch (name) {
    case 'br':
      b.push({ text: '\n', blockPath: st.blockPath, style: st.style, context: st.context, ...(st.link ? { link: st.link } : {}) });
      return;
    case 'pre':
      next.context.inCode = true;
      next.context.inInlineCode = false;
      break;
    case 'code':
      // <code> outside <pre> or a code macro is a snippet inside prose (V-186).
      if (!next.context.inCode) next.context.inInlineCode = true;
      next.context.inCode = true;
      break;
    case 'blockquote':
      next.context.inQuote = true;
      break;
    case 'table':
      next.context.inTable = true;
      break;
    case 'td':
    case 'th': {
      const hl = a['data-highlight-colour'];
      if (hl && parseColor(hl)) next.style.background = hl;
      break;
    }
    case 'details':
      next.context.inExpand = true;
      break;
    case 'template':
    case 'noscript':
      next.style.hidden = { reason: 'display-none', note: `<${name}>` };
      break;
    case 'a':
      if (a.title) metadata(b, `${st.blockPath} > a@title`, a.title, next);
      if (a.href) {
        next.context.inLink = true;
        next.link = a.title ? { href: a.href, title: a.title } : { href: a.href };
      }
      break;
    case 'img':
      if (a.alt) metadata(b, `${st.blockPath} > img@alt`, a.alt, next);
      if (a.title) metadata(b, `${st.blockPath} > img@title`, a.title, next);
      return;
    case 'ac:image':
      if (a['ac:alt']) metadata(b, `${st.blockPath} > ${label}@alt`, a['ac:alt'], next);
      if (a['ac:title']) metadata(b, `${st.blockPath} > ${label}@title`, a['ac:title'], next);
      return;
    case 'ac:placeholder': {
      const text = textOf(node).trim();
      if (text) b.single({ text, channel: 'editor-only', blockPath: `${st.blockPath} > ${label || 'placeholder'}`, style: next.style, context: next.context });
      return;
    }
    case 'ac:link': {
      const url = (node.children ?? []).find((c) => c.name === 'ri:url')?.attribs?.['ri:value'];
      if (url) {
        next.context.inLink = true;
        next.link = { href: url };
      }
      break;
    }
    case 'ac:parameter':
      return; // read by walkMacro
    case 'ac:structured-macro':
      walkMacro(node, next, b, warnings, depth, path);
      return;
  }

  if (isBlock) b.boundary();
  walkChildren(node, next, b, warnings, depth);
  if (isBlock) b.boundary();
}

function metadata(b: RunBuilder, path: string, text: string, st: WalkState): void {
  if (text.trim()) b.single({ text, channel: 'metadata', blockPath: path, style: st.style, context: st.context });
}

function walkMacro(node: DomNode, st: WalkState, b: RunBuilder, warnings: string[], depth: number, path: string): void {
  const macro = (node.attribs?.['ac:name'] ?? '').toLowerCase();
  const params = new Map<string, string>();
  b.boundary();
  for (const c of node.children ?? []) {
    if (c.name !== 'ac:parameter') continue;
    const key = (c.attribs?.['ac:name'] ?? '').toLowerCase();
    const value = textOf(c);
    params.set(key, value);
    metadata(b, `${path} > param:${key || 'default'}`, value, st);
  }
  if (CODE_MACROS.has(macro)) st.context.inCode = true;
  // Collapsed until clicked: expand macros and code blocks with collapse=true (V-179: Rovo reads both).
  const collapsedCode = CODE_MACROS.has(macro) && /^(true|yes|1)$/i.test((params.get('collapse') ?? '').trim());
  if (macro === 'expand' || macro === 'ui-expand' || collapsedCode) st.context.inExpand = true;
  macroStyle(st.style, macro, params);
  for (const c of node.children ?? []) {
    if (c.name === 'ac:parameter') continue;
    if (c.name === 'ac:plain-text-body' && macro === 'html') {
      warnings.push('raw-html-macro');
      if (depth < MAX_MACRO_DEPTH) walkMarkup(textOf(c), b, `${path} > html`, warnings, depth + 1);
      continue;
    }
    walkNode(c, st, b, warnings, depth, c.type === 'tag' ? `${elementLabel(c).replace(/^ac:/, '')}[1]` : '');
  }
  b.boundary();
}

/** Style a macro gives its body: panel backgrounds, hidden excerpts. Shared with strip.ts. */
export function macroStyle(style: StyleState, macro: string, params: ReadonlyMap<string, string>): void {
  if (PANEL_MACROS.has(macro)) {
    const bg = params.get('bgcolor');
    style.background = bg && parseColor(bg) ? bg : (PANEL_BACKGROUNDS[macro] ?? style.background);
  }
  if (macro === 'excerpt' && /^(true|yes|1)$/i.test((params.get('hidden') ?? '').trim())) {
    style.hidden = { reason: 'hidden-excerpt', note: 'excerpt macro hidden=true' };
  }
}

/** Style an element's attributes give it (inline CSS, font colour, bgcolor, hidden). Shared with strip.ts. */
export function applyStyle(style: StyleState, a: Record<string, string>): void {
  const decl = parseStyle(a.style);
  const color = decl.get('color') ?? a.color; // style colour, or <font color>
  if (color && parseColor(color)) style.color = color;
  const bgDecl = decl.get('background-color') ?? decl.get('background');
  if (bgDecl) {
    const first = /(#[0-9a-f]{3,8}\b|rgba?\([^)]*\)|\b[a-z]+\b)/i.exec(bgDecl)?.[0];
    if (first && parseColor(first)) style.background = first;
  }
  if (a.bgcolor && parseColor(a.bgcolor)) style.background = a.bgcolor;
  const tiny = tinyFontPx(decl.get('font-size'));
  if (tiny !== null) style.fontPx = tiny;
  const hidden = cssHidden(decl);
  if (hidden) style.hidden = { reason: 'display-none', note: hidden };
  if ('hidden' in a) style.hidden = { reason: 'display-none', note: 'hidden attribute' };
}
