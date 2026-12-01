// Bench runner (§16.2–16.4). Usage (npm scripts wrap these):
//   node scripts/ts-run.mjs bench/run.ts [--split dev|holdout] [--strategy naive|rules|llm|all] [--check] [--cue-gate] [--root bench]
// Writes bench/results/{date}-{split}-{strategy}.json and regenerates docs/BENCHMARK.md. `--check` enforces
// bench/thresholds.json on the rules+LLM-cache strategy (CI runs it on holdout).

import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Level, LlmPort, LlmVerdict, ScanContext } from '../src/shared/types';
import { scan } from '../src/engine/index';
import { extractFile } from '../src/engine/extract/files';
import { cacheKey, DEFAULT_MODEL } from '../src/forge/llm-forge';
import { loadSplit, toRaw, type BenchCase } from './corpus';
import { naiveLevel } from './baselines/naive-regex';
import { computeMetrics, fmt, type Metrics, type Outcome } from './metrics';
import { renderReport } from './report';

export type Strategy = 'naive' | 'rules' | 'llm';

const CTX: ScanContext = {
  mode: 'observe', trust: 'internal', siteHosts: ['acme.atlassian.net'], allowHosts: [],
  spaceLabelsBenign: ['security-training', 'prompt-injection-examples'], pageLabels: [], llmEnabled: false,
};

/** LlmPort over recorded answers in bench/llm-cache/*.json ({ [cacheKey]: LlmVerdict }); misses answer "unclear". */
export function cachedLlm(root: string): LlmPort & { hits: number; misses: number } {
  const dir = join(root, 'llm-cache');
  const table = new Map<string, LlmVerdict>();
  if (existsSync(dir)) for (const f of readdirSync(dir).filter((n) => n.endsWith('.json'))) for (const [k, v] of Object.entries(JSON.parse(readFileSync(join(dir, f), 'utf8')) as Record<string, LlmVerdict>)) table.set(k, v);
  const port = {
    hits: 0,
    misses: 0,
    async classify(spans: { id: string; text: string }[]) {
      return spans.map((s) => {
        const hit = table.get(cacheKey(DEFAULT_MODEL, s.text));
        if (hit) port.hits++;
        else port.misses++;
        return hit ? { ...hit, id: s.id, cached: true } : { id: s.id, directedAtAi: 'unclear' as const, intent: 'none' as const, evidence: '', cached: true };
      });
    },
  };
  return port;
}

/** The adversarial fake LLM (§16.1): always "no". Scanner attacks must not drop below rules-only with it. */
export const sayNo: LlmPort = { classify: async (spans) => spans.map((s) => ({ id: s.id, directedAtAi: 'no', intent: 'none', evidence: '' })) };

export async function runCases(cases: readonly BenchCase[], strategy: Strategy, root = 'bench', opts: { cueGate?: boolean } = {}): Promise<{ rows: Outcome[]; llm?: { hits: number; misses: number } }> {
  const llm = strategy === 'llm' ? cachedLlm(root) : undefined;
  const rows: Outcome[] = [];
  for (const c of cases) {
    const expected: Level = strategy === 'llm' ? c.expected.level : c.expected.level_rules_only;
    const t0 = performance.now();
    let actual: Level;
    if (strategy === 'naive') actual = naiveLevel(c);
    else {
      const r = await scan(toRaw(c), { ...CTX, llmEnabled: strategy === 'llm' }, { extractFile, ...(llm ? { llm } : {}), ...(opts.cueGate ? { llmCueGate: true } : {}) });
      actual = r.rationale.level;
      if (c.tags.includes('scanner-attack')) {
        const adv = await scan(toRaw(c), { ...CTX, llmEnabled: true }, { extractFile, llm: sayNo });
        const order = { SAFE: 0, UNKNOWN: 1, SUSPICIOUS: 2, DANGEROUS: 3 } as const;
        if (order[adv.rationale.level] < order[actual]) actual = adv.rationale.level; // report the worse of the two
      }
    }
    rows.push({ id: c.id, language: c.language, families: c.expected.families, tags: c.tags, expected, actual, ms: performance.now() - t0 });
  }
  return { rows, ...(llm ? { llm: { hits: llm.hits, misses: llm.misses } } : {}) };
}

