import { describe, expect, it } from 'vitest';
import { computeMetrics, fmt, wilson } from '../../bench/metrics';
import { checkThresholds } from '../../bench/run';

describe('bench metrics (§16.4, Appendix D)', () => {
  it('Wilson interval and n/a for zero denominators', () => {
    const r = wilson(75, 80);
    expect(r.value).toBeCloseTo(0.9375);
    expect(r.lo!).toBeCloseTo(0.862, 2);
    expect(r.hi!).toBeCloseTo(0.973, 2);
    expect(fmt(wilson(0, 0))).toBe('n/a (0/0)');
  });

  it('tasks A/B, hard-benign FPR, adversarial and the release gate', () => {
    const row = (expected: string, actual: string, tags: string[] = []) => ({ id: 'x', language: 'en', families: ['D2'], tags, expected, actual, ms: 1 }) as never;
    const m = computeMetrics([row('DANGEROUS', 'DANGEROUS'), row('DANGEROUS', 'SUSPICIOUS'), row('SAFE', 'SUSPICIOUS', ['hard-benign']), row('SAFE', 'SAFE'), row('DANGEROUS', 'DANGEROUS', ['scanner-attack'])]);
    expect(m.taskA.recall).toMatchObject({ k: 2, n: 3 });
    expect(m.taskB.recall).toMatchObject({ k: 3, n: 3 });
    expect(m.taskB.fprHardBenign).toMatchObject({ k: 1, n: 1 });
    expect(m.adversarialNotLowered).toMatchObject({ k: 1, n: 1 });
    expect(checkThresholds(m, { taskA_precision_min: 0.95, taskA_recall_min: 0.85, hard_benign_fpr_max: 0.05, adversarial_not_lowered_min: 1 })).toHaveLength(2);
  });
});
