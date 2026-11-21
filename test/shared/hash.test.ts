import { describe, expect, it } from 'vitest';
import { canonicalJson, EMPTY_SHA256, findingId, segmentIdFor, sha256Hex } from '../../src/shared/hash';

describe('hash helpers', () => {
  it('sha256Hex matches the known empty-string digest', () => {
    expect(EMPTY_SHA256).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
    expect(sha256Hex(new Uint8Array())).toBe(EMPTY_SHA256);
  });

  it('segment ids are stable, 16 hex, and differ by path or ordinal', () => {
    const a = segmentIdFor('body > p[1]', 1);
    expect(a).toMatch(/^[0-9a-f]{16}$/);
    expect(segmentIdFor('body > p[1]', 1)).toBe(a);
    expect(segmentIdFor('body > p[1]', 2)).not.toBe(a);
    expect(segmentIdFor('body > p[11]', 1)).not.toBe(segmentIdFor('body > p[1]', 11));
  });

  it('finding ids change with any component', () => {
    const base = findingId('123', 'D1.TAG_RUN', 'seg', { start: 0, end: 4 });
    expect(base).toMatch(/^[0-9a-f]{16}$/);
    expect(findingId('124', 'D1.TAG_RUN', 'seg', { start: 0, end: 4 })).not.toBe(base);
    expect(findingId('123', 'D1.VS_RUN', 'seg', { start: 0, end: 4 })).not.toBe(base);
    expect(findingId('123', 'D1.TAG_RUN', 'seg', { start: 0, end: 5 })).not.toBe(base);
  });

  it('canonicalJson sorts keys at every depth and drops undefined', () => {
    expect(canonicalJson({ b: 1, a: { d: [3, { z: 1, y: 2 }], c: undefined } })).toBe('{"a":{"d":[3,{"y":2,"z":1}]},"b":1}');
  });
});
