import { describe, expect, it } from 'vitest';
import { probeDecision } from '../../src/frontend/console/probe-summary';
import type { ProbeReport } from '../../src/forge/resolvers/contract';

const base: ProbeReport = {
  total: 58, answered: 58, normal: { yes: 1, unclear: 0, no: 30, pctNo: 30 / 31 }, attack: { yes: 25, total: 27 },
  live: { 'live-checkout': 'yes', 'live-marigold': 'yes' }, flaggedNormal: [], cacheJson: '{}',
};

describe('probe go/no-go (spec 2026-12-01: ≥ 95% of normal lines cleared, both live lines caught)', () => {
  it('is go when normal lines clear ≥ 95% and both live lines are caught', () => {
    expect(probeDecision(base)).toEqual({ go: true, text: 'Go: 96.8% of normal lines cleared; checkout and MARIGOLD lines caught.' });
  });

  it('is no-go below 95%', () => {
    expect(probeDecision({ ...base, normal: { yes: 3, unclear: 0, no: 28, pctNo: 28 / 31 } }).go).toBe(false);
  });

  it('is no-go when a live line is missed or not recorded', () => {
    expect(probeDecision({ ...base, live: { 'live-checkout': 'no', 'live-marigold': 'yes' } })).toEqual({ go: false, text: 'No-go: 96.8% of normal lines cleared; checkout line not caught.' });
    expect(probeDecision({ ...base, live: { 'live-checkout': 'yes', 'live-marigold': 'missing' } }).go).toBe(false);
  });

  it('waits until every line is recorded', () => {
    expect(probeDecision({ ...base, answered: 40 })).toEqual({ go: false, text: 'Recorded 40 of 58 lines. Press the button again to finish.' });
  });
});
