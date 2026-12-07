// Scan worker (§9.1): fetch asApp → skip if unchanged → scan → policy → execute idempotently → persist → audit.

import type { ContentRef, ScanResult } from '../../shared/types';
import { LABEL_PREFIX } from '../../shared/brand';
import { ENGINE_VERSION } from '../../engine/version';
import { contentHash } from '../../engine/index';
import { planActions } from '../../engine/policy';
import { explain } from '../../engine/explain';
import type { Deps } from '../deps';
import { loadSettings, modeFor } from '../store/settings';
import { forgetWithChildren, getState, touchState, upsertState, type ContentState } from '../store/content-state';
import { replaceFindings } from '../store/findings';
import { recordScan } from '../store/scans';
import { isAllowlisted } from '../store/allowlist';
import { appendAuditBestEffort } from '../store/audit';
import { ensureSchema } from '../store/migrations';
import { appAccountId, authorTrust } from '../adapters/users';
import { executePlan } from '../policy-exec';
import { buildScanContext, fetchFor, runScan, siteBaseUrl } from '../scan-service';
import { attribute } from '../attribution';
import { MAX_RETRIES, retryDelay, type ScanJob } from './jobs';
import { warnOnly } from '../log';

/** KVS key for the provenance of an item's latest edit (author, trust, stealth edit), read by Inspect. */
export const provenanceKey = (product: string, contentId: string) => `prov:${product}:${contentId}`;

export type WorkerOutcome =
  | { kind: 'skipped'; reason: 'unchanged' | 'own-content' | 'trashed' }
  | { kind: 'retry'; retryCount: number }
  | { kind: 'scanned'; result: ScanResult; status: string; actions: string[]; failed: { type: string; detail: string }[] };

export async function processScanJob(deps: Deps, job: ScanJob): Promise<WorkerOutcome> {
  await ensureSchema(deps.migrations, deps.kv);
  const now = () => deps.clock.now();
  const settings = await loadSettings(deps.kv);
  const fetched = await fetchFor(deps, deps.asApp, job.ref);
  const raw = fetched.raw;
  const ref: ContentRef = raw.ref;
  // In the trash (a plain GET still answers 200): forget it like a trash event would (D-028). A 404 is kept as UNKNOWN.
  if (fetched.trashed) {
    await forgetWithChildren(deps.db, ref.product, ref.id);
    return { kind: 'skipped', reason: 'trashed' };
  }

  if (raw.readError === 'rate-limited' || raw.readError === 'error') {
    const n = (job.retryCount ?? 0) + 1;
    if (n <= MAX_RETRIES) {
      await deps.scanQueue.push([{ body: { ...job, retryCount: n }, delayInSeconds: retryDelay(n) }]);
      return { kind: 'retry', retryCount: n };
    }
  }

  const prev = await getState(deps.db, ref.product, ref.id);
  const hash = contentHash(raw);
  if (!job.force && !raw.readError && prev && prev.contentHash === hash && prev.engineVersion === ENGINE_VERSION) {
    if (job.reason === 'nightly') await touchState(deps.db, ref.product, ref.id, now());
    return { kind: 'skipped', reason: 'unchanged' };
  }

  const appId = await appAccountId(deps.kv, deps.asApp);
  const trust = await authorTrust(deps.asApp, ref.product, fetched.authorId, { reviewers: settings.reviewers, ...(appId ? { appAccountId: appId } : {}) });
  const mode = modeFor(settings, ref.spaceKey);
  const baseUrl = await siteBaseUrl(deps);
  const ctx = buildScanContext(settings, { mode, trust, ...(prev ? { prev } : {}), labels: fetched.labels, ...(baseUrl ? { baseUrl } : {}) });
  const detailed = await runScan(deps, settings, raw, ctx);
  const result = detailed.result;

  // Version attribution (§9.5): who introduced the top finding. Best effort, 20 s budget.
  if (ref.product === 'confluence' && ref.kind === 'page' && result.findings.length && result.rationale.level !== 'SAFE') {
    const prov = await attribute(deps, ref, result, detailed.segments).catch(warnOnly(`provenance for ${ref.product}:${ref.id}`));
    if (prov) await deps.kv.set(provenanceKey(ref.product, ref.id), { stealthEdit: false, trust, ...prov });
    if (prov) result.rationale.provenance = { stealthEdit: false, ...result.rationale.provenance, ...prov, trust: result.rationale.provenance?.trust ?? trust };
  }

  const allow = await isAllowlisted(deps.db, ref.product, ref.id, result.contentHash, ENGINE_VERSION);
  let status: ContentState['status'];
  let actions: string[] = [];
  let failed: { type: string; detail: string }[] = [];
  let snapshot: unknown;
  let commentId: string | undefined;
  if (allow) {
    status = 'allowlisted';
  } else {
    const ownLabels = fetched.labels.filter((l) => l.startsWith(`${LABEL_PREFIX}-`));
    const plan = planActions(result.rationale, mode, trust, {
      labels: ownLabels,
      quarantined: prev?.status === 'quarantined',
      contentChanged: !!prev && prev.contentHash !== result.contentHash,
    });
    // Re-explain with the plan so the action line says what was done (§8.10).
    result.explanation = (deps.explain ?? explain)({ rationale: result.rationale, findings: result.findings, plan, ref });
    const exec = await executePlan(
      { db: deps.db, asApp: deps.asApp, now, reviewers: settings.reviewers, ...(appId ? { appAccountId: appId } : {}) },
      { plan, ref, result, containerId: fetched.containerId, ...(fetched.authorId ? { authorId: fetched.authorId } : {}), ...(prev ? { prev } : {}) },
    );
    status = exec.status;
    actions = exec.done;
    failed = exec.failed;
    snapshot = exec.restrictionSnapshot;
    commentId = exec.notifyCommentId;
  }

  await upsertState(
    deps.db,
    {
      ref, result, status, now: now(), authorTrust: trust,
      ...(fetched.authorId ? { authorId: fetched.authorId } : {}),
      ...(snapshot !== undefined ? { restrictionSnapshot: snapshot } : {}),
      ...(commentId ? { notifyCommentId: commentId } : {}),
    },
    prev,
  );
  await replaceFindings(deps.db, ref.product, ref.id, result.contentHash, result.findings, detailed.segments, now());
  await recordScan(deps.db, ref, result, job.reason, now(), job.eventAt);
  if (status === 'flagged' && prev?.status !== status) {
    // Quarantines are audited by policy-exec when the restriction lands.
    await appendAuditBestEffort(deps.db, { at: now(), actor: 'app', event: 'flag', product: ref.product, contentId: ref.id, payload: { level: result.rationale.level, reasons: result.rationale.reasons.slice(0, 4), mode } });
  }
  return { kind: 'scanned', result, status, actions, failed };
}
