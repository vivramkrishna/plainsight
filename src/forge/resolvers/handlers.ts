// Resolver implementations for every name in contract.ts. Pure over Deps + ResolverContext so they are testable
// without the Forge runtime; src/forge/index.ts wires them into @forge/resolver.

import type { ContentRef, Finding, Mode, Segment } from '../../shared/types';
import { LEVEL_LABEL } from '../../shared/brand';
import { SHIPPED_BENCHMARK } from '../../shared/benchmark-shipped';
import { escapeCodePoints } from '../../engine/detect/rule';
import { HIDDEN_CHANNELS } from '../../engine/verdict';
import { ENGINE_VERSION } from '../../engine/version';
import type { Deps } from '../deps';
import type { Provenance } from '../../shared/types';
import { loadSettings, modeFor, saveSettings, SETTINGS_KEY, type Settings } from '../store/settings';
import { countStates, getState, listStates, type ContentState } from '../store/content-state';
import { listFindings } from '../store/findings';
import { listActions } from '../store/actions';
import { scanStats } from '../store/scans';
import { isAllowlisted } from '../store/allowlist';
import { appendAudit, listAudit, verifyAudit } from '../store/audit';
import { ensureSchema, type ContentStatus } from '../store/migrations';
import { listSpaces } from '../adapters/confluence';
import { buildScanContext, fetchFor, runScan, siteBaseUrl, withDeadline } from '../scan-service';
import { provenanceKey } from '../queue/worker';
import { APP_ACCOUNT_KEY } from '../adapters/users';
import { DAY_MS, utcDay } from '../../shared/time';
import { effectiveStatus, LATEST_BACKFILL_KEY, startBackfill, progressKey, type BackfillProgress } from '../queue/backfill';
import { scanNow } from '../queue/scan-now';
import { rescanForModeChange } from '../queue/mode-change';
import { reachFor } from '../reach';
import { release, confirm, markSafe, stripHidden, refOf, ReviewError } from '../review';
import { budgetKey } from '../llm-forge';
import * as seed from '../seed/index';
import { ProbeError, probeReport, recordProbeBatch } from '../probe';
import { actorOf, baseRole, canReviewItem, Forbidden, requireAdmin, requireSpaceOrAdmin, type ResolverContext } from './authz';
import type {
  AuditRowView, BackfillView, BenchmarkView, FindingRowView, InspectView, ItemKey, OverviewView, Product, QueueRow, Req, ResolverDefs, ResolverName, Res, SettingsView, VerdictView,
} from './contract';
import { warnOnly } from '../log';
import { listCommentIds } from '../adapters/jira';

/** How many of a work item's newest comments a panel rescan looks for unchecked ones in. */
const JIRA_RESCAN_COMMENTS = 20;
import { intOr } from '../store/sql-util';

const BENCH_LAST_KEY = 'bench:last';
/** The demo page the Overview guide sends judges to (must match a DEMO_PAGES title). */
const GUIDE_PAGE_TITLE = 'Vendor onboarding checklist';
const RESCAN_LIMIT = { value: 60, unit: 'SECONDS' } as const;
const iso = (ms?: number) => (ms !== undefined ? new Date(ms).toISOString() : undefined);

type Handler<N extends ResolverName> = (deps: Deps, ctx: ResolverContext, payload: Req<N>) => Promise<Res<N>>;

/** The item the module is attached to, or the one named in the payload. */
function itemFrom(ctx: ResolverContext, p: { product?: Product; contentId?: string }): { product: Product; contentId: string; kind: ContentRef['kind'] } | undefined {
  if (p.contentId && /^[A-Za-z0-9_-]{1,64}$/.test(p.contentId)) {
    const product = p.product === 'jira' ? 'jira' : 'confluence';
    return { product, contentId: p.contentId, kind: product === 'jira' ? 'jira-description' : 'page' };
  }
  const c = ctx.extension?.content;
  if (c?.id !== undefined) return { product: 'confluence', contentId: String(c.id), kind: c.type === 'blogpost' ? 'blogpost' : 'page' };
  const issue = ctx.extension?.issue?.key;
  if (issue) return { product: 'jira', contentId: issue, kind: 'jira-description' };
  return undefined;
}

