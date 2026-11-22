// Benchmark numbers shown in the console's Benchmark tab (§11.3), copied from the frozen-holdout run
// bench/results/2026-11-22-holdout-rules.json (test/shared/benchmark-shipped.test.ts keeps them in step).

export interface ShippedBenchmark {
  generatedAt: string;
  rows: { metric: string; value: string; n: string }[];
}

export const SHIPPED_BENCHMARK: ShippedBenchmark | null = {
  generatedAt: '2026-11-22',
  rows: [
    { metric: 'Dangerous pages caught (unseen holdout, rules only)', value: '100% (95% CI 94–100%)', n: '63 of 63' },
    { metric: 'Quarantines that were truly dangerous', value: '100% (95% CI 94–100%)', n: '63 of 63' },
    { metric: 'False alarms on ordinary pages', value: '0% (95% CI 0–4.8%)', n: '0 of 77' },
    { metric: 'False alarms on hard look-alike pages', value: '0% (95% CI 0–19.4%)', n: '0 of 16' },
    { metric: 'Naive keyword baseline, dangerous pages caught', value: '0%', n: '0 of 63' },
    { metric: 'How far to trust this', value: 'Same author wrote the rules and the cases; most attacks are template-generated; some holdout cases predate the freeze. See docs/BENCHMARK.md.', n: '149 cases' },
  ],
};
