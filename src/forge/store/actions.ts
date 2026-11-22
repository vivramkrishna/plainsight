// actions table (§9.4): idempotency keys for executed side effects.

import { sha256Hex } from '../../shared/hash';
import type { SqlPort } from '../platform/ports';
import { clip, toSqlTime } from './sql-util';

export type ActionOutcome = 'done' | 'failed' | 'skipped';

/** sha256(ref.id + action.type + contentHash + level) (§9.4). */
export function actionKey(contentId: string, type: string, contentHash: string, level: string): string {
  return sha256Hex(`${contentId}\u0000${type}\u0000${contentHash}\u0000${level}`);
}

export async function wasDone(db: SqlPort, key: string): Promise<boolean> {
  const rows = await db.query<{ outcome: string }>('SELECT outcome FROM actions WHERE action_key = ?', [key]);
  return rows[0]?.outcome === 'done';
}

export async function recordAction(db: SqlPort, key: string, product: string, contentId: string, type: string, outcome: ActionOutcome, detail: string | undefined, now: number): Promise<void> {
  await db.execute(
    'REPLACE INTO actions (action_key, product, content_id, action_type, outcome, detail, executed_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [key, product, contentId, type, outcome, clip(detail ?? null, 512), toSqlTime(now)],
  );
}

export async function listActions(db: SqlPort, product: string, contentId: string): Promise<{ type: string; outcome: string; detail?: string; at: string }[]> {
  const rows = await db.query<{ action_type: string; outcome: string; detail: string | null; executed_at: string }>(
    'SELECT action_type, outcome, detail, executed_at FROM actions WHERE product = ? AND content_id = ? ORDER BY executed_at DESC LIMIT 50',
    [product, contentId],
  );
  return rows.map((r) => ({ type: r.action_type, outcome: r.outcome, detail: r.detail ?? undefined, at: String(r.executed_at) }));
}

export async function purgeActions(db: SqlPort, olderThan: number): Promise<number> {
  return (await db.execute('DELETE FROM actions WHERE executed_at < ? LIMIT 500', [toSqlTime(olderThan)])).affectedRows;
}

/**
 * Forget executed actions for one item. Called when a human releases it or marks it safe: otherwise a later scan of
 * the same content would see the old `restrict` as done and record "quarantined" for a page that is no longer
 * restricted.
 */
export async function clearActions(db: SqlPort, product: string, contentId: string): Promise<number> {
  return (await db.execute('DELETE FROM actions WHERE product = ? AND content_id = ?', [product, contentId])).affectedRows;
}

