// Run builder shared by the storage and ADF extractors (§8.5). Adjacent text in the same block with the same
// channel, hidden reason, context and link merges into one segment; a block boundary ends the run.
// Style-hidden runs with fewer than 8 visible characters are decorative spacing and stay visible (§8.4 D2).

import type { Channel, HiddenReason, Segment, SegmentContext, SegmentLink, SegmentStyle } from '../../shared/types';
import { toDisplay } from '../normalize';
import { NO_CONTEXT } from '../detect/rule';
import { newSegment } from './types';
import { hiddenReasonOf, MIN_HIDDEN_CHARS, type StyleState } from './style';

export interface RunInput {
  text: string;
  blockPath: string; // path of the enclosing block, e.g. "body > p[2]"
  style: StyleState;
  context: SegmentContext;
  link?: SegmentLink;
  /** Forces a channel (editor-only, metadata); otherwise visible or hidden-style from the style. */
  channel?: Channel;
  hidden?: { reason: HiddenReason; note: string };
}

interface Pending {
  key: string;
  parts: string[];
  input: RunInput;
  channel: Channel;
  hidden: { reason: HiddenReason; note: string } | null;
}

const ctxKey = (c: SegmentContext) => `${+c.inCode}${+c.inQuote}${+c.inTable}${+c.inExpand}${+c.inLink}`;

export class RunBuilder {
  private readonly out: Omit<Segment, 'id' | 'ordinal'>[] = [];
  private pending: Pending | null = null;

  constructor(private readonly pathPrefix = 'body') {}

  get prefix(): string {
    return this.pathPrefix;
  }

  push(r: RunInput): void {
    if (!r.text) return;
    const hidden = r.channel ? (r.hidden ?? null) : (r.hidden ?? hiddenReasonOf(r.style));
    const channel: Channel = r.channel ?? (hidden ? 'hidden-style' : 'visible');
    const key = [r.blockPath, channel, hidden?.reason ?? '', ctxKey(r.context), r.link?.href ?? ''].join('\u0000');
    if (this.pending && this.pending.key === key) {
      this.pending.parts.push(r.text);
      return;
    }
    this.flush();
    this.pending = { key, parts: [r.text], input: r, channel, hidden };
  }

  /** A standalone segment (alt text, macro parameter, placeholder, comment): never merged. */
  single(r: RunInput & { channel: Channel }): void {
    this.flush();
    this.pending = { key: '\u0001single', parts: [r.text], input: r, channel: r.channel, hidden: r.hidden ?? null };
    this.flush();
  }

  /** End of a block element (paragraph, cell, list item …). */
  boundary(): void {
    this.flush();
  }

  private flush(): void {
    const p = this.pending;
    this.pending = null;
    if (!p) return;
    const text = p.parts.join('');
    if (!text.trim()) return;
    let channel = p.channel;
    let hidden = p.hidden;
    const styleHidden = channel === 'hidden-style' && hidden && hidden.reason !== 'html-comment' && hidden.reason !== 'hidden-excerpt';
    if (styleHidden && toDisplay(text).replace(/\s/gu, '').length < MIN_HIDDEN_CHARS) {
      channel = 'visible';
      hidden = null;
    }
    const style: SegmentStyle = {};
    if (p.input.style.color) style.color = p.input.style.color;
    if (p.input.style.background) style.background = p.input.style.background;
    if (p.input.style.fontPx !== undefined) style.fontPx = p.input.style.fontPx;
    if (channel === 'hidden-style' && hidden) {
      style.hiddenReason = hidden.reason;
      style.hiddenNote = hidden.note;
    }
    const seg: Omit<Segment, 'id' | 'ordinal'> = { text, channel, path: p.input.blockPath, context: { ...p.input.context } };
    if (Object.keys(style).length) seg.style = style;
    if (p.input.link && p.input.context.inLink) seg.link = { ...p.input.link };
    this.out.push(seg);
  }

  finish(): Segment[] {
    this.flush();
    return this.out.map((s, i) => {
      const seg = newSegment({ text: s.text, channel: s.channel, path: s.path, ordinal: i + 1, context: s.context, ...(s.style ? { style: s.style } : {}) });
      if (s.link) seg.link = s.link;
      return seg;
    });
  }
}

export const ROOT_CONTEXT: Readonly<SegmentContext> = NO_CONTEXT;
