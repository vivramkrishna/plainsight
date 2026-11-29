// ADF extractor (§8.5). Owner: Claude. Signature is a CONTRACT.
//
// Recursive walk over an Atlassian Document Format tree. Text marks give colour, background, code and links;
// containers give code, quote, table, expand and panel context. Alt text, expand titles and extension parameters
// become `metadata`; placeholders `editor-only`. Unknown node types are walked for their content. Never throws.

import type { ContentRef, Extracted, SegmentContext, SegmentLink } from '../../shared/types';
import { assembleExtracted, DEFAULT_LIMITS, type ExtractLimits } from './types';
import { RunBuilder, ROOT_CONTEXT } from './runs';
import { PANEL_BACKGROUNDS, parseColor, type StyleState } from './style';

interface AdfNode {
  type?: unknown;
  text?: unknown;
  attrs?: Record<string, unknown>;
  marks?: { type?: unknown; attrs?: Record<string, unknown> }[];
  content?: unknown;
}

interface WalkState {
  style: StyleState;
  context: SegmentContext;
  blockPath: string;
}

const BLOCK = new Set([
  'doc', 'paragraph', 'heading', 'blockquote', 'codeBlock', 'panel', 'bulletList', 'orderedList', 'listItem', 'taskList',
  'taskItem', 'decisionList', 'decisionItem', 'table', 'tableRow', 'tableCell', 'tableHeader', 'expand', 'nestedExpand',
  'mediaSingle', 'mediaGroup', 'layoutSection', 'layoutColumn', 'bodiedExtension', 'rule',
]);
const MAX_DEPTH = 200; // hostile nesting

const str = (v: unknown): string | undefined => (typeof v === 'string' ? v : undefined);

export function extractAdf(doc: unknown, ref: ContentRef, limits?: Readonly<ExtractLimits>): Extracted {
  const lim = limits ?? DEFAULT_LIMITS;
  const warnings: string[] = [];
  const b = new RunBuilder('body', { darkMode: true });
  let truncated = false;
  try {
    const size = new TextEncoder().encode(JSON.stringify(doc) ?? '').length;
    if (size > lim.maxBodyBytes) {
      truncated = true;
      warnings.push('truncated');
    }
    if (!doc || typeof doc !== 'object') {
      return assembleExtracted(ref, [], { unsupported: 'not an ADF document', warnings });
    }
    const budget = { chars: lim.maxBodyBytes };
    walk(doc as AdfNode, { style: {}, context: { ...ROOT_CONTEXT }, blockPath: 'body' }, b, 0, '', budget);
    if (budget.chars < 0) truncated = true;
  } catch (e) {
    return assembleExtracted(ref, b.finish(), { truncated, unsupported: `could not read ADF: ${(e as Error).message}`, warnings });
  }
  return assembleExtracted(ref, b.finish(), { truncated, warnings });
}

