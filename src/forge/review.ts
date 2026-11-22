// Human review actions (§8.9): Release, Confirm malicious, Mark safe (this version). Authorization is checked by the
// caller (resolvers/authz.ts) before any of these run. Every action is audited.

import type { ContentRef } from '../shared/types';
import { LABELS } from '../shared/brand';
import { ENGINE_VERSION } from '../engine/version';
import type { Deps } from './deps';
import { getState, setStatus, type ContentState } from './store/content-state';
import { addAllowlist } from './store/allowlist';
import { appendAudit } from './store/audit';
import { clearActions } from './store/actions';
import * as cf from './adapters/confluence';
import * as jira from './adapters/jira';
import type { RestrictionSnapshot } from './adapters/confluence';
import { getForEdit, updateContent } from './adapters/confluence-write';
import { stripHiddenStorage, type LeftItem, type StrippedItem } from '../engine/strip';
import { PRODUCT_NAME } from '../shared/brand';

export class ReviewError extends Error {}

async function stateOrThrow(deps: Deps, product: string, contentId: string): Promise<ContentState> {
  const s = await getState(deps.db, product, contentId);
  if (!s) throw new ReviewError('This item has not been scanned.');
  return s;
}

function containerOf(s: ContentState): string {
  if (s.product === 'jira') return s.kind === 'jira-comment' ? s.parentId ?? s.contentId : s.contentId;
  return s.kind === 'page' || s.kind === 'blogpost' ? s.contentId : s.parentId ?? s.contentId;
}

async function undoQuarantine(deps: Deps, s: ContentState): Promise<void> {
  const container = containerOf(s);
  await clearActions(deps.db, s.product, s.contentId);
  if (s.product === 'confluence') {
    if (s.status === 'quarantined' || s.status === 'ready_to_release' || s.status === 'confirmed') {
      const snap = s.restrictionSnapshot as RestrictionSnapshot | undefined;
      if (snap && 'read' in snap) await cf.restoreRestrictions(deps.asApp.confluence, container, snap);
    }
    await cf.removeLabel(deps.asApp.confluence, container, LABELS.quarantined);
    await cf.removeLabel(deps.asApp.confluence, container, LABELS.flagged);
  } else if (s.product === 'jira') {
    const snap = s.restrictionSnapshot as { jiraVisibility?: { type: string; value: string } | null } | undefined;
    if (s.kind === 'jira-comment' && snap && 'jiraVisibility' in snap) await jira.restoreCommentVisibility(deps.asApp.jira, s.parentId!, s.contentId, snap.jiraVisibility ?? null);
    await jira.removeIssueLabel(deps.asApp.jira, container, LABELS.quarantined).catch(() => undefined);
    await jira.removeIssueLabel(deps.asApp.jira, container, LABELS.flagged).catch(() => undefined);
  }
}

export async function release(deps: Deps, product: string, contentId: string, actor: string): Promise<ContentState['status']> {
  const s = await stateOrThrow(deps, product, contentId);
  await undoQuarantine(deps, s);
  await setStatus(deps.db, product, contentId, 'released', deps.clock.now(), { restrictionSnapshot: null });
  await appendAudit(deps.db, { at: deps.clock.now(), actor, event: 'release', product, contentId, payload: { from: s.status, level: s.level } });
  return 'released';
}

export async function confirm(deps: Deps, product: string, contentId: string, actor: string): Promise<ContentState['status']> {
  const s = await stateOrThrow(deps, product, contentId);
  await setStatus(deps.db, product, contentId, 'confirmed', deps.clock.now());
  await appendAudit(deps.db, { at: deps.clock.now(), actor, event: 'confirm', product, contentId, payload: { level: s.level, contentHash: s.contentHash } });
  return 'confirmed';
}

/** Allowlist bound to the current content hash and engine version; any edit re-scans normally (§8.9). */
export async function markSafe(deps: Deps, product: string, contentId: string, actor: string, note?: string): Promise<ContentState['status']> {
  const s = await stateOrThrow(deps, product, contentId);
  if (!s.contentHash) throw new ReviewError('No content hash recorded; rescan first.');
  await addAllowlist(deps.db, product, contentId, s.contentHash, s.engineVersion ?? ENGINE_VERSION, actor, deps.clock.now(), note);
  await undoQuarantine(deps, s);
  await setStatus(deps.db, product, contentId, 'allowlisted', deps.clock.now(), { restrictionSnapshot: null });
  await appendAudit(deps.db, { at: deps.clock.now(), actor, event: 'allowlist', product, contentId, payload: { contentHash: s.contentHash, engineVersion: s.engineVersion ?? ENGINE_VERSION } });
  return 'allowlisted';
}

export function refOf(s: ContentState): ContentRef {
  return { product: s.product as ContentRef['product'], kind: s.kind as ContentRef['kind'], id: s.contentId, ...(s.parentId ? { parentId: s.parentId } : {}), ...(s.spaceKey ? { spaceKey: s.spaceKey } : {}) };
}

export interface StripOutcome {
  version: number;
  removed: StrippedItem[];
  left: LeftItem[];
}

/**
 * Strip hidden content (P2-4): a new page version written AS THE USER, so Confluence enforces edit permission and the
 * change shows in page history under their name (reversible with "Restore this version"). Only content no reader
 * can see is removed (engine/strip.ts). `isOwnerOrReviewer` is decided by the caller from the fetched page.
 */
export async function stripHidden(
  deps: Deps,
  item: { product: string; contentId: string },
  actor: string,
  authorize: (page: { ownerId?: string; authorId?: string }) => Promise<boolean>,
): Promise<StripOutcome> {
  if (item.product !== 'confluence') throw new ReviewError('Strip works on Confluence pages and blog posts only.');
  if (!deps.asUser) throw new ReviewError('Strip needs your permission to edit the page; open it from the page itself.');
  const s = await stateOrThrow(deps, item.product, item.contentId);
  if (s.kind !== 'page' && s.kind !== 'blogpost') throw new ReviewError('Strip works on Confluence pages and blog posts only.');
  const page = await getForEdit(deps.asUser.confluence, s.kind, item.contentId);
  if (!(await authorize(page))) throw new ReviewError('Only the page owner, reviewers or admins can strip hidden content.');
  const r = stripHiddenStorage(page.storage);
  if (!r.changed) throw new ReviewError(r.left.length ? 'Nothing could be removed automatically; see what is left in place.' : 'No hidden content to remove.');
  const message = `${PRODUCT_NAME} removed ${r.removed.length} hidden item${r.removed.length === 1 ? '' : 's'} (restore from page history if needed)`;
  const version = await updateContent(deps.asUser.confluence, page, r.storage, message);
  await appendAudit(deps.db, {
    at: deps.clock.now(),
    actor,
    event: 'strip',
    product: item.product,
    contentId: item.contentId,
    payload: { fromVersion: page.version, toVersion: version, removed: r.removed.map((x) => ({ kind: x.kind, chars: x.chars })), left: r.left.length, level: s.level },
  });
  return { version, removed: r.removed, left: r.left };
}
