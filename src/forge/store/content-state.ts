// content_state repository (§10.1): the latest verdict and quarantine status per item.

import type { ContentRef, Level, ScanResult, Trust } from '../../shared/types';
import type { SqlPort } from '../platform/ports';
import type { ContentStateRow, ContentStatus } from './migrations';
import { clip, fromSqlTime, parseJson, toSqlTime } from './sql-util';

export interface ContentState {
  product: string;
  contentId: string;
  kind: string;
  parentId?: string;
  spaceKey?: string;
  title?: string;
  url?: string;
  version?: number;
  level: Level;
  status: ContentStatus;
  reasons: string[];
  headline?: string;
  contentHash?: string;
  visibleHash?: string;
  hiddenHash?: string;
  engineVersion?: string;
  authorId?: string;
  authorTrust?: Trust;
  restrictionSnapshot?: unknown;
  notifyCommentId?: string;
  firstFlaggedAt?: number;
  updatedAt: number;
}

export function fromRow(r: ContentStateRow): ContentState {
  const opt = <T>(v: T | null | undefined) => (v === null || v === undefined ? undefined : v);
  return {
    product: r.product,
    contentId: r.content_id,
    kind: r.kind,
    parentId: opt(r.parent_id),
    spaceKey: opt(r.space_key),
    title: opt(r.title),
    url: opt(r.url),
    version: opt(r.version) ?? undefined,
    level: r.level as Level,
    status: r.status,
    reasons: parseJson<string[]>(r.reasons, []),
    headline: opt(r.headline),
    contentHash: opt(r.content_hash),
    visibleHash: opt(r.visible_hash),
    hiddenHash: opt(r.hidden_hash),
    engineVersion: opt(r.engine_version),
    authorId: opt(r.author_id),
    authorTrust: opt(r.author_trust) as Trust | undefined,
    restrictionSnapshot: parseJson<unknown>(r.restriction_snapshot, undefined),
    notifyCommentId: opt(r.notify_comment_id),
    firstFlaggedAt: fromSqlTime(r.first_flagged_at),
    updatedAt: fromSqlTime(r.updated_at) ?? 0,
  };
}

export async function getState(db: SqlPort, product: string, contentId: string): Promise<ContentState | undefined> {
  const rows = await db.query<ContentStateRow>('SELECT * FROM content_state WHERE product = ? AND content_id = ?', [product, contentId]);
  return rows[0] ? fromRow(rows[0]) : undefined;
}

export interface UpsertInput {
  ref: ContentRef;
  result: Pick<ScanResult, 'contentHash' | 'visibleHash' | 'hiddenHash' | 'engineVersion' | 'rationale' | 'explanation'>;
  status: ContentStatus;
  authorId?: string;
  authorTrust?: Trust;
  restrictionSnapshot?: unknown;
  notifyCommentId?: string;
  now: number;
}

