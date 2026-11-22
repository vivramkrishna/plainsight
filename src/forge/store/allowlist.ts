// Allowlist bound to (contentId, contentHash, engineVersion) (§8.9): any edit invalidates it.

import type { SqlPort } from '../platform/ports';
import { clip, toSqlTime } from './sql-util';

export async function isAllowlisted(db: SqlPort, product: string, contentId: string, contentHash: string, engineVersion: string): Promise<{ by: string; at: string } | undefined> {
  const rows = await db.query<{ approved_by: string; approved_at: string }>(
    'SELECT approved_by, approved_at FROM allowlist WHERE product = ? AND content_id = ? AND content_hash = ? AND engine_version = ?',
    [product, contentId, contentHash, engineVersion],
  );
  return rows[0] ? { by: rows[0].approved_by, at: String(rows[0].approved_at) } : undefined;
}

export async function addAllowlist(db: SqlPort, product: string, contentId: string, contentHash: string, engineVersion: string, by: string, now: number, note?: string): Promise<void> {
  await db.execute(
    'REPLACE INTO allowlist (product, content_id, content_hash, engine_version, approved_by, approved_at, note) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [product, contentId, contentHash, engineVersion, by, toSqlTime(now), clip(note ?? null, 512)],
  );
}
