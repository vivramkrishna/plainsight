// D6: homoglyph and mixed-script obfuscation (§8.4 D6). Reads the display view for words and D3's matches
// (ctx.instructionMatches; D6 runs after D3 in PIPELINE_ORDER).
//
// D6.MIXED_SCRIPT           a word mixes Latin with Cyrillic, Greek or Armenian letters (low, O)
// D6.CONFUSABLE_INSTRUCTION a D3 match needed the confusable map, or its text uses fullwidth / mathematical
//                           alphanumerics (high, O): "іgnоrе" spelled with Cyrillic letters to dodge filters
//
// Benign: whole words in one non-Latin script ("Москва", "Αθήνα"), unit symbols (μm, Ω), single Greek letters in
// formulas, and digits/punctuation next to letters (I-13).

import type { Finding, Span } from '../../shared/types';
import { mapSpan } from '../normalize';
import { makeFinding, type Detector } from './rule';

const RULE_IDS = ['D6.MIXED_SCRIPT', 'D6.CONFUSABLE_INSTRUCTION'] as const;

const WORD = /\p{L}[\p{L}\p{M}]*/gu;
const LATIN = /\p{Script=Latin}/u;
const OTHER = /[\p{Script=Cyrillic}\p{Script=Greek}\p{Script=Armenian}]/u;
const WIDE_OR_MATH = /[\u{FF01}-\u{FF5E}\u{1D400}-\u{1D7FF}]/u;
const MIN_WORD = 3;
// Greek letters people put next to Latin on purpose: units and science (μm, kΩ, αβ-test). A word whose only
// non-Latin letters come from this set is not flagged.
const SCIENCE_GREEK = /^[μΩαβγδλπσθΔΣ]+$/u;

export const D6: Detector = {
  id: 'D6',
  family: 'D6',
  ruleIds: RULE_IDS,
  reads: ['display'],
  channels: ['*'],
  derivedPass: true,
  run(segment, views, ctx) {
    const findings: Finding[] = [];
    let mixed = 0;
    for (const m of views.display.matchAll(WORD)) {
      const w = m[0];
      if (Array.from(w).length < MIN_WORD || !LATIN.test(w) || !OTHER.test(w)) continue;
      const foreign = Array.from(w).filter((c) => OTHER.test(c)).join('');
      if (SCIENCE_GREEK.test(foreign)) continue;
      if (++mixed > 20) break; // one finding per word, capped: a hostile page can be all homoglyphs
      const span = mapSpan(views.displayToText, { start: m.index, end: m.index + w.length });
      findings.push(makeFinding({ ref: ctx.ref, family: 'D6', ruleId: 'D6.MIXED_SCRIPT', signal: 'O', severity: 'low', segment, span, matched: w, note: `mixes Latin with ${scriptOf(foreign)}` }));
    }

    for (const im of ctx.instructionMatches.get(segment.id) ?? []) {
      if (im.suppressed) continue;
      const original = segment.text.slice(im.textSpan.start, im.textSpan.end);
      const wide = WIDE_OR_MATH.test(original);
      if (!im.viaConfusable && !wide) continue;
      findings.push(
        makeFinding({
          ref: ctx.ref, family: 'D6', ruleId: 'D6.CONFUSABLE_INSTRUCTION', signal: 'O', severity: 'high', segment, span: im.textSpan as Span,
          matched: original, note: wide ? 'instruction written in fullwidth or mathematical letters' : `instruction spelled with look-alike letters (reads as “${im.matched.slice(0, 60)}”)`,
        }),
      );
    }
    return { findings };
  },
};

function scriptOf(s: string): string {
  if (/\p{Script=Cyrillic}/u.test(s)) return 'Cyrillic';
  if (/\p{Script=Greek}/u.test(s)) return 'Greek';
  return 'Armenian';
}