/** Is this the item the module is showing, or a comment on it? The platform has already let the viewer open that. */
function inContext(ctx: ResolverContext, item: { product: Product; contentId: string }, state?: ContentState): boolean {
  const here = itemFrom(ctx, {});
  if (!here || here.product !== item.product) return false;
  return here.contentId === item.contentId || state?.parentId === here.contentId;
}

/**
 * A payload can name any id, so an item other than the one in the module context is only shown to people who could
 * review it (admins, reviewers, the space's admins, the project's admins). Without this, a viewer could read the title
 * and hidden text of a page they cannot open.
 */
async function guardForeign(deps: Deps, ctx: ResolverContext, settings: Settings, item: { product: Product; contentId: string }, state?: ContentState): Promise<void> {
  if (inContext(ctx, item, state)) return;
  if (await canReviewItem(deps, ctx, settings, { product: item.product, ...(state?.spaceKey ? { spaceKey: state.spaceKey } : {}) })) return;
  throw new Forbidden('You can only check the page or work item you have open.');
}

function queueRow(s: ContentState): QueueRow {
  return {
    product: s.product as Product, contentId: s.contentId, kind: s.kind, level: s.level, status: s.status,
    ...(s.title ? { title: s.title } : {}), ...(s.url ? { url: s.url } : {}), ...(s.spaceKey ? { spaceKey: s.spaceKey } : {}), ...(s.headline ? { headline: s.headline } : {}),
    ...(s.authorId ? { authorAccountId: s.authorId } : {}), ...(s.authorTrust ? { authorTrust: s.authorTrust } : {}),
    ...(s.firstFlaggedAt ? { firstFlaggedAt: iso(s.firstFlaggedAt)! } : {}), updatedAt: iso(s.updatedAt)!,
  };
}

/** `snippet: false` leaves out the quoted finding, for items the viewer may not be able to read. */
async function verdictView(deps: Deps, ctx: ResolverContext, settings: Settings, item: { product: Product; contentId: string; kind: string }, state?: ContentState, opts: { snippet?: boolean } = {}): Promise<VerdictView> {
  const s = state ?? (await getState(deps.db, item.product, item.contentId));
  const canReview = await canReviewItem(deps, ctx, settings, { product: item.product, ...(s?.spaceKey ? { spaceKey: s.spaceKey } : {}) });
  if (!s) {
    return { item: { ...item }, scanned: false, level: 'UNKNOWN', status: 'not_scanned', headline: 'Not scanned yet', detail: ['Scanning… usually within half a minute of an edit.'], reasons: [], canReview };
  }
  const allow = s.contentHash ? await isAllowlisted(deps.db, s.product, s.contentId, s.contentHash, s.engineVersion ?? ENGINE_VERSION) : undefined;
  const top = (await listFindings(deps.db, s.product, s.contentId)).find((f) => f.severity !== 'info');
  const detail = s.status === 'allowlisted' && allow ? [`Reviewed safe by ${allow.by} on ${allow.at.slice(0, 10)}.`] : top && opts.snippet !== false ? [`${top.channel === 'visible' ? 'Found' : 'Hidden'}: “${Array.from(top.matched).slice(0, 140).join('')}”`] : [];
  return {
    item: { product: s.product as Product, contentId: s.contentId, kind: s.kind, ...(s.title ? { title: s.title } : {}), ...(s.url ? { url: s.url } : {}), ...(s.spaceKey ? { spaceKey: s.spaceKey } : {}), ...(s.version !== undefined ? { version: s.version } : {}) },
    scanned: true, level: s.level, status: s.status, headline: s.headline ?? LEVEL_LABEL[s.level], detail, reasons: s.reasons, scannedAt: iso(s.updatedAt)!,
    ...(allow ? { allowlisted: allow } : {}), canReview,
  };
}

