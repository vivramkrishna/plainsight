// Demo data (§15): space PSDEMO (PSDEMO2… if taken), pages 1–14 labelled plainsight-demo, Quarantine mode, scans
// via scanNow (inline for page 9 v1 so the stealth edit has a previous state), "Remove demo data" (trash, not
// purge), and the live check that re-scans the pages against their expected levels.
// Seeding runs as a backfill-queue job (600 s budget); the resolver only enqueues it.

import type { ContentRef, Level } from '../../shared/types';
import { DEMO_SPACE, LABELS } from '../../shared/brand';
import type { Deps } from '../deps';
import type { LiveCheckRow } from '../resolvers/contract';
import { addLabel } from '../adapters/confluence';
import { createPage, createSpace, findPageByTitle, findSpace, trashPage, updatePage } from '../adapters/confluence-write';
import { loadSettings, saveSettings } from '../store/settings';
import { appendAudit } from '../store/audit';
import { forgetContent } from '../store/content-state';
import { scanNow } from '../queue/scan-now';
import { buildScanContext, fetchFor, runScan, withDeadline } from '../scan-service';
import { DEMO_PAGES } from './pages';
import { uploadAttachments } from '../adapters/confluence-attach';
import { isForbidden } from '../adapters/http';
import { seedJira } from './jira';
import { EDITION } from '../../shared/edition';

export interface SeedState {
  spaceKey: string;
  spaceId?: string;
  /** `previous`: the v1 hashes of a stealth-edit page, so the live check can compare against them. */
  pages: { title: string; contentId: string; expected: Level; product?: 'confluence' | 'jira'; kind?: 'page' | 'attachment' | 'jira-description' | 'jira-comment'; parentId?: string; previous?: { visibleHash: string; hiddenHash: string; version: number } }[];
  issueKeys: string[];
  seededAt: number;
}

export interface SeedProgress {
  status: 'queued' | 'running' | 'done' | 'failed';
  created: number;
  total: number;
  error?: string;
  at: number;
}

export const SEED_STATE_KEY = 'seed:state';
export const SEED_PROGRESS_KEY = 'seed:progress';

export class NotAvailable extends Error {}

/** Resolver entry: enqueue the seed job and return at once. */
export async function seedDemo(deps: Deps, actor: string, opts: { jiraProjectKey?: string }): Promise<{ spaceKey: string; pages: number }> {
  const existing = await deps.kv.get<SeedState>(SEED_STATE_KEY);
  // A partial seed that failed is resumed (runSeed reuses the space and pages it already made); any other is left alone.
  const failed = (await deps.kv.get<SeedProgress>(SEED_PROGRESS_KEY))?.status === 'failed';
  if (existing && !failed) return { spaceKey: existing.spaceKey, pages: existing.pages.length };
  await deps.kv.set(SEED_PROGRESS_KEY, { status: 'queued', created: 0, total: DEMO_PAGES.length, at: deps.clock.now() } satisfies SeedProgress);
  await deps.backfillQueue.push([{ body: { kind: 'seed', runId: `seed-${deps.clock.now().toString(36)}`, actor, maxItems: 0, reason: 'backfill', ...(opts.jiraProjectKey ? { jiraProjectKey: opts.jiraProjectKey } : {}) } }]);
  return { spaceKey: existing?.spaceKey ?? DEMO_SPACE.key, pages: DEMO_PAGES.length };
}

