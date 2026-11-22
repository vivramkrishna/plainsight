// Append-only, hash-chained audit log (§10.1). hash = sha256(prev_hash + canonical_json(row without hash)).
// Writers serialize on the chain head: prev_hash is UNIQUE, so a racing append fails and retries on the new head.

import { canonicalJson, sha256Hex } from '../../shared/hash';
import type { SqlPort } from '../platform/ports';
import type { AuditRow } from './migrations';
import { fromSqlTime, parseJson, toSqlTime } from './sql-util';

export type AuditEvent =
  | 'quarantine' | 'flag' | 'release' | 'confirm' | 'allowlist' | 'settings_change' | 'mode_change' | 'seed' | 'seed_remove'
  | 'backfill' | 'restrict_failed' | 'rescan' | 'strip';

export const GENESIS = '0'.repeat(64);

export interface AuditEntry {
  at: number;
  actor: string;
  event: AuditEvent;
  product?: string;
  contentId?: string;
  payload?: Record<string, unknown>;
}

export function chainHash(prevHash: string, e: { at: string; actor: string; event: string; product: string | null; content_id: string | null; payload: unknown }): string {
  return sha256Hex(prevHash + canonicalJson({ at: e.at, actor: e.actor, event: e.event, product: e.product, content_id: e.content_id, payload: e.payload ?? null }));
}

export async function appendAudit(db: SqlPort, entry: AuditEntry, attempts = 5): Promise<string> {
  const row = {
    at: toSqlTime(entry.at),
    actor: entry.actor.slice(0, 128),
    event: entry.event,
    product: entry.product ?? null,
    content_id: entry.contentId ?? null,
    payload: entry.payload ?? null,
  };
  for (let i = 0; ; i++) {
    const head = await db.query<{ hash: string }>('SELECT hash FROM audit_log ORDER BY seq DESC LIMIT 1');
    const prev = head[0]?.hash ?? GENESIS;
    const hash = chainHash(prev, row);
    try {
      await db.execute(
        'INSERT INTO audit_log (at, actor, event, product, content_id, payload, prev_hash, hash) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        [row.at, row.actor, row.event, row.product, row.content_id, row.payload === null ? null : canonicalJson(row.payload), prev, hash],
      );
      return hash;
    } catch (e) {
      if (i + 1 >= attempts || !/duplicate|1062|unique/i.test(String((e as Error).message))) throw e;
    }
  }
}

export async function listAudit(db: SqlPort, limit = 50, beforeSeq?: number): Promise<AuditRow[]> {
  const lim = Math.min(Math.max(limit, 1), 200);
  const rows = beforeSeq
    ? await db.query<AuditRow>(`SELECT * FROM audit_log WHERE seq < ? ORDER BY seq DESC LIMIT ${lim}`, [beforeSeq])
    : await db.query<AuditRow>(`SELECT * FROM audit_log ORDER BY seq DESC LIMIT ${lim}`);
  return rows.map((r) => ({ ...r, seq: Number(r.seq), payload: parseJson(r.payload, null) }));
}

export interface ChainCheck {
  ok: boolean;
  entries: number;
  brokenAt?: number;
}

/** Recompute the chain in order, 500 rows per query. */
export async function verifyAudit(db: SqlPort): Promise<ChainCheck> {
  let prev = GENESIS;
  let last = 0;
  let n = 0;
  for (;;) {
    const rows = await db.query<AuditRow>('SELECT * FROM audit_log WHERE seq > ? ORDER BY seq ASC LIMIT 500', [last]);
    if (!rows.length) return { ok: true, entries: n };
    for (const r of rows) {
      const payload = parseJson<unknown>(r.payload, null);
      // Drivers may return DATETIME as 'YYYY-MM-DD HH:MM:SS', ISO 8601 or a Date: hash the canonical form.
      const ms = fromSqlTime(r.at);
      const at = ms !== undefined ? toSqlTime(ms) : String(r.at);
      const expect = chainHash(prev, { at, actor: r.actor, event: r.event, product: r.product, content_id: r.content_id, payload });
      if (r.prev_hash !== prev || r.hash !== expect) return { ok: false, entries: n, brokenAt: Number(r.seq) };
      prev = r.hash;
      last = Number(r.seq);
      n++;
    }
  }
}
