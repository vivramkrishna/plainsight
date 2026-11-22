// findings repository (§10.1). Stored spans are capped (I-12, done in makeFinding) and secret-masked.

import type { Finding, Segment } from '../../shared/types';
import { maskSecrets } from '../../shared/secret-mask';
import type { SqlPort } from '../platform/ports';
import type { FindingRow } from './migrations';
import { clip, toSqlTime } from './sql-util';

export interface StoredFinding {
  id: string;
  family: string;
  ruleId: string;
  signal: string;
  severity: string;
  channel: string;
  matched: string;
  raw?: string;
  location?: string;
  language?: string;
  note?: string;
  source: string;
  createdAt: string;
}

export async function replaceFindings(
  db: SqlPort,
  product: string,
  contentId: string,
  contentHash: string,
  findings: readonly Finding[],
  segments: readonly Segment[],
  now: number,
): Promise<void> {
  await db.execute('DELETE FROM findings WHERE product = ? AND content_id = ?', [product, contentId]);
  if (!findings.length) return;
  const paths = new Map(segments.map((s) => [s.id, s.path]));
  const at = toSqlTime(now);
  // One multi-row INSERT per 50 findings keeps each request well under the 1 MiB statement limit.
  for (let i = 0; i < findings.length; i += 50) {
    const batch = findings.slice(i, i + 50);
    const params: unknown[] = [];
    for (const f of batch) {
      params.push(
        f.id, product, contentId, contentHash, f.family, clip(f.ruleId, 48), f.signal, f.severity, f.channel,
        clip(maskSecrets(f.matched), 280), clip(f.raw ? maskSecrets(f.raw) : null, 120), clip(paths.get(f.segmentId) ?? null, 255),
        clip(f.language ?? null, 16), clip(f.note ? maskSecrets(f.note) : null, 255), f.source, at,
      );
    }
    await db.execute(
      `INSERT IGNORE INTO findings (id, product, content_id, content_hash, family, rule_id, signal_code, severity, channel, matched, raw_preview,
        location, language, note, source, created_at) VALUES ${batch.map(() => '(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').join(', ')}`,
      params,
    );
  }
}

export async function listFindings(db: SqlPort, product: string, contentId: string): Promise<StoredFinding[]> {
  const rows = await db.query<FindingRow>('SELECT * FROM findings WHERE product = ? AND content_id = ? ORDER BY created_at, id LIMIT 200', [product, contentId]);
  return rows.map((r) => ({
    id: r.id, family: r.family, ruleId: r.rule_id, signal: r.signal_code, severity: r.severity, channel: r.channel, matched: r.matched ?? '',
    raw: r.raw_preview ?? undefined, location: r.location ?? undefined, language: r.language ?? undefined, note: r.note ?? undefined,
    source: r.source, createdAt: String(r.created_at),
  }));
}

export async function purgeFindings(db: SqlPort, olderThan: number): Promise<number> {
  const r = await db.execute('DELETE FROM findings WHERE created_at < ? LIMIT 500', [toSqlTime(olderThan)]);
  return r.affectedRows;
}