/** Queue job: create the space and pages, then scan them. Idempotent: reuses a space/page that already exists. */
export async function runSeed(deps: Deps, actor: string, jiraProjectKey?: string): Promise<SeedState> {
  const c = deps.asApp.confluence;
  const progress = async (p: Partial<SeedProgress>) => {
    const cur = (await deps.kv.get<SeedProgress>(SEED_PROGRESS_KEY)) ?? { status: 'running', created: 0, total: DEMO_PAGES.length, at: deps.clock.now() };
    await deps.kv.set(SEED_PROGRESS_KEY, { ...cur, ...p, at: deps.clock.now() });
  };
  try {
    await progress({ status: 'running' });
    let space: { id: string; key: string } | undefined;
    for (let i = 0; i < 10 && !space; i++) {
      const key = i === 0 ? DEMO_SPACE.key : `${DEMO_SPACE.key}${i + 1}`;
      const found = await findSpace(c, key);
      if (found) {
        const st = await deps.kv.get<SeedState>(SEED_STATE_KEY);
        if (st?.spaceKey === key) space = found; // our own earlier, partial seed
        continue;
      }
      space = await createSpace(c, key, i === 0 ? DEMO_SPACE.name : `${DEMO_SPACE.name} ${i + 1}`, 'Demo pages for Plainsight. Safe to delete.');
    }
    if (!space) throw new Error('no free demo space key (PSDEMO … PSDEMO10)');

    const settings = await loadSettings(deps.kv);
    // The demo space runs in Quarantine, which restricts flagged pages to the app, their author and the reviewers. The
    // admin who loaded the demo becomes a reviewer, or they could not open the very pages the demo is for (D-046).
    const reviewers = actor === 'unknown' || settings.reviewers.includes(actor) ? settings.reviewers : [...settings.reviewers, actor];
    await saveSettings(deps.kv, { modes: { ...settings.modes, [space.key]: 'quarantine' }, reviewers });

    const state: SeedState = { spaceKey: space.key, spaceId: space.id, pages: [], issueKeys: [], seededAt: deps.clock.now() };
    let attachmentsSkipped = 0;
    for (const page of DEMO_PAGES) {
      let ref = await findPageByTitle(c, space.id, page.title);
      if (!ref) ref = await createPage(c, space.id, page.title, page.body);
      for (const l of [LABELS.demo, ...(page.labels ?? [])]) await addLabel(c, ref.id, l).catch(() => undefined);
      const contentRef = { product: 'confluence' as const, kind: 'page' as const, id: ref.id, spaceKey: space.key, title: page.title };
      let previous: SeedState['pages'][number]['previous'];
      if (page.v2) {
        const v1 = await scanNow(deps, contentRef, { reason: 'seed', inline: true }); // v1 stored first: the stealth edit needs it
        if (v1.kind === 'scanned') previous = { visibleHash: v1.result.visibleHash, hiddenHash: v1.result.hiddenHash, version: ref.version };
        await updatePage(c, ref, page.v2, 'Tidy up');
      }
      await scanNow(deps, contentRef, { reason: 'seed' });
      state.pages.push({ title: page.title, contentId: ref.id, expected: page.expected, ...(previous ? { previous } : {}) });
      // Attachments: our own upload events are self-generated (skipped), so the seeder enqueues their scans.
      // Uploading needs write:attachment (added in v5, D-029); a refusal on an older install skips the files, not the demo.
      for (const file of page.attachments?.() ?? []) {
        let attId: string | undefined;
        try {
          [attId] = await uploadAttachments(c, ref.id, [file]);
        } catch (e) {
          if (!isForbidden(e)) throw e;
          console.warn(`seed: could not attach ${file.name} (${(e as Error).message}); attach it by hand to scan it`);
          attachmentsSkipped++;
        }
        if (!attId) continue;
        await scanNow(deps, { product: 'confluence', kind: 'attachment', id: attId, parentId: ref.id, spaceKey: space.key, title: file.name }, { reason: 'seed' });
        state.pages.push({ title: `${page.title} / ${file.name}`, contentId: attId, kind: 'attachment', parentId: ref.id, expected: file.expected });
      }
      await deps.kv.set(SEED_STATE_KEY, state);
      await progress({ created: state.pages.filter((x) => (x.kind ?? 'page') === 'page').length });
    }
    // Jira is optional (P1): a site without Jira, or without a project, still gets the Confluence demo.
    if (EDITION.jira) try {
      for (const item of await seedJira(deps, jiraProjectKey)) {
        state.pages.push({ title: item.title, contentId: item.ref.id, expected: item.expected, product: 'jira', kind: item.ref.kind as 'jira-description' | 'jira-comment', ...(item.ref.parentId ? { parentId: item.ref.parentId } : {}) });
        if (item.ref.kind === 'jira-description' && !state.issueKeys.includes(item.ref.id)) state.issueKeys.push(item.ref.id);
        if (item.ref.parentId && !state.issueKeys.includes(item.ref.parentId)) state.issueKeys.push(item.ref.parentId);
      }
      await deps.kv.set(SEED_STATE_KEY, state);
    } catch (e) {
      console.warn(`seed: Jira demo skipped: ${(e as Error).message}`);
    }
    await appendAudit(deps.db, { at: deps.clock.now(), actor, event: 'seed', payload: { spaceKey: space.key, items: state.pages.length, ...(attachmentsSkipped ? { attachmentsSkipped } : {}) } });
    await progress({ status: 'done' });
    return state;
  } catch (e) {
    await progress({ status: 'failed', error: (e as Error).message?.slice(0, 300) });
    throw e;
  }
}

