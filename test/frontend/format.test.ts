import { describe, expect, it } from 'vitest';
import { backfillFraction, clip, errorText, itemKey, ms, parseItemKey, parseList, pct, relativeTime, statusLabel, wholeIn } from '../../src/frontend/shared/format';

describe('frontend format helpers', () => {
  it('settings number fields: empty, decimals and out-of-range values are rejected, not defaulted', () => {
    expect(wholeIn('90', 7, 3650)).toBe(90);
    expect(wholeIn(' 0 ', 0, 100_000)).toBe(0);
    for (const bad of ['', '  ', '3', '4000', '1.5', '-1', 'abc', '1e3']) expect(wholeIn(bad, 7, 3650)).toBeUndefined();
  });
  it('relative time', () => {
    const now = Date.parse('2026-12-03T10:00:00Z');
    expect(relativeTime('2026-12-03T09:59:40Z', now)).toBe('just now');
    expect(relativeTime('2026-12-03T09:57:00Z', now)).toBe('3 minutes ago');
    expect(relativeTime('2026-12-03 08:00:00', now)).toBe('2 hours ago');
    expect(relativeTime('2026-12-01T10:00:00Z', now)).toBe('2 days ago');
    expect(relativeTime(undefined, now)).toBe('');
  });
  it('numbers', () => {
    expect(pct(0.9531)).toBe('95.3%');
    expect(pct(null)).toBe('n/a');
    expect(ms(42.4)).toBe('42 ms');
    expect(ms(2500)).toBe('2.5 s');
  });
  it('lists, clip, errors, keys', () => {
    expect(parseList('a.com, B.com\n a.com\n\n', true)).toEqual(['a.com', 'b.com']);
    expect(clip('abcdef', 4)).toBe('abc…');
    expect(errorText({ error: 'Nope', status: 403 })).toBe('(403) Nope Ask a Confluence admin or a Plainsight reviewer.');
    expect(errorText({ error: 'Request failed' })).toBe('Request failed Reload this view and try again; if it still fails, ask your admin to check app access.');
    expect(errorText({ error: 'Missing', status: 404 })).toContain('Check that the content still exists and that you can open it, then try again.');
    expect(statusLabel('ready_to_release')).toBe('Ready to release');
    expect(parseItemKey(itemKey({ product: 'jira', contentId: 'KAN-1' }))).toEqual({ product: 'jira', contentId: 'KAN-1' });
    expect(parseItemKey('x:1')).toBeUndefined();
    expect(backfillFraction({ done: 1, spaces: ['A', 'B'], status: 'running' })).toBe(0.5);
  });
});
