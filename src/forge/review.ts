// Human review actions (§8.9): Release, Confirm malicious, Mark safe (this version). Authorization is checked by the
// caller (resolvers/authz.ts) before any of these run. Every action is audited.

import type { ContentRef } from '../shared/types';
import { LABELS } from '../shared/brand';
import { ENGINE_VERSION } from '../engine/version';
import type { Deps } from './deps';
import { getState, setStatus, type ContentState } from './store/content-state';
import { addAllowlist } from './store/allowlist';
import { appendAudit } from './store/audit';
import * as cf from './adapters/confluence';
import * as jira from './adapters/jira';
import type { RestrictionSnapshot } from './adapters/confluence';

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
