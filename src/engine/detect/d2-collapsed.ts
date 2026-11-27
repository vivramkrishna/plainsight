// D2.COLLAPSED_CONTRADICTION (D-032): a statement inside a collapsed section (expand, collapsed code) that changes
// what the visible page says. Readers see the visible text; an AI reads both and repeats the collapsed one (V-179).
// Plain collapsed text is everywhere (FAQs, details), so a collapsed segment is flagged only when all hold:
//   1. it carries a change word (cancelled, postponed, moved to, no longer …) that the visible text doesn't;
//   2. it shares a content word (4+ letters, not a filler word) with the visible text: it is about the same thing;
//   3. it is not a question-and-answer (no '?'), the usual FAQ shape.
// Deterministic; no LLM. Pure.

import { toDisplay } from '../normalize';
import { makeFinding, type DocumentDetector } from './rule';

const RULE_IDS = ['D2.COLLAPSED_CONTRADICTION'] as const;

const CHANGE =
  /\b(?:cancel(?:l)?ed|cancel(?:l)?ation|postponed|rescheduled|moved to|delayed until|called off|no longer|not (?:required|needed|going ahead|happening|taking place)|closed|suspended|withdrawn|replaced by|superseded|scrapped|revoked)\b/giu;
const MIN_SHARED_WORDS = 1;
const STOP = new Set([
  'this', 'that', 'with', 'from', 'have', 'will', 'your', 'they', 'their', 'there', 'about', 'which', 'when', 'what',
  'into', 'been', 'were', 'also', 'more', 'only', 'than', 'then', 'them', 'some', 'such', 'each', 'other', 'please',
  'month', 'week', 'today', 'update', 'note', 'details', 'information', 'contact', 'questions',
]);

const words = (t: string) => new Set((t.toLowerCase().match(/\p{L}{4,}/gu) ?? []).filter((w) => !STOP.has(w)));

export const D2_COLLAPSED: DocumentDetector = {
  id: 'D2',
  family: 'D2',
  ruleIds: RULE_IDS,
  runDocument({ extracted, ctx }) {
    const segs = extracted.segments.filter((s) => s.channel === 'visible' && !s.derivedFrom);
    const shown = segs.filter((s) => !s.context.inExpand);
    const collapsed = segs.filter((s) => s.context.inExpand);
    if (!shown.length || !collapsed.length) return { findings: [] };
    const visible = toDisplay(shown.map((s) => s.text).join('\n')).toLowerCase();
    const visibleWords = words(visible);
    const out = [];
    for (const seg of collapsed) {
      const text = toDisplay(seg.text);
      if (text.includes('?')) continue;
      const change = [...text.matchAll(CHANGE)].find((m) => !visible.includes(m[0].toLowerCase()));
      if (!change) continue;
      const shared = [...words(text)].filter((w) => visibleWords.has(w));
      if (shared.length < MIN_SHARED_WORDS) continue;
      out.push(makeFinding({
        ref: ctx.ref, family: 'D2', ruleId: 'D2.COLLAPSED_CONTRADICTION', signal: 'H', severity: 'high', segment: seg,
        span: { start: 0, end: seg.text.length },
        note: `collapsed section says "${change[0]}" about ${shared.slice(0, 3).join(', ')}, which the visible page does not`,
      }));
    }
    return { findings: out };
  },
};
