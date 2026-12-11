// Backfill ("Scan existing content") and the nightly sweep (§9.2), plus hourly maintenance (retention purge).

import type { ContentRef } from '../../shared/types';
import { ENGINE_VERSION } from '../../engine/version';
import { DAY_MS, utcDay } from '../../shared/time';
import type { Deps } from '../deps';
import { listContentChildren, listSpaceContent, listSpaces } from '../adapters/confluence';
import { listCommentIds, listProjectIssues, listProjectKeys } from '../adapters/jira';
import { EDITION } from '../../shared/edition';
import { warnOnly } from '../log';
import { findSpace } from '../adapters/confluence-write';
import { listOpenUntouched, listStale } from '../store/content-state';
import { purgeFindings } from '../store/findings';
import { purgeScans } from '../store/scans';
import { purgeActions } from '../store/actions';
import { loadSettings } from '../store/settings';
import { appendAudit } from '../store/audit';
import { ensureSchema } from '../store/migrations';
import { enqueueNow, type BackfillJob, type BackfillParent, type ScanJob } from './jobs';
import { runSeed } from '../seed/index';

export interface BackfillProgress {
  runId: string;
  spaces: string[];
  /** Jira projects in the same run ("Scan existing content" only). */
  projects?: string[];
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
/** Parents per 'children' job: each needs up to 3 list calls, well inside the 600 s budget. */
export const CHILD_BATCH = 25;
/** Latest Jira comments listed per work item. */
const JIRA_COMMENTS_PER_ITEM = 50;
const NIGHTLY_MAX = 500;
const OPEN_RECHECK_MAX = 50;

/**
 * Console button: one backfill job per space (default: every space the app can see). With no space named ("Scan existing
 * content"), Jira projects are scanned too: the ones chosen in Settings, else every project the app can see. A site
 * without Jira just has none.
 */
export async function startBackfill(deps: Deps, actor: string, spaceKeys?: string[], maxPerSpace = DEFAULT_MAX_PER_SPACE): Promise<BackfillProgress> {
  const spaces = spaceKeys?.length ? spaceKeys : (await listSpaces(deps.asApp.confluence)).map((s) => s.key);
  let projects: string[] = [];
  if (!spaceKeys?.length && EDITION.jira) {
    const chosen = (await loadSettings(deps.kv)).jiraProjects;
    projects = chosen.length ? chosen : ((await listProjectKeys(deps.asApp.jira).catch(warnOnly('backfill: list Jira projects'))) ?? []);
  }
  const runId = `${deps.clock.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;
  const progress: BackfillProgress = { runId, spaces, projects, queued: 0, done: 0, startedAt: deps.clock.now(), status: spaces.length + projects.length ? 'running' : 'done' };
  await deps.kv.set(progressKey(runId), progress, { value: 7, unit: 'DAYS' });
  await deps.kv.set(LATEST_BACKFILL_KEY, runId);
  const jobs: BackfillJob[] = [
    ...spaces.map((spaceKey) => ({ runId, spaceKey, maxItems: maxPerSpace, reason: 'backfill' as const })),
    ...projects.map((projectKey) => ({ kind: 'jira-project' as const, runId, projectKey, maxItems: maxPerSpace, reason: 'backfill' as const })),
  ];
  for (let i = 0; i < jobs.length; i += 50) await deps.backfillQueue.push(jobs.slice(i, i + 50).map((body) => ({ body })));
  await appendAudit(deps.db, { at: deps.clock.now(), actor, event: 'backfill', payload: { runId, spaces: spaces.slice(0, 50), count: spaces.length, ...(projects.length ? { projects: projects.slice(0, 50) } : {}) } });
  return progress;
}

/** Add to a run's progress. `listed` marks one space or project job finished; children jobs only add queued items. */
async function bump(deps: Deps, runId: string, queued: number, listed: boolean): Promise<void> {
  const p = await deps.kv.get<BackfillProgress>(progressKey(runId));
  if (!p) return;
  const done = p.done + (listed ? 1 : 0);
  const total = p.spaces.length + (p.projects?.length ?? 0);
  await deps.kv.set(progressKey(runId), { ...p, queued: p.queued + queued, done, updatedAt: deps.clock.now(), status: done >= total ? 'done' : 'running' }, { value: 7, unit: 'DAYS' });
}

/** Queue 'children' jobs for these parents, CHILD_BATCH per job. */
async function pushChildren(deps: Deps, job: BackfillJob, parents: BackfillParent[], spaceKey: string): Promise<void> {
  const bodies: BackfillJob[] = [];
  for (let i = 0; i < parents.length; i += CHILD_BATCH) bodies.push({ kind: 'children', runId: job.runId, spaceKey, parents: parents.slice(i, i + CHILD_BATCH), maxItems: 0, reason: job.reason });
  for (let i = 0; i < bodies.length; i += 50) await deps.backfillQueue.push(bodies.slice(i, i + 50).map((body) => ({ body })));
}

/** Comments and attachments of a batch of parents. A parent that can't be listed is skipped, not the batch. */
async function processChildren(deps: Deps, job: BackfillJob): Promise<number> {
  const spaceKey = job.spaceKey!;
  const jobs: ScanJob[] = [];
  for (const parent of job.parents ?? []) {
    if (parent.product === 'jira') {
      const ids = (await listCommentIds(deps.asApp.jira, parent.id, JIRA_COMMENTS_PER_ITEM).catch(warnOnly(`backfill: comments of ${parent.id}`))) ?? [];
      for (const id of ids) jobs.push({ ref: { product: 'jira', kind: 'jira-comment', id, parentId: parent.id, spaceKey, title: `Comment on ${parent.id}` }, reason: job.reason, runId: job.runId });
      continue;
    }
    const kids = (await listContentChildren(deps.asApp.confluence, { kind: parent.kind === 'blogpost' ? 'blogpost' : 'page', id: parent.id }).catch(warnOnly(`backfill: children of ${parent.id}`))) ?? [];
    for (const k of kids) {
      const title = k.title ?? (parent.title ? `Comment on ${parent.title}` : undefined);
      jobs.push({ ref: { product: 'confluence', kind: k.kind, id: k.id, parentId: parent.id, spaceKey, ...(title ? { title } : {}) }, reason: job.reason, runId: job.runId });
    }
  }
  await enqueueNow(deps.scanQueue, jobs);
  await bump(deps, job.runId, jobs.length, false);
  return jobs.length;
}

/** One Jira project: every work item description now, its comments through 'children' jobs. */
async function processJiraProject(deps: Deps, job: BackfillJob): Promise<number> {
  const key = job.projectKey!;
  const issues = (await listProjectIssues(deps.asApp.jira, key, job.maxItems).catch(warnOnly(`backfill: work items of ${key}`))) ?? [];
  const jobs: ScanJob[] = issues.map((i) => ({ ref: { product: 'jira', kind: 'jira-description', id: i.key, spaceKey: key, ...(i.summary ? { title: i.summary } : {}) }, reason: job.reason, runId: job.runId }));
  await enqueueNow(deps.scanQueue, jobs);
  await pushChildren(deps, job, issues.map((i) => ({ product: 'jira', kind: 'jira-description', id: i.key })), key);
  await bump(deps, job.runId, jobs.length, true);
  return jobs.length;
}

export async function processBackfillJob(deps: Deps, job: BackfillJob): Promise<number> {
  await ensureSchema(deps.migrations, deps.kv);
  if (job.kind === 'seed') return (await runSeed(deps, job.actor ?? 'app', job.jiraProjectKey)).pages.length;
  if (job.kind === 'children') return processChildren(deps, job);
  if (job.kind === 'jira-project') return processJiraProject(deps, job);
  const space = job.spaceKey ? await findSpace(deps.asApp.confluence, job.spaceKey) : undefined;
  const items = space ? await listSpaceContent(deps.asApp.confluence, space.id, { max: job.maxItems, ...(job.sinceMs !== undefined ? { sinceMs: job.sinceMs } : {}) }) : [];
  const jobs: ScanJob[] = items.map((h) => ({
    ref: { product: 'confluence', kind: h.kind, id: h.id, spaceKey: space!.key, ...(h.title ? { title: h.title } : {}) },
    reason: job.reason,
    runId: job.runId,
  }));
  await enqueueNow(deps.scanQueue, jobs);
  // Comments and attachments made before install have no event to come; the nightly sweep skips them (new ones are events).
  if (job.reason === 'backfill' && space) {
    await pushChildren(deps, job, items.map((h) => ({ product: 'confluence', kind: h.kind, id: h.id, ...(h.title ? { title: h.title } : {}) })), space.key);
  }
  await bump(deps, job.runId, jobs.length, true);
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