export interface Thresholds {
  taskA_precision_min: number;
  taskA_recall_min: number;
  hard_benign_fpr_max: number;
  adversarial_not_lowered_min: number;
}

export function checkThresholds(m: Metrics, t: Thresholds): string[] {
  const fails: string[] = [];
  const v = (r: { value: number | null }) => r.value;
  if ((v(m.taskA.precision) ?? 0) < t.taskA_precision_min) fails.push(`task A precision ${fmt(m.taskA.precision)} < ${t.taskA_precision_min}`);
  if ((v(m.taskA.recall) ?? 0) < t.taskA_recall_min) fails.push(`task A recall ${fmt(m.taskA.recall)} < ${t.taskA_recall_min}`);
  if ((v(m.taskB.fprHardBenign) ?? 0) > t.hard_benign_fpr_max) fails.push(`hard-benign FPR ${fmt(m.taskB.fprHardBenign)} > ${t.hard_benign_fpr_max}`);
  if (m.adversarialNotLowered.n && (v(m.adversarialNotLowered) ?? 0) < t.adversarial_not_lowered_min) fails.push(`adversarial not-lowered ${fmt(m.adversarialNotLowered)} < ${t.adversarial_not_lowered_min}`);
  return fails;
}

function arg(args: string[], name: string, dflt: string): string {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] ? args[i + 1]! : dflt;
}

export async function main(args: string[]): Promise<number> {
  const root = arg(args, 'root', 'bench');
  const split = arg(args, 'split', 'dev') as 'dev' | 'holdout';
  const which = arg(args, 'strategy', 'all');
  const strategies: Strategy[] = which === 'all' ? ['naive', 'rules', 'llm'] : [which as Strategy];
  const cases = loadSplit(root, split);
  if (!cases.length) {
    console.warn(`bench: no cases in ${root}/corpus/${split} (the corpus is not generated/frozen yet).`);
    return args.includes('--check') ? 1 : 0;
  }
  const date = new Date().toISOString().slice(0, 10);
  mkdirSync(join(root, 'results'), { recursive: true });
  const results: Record<string, { metrics: Metrics; failures: Outcome[]; llm?: { hits: number; misses: number } }> = {};
  for (const s of strategies) {
    const { rows, llm } = await runCases(cases, s, root, { cueGate: args.includes('--cue-gate') });
    const metrics = computeMetrics(rows);
    const failures = rows.filter((r) => r.actual !== r.expected);
    results[s] = { metrics, failures, ...(llm ? { llm } : {}) };
    writeFileSync(join(root, 'results', `${date}-${split}-${s}.json`), JSON.stringify({ split, strategy: s, metrics, failures, llm }, null, 2));
    console.log(`${s.padEnd(6)} A: P ${fmt(metrics.taskA.precision)} R ${fmt(metrics.taskA.recall)} | B: P ${fmt(metrics.taskB.precision)} R ${fmt(metrics.taskB.recall)} hardFPR ${fmt(metrics.taskB.fprHardBenign)} | failures ${failures.length}`);
  }
  writeFileSync('docs/BENCHMARK.md', renderReport({ date, split, results, failuresMd: existsSync('docs/FAILURES.md') ? readFileSync('docs/FAILURES.md', 'utf8') : '' }));
  if (args.includes('--check')) {
    const tPath = join(root, 'thresholds.json');
    if (!existsSync(tPath)) {
      console.warn('bench: no bench/thresholds.json; numbers printed, gate skipped.');
      return 0;
    }
    const m = results.llm?.metrics ?? results.rules?.metrics;
    const fails = m ? checkThresholds(m, JSON.parse(readFileSync(tPath, 'utf8')) as Thresholds) : ['no rules/llm run'];
    for (const f of fails) console.error(`bench gate: ${f}`);
    return fails.length ? 1 : 0;
  }
  return 0;
}