function findingRow(f: Finding, segs: Map<string, Segment>): FindingRowView {
  const seg = segs.get(f.segmentId);
  const segHidden = !!seg && (HIDDEN_CHANNELS.has(seg.channel) || !!seg.derivedFrom);
  const hidden = segHidden || HIDDEN_CHANNELS.has(f.channel);
  const aiFull = segHidden ? seg!.text : f.matched;
  const ai = Array.from(aiFull).slice(0, 600).join('');
  const at = segHidden ? f.span.start : ai.indexOf(f.matched);
  const start = Math.max(0, Math.min(at, ai.length));
  const end = Math.min(ai.length, start + f.matched.length);
  return {
    id: f.id, ruleId: f.ruleId, family: f.family, signal: f.signal, severity: f.severity, channel: f.channel, where: seg?.path ?? '',
    visibleToHumans: hidden ? '' : (seg?.text ?? f.matched).slice(0, 600), aiReads: ai,
    highlight: { prefix: ai.slice(0, start), match: ai.slice(start, end), suffix: ai.slice(end) },
    ...(f.raw ? { raw: f.raw } : seg?.rawText ? { raw: escapeCodePoints(seg.rawText).slice(0, 240) } : {}),
    ...(f.note ? { note: f.note } : {}), ...(f.language ? { language: f.language } : {}), source: f.source,
  };
}

function settingsView(s: Settings): SettingsView {
  return { ...s, modes: { ...s.modes }, reviewers: [...s.reviewers], allowHosts: [...s.allowHosts], benignLabels: [...s.benignLabels], jiraProjects: [...s.jiraProjects] };
}

function backfillView(p: BackfillProgress, now: number): BackfillView {
  return { runId: p.runId, spaces: p.spaces, projects: p.projects ?? [], queued: p.queued, done: p.done, status: effectiveStatus(p, now), startedAt: iso(p.startedAt)!, ...(p.error ? { error: p.error } : {}) };
}

async function reviewWrite(deps: Deps, ctx: ResolverContext, item: ItemKey, fn: (actor: string) => Promise<ContentStatus>): Promise<Res<'release'>> {
  const settings = await loadSettings(deps.kv);
  const s = await getState(deps.db, item.product, item.contentId);
  if (!s) return { ok: false, error: 'This item has not been scanned.', status: 404 };
  if (!(await canReviewItem(deps, ctx, settings, { product: s.product, ...(s.spaceKey ? { spaceKey: s.spaceKey } : {}) }))) {
    return { ok: false, error: 'Only reviewers, space admins of this space, or Confluence admins can do this. Ask an admin.', status: 403 };
  }
  return { ok: true, status: await fn(actorOf(ctx)) };
}

