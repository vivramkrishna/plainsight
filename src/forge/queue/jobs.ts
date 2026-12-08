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

/** A page, blog post or Jira work item whose comments (and, in Confluence, attachments) a 'children' job lists. */
export interface BackfillParent extends Record<string, unknown> {
  product: 'confluence' | 'jira';
  kind: 'page' | 'blogpost' | 'jira-description';
  id: string;
  title?: string;
}

export interface BackfillJob extends Record<string, unknown> {
  /**
   * 'seed' runs the demo seeder (§15) on this queue for its 600 s budget. 'space' (default) lists a space's pages and
   * blog posts; 'jira-project' lists a project's work items; both then queue 'children' jobs that list comments and
   * attachments, so content that existed before install is scanned too.
   */
  kind?: 'space' | 'seed' | 'children' | 'jira-project';
  actor?: string;
  jiraProjectKey?: string;
  runId: string;
  spaceKey?: string;
  /** 'jira-project': the project to list. */
  projectKey?: string;
  /** 'children': at most CHILD_BATCH parents. */
  parents?: BackfillParent[];
  /** Nightly sweep: only content modified at or after this time. */
  sinceMs?: number;
  maxItems: number;
  reason: 'backfill' | 'nightly';
}

export const DEBOUNCE_MS = 20_000;
export const MAX_RETRIES = 5;

/**
 * Coalesce rapid autosaves without ever dropping the last edit (§9.1). An event is covered when a scan for the item is
 * still queued (it reads the page when it runs). Otherwise a scan is queued: after 5 s normally, or at the end of the
 * 20 s window when one was queued recently, so a burst costs one scan per window. Returns true when a job was pushed.
 * (Before 2026-11-22 events inside the window were dropped: an edit right after the first scan went unscanned, F-L09.)
 */
export async function enqueueDebounced(kv: Kv, q: QueuePort<ScanJob>, job: ScanJob, now: number): Promise<boolean> {
  const key = `deb:${job.ref.product}:${job.ref.kind}:${job.ref.id}`;
  const st = await kv.get<{ fireAt: number; pushedAt: number }>(key);
  if (st && st.fireAt - now > 1_000) return false;
  const delayInSeconds = st && now - st.pushedAt < DEBOUNCE_MS ? DEBOUNCE_MS / 1_000 : 5;
  await kv.set(key, { fireAt: now + delayInSeconds * 1_000, pushedAt: now }, { value: 1, unit: 'HOURS' });
  await q.push([{ body: job, delayInSeconds }]);
  return true;
}

export async function enqueueNow(q: QueuePort<ScanJob>, jobs: ScanJob[]): Promise<void> {
  for (let i = 0; i < jobs.length; i += 50) await q.push(jobs.slice(i, i + 50).map((body) => ({ body })));
}

/** Exponential retry delay 2^n·10 s, capped at the 15-minute queue maximum. */
export const retryDelay = (n: number) => Math.min(900, 2 ** n * 10);
