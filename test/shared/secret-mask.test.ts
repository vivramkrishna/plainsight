import { describe, expect, it } from 'vitest';
import { maskSecrets, maskToken } from '../../src/shared/secret-mask';
import { replaceFindings } from '../../src/forge/store/findings';
import { makeFinding } from '../../src/engine/detect/rule';
import { FakeSql } from '../forge/fakes';
import { seg } from '../engine/helpers';

describe('secret masking (Appendix G) and I-12 storage cap', () => {
  it('masks the quick patterns to first/last 4 characters', () => {
    expect(maskSecrets('key AKIAABCDEFGHIJKLMNOP here')).toBe(`key AKIA${'*'.repeat(12)}MNOP here`);
    expect(maskSecrets('ghp_' + 'a'.repeat(36))).toMatch(/^ghp_\*+aaaa$/);
    expect(maskSecrets('token: ' + 'ab12'.repeat(10))).toMatch(/^token: ab12\*+ab12$/);
    expect(maskSecrets('eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.dozjgNryP4J3jVmNHl0w5N_XgL0n3I9PlFUP0THsR8U')).toMatch(/^eyJh\*+sR8U$/);
    expect(maskToken('short')).toBe('*****');
  });

  it('leaves ordinary text and short hex alone', () => {
    expect(maskSecrets('Commit abc123 fixed the bug; see ticket KAN-12.')).toBe('Commit abc123 fixed the bug; see ticket KAN-12.');
    expect(maskSecrets('colour #ffffff on #172b4d')).toBe('colour #ffffff on #172b4d');
  });

  it('I-12: stored matched ≤ 280 and raw ≤ 120 code points, secrets masked', async () => {
    const db = new FakeSql();
    const s = seg('x'.repeat(1000));
    const f = makeFinding({ ref: { id: '1' }, family: 'D2', ruleId: 'D2.LOW_CONTRAST', signal: 'H', severity: 'high', segment: s, span: { start: 0, end: 1000 }, matched: 'AKIAABCDEFGHIJKLMNOP ' + 'y'.repeat(900), raw: '\\u{E0041}'.repeat(80) });
    await replaceFindings(db, 'confluence', '1', 'h', [f], [s], 0);
    const row = db.rows('findings')[0]!;
    expect(Array.from(row.matched as string).length).toBeLessThanOrEqual(280);
    expect(Array.from(row.raw_preview as string).length).toBeLessThanOrEqual(120);
    expect(row.matched).not.toContain('AKIAABCDEFGHIJKLMNOP');
  });
});
