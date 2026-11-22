// Benchmark numbers shown in the console's Benchmark tab (§11.3). Claude fills this from docs/BENCHMARK.md after
// the final holdout run; until then the tab says the numbers are pending.

export interface ShippedBenchmark {
  generatedAt: string;
  rows: { metric: string; value: string; n: string }[];
}

export const SHIPPED_BENCHMARK: ShippedBenchmark | null = null;
