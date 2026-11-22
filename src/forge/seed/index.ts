// Demo data entry points. SIGNATURES (owner: Claude); the bodies are Codex's (C3, §15): create space PSDEMO,
// pages 1–15, label plainsight-demo, Quarantine mode, scans via scanNow(), page 9 two-version sequence,
// Jira demo items, "Remove demo data" (trash, not purge), and the live benchmark over seed:state.

import type { Level } from '../../shared/types';
import type { Deps } from '../deps';
import type { LiveCheckRow } from '../resolvers/contract';

export interface SeedState {
  spaceKey: string;
  pages: { title: string; contentId: string; expected: Level }[];
  issueKeys: string[];
  seededAt: number;
}

export const SEED_STATE_KEY = 'seed:state';

export class NotAvailable extends Error {}

export async function seedDemo(_deps: Deps, _actor: string, _opts: { jiraProjectKey?: string }): Promise<{ spaceKey: string; pages: number }> {
  throw new NotAvailable('Demo seeding is not available in this build yet.');
}

export async function removeDemo(_deps: Deps, _actor: string): Promise<{ removed: number }> {
  throw new NotAvailable('Demo removal is not available in this build yet.');
}

export async function runLiveCheck(_deps: Deps): Promise<{ ranAt: string; rows: LiveCheckRow[]; precision: number | null; recall: number | null; medianMs: number | null }> {
  throw new NotAvailable('The live check needs the demo space; load it first.');
}
