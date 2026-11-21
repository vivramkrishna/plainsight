// Confusables → Latin for the skeleton view (Appendix C).
// OWNER: Codex (task A3). Claude created this seed so normalize.ts compiles; extend it, keep the export shape.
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
  // Greek
  ['α', 'a'], ['β', 'b'], ['ο', 'o'], ['ε', 'e'], ['ι', 'i'], ['κ', 'k'], ['ν', 'v'], ['ρ', 'p'], ['τ', 't'],
  ['υ', 'u'], ['χ', 'x'], ['ζ', 'z'], ['η', 'h'], ['μ', 'm'],
  // Armenian
  ['օ', 'o'], ['ս', 'u'], ['ո', 'n'], ['հ', 'h'], ['ց', 'g'],
  // Other
  ['ℓ', 'l'], ['ı', 'i'], ['ɡ', 'g'], ['ʏ', 'y'], ['ꓲ', 'i'],
];

export const CONFUSABLES: ReadonlyMap<string, string> = new Map(PAIRS);