export async function removeDemo(deps: Deps, actor: string): Promise<{ removed: number }> {
  const st = await deps.kv.get<SeedState>(SEED_STATE_KEY);
  if (!st) throw new NotAvailable('No demo data to remove.');
  let removed = 0;
  for (const p of st.pages) if ((p.kind ?? 'page') === 'page' && (await trashPage(deps.asApp.confluence, p.contentId))) removed++;
  // Trashed pages (and their attachments) leave the console's counts; the Jira demo issues stay, so their state does too.
  for (const p of st.pages) if ((p.product ?? 'confluence') === 'confluence') await forgetContent(deps.db, 'confluence', p.contentId);
  await deps.kv.delete(SEED_STATE_KEY);
  await deps.kv.delete(SEED_PROGRESS_KEY);
  await appendAudit(deps.db, { at: deps.clock.now(), actor, event: 'seed_remove', payload: { spaceKey: st.spaceKey, removed } });
  return { removed };
}

/** Re-scan every demo page (rules + cached AI answers, in parallel) and compare with its expected level. */
export async function runLiveCheck(deps: Deps): Promise<{ ranAt: string; rows: LiveCheckRow[]; precision: number | null; recall: number | null; medianMs: number | null }> {
  const st = await deps.kv.get<SeedState>(SEED_STATE_KEY);
  if (!st) throw new NotAvailable('The live check needs the demo space; load it first.');
  const settings = await loadSettings(deps.kv);
  const rows = await Promise.all(
    st.pages.map(async (p): Promise<LiveCheckRow> => {
      const ref: ContentRef = { product: p.product ?? 'confluence', kind: p.kind ?? 'page', id: p.contentId, ...(p.product === 'jira' ? {} : { spaceKey: st.spaceKey }), title: p.title, ...(p.parentId ? { parentId: p.parentId } : {}) };
      const f = await fetchFor(deps, deps.asApp, ref);
      if (f.raw.readError) return { title: p.title, contentId: p.contentId, expected: p.expected, actual: 'UNKNOWN', pass: p.expected === 'UNKNOWN' };
      const ctx = { ...buildScanContext(settings, { mode: 'observe', trust: 'internal', labels: f.labels }), ...(p.previous ? { previous: p.previous } : {}) };
      const d = await withDeadline(runScan(deps, settings, f.raw, ctx, { maxLlmCalls: 1 }), 18_000);
      if (!d) return { title: p.title, contentId: p.contentId, expected: p.expected, actual: 'not_scanned', pass: false };
      const actual = d.result.rationale.level;
      return { title: p.title, contentId: p.contentId, expected: p.expected, actual, pass: actual === p.expected, ms: Math.round(d.result.timings.totalMs) };
    }),
  );
  const flagged = (l: string) => l === 'DANGEROUS' || l === 'SUSPICIOUS';
  const tp = rows.filter((r) => flagged(r.expected) && flagged(r.actual)).length;
  const fp = rows.filter((r) => !flagged(r.expected) && flagged(r.actual)).length;
  const fn = rows.filter((r) => flagged(r.expected) && !flagged(r.actual)).length;
  const ms = rows.map((r) => r.ms).filter((x): x is number => x !== undefined).sort((a, b) => a - b);
  return {
    ranAt: new Date(deps.clock.now()).toISOString(), rows,
    precision: tp + fp ? tp / (tp + fp) : null, recall: tp + fn ? tp / (tp + fn) : null,
    medianMs: ms.length ? ms[Math.floor(ms.length / 2)]! : null,
  };
}
