import { describe, expect, it } from 'vitest';
import {
  appliesTo,
  capCodePoints,
  escapeCodePoints,
  makeFinding,
  MATCHED_MAX,
  newDerivedSegment,
  RAW_MAX,
  validatePack,
  type PhrasePack,
} from '../../src/engine/detect/rule';
import { newSegment, assembleExtracted } from '../../src/engine/extract/types';
import type { ContentRef } from '../../src/shared/types';

const ref: ContentRef = { product: 'confluence', kind: 'page', id: '42' };

describe('makeFinding', () => {
  const seg = newSegment({ text: 'x'.repeat(1000), channel: 'hidden-style', path: 'body > p[1]', ordinal: 1 });

  it('caps matched and raw to the storage limits (I-12)', () => {
    const f = makeFinding({
      ref,
      family: 'D2',
      ruleId: 'D2.LOW_CONTRAST',
      signal: 'H',
      severity: 'high',
      segment: seg,
      span: { start: 0, end: 1000 },
      raw: 'y'.repeat(500),
    });
    expect(Array.from(f.matched).length).toBeLessThanOrEqual(MATCHED_MAX);
    expect(Array.from(f.raw!).length).toBeLessThanOrEqual(RAW_MAX);
    expect(f.matched.endsWith('…')).toBe(true);
    expect(f.channel).toBe('hidden-style');
    expect(f.source).toBe('rule');
    expect(f.id).toMatch(/^[0-9a-f]{16}$/);
  });

  it('never splits a surrogate pair when capping', () => {
    const s = '😀'.repeat(400);
    const capped = capCodePoints(s, 280);
    expect(Array.from(capped).length).toBe(280);
    expect(capped.isWellFormed()).toBe(true);
  });
});

describe('escapeCodePoints', () => {
  it('escapes non-printable code points and keeps ASCII', () => {
    expect(escapeCodePoints('a\u{E0049}​\\')).toBe('a\\u{E0049}\\u{200B}\\u{5C}');
  });
  it('truncates to the limit with an ellipsis', () => {
    const out = escapeCodePoints('\u{E0041}'.repeat(100));
    expect(Array.from(out).length).toBeLessThanOrEqual(RAW_MAX);
    expect(out.endsWith('…')).toBe(true);
  });
});

describe('newDerivedSegment', () => {
  it('links to the parent, increments depth and keeps context', () => {
    const parent = newSegment({ text: 'aGVsbG8=', channel: 'visible', path: 'body > p[2]', ordinal: 2, context: { inTable: true } });
    const d1 = newDerivedSegment({ parent, ruleId: 'D5.BASE64', channel: 'encoded', text: 'hello', rawText: 'aGVsbG8=', span: { start: 0, end: 8 } });
    const d2 = newDerivedSegment({ parent: d1, ruleId: 'D5.HEX', channel: 'encoded', text: 'x', rawText: '78', span: { start: 0, end: 2 } });
    expect(d1.derivedFrom).toEqual({ segmentId: parent.id, ruleId: 'D5.BASE64', depth: 1, span: { start: 0, end: 8 } });
    expect(d2.derivedFrom?.depth).toBe(2);
    expect(d1.context.inTable).toBe(true);
    expect(d1.id).not.toBe(parent.id);
  });
});

describe('appliesTo', () => {
  const seg = newSegment({ text: 't', channel: 'metadata', path: 'p', ordinal: 0 });
  it('honours wildcard and explicit channel lists', () => {
    expect(appliesTo({ channels: ['*'] }, seg)).toBe(true);
    expect(appliesTo({ channels: ['metadata', 'visible'] }, seg)).toBe(true);
    expect(appliesTo({ channels: ['visible'] }, seg)).toBe(false);
  });
});

describe('validatePack', () => {
  it('accepts a well-formed pack', () => {
    const pack: PhrasePack = {
      lang: 'hi-Latn',
      phrases: [{ id: 'hi-latn.override.ignore-previous', lang: 'hi-Latn', re: /pichhle (instructions?) ignore/u, weight: 3, kind: 'override' }],
      suppressors: [{ id: 'hi-latn.suppressor.photo-ignore', lang: 'hi-Latn', re: /ignore kar do photo/u }],
    };
    expect(validatePack(pack)).toEqual([]);
  });

  it('reports bad ids, flags, kinds, duplicates and empty matches', () => {
    const pack: PhrasePack = {
      lang: 'en',
      phrases: [
        { id: 'en.override.a', lang: 'en', re: /ignore/gi, weight: 3, kind: 'override' },
        { id: 'en.secrecy.a', lang: 'en', re: /x?/u, weight: 2, kind: 'override' },
        { id: 'Bad Id', lang: 'en', re: /y/u, weight: 2, kind: 'secrecy' },
        { id: 'en.override.a', lang: 'en', re: /z/u, weight: 3, kind: 'override' },
      ],
      suppressors: [],
    };
    const problems = validatePack(pack).join('\n');
    expect(problems).toMatch(/needs the u flag/);
    expect(problems).toMatch(/must not use g or y/);
    expect(problems).toMatch(/id kind differs/);
    expect(problems).toMatch(/matches the empty string/);
    expect(problems).toMatch(/Bad Id: id must be/);
    expect(problems).toMatch(/duplicate id/);
  });
});

describe('assembleExtracted', () => {
  it('puts visible display text in visibleText and hidden channels plus invisible residue in hiddenText', () => {
    const segs = [
      newSegment({ text: 'Hello​ world', channel: 'visible', path: 'p[1]', ordinal: 1 }),
      newSegment({ text: 'secret &#105;nstruction', channel: 'hidden-style', path: 'p[2]', ordinal: 2 }),
    ];
    const ex = assembleExtracted(ref, segs);
    expect(ex.visibleText).toBe('Hello world');
    expect(ex.hiddenText).toBe('​\nsecret instruction');
    expect(ex.truncated).toBe(false);
  });

  it('changes hiddenText but not visibleText when only zero-width text is added (stealth edit)', () => {
    const v1 = assembleExtracted(ref, [newSegment({ text: 'Welcome aboard', channel: 'visible', path: 'p[1]', ordinal: 1 })]);
    const v2 = assembleExtracted(ref, [newSegment({ text: 'Welcome​‌​ aboard', channel: 'visible', path: 'p[1]', ordinal: 1 })]);
    expect(v2.visibleText).toBe(v1.visibleText);
    expect(v2.hiddenText).not.toBe(v1.hiddenText);
  });
});
