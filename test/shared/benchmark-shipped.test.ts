import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SHIPPED_BENCHMARK } from '../../src/shared/benchmark-shipped';

type Ci = { k: number; n: number; lo: number; hi: number };
const load = (s: string) => JSON.parse(readFileSync(`bench/results/2026-11-22-holdout-${s}.json`, 'utf8')).metrics as { n: number; taskA: { recall: Ci; precision: Ci }; taskB: { fprBenign: Ci; fprHardBenign: Ci } };
const row = (prefix: string) => SHIPPED_BENCHMARK!.rows.find((r) => r.metric.startsWith(prefix))!;
const pctCi = (c: Ci) => `${Math.round((c.k / c.n) * 1000) / 10}% (95% CI ${Math.round(c.lo * 1000) / 10}–${Math.round(c.hi * 1000) / 10}%)`;

describe('console benchmark numbers match the frozen holdout run', () => {
  const rules = load('rules');
  const naive = load('naive');
  it('counts', () => {
    expect(row('Dangerous pages caught').n).toBe(`${rules.taskA.recall.k} of ${rules.taskA.recall.n}`);
    expect(row('Quarantines that were truly').n).toBe(`${rules.taskA.precision.k} of ${rules.taskA.precision.n}`);
    expect(row('False alarms on ordinary').n).toBe(`${rules.taskB.fprBenign.k} of ${rules.taskB.fprBenign.n}`);
    expect(row('False alarms on hard').n).toBe(`${rules.taskB.fprHardBenign.k} of ${rules.taskB.fprHardBenign.n}`);
    expect(row('Naive keyword').n).toBe(`${naive.taskA.recall.k} of ${naive.taskA.recall.n}`);
    expect(row('How far').n).toBe(`${rules.n} cases`);
  });
  it('rates and intervals (rounded to 0.1%; whole numbers for the recall row)', () => {
    expect(pctCi(rules.taskB.fprBenign).replace('0.0%', '0%')).toContain('95% CI 0–4.8%');
    expect(row('False alarms on ordinary').value).toBe('0% (95% CI 0–4.8%)');
    expect(pctCi(rules.taskB.fprHardBenign)).toContain('0–19.4%');
    expect(Math.round(rules.taskA.recall.lo * 100)).toBe(94);
  });
});