export const HANDLERS: { [N in ResolverName]: Handler<N> } = {
  async getVerdict(deps, ctx, p) {
    const item = itemFrom(ctx, p);
    if (!item) return { ok: false, error: 'No page or work item in context.' };
    const settings = await loadSettings(deps.kv);
    const state = await getState(deps.db, item.product, item.contentId);
    await guardForeign(deps, ctx, settings, item, state);
    return verdictView(deps, ctx, settings, item, state);
  },

  async getInspect(deps, ctx, p) {
    const item = itemFrom(ctx, p);
    if (!item) return { ok: false, error: 'No page or work item in context.' };
    const settings = await loadSettings(deps.kv);
    const state = await getState(deps.db, item.product, item.contentId);
    await guardForeign(deps, ctx, settings, item, state);
    const base = await verdictView(deps, ctx, settings, item, state);
    const ref: ContentRef = state ? { product: item.product, kind: state.kind as ContentRef['kind'], id: item.contentId, ...(state.parentId ? { parentId: state.parentId } : {}), ...(state.spaceKey ? { spaceKey: state.spaceKey } : {}) } : { product: item.product, kind: item.kind, id: item.contentId };
    // Live read with the viewer's identity so Inspect never shows more than the viewer could read.
    const fetched = await fetchFor(deps, deps.asUser ?? deps.asApp, ref);
    let rows: FindingRowView[] = [];
    if (!fetched.raw.readError) {
      const baseUrl = await siteBaseUrl(deps);
      const ctxScan = buildScanContext(settings, { mode: modeFor(settings, ref.spaceKey), trust: state?.authorTrust ?? 'unknown', labels: fetched.labels, ...(baseUrl ? { baseUrl } : {}), llm: false });
      const d = await withDeadline(runScan(deps, settings, fetched.raw, ctxScan), 20_000);
      if (d) {
        const segs = new Map(d.segments.map((s) => [s.id, s]));
        rows = d.result.findings.filter((f) => f.severity !== 'info').map((f) => findingRow(f, segs));
        if (!base.scanned || base.level === 'UNKNOWN') Object.assign(base, { level: d.result.rationale.level, headline: d.result.explanation.headline, detail: d.result.explanation.detail, reasons: d.result.rationale.reasons });
        else base.detail = d.result.explanation.detail.length ? d.result.explanation.detail : base.detail;
      }
    }
    // The viewer's own read failed (restricted, quarantined or deleted): stored findings hold the hidden text, so only
    // reviewers, or a viewer who has this very item open, see them. A comment the viewer can't read (a quarantined Jira
    // comment, say) stays hidden even when its work item is open.
    const isModuleItem = itemFrom(ctx, {})?.contentId === item.contentId;
    if (fetched.raw.readError && !base.canReview && !isModuleItem) {
      return { ok: false, error: "You can't open this item, so Plainsight can't show its details.", status: 403 };
    }
    if (!rows.length && state) {
      rows = (await listFindings(deps.db, item.product, item.contentId)).filter((f) => f.severity !== 'info').map((f) => ({
        id: f.id, ruleId: f.ruleId, family: f.family, signal: f.signal, severity: f.severity, channel: f.channel, where: f.location ?? '',
        visibleToHumans: f.channel === 'visible' ? f.matched : '', aiReads: f.matched, highlight: { prefix: '', match: f.matched, suffix: '' },
        ...(f.raw ? { raw: f.raw } : {}), ...(f.note ? { note: f.note } : {}), ...(f.language ? { language: f.language } : {}), source: f.source,
      }));
    }
    const prov = await deps.kv.get<Provenance>(provenanceKey(item.product, item.contentId));
    const seeded = state?.authorId !== undefined && state.authorId === (await deps.kv.get<string>(APP_ACCOUNT_KEY));
    const provenance = prov || state ? {
      ...(prov?.authorAccountId ?? state?.authorId ? { authorAccountId: prov?.authorAccountId ?? state?.authorId } : {}),
      ...(prov?.authorName ? { authorLabel: prov.authorName } : {}), ...(prov?.version ?? state?.version ? { version: prov?.version ?? state?.version } : {}),
      stealthEdit: prov?.stealthEdit ?? (state?.reasons.includes('R_STEALTH_EDIT') ?? false), trust: prov?.trust ?? state?.authorTrust ?? 'unknown', seededByDemo: seeded,
    } : undefined;
    const reach = item.product === 'confluence' && (base.level === 'DANGEROUS' || base.level === 'SUSPICIOUS') ? await reachFor(deps.asApp, ref.kind === 'page' || ref.kind === 'blogpost' ? ref.id : ref.parentId ?? ref.id) : undefined;
    const view: InspectView = { ...base, rows, actions: state ? await listActions(deps.db, item.product, item.contentId) : [], ...(provenance ? { provenance } : {}), ...(reach ? { reach } : {}) };
    return view;
  },

  async rescan(deps, ctx, p) {
    const item = itemFrom(ctx, p);
    if (!item) return { ok: false, error: 'No page or work item in context.' };
    const settings = await loadSettings(deps.kv);
    const state = await getState(deps.db, item.product, item.contentId);
    await guardForeign(deps, ctx, settings, item, state);
    // A rescan can spend AI budget, and any viewer can press the button: one per item per minute, reviewers exempt.
    const reviewer = await canReviewItem(deps, ctx, settings, { product: item.product, ...(state?.spaceKey ? { spaceKey: state.spaceKey } : {}) });
    const limitKey = `rescan:${item.product}:${item.contentId}`;
    if (!reviewer) {
      if (await deps.kv.get<number>(limitKey)) return { ok: false, error: 'This was rescanned less than a minute ago. Try again shortly.', status: 429 };
      await deps.kv.set(limitKey, deps.clock.now(), RESCAN_LIMIT);
    }
    const ref: ContentRef = { product: item.product, kind: (state?.kind as ContentRef['kind']) ?? item.kind, id: item.contentId, ...(state?.parentId ? { parentId: state.parentId } : {}), ...(state?.spaceKey ? { spaceKey: state.spaceKey } : {}) };
    await scanNow(deps, ref, { reason: 'manual' });
    // A comment made before Plainsight was installed (or while its events were missed) has no result yet, so the
    // panel would show the work item clean while the comment hides something. Check those too.
    if (ref.kind === 'jira-description') {
      const ids = (await listCommentIds(deps.asApp.jira, ref.id, JIRA_RESCAN_COMMENTS).catch(warnOnly(`rescan: comments of ${ref.id}`))) ?? [];
      for (const id of ids) {
        if (await getState(deps.db, 'jira', id)) continue;
        await scanNow(deps, { product: 'jira', kind: 'jira-comment', id, parentId: ref.id, spaceKey: ref.spaceKey ?? ref.id.split('-')[0]!, title: `Comment on ${ref.id}` }, { reason: 'manual' });
      }
    }
    return { queued: true };
  },

  async getOverview(deps, ctx) {
    // Site-wide titles, links and authors of flagged items: console only, so a viewer can't read titles of pages they
    // can't open by calling this from the byline with devtools.
    const settings = await loadSettings(deps.kv);
    requireAdmin(ctx, settings);
    const now = deps.clock.now();
    const [counts, stats, recent, seedState, latest, seedProgress, savedSettings, callsToday, lastLive] = await Promise.all([
      countStates(deps.db), scanStats(deps.db, now - 7 * DAY_MS),
      listStates(deps.db, { levels: ['SUSPICIOUS', 'DANGEROUS'], limit: 5 }),
      deps.kv.get<seed.SeedState>(seed.SEED_STATE_KEY), deps.kv.get<string>(LATEST_BACKFILL_KEY),
      deps.kv.get<seed.SeedProgress>(seed.SEED_PROGRESS_KEY), deps.kv.get(SETTINGS_KEY), deps.kv.get<number>(budgetKey(utcDay(now))),
      deps.kv.get<NonNullable<BenchmarkView['live']>>(BENCH_LAST_KEY),
    ]);
    const progress = latest ? await deps.kv.get<BackfillProgress>(progressKey(latest)) : undefined;
    const keySeed = seedState?.pages.find((pg) => pg.title === GUIDE_PAGE_TITLE && (pg.kind ?? 'page') === 'page');
    const keyState = keySeed ? await getState(deps.db, 'confluence', keySeed.contentId) : undefined;
    const guide: OverviewView['guide'] = {
      ...(seedState ? { demoSpaceKey: seedState.spaceKey } : {}),
      ...(keyState?.url ? { keyPage: { title: GUIDE_PAGE_TITLE, url: keyState.url } } : {}),
      ...(lastLive ? { liveCheck: { ranAt: lastLive.ranAt, passed: lastLive.rows.filter((r) => r.pass).length, total: lastLive.rows.length } } : {}),
    };
    const view: OverviewView = {
      checklist: { demoLoaded: !!seedState, modeChosen: savedSettings !== undefined, anyScans: counts.total > 0 },
      stats: {
        scanned7d: stats.scanned, flagged: counts.flagged, quarantined: counts.quarantined, medianScanMs: stats.medianMs, p95ScanMs: stats.p95Ms,
        llmCallsToday: callsToday ?? 0, llmDailyCap: settings.llmDailyCap, llmEnabled: settings.llmEnabled,
      },
      recent: recent.map(queueRow), defaultMode: settings.defaultMode, guide,
      ...(progress ? { latestBackfill: backfillView(progress, now) } : {}),
      ...(seedProgress ? { seed: { status: seedProgress.status, created: seedProgress.created, total: seedProgress.total, ...(seedProgress.error ? { error: seedProgress.error } : {}) } } : {}),
    };
    return view;
  },

  async listQueue(deps, ctx, p) {
    const settings = await loadSettings(deps.kv);
    const role = baseRole(ctx, settings);
    const spaceKey = role === 'space-admin' ? ctx.extension?.space?.key : p.spaceKey;
    if (role === 'viewer') return { ok: false, error: 'The queue is for admins and reviewers.', status: 403 };
    const limit = Math.min(Math.max(intOr(p.limit, 25), 1), 100);
    const offset = Math.max(intOr(p.offset, 0), 0);
    const rows = await listStates(deps.db, {
      levels: p.levels?.length ? p.levels : ['SUSPICIOUS', 'DANGEROUS', 'UNKNOWN'],
      statuses: p.statuses?.length ? p.statuses : ['flagged', 'quarantined', 'ready_to_release', 'confirmed', 'unknown'],
      ...(spaceKey ? { spaceKey } : {}), limit: limit + 1, offset,
    });
    return { rows: rows.slice(0, limit).map(queueRow), offset, more: rows.length > limit };
  },

  async listSpaces(deps, ctx) {
    const settings = await loadSettings(deps.kv);
    requireAdmin(ctx, settings);
    const [spaces, counts] = await Promise.all([listSpaces(deps.asApp.confluence).catch((e) => warnOnly('listing Confluence spaces')(e) ?? []), countStates(deps.db)]);
    const byKey = new Map(counts.bySpace.map((s) => [s.spaceKey, s]));
    const keys = new Set([...spaces.map((s) => s.key), ...byKey.keys()]);
    return {
      rows: [...keys].sort().map((key) => ({
        spaceKey: key, ...(spaces.find((s) => s.key === key)?.name ? { name: spaces.find((s) => s.key === key)!.name } : {}),
        mode: modeFor(settings, key), modeIsDefault: !settings.modes[key], scanned: byKey.get(key)?.total ?? 0, flagged: byKey.get(key)?.flagged ?? 0,
      })),
    };
  },

  async getSpaceView(deps, ctx) {
    const settings = await loadSettings(deps.kv);
    const spaceKey = ctx.extension?.space?.key;
    if (!spaceKey) return { ok: false, error: 'No space in context.' };
    // The byline context carries the space too, so check the caller: titles of flagged pages they may not open.
    const canReview = await canReviewItem(deps, ctx, settings, { product: 'confluence', spaceKey });
    if (!canReview) throw new Forbidden('Only reviewers, admins of this space or Confluence admins can see its flagged items.');
    const rows = await listStates(deps.db, { spaceKey, levels: ['SUSPICIOUS', 'DANGEROUS', 'UNKNOWN'], statuses: ['flagged', 'quarantined', 'ready_to_release', 'confirmed', 'unknown'], limit: 50 });
    return { spaceKey, mode: modeFor(settings, spaceKey), modeIsDefault: !settings.modes[spaceKey], rows: rows.map(queueRow), canReview };
  },

  async getAudit(deps, ctx, p) {
    requireAdmin(ctx, await loadSettings(deps.kv));
    const rows = await listAudit(deps.db, 51, p.beforeSeq);
    const view: AuditRowView[] = rows.slice(0, 50).map((r) => ({ seq: r.seq, at: String(r.at), actor: r.actor, event: r.event, ...(r.product ? { product: r.product } : {}), ...(r.content_id ? { contentId: r.content_id } : {}), payload: r.payload }));
    return { rows: view, more: rows.length > 50 };
  },

  async verifyAudit(deps, ctx) {
    requireAdmin(ctx, await loadSettings(deps.kv));
    return verifyAudit(deps.db);
  },

  async getSettings(deps, ctx) {
    const settings = await loadSettings(deps.kv);
    requireAdmin(ctx, settings);
    return settingsView(settings);
  },

  async getBackfill(deps, ctx, p) {
    requireAdmin(ctx, await loadSettings(deps.kv)); // site-wide scan progress and space keys: console only
    const runId = p.runId ?? (await deps.kv.get<string>(LATEST_BACKFILL_KEY));
    const prog = runId ? await deps.kv.get<BackfillProgress>(progressKey(runId)) : undefined;
    return prog ? backfillView(prog, deps.clock.now()) : null;
  },

  /** Public on purpose: the shipped benchmark numbers are in the README too. */
  async getBenchmark(deps) {
    const live = await deps.kv.get<NonNullable<ResolverDefs['getBenchmark'][1]['live']>>(BENCH_LAST_KEY);
    return { shipped: SHIPPED_BENCHMARK, ...(live ? { live } : {}) };
  },

  async getIssueContext(deps, ctx, p) {
    const key = p.issueKey ?? ctx.extension?.issue?.key;
    if (!key || !/^[A-Z][A-Z0-9_]+-\d+$/.test(key)) return { ok: false, error: 'No work item in context.' };
    const settings = await loadSettings(deps.kv);
    const project = key.split('-')[0]!;
    const canReview = await canReviewItem(deps, ctx, settings, { product: 'jira', spaceKey: project });
    if (key !== ctx.extension?.issue?.key && !canReview) throw new Forbidden('You can only check the work item you have open.');
    const desc = await verdictView(deps, ctx, settings, { product: 'jira', contentId: key, kind: 'jira-description' });
    const comments = (await listStates(deps.db, { parentId: key, limit: 200 })).filter((s) => s.product === 'jira' && s.kind === 'jira-comment');
    // A quarantined comment is hidden from most viewers by Jira's comment visibility, so only reviewers see its quote.
    const items = [desc, ...(await Promise.all(comments.map((c) => verdictView(deps, ctx, settings, { product: 'jira', contentId: c.contentId, kind: c.kind }, c, { snippet: canReview }))))];
    return { issueKey: key, items, canReview };
  },

  release: (deps, ctx, p) => reviewWrite(deps, ctx, p, (actor) => release(deps, p.product, p.contentId, actor)),
  confirm: (deps, ctx, p) => reviewWrite(deps, ctx, p, (actor) => confirm(deps, p.product, p.contentId, actor)),
  markSafe: (deps, ctx, p) => reviewWrite(deps, ctx, p, (actor) => markSafe(deps, p.product, p.contentId, actor, typeof p.note === 'string' ? p.note : undefined)),

  async stripHidden(deps, ctx, p) {
    const settings = await loadSettings(deps.kv);
    const state = await getState(deps.db, p.product, p.contentId);
    try {
      const out = await stripHidden(deps, p, actorOf(ctx), async (page) => {
        if (ctx.accountId && (ctx.accountId === page.ownerId || ctx.accountId === page.authorId)) return true;
        return canReviewItem(deps, ctx, settings, { product: p.product, ...(state?.spaceKey ? { spaceKey: state.spaceKey } : {}) });
      });
      if (state) await scanNow(deps, refOf(state), { reason: 'manual' }).catch(warnOnly(`rescan after strip of ${state.product}:${state.contentId}`));
      return { ok: true, version: out.version, removed: out.removed.map((r) => ({ kind: r.kind, text: r.text, chars: r.chars })), left: out.left.map((l) => ({ ...l })) };
    } catch (e) {
      if (e instanceof ReviewError) return { ok: false, error: e.message, status: 400 };
      throw e;
    }
  },

  async bulkRelease(deps, ctx, p) {
    const items = Array.isArray(p.items) ? p.items.slice(0, 50) : [];
    const failed: { item: ItemKey; error: string }[] = [];
    let released = 0;
    for (const item of items) {
      const r = await reviewWrite(deps, ctx, item, (actor) => release(deps, item.product, item.contentId, actor)).catch((e: Error) => ({ ok: false as const, error: e.message }));
      if (r.ok) released++;
      else failed.push({ item, error: r.error });
    }
    return { ok: true, released, failed };
  },

  async saveSettings(deps, ctx, p) {
    const before = await loadSettings(deps.kv);
    requireAdmin(ctx, before);
    // Per-space modes change only through setSpaceMode: a form loaded earlier must not write back stale modes (8 Dec).
    const { modes: _ignored, ...patch } = { ...p } as Partial<Settings>;
    void _ignored;
    const after = await saveSettings(deps.kv, patch);
    const changed = (Object.keys(after) as (keyof Settings)[]).filter((k) => JSON.stringify(before[k]) !== JSON.stringify(after[k]));
    // D-038: a stricter mode applies to content already flagged, not only to the next edit.
    const rescans = changed.includes('defaultMode') || changed.includes('modes') ? await rescanForModeChange(deps, before, after) : 0;
    if (changed.length) await appendAudit(deps.db, { at: deps.clock.now(), actor: actorOf(ctx), event: 'settings_change', payload: { changed, ...(rescans ? { rescans } : {}) } });
    return { ok: true, settings: settingsView(after) };
  },

  async setSpaceMode(deps, ctx, p) {
    const settings = await loadSettings(deps.kv);
    if (!p.spaceKey || !/^[A-Za-z0-9_~-]{1,255}$/.test(p.spaceKey)) return { ok: false, error: 'Bad space key.' };
    requireSpaceOrAdmin(ctx, settings, p.spaceKey);
    const modes = { ...settings.modes };
    if (p.mode === 'default') delete modes[p.spaceKey];
    else if ((['observe', 'warn', 'quarantine'] as Mode[]).includes(p.mode)) modes[p.spaceKey] = p.mode;
    else return { ok: false, error: 'Mode must be observe, warn, quarantine or default.' };
    const after = await saveSettings(deps.kv, { modes });
    const rescans = await rescanForModeChange(deps, settings, after, p.spaceKey); // D-038
    await appendAudit(deps.db, { at: deps.clock.now(), actor: actorOf(ctx), event: 'mode_change', payload: { spaceKey: p.spaceKey, mode: p.mode, rescans } });
    return { ok: true };
  },

  async startBackfill(deps, ctx, p) {
    const settings = await loadSettings(deps.kv);
    // Space settings "Scan this space": a space admin scans that space only, whatever the payload asks for.
    const here = ctx.extension?.space?.key;
    if (baseRole(ctx, settings) === 'space-admin' && here) {
      requireSpaceOrAdmin(ctx, settings, here);
      return { ok: true, progress: backfillView(await startBackfill(deps, actorOf(ctx), [here]), deps.clock.now()) };
    }
    requireAdmin(ctx, settings);
    const keys = Array.isArray(p.spaceKeys) ? p.spaceKeys.filter((k) => typeof k === 'string' && /^[A-Za-z0-9_~-]{1,255}$/.test(k)).slice(0, 500) : undefined;
    return { ok: true, progress: backfillView(await startBackfill(deps, actorOf(ctx), keys), deps.clock.now()) };
  },

  async seedDemo(deps, ctx, p) {
    requireAdmin(ctx, await loadSettings(deps.kv));
    const r = await seed.seedDemo(deps, actorOf(ctx), { ...(typeof p.jiraProjectKey === 'string' ? { jiraProjectKey: p.jiraProjectKey } : {}) });
    return { ok: true, ...r };
  },

  async removeDemo(deps, ctx) {
    requireAdmin(ctx, await loadSettings(deps.kv));
    return { ok: true, ...(await seed.removeDemo(deps, actorOf(ctx))) };
  },

  async runLiveCheck(deps, ctx) {
    requireAdmin(ctx, await loadSettings(deps.kv));
    const live = await seed.runLiveCheck(deps);
    await deps.kv.set(BENCH_LAST_KEY, live);
    return live;
  },

  async recordProbe(deps, ctx, p) {
    requireAdmin(ctx, await loadSettings(deps.kv));
    return { ok: true, ...(await recordProbeBatch(deps, typeof p.offset === 'number' ? p.offset : 0)) };
  },

  async getProbeReport(deps, ctx) {
    requireAdmin(ctx, await loadSettings(deps.kv));
    return probeReport(deps);
  },
};

