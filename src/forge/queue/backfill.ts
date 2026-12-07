// Backfill ("Scan existing content") and the nightly sweep (§9.2), plus hourly maintenance (retention purge).

import type { ContentRef } from '../../shared/types';
import { ENGINE_VERSION } from '../../engine/version';
import { DAY_MS, utcDay } from '../../shared/time';
import type { Deps } from '../deps';
import { listSpaceContent, listSpaces } from '../adapters/confluence';
import { findSpace } from '../adapters/confluence-write';
import { listOpenUntouched, listStale } from '../store/content-state';
import { purgeFindings } from '../store/findings';
import { purgeScans } from '../store/scans';
import { purgeActions } from '../store/actions';
import { loadSettings } from '../store/settings';
import { appendAudit } from '../store/audit';
import { ensureSchema } from '../store/migrations';
import { enqueueNow, type BackfillJob, type ScanJob } from './jobs';
import { runSeed } from '../seed/index';

export interface BackfillProgress {
  runId: string;
  spaces: string[];
  queued: number;
  done: number;
  startedAt: number;
  /** Last time a space job reported in. */
  updatedAt?: number;
  status: 'running' | 'done' | 'failed';
  error?: string;
}

export const progressKey = (runId: string) => `backfill:${runId}`;

/** A run with no job reporting in for this long has finished, even if its counter says otherwise. */
export const BACKFILL_IDLE_MS = 15 * 60_000;
/** KVS key holding the id of the most recent backfill run (Overview progress). */
export const LATEST_BACKFILL_KEY = 'backfill:latest';

/**
 * Space jobs run in parallel and update one KVS record without a lock, so a lost update can leave `done` short and the
 * status stuck on "running" (the console would poll forever). After BACKFILL_IDLE_MS without news, call it done.
 */
export function effectiveStatus(p: BackfillProgress, now: number): BackfillProgress['status'] {
  if (p.status !== 'running') return p.status;
  return now - (p.updatedAt ?? p.startedAt) > BACKFILL_IDLE_MS ? 'done' : 'running';
}

export const DEFAULT_MAX_PER_SPACE = 2000;
const NIGHTLY_MAX = 500;
const OPEN_RECHECK_MAX = 50;

/** Console button: one backfill job per space (default: every space the app can see). */
export async function startBackfill(deps: Deps, actor: string, spaceKeys?: string[], maxPerSpace = DEFAULT_MAX_PER_SPACE): Promise<BackfillProgress> {
  const spaces = spaceKeys?.length ? spaceKeys : (await listSpaces(deps.asApp.confluence)).map((s) => s.key);
  const runId = `${deps.clock.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;
  const progress: BackfillProgress = { runId, spaces, queued: 0, done: 0, startedAt: deps.clock.now(), status: spaces.length ? 'running' : 'done' };
  await deps.kv.set(progressKey(runId), progress, { value: 7, unit: 'DAYS' });
  await deps.kv.set(LATEST_BACKFILL_KEY, runId);
  for (let i = 0; i < spaces.length; i += 50) {
    await deps.backfillQueue.push(spaces.slice(i, i + 50).map((spaceKey) => ({ body: { runId, spaceKey, maxItems: maxPerSpace, reason: 'backfill' as const } })));
  }
  await appendAudit(deps.db, { at: deps.clock.now(), actor, event: 'backfill', payload: { runId, spaces: spaces.slice(0, 50), count: spaces.length } });
  return progress;
}

export async function processBackfillJob(deps: Deps, job: BackfillJob): Promise<number> {
  await ensureSchema(deps.migrations, deps.kv);
  if (job.kind === 'seed') return (await runSeed(deps, job.actor ?? 'app', job.jiraProjectKey)).pages.length;
  const space = job.spaceKey ? await findSpace(deps.asApp.confluence, job.spaceKey) : undefined;
  const items = space ? await listSpaceContent(deps.asApp.confluence, space.id, { max: job.maxItems, ...(job.sinceMs !== undefined ? { sinceMs: job.sinceMs } : {}) }) : [];
  const jobs: ScanJob[] = items.map((h) => ({
    ref: { product: 'confluence', kind: h.kind, id: h.id, spaceKey: space!.key, ...(h.title ? { title: h.title } : {}) },
    reason: job.reason,
    runId: job.runId,
  }));
  await enqueueNow(deps.scanQueue, jobs);
  const p = await deps.kv.get<BackfillProgress>(progressKey(job.runId));
  if (p) {
    const done = p.done + 1;
    await deps.kv.set(progressKey(job.runId), { ...p, queued: p.queued + jobs.length, done, updatedAt: deps.clock.now(), status: done >= p.spaces.length ? 'done' : 'running' }, { value: 7, unit: 'DAYS' });
  }
  return jobs.length;
}

/** Nightly: anything modified in the last day (missed events) + items scanned by an older engine (§9.2). */
export async function nightlySweep(deps: Deps): Promise<number> {
  await ensureSchema(deps.migrations, deps.kv);
  const runId = `nightly-${utcDay(deps.clock.now())}`;
  const spaces = (await listSpaces(deps.asApp.confluence)).map((sp) => sp.key);
  const sinceMs = deps.clock.now() - DAY_MS;
  await deps.kv.set(progressKey(runId), { runId, spaces, queued: 0, done: 0, startedAt: deps.clock.now(), status: spaces.length ? 'running' : 'done' } satisfies BackfillProgress, { value: 7, unit: 'DAYS' });
  for (let i = 0; i < spaces.length; i += 50) {
    await deps.backfillQueue.push(spaces.slice(i, i + 50).map((spaceKey) => ({ body: { runId, spaceKey, sinceMs, maxItems: NIGHTLY_MAX, reason: 'nightly' as const } })));
  }
  // Re-scan items from older engine versions, and recheck open items nobody touched for a day (a page trashed without an
  // event is forgotten there; changed restrictions or content are picked up).
  const stale = await listStale(deps.db, ENGINE_VERSION, NIGHTLY_MAX);
  const seen = new Set(stale.map((s) => `${s.product}:${s.contentId}`));
  const open = (await listOpenUntouched(deps.db, deps.clock.now() - DAY_MS, OPEN_RECHECK_MAX)).filter((s) => !seen.has(`${s.product}:${s.contentId}`));
  await enqueueNow(
    deps.scanQueue,
    [...stale, ...open].map((s) => ({ ref: { product: s.product, kind: s.kind, id: s.contentId, ...(s.parentId ? { parentId: s.parentId } : {}), ...(s.spaceKey ? { spaceKey: s.spaceKey } : {}) } as ContentRef, reason: 'nightly' })),
  );
  return stale.length + open.length;
}

/** Hourly: purge findings, scans and actions past retention, 500 rows per table per run (§10.1). */
export async function maintenance(deps: Deps): Promise<{ findings: number; scans: number; actions: number }> {
  await ensureSchema(deps.migrations, deps.kv);
  const settings = await loadSettings(deps.kv);
  const cutoff = deps.clock.now() - settings.retentionDays * DAY_MS;
  return { findings: await purgeFindings(deps.db, cutoff), scans: await purgeScans(deps.db, cutoff), actions: await purgeActions(deps.db, cutoff) };
}
