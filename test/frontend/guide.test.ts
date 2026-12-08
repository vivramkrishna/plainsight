import { describe, expect, it } from 'vitest';
import { guideSteps } from '../../src/frontend/console/guide';
import type { OverviewView } from '../../src/forge/resolvers/contract';

type In = Pick<OverviewView, 'checklist' | 'guide' | 'seed'>;
const fresh: In = { checklist: { demoLoaded: false, modeChosen: false, anyScans: false }, guide: {} };
const loaded: In = {
  checklist: { demoLoaded: true, modeChosen: false, anyScans: true },
  guide: { demoSpaceKey: 'PSDEMO', keyPage: { title: 'Vendor onboarding checklist', url: 'https://x.example.invalid/wiki/p/501' } },
  seed: { status: 'done', created: 16, total: 16 },
};
const states = (o: In) => guideSteps(o).map((s) => s.state);

describe('3-minute judge guide', () => {
  it('fresh site: only step 1 is ready', () => {
    expect(states(fresh)).toEqual(['ready', 'waiting', 'waiting', 'waiting']);
    expect(guideSteps(fresh).map((s) => s.title)).toEqual(['Load the demo space', 'See what AI reads', 'Ask Plainsight Guard', 'Check the numbers']);
  });

  it('seeding: step 1 waits with progress', () => {
    const steps = guideSteps({ ...fresh, seed: { status: 'running', created: 3, total: 16 } });
    expect(steps[0]!.state).toBe('waiting');
    expect(steps[0]!.detail).toContain('3 of 16');
  });

  it('seeding failed: step 1 is ready again and says why', () => {
    const steps = guideSteps({ ...fresh, seed: { status: 'failed', created: 2, total: 16, error: 'Space key taken' } });
    expect(steps[0]!.state).toBe('ready');
    expect(steps[0]!.detail).toContain('Space key taken');
  });

  it('demo loaded: steps 2–4 ready and step 2 links the page', () => {
    const steps = guideSteps(loaded);
    expect(steps.map((s) => s.state)).toEqual(['done', 'ready', 'ready', 'ready']);
    expect(steps[1]!.link).toEqual({ text: 'Open Vendor onboarding checklist', href: 'https://x.example.invalid/wiki/p/501' });
    expect(steps[2]!.detail).toBe('In Rovo chat, choose the Plainsight Guard agent and ask:');
  });

  it('no key page link when the page is gone', () => {
    const steps = guideSteps({ ...loaded, guide: { demoSpaceKey: 'PSDEMO' } });
    expect(steps[1]!.state).toBe('ready');
    expect(steps[1]!.link).toBeUndefined();
  });

  it('live check ran: step 4 done with its own numbers', () => {
    const steps = guideSteps({ ...loaded, guide: { ...loaded.guide, liveCheck: { ranAt: '2026-12-08T10:00:00.000Z', passed: 17, total: 17 } } });
    expect(steps[3]!.state).toBe('done');
    expect(steps[3]!.detail).toBe('Last run: 17 of 17 as expected.');
  });

  it('a stored live check does not mark step 4 done while the demo is not loaded (final review #1)', () => {
    const live = { ranAt: '2026-12-08T10:00:00.000Z', passed: 17, total: 17 };
    for (const o of [
      { ...fresh, guide: { liveCheck: live } },
      { ...fresh, guide: { liveCheck: live }, seed: { status: 'running' as const, created: 4, total: 16 } },
    ]) {
      const steps = guideSteps(o);
      expect(steps[3]!.state).toBe('waiting');
      expect(steps[3]!.detail).not.toContain('Last run');
    }
  });
});
