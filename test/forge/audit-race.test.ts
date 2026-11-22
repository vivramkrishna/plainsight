import { describe, expect, it } from 'vitest';
import { appendAudit, isChainConflict, verifyAudit } from '../../src/forge/store/audit';
import { FakeSql } from './fakes';

/** Forge's shape for a MySQL duplicate key: the useful text is nested, not in `message` (live, 2026-11-22). */
function forgeDuplicate(): Error {
  const e = new Error('Unknown SQL execution error') as Error & { code: string; context: unknown };
  e.name = 'ForgeSQLAPIError';
  e.code = 'SQL_EXECUTION_ERROR';
  e.context = { debug: { message: "ERROR 1062 (23000): Duplicate entry '?' for key 'audit_log.uq_audit_prev'" } };
  return e;
}

/** A FakeSql whose INSERT fails like Forge does when prev_hash already exists, i.e. a parallel writer won the head. */
class RacySql extends FakeSql {
  override async execute(statement: string, params: readonly unknown[] = []) {
    if (/^INSERT INTO audit_log/i.test(statement)) {
      const rows = await this.query<{ prev_hash: string }>('SELECT * FROM audit_log ORDER BY seq DESC LIMIT 200');
      if (rows.some((r) => r.prev_hash === params[6])) throw forgeDuplicate();
    }
    return super.execute(statement, params);
  }
}

describe('audit chain under parallel writers', () => {
  it('recognises the wrapped duplicate-key error', () => {
    expect(isChainConflict(forgeDuplicate())).toBe(true);
    expect(isChainConflict(new Error('connection reset'))).toBe(false);
  });

  it('15 concurrent appends all land, with an intact chain', async () => {
    const db = new RacySql();
    const hashes = await Promise.all(
      Array.from({ length: 15 }, (_, i) => appendAudit(db, { at: Date.parse('2026-12-03T10:00:00Z') + i, actor: 'app', event: 'flag', contentId: String(i) }, 40, 1)),
    );
    expect(new Set(hashes).size).toBe(15);
    const v = await verifyAudit(db);
    expect(v).toMatchObject({ ok: true, entries: 15 });
  });
});
