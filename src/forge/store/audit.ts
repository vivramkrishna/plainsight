// Append-only, hash-chained audit log (§10.1). hash = sha256(prev_hash + canonical_json(row without hash)).
// Writers serialize on the chain head: prev_hash is UNIQUE, so a racing append fails and retries on the new head.
// seq is only an id: Forge SQL (TiDB) hands out AUTO_INCREMENT values unique but not in order across servers, so the
// head and the verification order come from the hashes themselves (found live 2026-11-22, F-L06).

import { canonicalJson, sha256Hex } from '../../shared/hash';
import type { SqlPort } from '../platform/ports';
import type { AuditRow } from './migrations';
import { fromSqlTime, intOr, parseJson, toSqlTime } from './sql-util';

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

/** The one row nobody points at. Start from the newest row by time (usually the head) and follow successors. */
export async function chainHead(db: SqlPort): Promise<string> {
  const newest = await db.query<{ hash: string }>('SELECT hash FROM audit_log ORDER BY at DESC, seq DESC LIMIT 1');
  let head = newest[0]?.hash ?? GENESIS;
  for (;;) {
    const next = await db.query<{ hash: string }>('SELECT hash FROM audit_log WHERE prev_hash = ? LIMIT 1', [head]);
    if (!next[0]) return head;
    head = next[0].hash;
  }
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
    const prev = await chainHead(db);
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
  const lim = Math.min(Math.max(intOr(limit, 50), 1), 200);
  // Newest first by time (seq alone is not time order on TiDB); a page continues after the row (at, seq) it ended on.
  const after = beforeSeq ? (await db.query<{ at: unknown }>('SELECT at FROM audit_log WHERE seq = ? LIMIT 1', [beforeSeq]))[0] : undefined;
  const rows = after
    ? await db.query<AuditRow>(`SELECT * FROM audit_log WHERE at <= ? AND (at < ? OR seq < ?) ORDER BY at DESC, seq DESC LIMIT ${lim}`, [after.at, after.at, beforeSeq])
    : await db.query<AuditRow>(`SELECT * FROM audit_log ORDER BY at DESC, seq DESC LIMIT ${lim}`);
  return rows.map((r) => ({ ...r, seq: Number(r.seq), payload: parseJson(r.payload, null) }));
}

export interface ChainCheck {
  ok: boolean;
  entries: number;
  brokenAt?: number;
}

/** Load every row (500 per query, any order), then walk the chain from genesis by prev_hash. */
export async function verifyAudit(db: SqlPort): Promise<ChainCheck> {
  const byPrev = new Map<string, AuditRow>();
  let total = 0;
  let last = 0;
  for (;;) {
    const rows = await db.query<AuditRow>('SELECT * FROM audit_log WHERE seq > ? ORDER BY seq ASC LIMIT 500', [last]);
    if (!rows.length) break;
    for (const r of rows) {
      byPrev.set(r.prev_hash, r);
      last = Number(r.seq);
      total++;
    }
  }
  let prev = GENESIS;
  let n = 0;
  const reached = new Set<number>();
  for (let r = byPrev.get(prev); r; r = byPrev.get(prev)) {
    const payload = parseJson<unknown>(r.payload, null);
    // Drivers may return DATETIME as 'YYYY-MM-DD HH:MM:SS', ISO 8601 or a Date: hash the canonical form.
    const ms = fromSqlTime(r.at);
    const at = ms !== undefined ? toSqlTime(ms) : String(r.at);
    const expect = chainHash(prev, { at, actor: r.actor, event: r.event, product: r.product, content_id: r.content_id, payload });
    if (r.hash !== expect) return { ok: false, entries: n, brokenAt: Number(r.seq) };
    prev = r.hash;
    reached.add(Number(r.seq));
    n++;
  }
  if (n === total) return { ok: true, entries: n };
  // Rows the walk never reached: a link is missing (deleted or edited row upstream of them).
  const orphan = [...byPrev.values()].map((r) => Number(r.seq)).filter((s) => !reached.has(s)).sort((a, b) => a - b)[0];
  return { ok: false, entries: n, ...(orphan !== undefined ? { brokenAt: orphan } : {}) };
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
