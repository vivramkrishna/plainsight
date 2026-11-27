// D2: hidden styling (§8.4 D2). The extractors decide the channel and record why (style.hiddenReason); D2 turns
// that into findings. Metadata (alt text, titles, macro parameters) is `info` only: it counts as hidden for the
// two-signal rule when D3 finds an instruction inside it (verdict.ts, DECISIONS D-013), never on its own.

import type { HiddenReason, Segment } from '../../shared/types';
import { makeFinding, type Detector } from './rule';

const RULE_IDS = ['D2.LOW_CONTRAST', 'D2.TINY_FONT', 'D2.DISPLAY_NONE', 'D2.EDITOR_ONLY', 'D2.METADATA', 'D2.HTML_COMMENT', 'D2.DARK_MODE'] as const;

const BY_REASON: Readonly<Record<HiddenReason, (typeof RULE_IDS)[number]>> = {
  'low-contrast': 'D2.LOW_CONTRAST',
  'tiny-font': 'D2.TINY_FONT',
  'display-none': 'D2.DISPLAY_NONE',
  transparent: 'D2.DISPLAY_NONE',
  'hidden-excerpt': 'D2.DISPLAY_NONE',
  'html-comment': 'D2.HTML_COMMENT',
  'dark-mode': 'D2.DARK_MODE',
};

const METADATA_MIN_CHARS = 40;
/** Reads like prose: at least four words and mostly letters. */
function prose(text: string): boolean {
  const words = text.trim().split(/\s+/u).filter((w) => /\p{L}/u.test(w));
  const letters = (text.match(/\p{L}/gu) ?? []).length;
  return words.length >= 4 && letters / Math.max(1, text.replace(/\s/gu, '').length) >= 0.6;
}

const whole = (s: Segment) => ({ start: 0, end: s.text.length });

export const D2: Detector = {
  id: 'D2',
  family: 'D2',
  ruleIds: RULE_IDS,
  reads: [], // segment.channel and segment.style, set by the extractor
  channels: ['hidden-style', 'editor-only', 'metadata'],
  derivedPass: false,
  run(segment, views, ctx) {
    const base = { ref: ctx.ref, family: 'D2' as const, segment, span: whole(segment), matched: views.machine.trim() || segment.text };
    if (segment.channel === 'hidden-style') {
      const reason = segment.style?.hiddenReason as HiddenReason | undefined;
      const ruleId = (reason && BY_REASON[reason]) ?? 'D2.DISPLAY_NONE';
      const severity = ruleId === 'D2.HTML_COMMENT' ? 'medium' : 'high';
      const note = segment.style?.hiddenNote ?? reason ?? 'hidden';
      return { findings: [makeFinding({ ...base, ruleId, signal: 'H', severity, note })] };
    }
    if (segment.channel === 'editor-only') {
      if (!/\p{L}/u.test(segment.text)) return { findings: [] };
      return { findings: [makeFinding({ ...base, ruleId: 'D2.EDITOR_ONLY', signal: 'H', severity: 'medium', note: 'placeholder: shown only in the editor' })] };
    }
    // metadata
    if (Array.from(views.display).length <= METADATA_MIN_CHARS || !prose(views.display)) return { findings: [] };
    return { findings: [makeFinding({ ...base, ruleId: 'D2.METADATA', signal: 'H', severity: 'info', note: segment.path.split(' > ').pop() ?? 'metadata' })] };
  },
};
