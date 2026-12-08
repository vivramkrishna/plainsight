// scans repository (§10.1): one row per scan, for stats and latency.

import type { ContentRef, ScanResult } from '../../shared/types';
import type { SqlPort } from '../platform/ports';
import { toSqlTime, ulid } from './sql-util';

export type TriggerKind = 'event' | 'backfill' | 'nightly' | 'action' | 'manual' | 'seed' | 'bench' | 'mode-change';

export async function recordScan(db: SqlPort, ref: ContentRef, result: ScanResult, trigger: TriggerKind, now: number, eventAt?: number): Promise<string> {
  const id = ulid(now);
  const t = result.timings;
  await db.execute(
    `INSERT INTO scans (scan_id, product, content_id, trigger_kind, level, total_ms, extract_ms, detect_ms, llm_ms, llm_calls, llm_cached, event_at, scanned_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [id, ref.product, ref.id, trigger, result.rationale.level, Math.round(t.totalMs), Math.round(t.extractMs), Math.round(t.detectMs), Math.round(t.llmMs),
      result.llm.calls, result.llm.cached, eventAt !== undefined ? toSqlTime(eventAt) : null, toSqlTime(now)],
  );
  return id;
}

export interface ScanStats {
  scanned: number;
  flagged: number;
  medianMs: number | null;
  p95Ms: number | null;
  llmCalls: number;
}

/** Stats over the last `days` days. Median/p95 computed in code over at most 2,000 recent rows. */
export async function scanStats(db: SqlPort, since: number): Promise<ScanStats> {
  const rows = await db.query<{ total_ms: number; level: string; llm_calls: number }>(
    'SELECT total_ms, level, llm_calls FROM scans WHERE scanned_at >= ? ORDER BY scanned_at DESC LIMIT 2000',
    [toSqlTime(since)],
  );
  const ms = rows.map((r) => Number(r.total_ms)).filter(Number.isFinite).sort((a, b) => a - b);
  const q = (p: number) => (ms.length ? ms[Math.min(ms.length - 1, Math.floor(p * ms.length))]! : null);
  return {
    scanned: rows.length,
    flagged: rows.filter((r) => r.level === 'SUSPICIOUS' || r.level === 'DANGEROUS').length,
    medianMs: q(0.5),
    p95Ms: q(0.95),
    llmCalls: rows.reduce((a, r) => a + Number(r.llm_calls ?? 0), 0),
  };
}

export async function purgeScans(db: SqlPort, olderThan: number): Promise<number> {
  return (await db.execute('DELETE FROM scans WHERE scanned_at < ? LIMIT 500', [toSqlTime(olderThan)])).affectedRows;
}
