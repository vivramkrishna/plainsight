// Queue job shapes and enqueue helpers (§9.1). Payloads carry refs only, never bodies (200 KB queue limit).

import type { ContentRef } from '../../shared/types';
import type { Kv, QueuePort } from '../platform/ports';
import type { TriggerKind } from '../store/scans';

export interface ScanJob extends Record<string, unknown> {
  ref: ContentRef;
  reason: TriggerKind;
  eventAt?: number;
  retryCount?: number;
  /** Re-scan even if the content hash and engine version are unchanged (manual rescan, seed). */
  force?: boolean;
  /** Seed: expected level for the live benchmark, kept in seed:state instead. */
  runId?: string;
}

export interface BackfillJob extends Record<string, unknown> {
  /** 'seed' runs the demo seeder (§15) on this queue for its 600 s budget. */
  kind?: 'space' | 'seed';
  actor?: string;
  jiraProjectKey?: string;
  runId: string;
  spaceKey?: string;
  /** Nightly sweep: only content modified at or after this time. */
  sinceMs?: number;
  maxItems: number;
  reason: 'backfill' | 'nightly';
}

export const DEBOUNCE_MS = 20_000;
export const MAX_RETRIES = 5;

/** Coalesce rapid autosaves: one queued scan per item per 20 s (§9.1). Returns true when a job was pushed. */
export async function enqueueDebounced(kv: Kv, q: QueuePort<ScanJob>, job: ScanJob, now: number): Promise<boolean> {
  const key = `deb:${job.ref.product}:${job.ref.kind}:${job.ref.id}`;
  const last = await kv.get<number>(key);
  await kv.set(key, now, { value: 1, unit: 'HOURS' });
  if (last !== undefined && now - last < DEBOUNCE_MS) return false;
  // Delay slightly so the last autosave in a burst is what gets read.
  await q.push([{ body: job, delayInSeconds: 5 }]);
  return true;
}

export async function enqueueNow(q: QueuePort<ScanJob>, jobs: ScanJob[]): Promise<void> {
  for (let i = 0; i < jobs.length; i += 50) await q.push(jobs.slice(i, i + 50).map((body) => ({ body })));
}

/** Exponential retry delay 2^n·10 s, capped at the 15-minute queue maximum. */
export const retryDelay = (n: number) => Math.min(900, 2 ** n * 10);
