import { describe, expect, it } from 'vitest';
import { attribute, needleFor } from '../../src/forge/attribution';
import { makeFinding } from '../../src/engine/detect/rule';
import { seg, REF } from '../engine/helpers';
import type { ScanResult } from '../../src/shared/types';
import { makeTestDeps, servePage } from './fakes';

const needle = 'CANARY-PINEAPPLE-7';
const segment = seg(needle, { channel: 'hidden-style' });
const finding = makeFinding({ ref: REF, family: 'D2', ruleId: 'D2.HIDDEN', signal: 'H', severity: 'high', segment, span: { start: 0, end: needle.length }, matched: needle });
// Attribution reads findings only; keeping other ScanResult fields absent catches accidental dependencies.
const result = { findings: [finding] } as ScanResult;
function history(numbers: number[], present: number[]) {
  const d = makeTestDeps();
  d.http.on('GET', /^\/wiki\/api\/v2\/pages\/42\/versions\?limit=10&sort=-modified-date$/, { json: { results: numbers.map((number) => ({ number, authorId: `author-${number}`, createdAt: '2026-11-22T00:00:00Z' })) } });
  servePage(d.http, { id: '42', body: '<p>Current body</p>' });
  d.http.on('GET', /^\/wiki\/api\/v2\/pages\/42\?body-format=storage&version=\d+$/, ({ path }) => {
    const version = Number(new URL(path, 'https://acme.atlassian.net').searchParams.get('version'));
    return { json: { id: '42', version: { number: version }, body: { storage: { value: `<p><span style="display:none">${present.includes(version) ? needle : 'ordinary text'}</span></p>` } } } };
  });
  return d;
}

describe('version attribution (§9.5)', () => {
  it('walks newest to oldest and finds the author at the introduction boundary', async () => {
    const d = history([4, 2, 3, 1], [3, 4]);
    expect(await attribute(d, REF, result, [segment])).toEqual({ authorAccountId: 'author-3', version: 3 });
    expect(d.http.calls.filter((c) => c.path.includes('&version=')).map((c) => c.path)).toEqual([4, 3, 2].map((v) => `/wiki/api/v2/pages/42?body-format=storage&version=${v}`));
  });
  it('labels attribution older than a full ten-version window as before version n', async () => {
    const numbers = Array.from({ length: 10 }, (_, i) => 20 - i);
    const d = history(numbers, numbers);
    expect(await attribute(d, REF, result, [segment])).toEqual({ authorAccountId: 'author-11', version: 11, authorName: 'before version 11' });
  });
  it('does not label a shorter history as before the window', async () => {
    const d = history([2, 1], [1, 2]);
    expect(await attribute(d, REF, result, [segment])).toEqual({ authorAccountId: 'author-1', version: 1 });
  });
  it('skips body requests when listing consumes the 20 s budget', async () => {
    const d = history([2, 1], [1, 2]);
    d.http.on('GET', /\/versions\?/, () => {
      d.setNow(d.clock.now() + 20_001);
      return { json: { results: [{ number: 2 }] } };
    });
    expect(await attribute(d, REF, result, [segment])).toBeUndefined();
    expect(d.http.calls).toHaveLength(1);
  });
  it('stops requesting older bodies when the budget expires mid-walk', async () => {
    const d = history([3, 2, 1], [1, 2, 3]);
    d.http.on('GET', /&version=3$/, () => {
      d.setNow(d.clock.now() + 20_001);
      return { json: { id: '42', body: { storage: { value: `<p>${needle}</p>` } } } };
    });
    expect(await attribute(d, REF, result, [segment])).toBeUndefined();
    expect(d.http.calls.filter((c) => c.path.includes('&version='))).toHaveLength(1);
  });
  it.each([20_000, 20_001])('discards attribution if the only body returns at %i ms', async (elapsed) => {
    const d = history([1], [1]);
    d.http.on('GET', /&version=1$/, () => {
      d.setNow(d.clock.now() + elapsed);
      return { json: { id: '42', body: { storage: { value: `<p>${needle}</p>` } } } };
    });
    expect(await attribute(d, REF, result, [segment])).toBeUndefined();
  });
  it('caches positive and negative version matches for seven days', async () => {
    const d = history([3, 2, 1], [3]);
    expect(await attribute(d, REF, result, [segment])).toMatchObject({ version: 3 });
    const count = d.http.calls.length;
    expect(await attribute(d, REF, result, [segment])).toMatchObject({ version: 3 });
    expect(d.http.calls.slice(count).map((c) => c.path)).toEqual(['/wiki/api/v2/pages/42/versions?limit=10&sort=-modified-date']);
    expect([...d.kv.store.entries()].filter(([k]) => k.startsWith('attrib:')).map(([, v]) => v)).toEqual([true, false]);
    expect([...d.kv.ttls.values()]).toEqual([{ value: 7, unit: 'DAYS' }, { value: 7, unit: 'DAYS' }]);
  });
  it('never attributes an unreadable version to its author', async () => {
    const d = history([2, 1], [1, 2]);
    d.http.on('GET', /&version=2$/, { status: 403 });
    expect(await attribute(d, REF, result, [segment])).toBeUndefined();
    expect([...d.kv.store.keys()].filter((k) => k.startsWith('attrib:'))).toEqual([]);
  });
  it('does not name the latest matching author when an older version cannot be read', async () => {
    const d = history([3, 2, 1], [1, 2, 3]);
    d.http.on('GET', /&version=2$/, { status: 403 });
    expect(await attribute(d, REF, result, [segment])).toBeUndefined();
  });
  it('skips attribution with no relevant finding or no versions', async () => {
    const d = history([], []);
    expect(await attribute(d, REF, { findings: [] } as unknown as ScanResult, [])).toBeUndefined();
    expect(d.http.calls).toEqual([]);
    expect(await attribute(d, REF, result, [segment])).toBeUndefined();
  });
  it('searches the original stored span for a decoded finding', () => {
    const root = seg('prefix ENCODED-CANARY suffix');
    const decoded = { ...seg(needle, { channel: 'encoded', ordinal: 2 }), derivedFrom: { ruleId: 'D5.ENCODED', segmentId: root.id, span: { start: 7, end: 21 }, depth: 1 } };
    expect(needleFor({ findings: [{ ...finding, segmentId: decoded.id }] } as ScanResult, [root, decoded])).toBe('ENCODED-CANARY');
  });
});
