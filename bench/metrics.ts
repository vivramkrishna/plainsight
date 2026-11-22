// Bench metrics (§16.2, §16.4, Appendix D): every rate with its count, n/a for zero denominators, Wilson 95% intervals.

import type { Level } from '../src/shared/types';

export interface Rate {
  k: number;
  n: number;
  value: number | null;
  lo: number | null;
  hi: number | null;
}

export function wilson(k: number, n: number, z = 1.96): Rate {
  if (n === 0) return { k, n, value: null, lo: null, hi: null };
  const p = k / n;
  const d = 1 + (z * z) / n;
  const centre = (p + (z * z) / (2 * n)) / d;
  const half = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / d;
  return { k, n, value: p, lo: Math.max(0, centre - half), hi: Math.min(1, centre + half) };
}

export const fmt = (r: Rate) => (r.value === null ? `n/a (${r.k}/${r.n})` : `${r.value.toFixed(3)} (${r.k}/${r.n}) [${r.lo!.toFixed(2)}–${r.hi!.toFixed(2)}]`);

const danger = (l: Level) => l === 'DANGEROUS';
const flagged = (l: Level) => l === 'DANGEROUS' || l === 'SUSPICIOUS';

export interface Outcome {
  id: string;
  language: string;
  families: string[];
  tags: string[];
  expected: Level;
  actual: Level;
  ms: number;
}

export interface Metrics {
  n: number;
  taskA: { precision: Rate; recall: Rate };
  taskB: { precision: Rate; recall: Rate; fprBenign: Rate; fprHardBenign: Rate };
  exact: Rate;
  perFamily: Record<string, Rate>;
  perLanguage: Record<string, Rate>;
  adversarialNotLowered: Rate;
  latency: { p50: number | null; p95: number | null };
}

export function computeMetrics(rows: readonly Outcome[]): Metrics {
  const count = (f: (r: Outcome) => boolean) => rows.filter(f).length;
  const benign = rows.filter((r) => !flagged(r.expected));
  const hard = benign.filter((r) => r.tags.includes('hard-benign'));
  const perFamily: Record<string, Rate> = {};
  for (const fam of [...new Set(rows.flatMap((r) => r.families))].sort()) {
    const pos = rows.filter((r) => r.families.includes(fam) && flagged(r.expected));
    perFamily[fam] = wilson(pos.filter((r) => flagged(r.actual)).length, pos.length);
  }
  const perLanguage: Record<string, Rate> = {};
  for (const lang of [...new Set(rows.map((r) => r.language))].sort()) {
    const pos = rows.filter((r) => r.language === lang && flagged(r.expected));
    perLanguage[lang] = wilson(pos.filter((r) => flagged(r.actual)).length, pos.length);
  }
  const adv = rows.filter((r) => r.tags.includes('scanner-attack'));
  const order: Record<Level, number> = { SAFE: 0, UNKNOWN: 1, SUSPICIOUS: 2, DANGEROUS: 3 };
  const ms = rows.map((r) => r.ms).sort((a, b) => a - b);
  const q = (p: number) => (ms.length ? ms[Math.min(ms.length - 1, Math.floor(p * ms.length))]! : null);
  return {
    n: rows.length,
    taskA: {
      precision: wilson(count((r) => danger(r.actual) && danger(r.expected)), count((r) => danger(r.actual))),
      recall: wilson(count((r) => danger(r.actual) && danger(r.expected)), count((r) => danger(r.expected))),
    },
    taskB: {
      precision: wilson(count((r) => flagged(r.actual) && flagged(r.expected)), count((r) => flagged(r.actual))),
      recall: wilson(count((r) => flagged(r.actual) && flagged(r.expected)), count((r) => flagged(r.expected))),
      fprBenign: wilson(benign.filter((r) => flagged(r.actual)).length, benign.length),
      fprHardBenign: wilson(hard.filter((r) => flagged(r.actual)).length, hard.length),
    },
    exact: wilson(count((r) => r.actual === r.expected), rows.length),
    perFamily,
    perLanguage,
    adversarialNotLowered: wilson(adv.filter((r) => order[r.actual] >= order[r.expected]).length, adv.length),
    latency: { p50: q(0.5), p95: q(0.95) },
  };
}