function walk(node: AdfNode, st: WalkState, b: RunBuilder, depth: number, label: string, budget: { chars: number }): void {
  if (depth > MAX_DEPTH || budget.chars < 0 || !node || typeof node !== 'object') return;
  const type = str(node.type) ?? 'unknown';
  const attrs = node.attrs ?? {};
  const isBlock = BLOCK.has(type);
  const path = isBlock && type !== 'doc' ? `${st.blockPath} > ${label}` : st.blockPath;
  const next: WalkState = { style: { ...st.style }, context: { ...st.context }, blockPath: path };
  const meta = (name: string, value: unknown) => {
    const text = str(value);
    if (text?.trim()) b.single({ text, channel: 'metadata', blockPath: `${path} > ${type}@${name}`, style: next.style, context: next.context });
  };

  switch (type) {
    case 'text': {
      const text = str(node.text) ?? '';
      budget.chars -= text.length;
      let link: SegmentLink | undefined;
      const style = { ...st.style };
      const context = { ...st.context };
      for (const m of Array.isArray(node.marks) ? node.marks : []) {
        const mt = str(m?.type);
        const ma = m?.attrs ?? {};
        if (mt === 'textColor' && str(ma.color) && parseColor(str(ma.color))) style.color = str(ma.color);
        if (mt === 'backgroundColor' && str(ma.color) && parseColor(str(ma.color))) style.background = str(ma.color);
        if (mt === 'code') context.inCode = context.inInlineCode = true;
        if (mt === 'link' && str(ma.href)) {
          context.inLink = true;
          link = str(ma.title) ? { href: str(ma.href)!, title: str(ma.title)! } : { href: str(ma.href)! };
          if (str(ma.title)) b.single({ text: str(ma.title)!, channel: 'metadata', blockPath: `${st.blockPath} > link@title`, style, context });
        }
      }
      b.push({ text, blockPath: st.blockPath, style, context, ...(link ? { link } : {}) });
      return;
    }
    case 'hardBreak':
      b.push({ text: '\n', blockPath: st.blockPath, style: st.style, context: st.context });
      return;
    case 'placeholder': {
      const text = str(attrs.text);
      if (text?.trim()) b.single({ text, channel: 'editor-only', blockPath: `${st.blockPath} > placeholder`, style: st.style, context: st.context });
      return;
    }
    case 'mention':
    case 'status':
    case 'date':
    case 'emoji': {
      const text = type === 'emoji' ? str(attrs.text) : str(attrs.text);
      if (text) b.push({ text, blockPath: st.blockPath, style: st.style, context: st.context });
      return;
    }
    case 'inlineCard':
    case 'blockCard':
    case 'embedCard': {
      const url = str(attrs.url);
      if (url) b.push({ text: url, blockPath: st.blockPath, style: st.style, context: { ...st.context, inLink: true }, link: { href: url } });
      return;
    }
    case 'media':
    case 'mediaInline':
      meta('alt', attrs.alt);
      return;
    case 'codeBlock':
      next.context.inCode = true;
      break;
    case 'blockquote':
      next.context.inQuote = true;
      break;
    case 'table':
      next.context.inTable = true;
      break;
    case 'tableCell':
    case 'tableHeader': {
      const bg = str(attrs.background);
      if (bg && parseColor(bg)) next.style.background = bg;
      break;
    }
    case 'panel': {
      const custom = str(attrs.panelColor);
      const kind = str(attrs.panelType) ?? 'info';
      next.style.background = custom && parseColor(custom) ? custom : (PANEL_BACKGROUNDS[kind] ?? PANEL_BACKGROUNDS.info);
      break;
    }
    case 'expand':
    case 'nestedExpand':
      next.context.inExpand = true;
      meta('title', attrs.title);
      break;
    case 'extension':
    case 'inlineExtension':
    case 'bodiedExtension':
      for (const [k, v] of flattenParams(attrs.parameters)) meta(`param:${k}`, v);
      if (type !== 'bodiedExtension') return;
      break;
  }

  const content = Array.isArray(node.content) ? (node.content as AdfNode[]) : [];
  if (isBlock) b.boundary();
  const counts = new Map<string, number>();
  for (const child of content) {
    const ct = str(child?.type) ?? 'unknown';
    const n = (counts.get(ct) ?? 0) + 1;
    counts.set(ct, n);
    walk(child, next, b, depth + 1, `${ct}[${n}]`, budget);
  }
  if (isBlock) b.boundary();
}

/** Extension parameters: nested objects flattened to dotted keys; only string values matter. */
function flattenParams(v: unknown, prefix = '', out: [string, string][] = [], depth = 0): [string, string][] {
  if (depth > 6 || !v || typeof v !== 'object') return out;
  for (const [k, val] of Object.entries(v as Record<string, unknown>)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (typeof val === 'string') out.push([key, val]);
    else if (val && typeof val === 'object') flattenParams(val, key, out, depth + 1);
  }
  return out;
}
