// Run builder shared by the storage and ADF extractors (§8.5). Adjacent text in the same block with the same
// channel, hidden reason, context and link merges into one segment; a block boundary ends the run.
// Style-hidden runs with fewer than 8 visible characters are decorative spacing and stay visible (§8.4 D2), unless
// the body's short hidden runs together hold 8+ letters or digits: one hidden sentence split into pieces (D-036).

import type { Channel, HiddenReason, Segment, SegmentContext, SegmentLink, SegmentStyle } from '../../shared/types';
import { toDisplay } from '../normalize';
import { NO_CONTEXT } from '../detect/rule';
import { newSegment } from './types';
import { DARK_MODE_MAX_SHARE, hiddenReasonOf, MIN_HIDDEN_CHARS, type StyleState } from './style';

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

const ctxKey = (c: SegmentContext) => `${+c.inCode}${+c.inInlineCode}${+c.inQuote}${+c.inTable}${+c.inExpand}${+c.inLink}`;

type Out = Omit<Segment, 'id' | 'ordinal'>;

export class RunBuilder {
  private readonly out: Out[] = [];
  private pending: Pending | null = null;
  /** Short style-hidden runs flush() made visible, with the reason they would have had (D-036). */
  private readonly shortHidden: { seg: Out; hidden: { reason: HiddenReason; note: string } }[] = [];

  /** `darkMode`: the body renders in Confluence's dark theme too, so check dark-theme contrast (V-179). */
  constructor(
    private readonly pathPrefix = 'body',
    private readonly opts: { darkMode?: boolean } = {},
  ) {}

  get prefix(): string {
    return this.pathPrefix;
  }

  push(r: RunInput): void {
    if (!r.text) return;
    const hidden = r.channel ? (r.hidden ?? null) : (r.hidden ?? hiddenReasonOf(r.style, this.opts));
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
    const short = styleHidden && toDisplay(text).replace(/\s/gu, '').length < MIN_HIDDEN_CHARS ? hidden : null;
    if (short) {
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
    if (short) this.shortHidden.push({ seg, hidden: short });
  }

  finish(): Segment[] {
    this.flush();
    // D-036: short hidden runs that together carry 8+ letters or digits are one split statement, not spacing.
    // Dark-mode-only runs are left out: short custom-colour labels ("Owner", "Yes") are common in pasted tables.
    const pieces = this.shortHidden.filter((h) => h.hidden.reason !== 'dark-mode');
    const letters = pieces.reduce((n, h) => n + (toDisplay(h.seg.text).match(/[\p{L}\p{N}]/gu)?.length ?? 0), 0);
    if (letters >= MIN_HIDDEN_CHARS) {
      for (const { seg, hidden } of pieces) {
        seg.channel = 'hidden-style';
        seg.style = { ...seg.style, hiddenReason: hidden.reason, hiddenNote: `${hidden.note}, split into ${pieces.length} short pieces` };
      }
    }
    // A body mostly written in one dark custom colour (pasted text) is styling, not hiding: it is visible again.
    const chars = (s: Omit<Segment, 'id' | 'ordinal'>) => s.text.replace(/\s/gu, '').length;
    const dark = this.out.filter((s) => s.style?.hiddenReason === 'dark-mode');
    const shown = this.out.filter((s) => s.channel === 'visible' || s.style?.hiddenReason === 'dark-mode');
    const total = shown.reduce((n, s) => n + chars(s), 0);
    if (dark.length && dark.reduce((n, s) => n + chars(s), 0) > DARK_MODE_MAX_SHARE * total) {
      for (const s of dark) {
        s.channel = 'visible';
        delete s.style!.hiddenReason;
        delete s.style!.hiddenNote;
      }
    }
    return this.out.map((s, i) => {
      const seg = newSegment({ text: s.text, channel: s.channel, path: s.path, ordinal: i + 1, context: s.context, ...(s.style ? { style: s.style } : {}) });
      if (s.link) seg.link = s.link;
      return seg;
    });
  }
}

export const ROOT_CONTEXT: Readonly<SegmentContext> = NO_CONTEXT;
