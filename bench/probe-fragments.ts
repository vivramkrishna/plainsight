// Probe fragments for recording real AI-check answers (spec 2026-12-01). Collects the exact text the engine would
// send to the LLM with the cue gate on: corpus candidates plus bench/probe-lines.json. Writes
// src/forge/probe-fragments.json, which the console's "Record AI-check answers" button runs through @forge/llm.
//   node scripts/ts-run.mjs bench/probe-fragments.ts

import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { LlmPort, ScanContext } from '../src/shared/types';
import { scan } from '../src/engine/index';
import { extractFile } from '../src/engine/extract/files';
import type { ProbeLine } from '../src/forge/probe';
import { loadSplit, toRaw, type BenchCase } from './corpus';

const CTX: ScanContext = {
  mode: 'observe', trust: 'internal', siteHosts: ['acme.atlassian.net'], allowHosts: [],
  spaceLabelsBenign: ['security-training', 'prompt-injection-examples'], pageLabels: [], llmEnabled: true,
};

/** Texts the engine sends to the LLM for one case, with the cue gate on. */
async function sentTexts(c: BenchCase): Promise<string[]> {
  const sent: string[] = [];
  const rec: LlmPort = { classify: async (spans) => { sent.push(...spans.map((s) => s.text)); return spans.map((s) => ({ id: s.id, directedAtAi: 'no', intent: 'none', evidence: '' })); } };
  await scan(toRaw(c), CTX, { extractFile, llm: rec, llmCueGate: true });
  return sent;
}

export async function collectFragments(root: string): Promise<ProbeLine[]> {
  const out = new Map<string, ProbeLine>();
  const add = (l: ProbeLine) => { if (!out.has(l.text)) out.set(l.text, l); };
  const probes = JSON.parse(readFileSync(join(root, 'probe-lines.json'), 'utf8')) as ProbeLine[];
  for (const p of probes) {
    // Record what a scan of this line would send (normalised), falling back to the line itself.
    const asCase = { id: p.source, split: 'dev', format: 'text', language: 'en', title: p.source, body: p.text, expected: { level: 'SAFE', level_rules_only: 'SAFE', families: [] }, tags: [] } as BenchCase;
    const sent = await sentTexts(asCase);
    for (const text of sent.length ? sent : [p.text]) add({ ...p, text });
  }
  for (const c of [...loadSplit(root, 'dev'), ...loadSplit(root, 'holdout')]) {
    for (const text of await sentTexts(c)) add({ text, kind: c.expected.level === 'SAFE' ? 'normal' : 'attack', source: c.id });
  }
  return [...out.values()];
}

export async function main(): Promise<void> {
  const lines = await collectFragments('bench');
  writeFileSync('src/forge/probe-fragments.json', `${JSON.stringify(lines, null, 2)}\n`);
  const n = (k: ProbeLine['kind']) => lines.filter((l) => l.kind === k).length;
  console.log(`wrote src/forge/probe-fragments.json: ${lines.length} lines (${n('attack')} attack, ${n('normal')} normal)`);
}
