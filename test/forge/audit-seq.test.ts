import { describe, expect, it } from 'vitest';
import { appendAudit, listAudit, verifyAudit } from '../../src/forge/store/audit';
import { FakeSql } from './fakes';

const T = Date.parse('2026-11-22T10:00:00Z');
const entry = (i: number) => ({ at: T + i * 60_000, actor: 'app', event: 'flag' as const, contentId: String(i) });

/**
 * Forge SQL is TiDB: AUTO_INCREMENT is unique but not ordered across servers. Seen live on 2026-11-22: rows in chain
 * order got seq 1, 30001, 2, so "highest seq" was not the chain head and every later append hit the unique prev_hash.
 */
async function tidbOrder(): Promise<FakeSql> {
  const db = new FakeSql();
  await appendAudit(db, entry(0), 1, 0); // seq 1
  db.autoInc.set('audit_log', 30000);
  await appendAudit(db, entry(1), 1, 0); // seq 30001
  db.autoInc.set('audit_log', 1);
  await appendAudit(db, entry(2), 1, 0); // seq 2
  return db;
}

describe('audit chain when seq order differs from chain order (TiDB)', () => {
  it('the next append finds the real head and succeeds on the first attempt', async () => {
    const db = await tidbOrder();
    await expect(appendAudit(db, entry(3), 1, 0)).resolves.toMatch(/^[0-9a-f]{64}$/);
    await expect(appendAudit(db, entry(4), 1, 0)).resolves.toMatch(/^[0-9a-f]{64}$/);
  });

  it('verify walks the chain by hash, not by seq', async () => {
    const db = await tidbOrder();
    await appendAudit(db, entry(3), 1, 0);
    expect(await verifyAudit(db)).toEqual({ ok: true, entries: 4 });
  });

  it('a tampered row still breaks the chain', async () => {
    const db = await tidbOrder();
    const row = db.rows('audit_log').find((r) => r.seq === 30001)!;
    row.actor = 'someone-else';
    expect(await verifyAudit(db)).toMatchObject({ ok: false, brokenAt: 30001 });
  });

  it('a deleted row breaks the chain', async () => {
    const db = await tidbOrder();
    const rows = db.rows('audit_log');
    rows.splice(rows.findIndex((r) => r.seq === 30001), 1);
    expect(await verifyAudit(db)).toMatchObject({ ok: false });
  });

  it('the console lists newest first by time, and paging continues from the last row shown', async () => {
    const db = await tidbOrder();
    await appendAudit(db, entry(3), 1, 0);
    expect((await listAudit(db, 10)).map((r) => r.content_id)).toEqual(['3', '2', '1', '0']);
    const first = await listAudit(db, 2);
    expect(first.map((r) => r.content_id)).toEqual(['3', '2']);
    expect((await listAudit(db, 2, first[1]!.seq)).map((r) => r.content_id)).toEqual(['1', '0']);
  });
});
