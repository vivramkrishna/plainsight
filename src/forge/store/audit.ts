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

/** True when an INSERT lost the race for the chain head (unique prev_hash). Forge wraps the MySQL error: the
 *  "Duplicate entry … uq_audit_prev" text is nested, not in `message` (found live 2026-11-22, F-L03). */
export function isChainConflict(e: unknown): boolean {
  let text = String((e as Error)?.message ?? e);
  try {
    const own = Object.fromEntries(Object.getOwnPropertyNames(e as object).map((k) => [k, (e as Record<string, unknown>)[k]]));
    text += ' ' + JSON.stringify(own);
  } catch {
    // circular structures: the message alone has to do
  }
  return /duplicate entry|\b1062\b|uq_audit_prev/i.test(text);
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Append to the hash chain. Parallel workers race for the head; the loser re-reads it and retries after a random,
 * growing delay so a burst (demo seeding scans ~15 pages at once) settles in a few rounds.
 */
export async function appendAudit(db: SqlPort, entry: AuditEntry, attempts = 12, backoffMs = 25): Promise<string> {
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
      if (i + 1 >= attempts || !isChainConflict(e)) throw e;
      if (backoffMs > 0) await sleep(Math.min(1000, backoffMs * 2 ** Math.min(i, 5)) * (0.5 + Math.random()));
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

/**
 * Background path (worker, policy-exec): an audit write that still fails after the retries is logged, never thrown.
 * Throwing would fail a scan whose side effects already ran, and the retry could snapshot Plainsight's own
 * restriction as the page's original one. Human review actions call appendAudit directly and do fail loudly.
 */
export async function appendAuditBestEffort(db: SqlPort, entry: AuditEntry): Promise<string | undefined> {
  try {
    return await appendAudit(db, entry);
  } catch (e) {
    let nested = '';
    try {
      nested = JSON.stringify(Object.fromEntries(Object.getOwnPropertyNames(e as object).filter((k) => k !== 'stack').map((k) => [k, (e as Record<string, unknown>)[k]]))).slice(0, 400);
    } catch {
      // ignore
    }
    console.error(`audit: could not record ${entry.event} for ${entry.product ?? '-'}:${entry.contentId ?? '-'}: ${(e as Error)?.message?.slice(0, 160)} ${nested}`);
    return undefined;
  }
}
