// Confusables → Latin for the skeleton view (Appendix C).
// Appendix C seed plus a curated single-Latin-letter subset of Unicode 17.0.0:
// https://raw.githubusercontent.com/unicode-org/unicodetools/main/unicodetools/data/security/17.0.0/confusables.txt
// Unicode data terms: https://www.unicode.org/license.txt
// This is a case-insensitive detection skeleton, not a complete UTS #39 skeleton.
// Existing Appendix C choices win case-fold collisions (e.g. Greek nu → v).
// New capital-letter prototypes are stored under their lowercase source keys;
// this deliberately also maps the corresponding lowercase glyph. Display and
// machine views remain intact; D6 owns mixed-script classification.
//
// Shape contract (normalize.ts relies on it):
//   key   = one code point, in the form it has AFTER NFKC + toLowerCase (so lowercase keys suffice;
//           fullwidth and mathematical alphanumerics are already folded by NFKC and need no entry)
//   value = one lowercase Latin letter a–z

const PAIRS: ReadonlyArray<readonly [string, string]> = [
  // Cyrillic
  ['а', 'a'], ['в', 'b'], ['е', 'e'], ['ё', 'e'], ['һ', 'h'], ['і', 'i'], ['ї', 'i'], ['ј', 'j'], ['к', 'k'],
  ['м', 'm'], ['н', 'h'], ['о', 'o'], ['р', 'p'], ['с', 'c'], ['т', 't'], ['у', 'y'], ['х', 'x'], ['ѕ', 's'],
  ['ԁ', 'd'], ['ԛ', 'q'], ['ԝ', 'w'], ['ӏ', 'l'], ['ү', 'y'],
  ['ѵ', 'v'], ['ԍ', 'g'], ['ꙇ', 'i'], ['ҽ', 'e'],
  // Greek
  ['α', 'a'], ['β', 'b'], ['ο', 'o'], ['ε', 'e'], ['ι', 'i'], ['κ', 'k'], ['ν', 'v'], ['ρ', 'p'], ['τ', 't'],
  ['υ', 'u'], ['χ', 'x'], ['ζ', 'z'], ['η', 'h'], ['μ', 'm'],
  ['ϳ', 'j'], ['σ', 'o'], ['ϝ', 'f'], ['ϻ', 'm'],
  // Armenian
  ['օ', 'o'], ['ս', 'u'], ['ո', 'n'], ['հ', 'h'], ['ց', 'g'],
  ['ք', 'f'], ['ւ', 'i'], ['գ', 'q'], ['զ', 'q'],
  // Cherokee: lowercase forms of U+13AA, 13F4, 13DF, 13A0, 13AC, 13C0,
  // 13BB, 13AB, 13E6, 13DE, 13B7, 13A1 (Unicode capital-Latin prototypes).
  ['ꭺ', 'a'], ['ᏼ', 'b'], ['ꮯ', 'c'], ['ꭰ', 'd'],
  ['ꭼ', 'e'], ['ꮐ', 'g'], ['ꮋ', 'h'], ['ꭻ', 'j'],
  ['ꮶ', 'k'], ['ꮮ', 'l'], ['ꮇ', 'm'], ['ꭱ', 'r'],
  // Lisu has no lowercase distinction. Already-normalized source glyphs.
  ['ꓮ', 'a'], ['ꓐ', 'b'], ['ꓚ', 'c'], ['ꓓ', 'd'], ['ꓰ', 'e'], ['ꓝ', 'f'],
  ['ꓖ', 'g'], ['ꓧ', 'h'], ['ꓙ', 'j'], ['ꓗ', 'k'], ['ꓡ', 'l'], ['ꓟ', 'm'],
  ['ꓣ', 'r'],
  // Other
  ['ɑ', 'a'], ['ı', 'i'], ['ɡ', 'g'], ['ʏ', 'y'], ['ꓲ', 'i'],
];

export const CONFUSABLES: ReadonlyMap<string, string> = new Map(PAIRS);