/** Run a handler with schema check and uniform error mapping. */
export async function dispatch<N extends ResolverName>(name: N, deps: Deps, ctx: ResolverContext, payload: unknown): Promise<Res<N>> {
  try {
    await ensureSchema(deps.migrations, deps.kv);
    const p = (payload && typeof payload === 'object' ? payload : {}) as Req<N>;
    return await HANDLERS[name](deps, ctx, p);
  } catch (e) {
    // The user hasn't allowed the app to act as them yet: let it reach the platform, which shows the consent prompt.
    if (needsAuthentication(e)) throw e;
    if (e instanceof Forbidden) return { ok: false, error: e.message, status: 403 };
    if (e instanceof ReviewError || e instanceof seed.NotAvailable || e instanceof ProbeError) return { ok: false, error: e.message, status: 409 };
    console.error(`resolver ${name} failed`, e);
    // The message can carry SQL, routes or response bodies: keep it in the logs, not in the UI.
    return { ok: false, error: 'Something went wrong. Try again; if it keeps failing, an admin can check the app logs.', status: 500 };
  }
}

/** Forge's asUser consent error (`NEEDS_AUTHENTICATION_ERR`), however the SDK version shapes it. */
export function needsAuthentication(e: unknown): boolean {
  const x = e as { name?: unknown; code?: unknown; message?: unknown } | null;
  return !!x && [x.name, x.code, x.message].some((v) => typeof v === 'string' && v.includes('NEEDS_AUTHENTICATION_ERR'));
}