/** Insert or replace the row; keeps first_flagged_at, the restriction snapshot and the comment id from before. */
export async function upsertState(db: SqlPort, input: UpsertInput, prev?: ContentState): Promise<ContentState> {
  const { ref, result, now } = input;
  const level = result.rationale.level;
  const flagged = level === 'SUSPICIOUS' || level === 'DANGEROUS';
  const firstFlagged = prev?.firstFlaggedAt ?? (flagged ? now : undefined);
  const snapshot = input.restrictionSnapshot !== undefined ? input.restrictionSnapshot : prev?.restrictionSnapshot;
  const comment = input.notifyCommentId ?? prev?.notifyCommentId;
  const row = [
    ref.product, ref.id, ref.kind, ref.parentId ?? null, ref.spaceKey ?? null, clip(ref.title, 512), clip(ref.url, 1024), ref.version ?? null,
    level, input.status, JSON.stringify(result.rationale.reasons), clip(result.explanation.headline, 255),
    result.contentHash, result.visibleHash, result.hiddenHash, result.engineVersion,
    input.authorId ?? prev?.authorId ?? null, input.authorTrust ?? prev?.authorTrust ?? null,
    snapshot === undefined ? null : JSON.stringify(snapshot), comment ?? null,
    firstFlagged !== undefined ? toSqlTime(firstFlagged) : null, toSqlTime(now),
  ];
  await db.execute(
    `REPLACE INTO content_state (product, content_id, kind, parent_id, space_key, title, url, version, level, status, reasons, headline,
      content_hash, visible_hash, hidden_hash, engine_version, author_id, author_trust, restriction_snapshot, notify_comment_id,
      first_flagged_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    row,
  );
  return {
    product: ref.product, contentId: ref.id, kind: ref.kind, parentId: ref.parentId, spaceKey: ref.spaceKey, title: ref.title, url: ref.url,
    version: ref.version, level, status: input.status, reasons: [...result.rationale.reasons], headline: result.explanation.headline,
    contentHash: result.contentHash, visibleHash: result.visibleHash, hiddenHash: result.hiddenHash, engineVersion: result.engineVersion,
    authorId: input.authorId ?? prev?.authorId, authorTrust: input.authorTrust ?? prev?.authorTrust, restrictionSnapshot: snapshot,
    notifyCommentId: comment, firstFlaggedAt: firstFlagged, updatedAt: now,
  };
}

export async function setStatus(db: SqlPort, product: string, contentId: string, status: ContentStatus, now: number, extra: { restrictionSnapshot?: null } = {}): Promise<void> {
  if (extra.restrictionSnapshot === null) {
    await db.execute('UPDATE content_state SET status = ?, restriction_snapshot = NULL, updated_at = ? WHERE product = ? AND content_id = ?', [status, toSqlTime(now), product, contentId]);
  } else {
    await db.execute('UPDATE content_state SET status = ?, updated_at = ? WHERE product = ? AND content_id = ?', [status, toSqlTime(now), product, contentId]);
  }
}

/** Drop everything Plainsight holds about an item that no longer exists (state, findings, action records). */
export async function forgetContent(db: SqlPort, product: string, contentId: string): Promise<void> {
  for (const table of ['findings', 'actions', 'content_state']) await db.execute(`DELETE FROM ${table} WHERE product = ? AND content_id = ?`, [product, contentId]);
}

/** forgetContent for a page or blog post and the comments and attachments recorded under it. */
export async function forgetWithChildren(db: SqlPort, product: string, contentId: string): Promise<void> {
  const children = await db.query<{ content_id: string }>('SELECT content_id FROM content_state WHERE product = ? AND parent_id = ?', [product, contentId]);
  for (const id of [contentId, ...children.map((c) => c.content_id)]) await forgetContent(db, product, id);
}

/** Record that an unchanged item was checked again (nightly recheck), so the oldest-first recheck rotates. */
export async function touchState(db: SqlPort, product: string, contentId: string, now: number): Promise<void> {
  await db.execute('UPDATE content_state SET updated_at = ? WHERE product = ? AND content_id = ?', [toSqlTime(now), product, contentId]);
}

export async function setSnapshot(db: SqlPort, product: string, contentId: string, snapshot: unknown): Promise<void> {
  await db.execute('UPDATE content_state SET restriction_snapshot = ? WHERE product = ? AND content_id = ?', [JSON.stringify(snapshot), product, contentId]);
}

export async function setNotifyComment(db: SqlPort, product: string, contentId: string, commentId: string): Promise<void> {
  await db.execute('UPDATE content_state SET notify_comment_id = ? WHERE product = ? AND content_id = ?', [commentId, product, contentId]);
}

export interface ListFilter {
  levels?: Level[];
  statuses?: ContentStatus[];
  spaceKey?: string;
  /** Children of one item (Jira comments of a work item, Confluence comments of a page). */
  parentId?: string;
  limit?: number;
  offset?: number;
}

export async function listStates(db: SqlPort, f: ListFilter = {}): Promise<ContentState[]> {
  const where: string[] = [];
  const params: unknown[] = [];
  if (f.levels?.length) {
    where.push(`level IN (${f.levels.map(() => '?').join(', ')})`);
    params.push(...f.levels);
  }
  if (f.statuses?.length) {
    where.push(`status IN (${f.statuses.map(() => '?').join(', ')})`);
    params.push(...f.statuses);
  }
  if (f.spaceKey) {
    where.push('space_key = ?');
    params.push(f.spaceKey);
  }
  if (f.parentId) {
    where.push('parent_id = ?');
    params.push(f.parentId);
  }
  const limit = Math.min(Math.max(f.limit ?? 50, 1), 200);
  const offset = Math.max(f.offset ?? 0, 0);
  const rows = await db.query<ContentStateRow>(
    `SELECT * FROM content_state${where.length ? ` WHERE ${where.join(' AND ')}` : ''} ORDER BY updated_at DESC LIMIT ${limit} OFFSET ${offset}`,
    params,
  );
  return rows.map(fromRow);
}

/** Items whose stored engine version is not the current one (nightly re-scan after rule upgrades, §9.2). */
export async function listStale(db: SqlPort, engineVersion: string, limit: number): Promise<ContentState[]> {
  const rows = await db.query<ContentStateRow>(
    `SELECT * FROM content_state WHERE engine_version IS NULL OR engine_version <> ? ORDER BY updated_at ASC LIMIT ${Math.min(Math.max(limit, 1), 500)}`,
    [engineVersion],
  );
  return rows.map(fromRow);
}

/** Open items (flagged, quarantined, ready to release) not touched since `before`, oldest first: the nightly recheck. */
export async function listOpenUntouched(db: SqlPort, before: number, limit: number): Promise<ContentState[]> {
  const rows = await db.query<ContentStateRow>(
    `SELECT * FROM content_state WHERE status IN (?, ?, ?) AND updated_at < ? ORDER BY updated_at ASC LIMIT ${Math.min(Math.max(limit, 1), 500)}`,
    ['flagged', 'quarantined', 'ready_to_release', toSqlTime(before)],
  );
  return rows.map(fromRow);
}

export interface StateCounts {
  total: number;
  flagged: number;
  quarantined: number;
  bySpace: { spaceKey: string; total: number; flagged: number }[];
}

export async function countStates(db: SqlPort): Promise<StateCounts> {
  const [tot] = await db.query<{ total: number; flagged: number; quarantined: number }>(
    `SELECT COUNT(*) AS total,
      SUM(CASE WHEN level IN ('SUSPICIOUS', 'DANGEROUS') AND status NOT IN ('released', 'allowlisted') THEN 1 ELSE 0 END) AS flagged,
      SUM(CASE WHEN status = 'quarantined' THEN 1 ELSE 0 END) AS quarantined FROM content_state`,
  );
  const spaces = await db.query<{ space_key: string; total: number; flagged: number }>(
    `SELECT space_key, COUNT(*) AS total, SUM(CASE WHEN level IN ('SUSPICIOUS', 'DANGEROUS') THEN 1 ELSE 0 END) AS flagged
      FROM content_state WHERE space_key IS NOT NULL GROUP BY space_key ORDER BY space_key LIMIT 500`,
  );
  return {
    total: Number(tot?.total ?? 0),
    flagged: Number(tot?.flagged ?? 0),
    quarantined: Number(tot?.quarantined ?? 0),
    bySpace: spaces.map((s) => ({ spaceKey: s.space_key, total: Number(s.total), flagged: Number(s.flagged ?? 0) })),
  };
}
