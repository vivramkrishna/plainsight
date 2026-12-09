import { describe, expect, it } from 'vitest';
import { executePlan } from '../../src/forge/policy-exec';
import type { ContentRef, Level } from '../../src/shared/types';
import { FakeHttp, makeTestDeps } from './fakes';

const PROP = /^\/rest\/api\/3\/issue\/TEST-7\/properties\/plainsight.verdict$/;
const desc: ContentRef = { product: 'jira', kind: 'jira-description', id: 'TEST-7', spaceKey: 'TEST' };
const comment: ContentRef = { product: 'jira', kind: 'jira-comment', id: '9', parentId: 'TEST-7', spaceKey: 'TEST' };

/** A property store on the fake HTTP: GET returns the last PUT (404 before any). */
function withProperty(http: FakeHttp) {
  let stored: unknown;
  http.on('GET', PROP, () => (stored === undefined ? { status: 404 } : { json: { key: 'plainsight.verdict', value: stored } }));
  http.on('PUT', PROP, (c) => ((stored = c.body), { status: 204 }));
  return () => stored as { level: Level; reasons: string[]; parts?: Record<string, { level: Level }> };
}

async function scan(d: ReturnType<typeof makeTestDeps>, ref: ContentRef, level: Level, reasons: string[]) {
  return executePlan(
    { db: d.db, asApp: d.asApp, now: () => d.clock.now(), reviewers: [] },
    {
      plan: { level, mode: 'warn', trust: 'trusted', badge: 'none' as never, actions: [] },
      ref,
      result: { contentHash: `h-${ref.id}-${level}`, rationale: { level, reasons, confidence: 1 } as never, explanation: {} as never },
      containerId: 'TEST-7',
    },
  );
}

describe('Jira verdict property (JQL plainsightLevel)', () => {
  it('keeps the work item DANGEROUS when a later description scan is SAFE but a comment is DANGEROUS', async () => {
    const d = makeTestDeps();
    const prop = withProperty(d.http);
    await scan(d, comment, 'DANGEROUS', ['R_ZW_BINARY']);
    await scan(d, desc, 'SAFE', ['R_CLEAN']);
    expect(prop().level).toBe('DANGEROUS');
    expect(prop().reasons).toEqual(['R_ZW_BINARY']);
    expect(prop().parts).toEqual({ description: expect.objectContaining({ level: 'SAFE' }), 'comment:9': expect.objectContaining({ level: 'DANGEROUS' }) });
  });
  it('drops to SAFE once the dangerous comment rescans clean', async () => {
    const d = makeTestDeps();
    const prop = withProperty(d.http);
    await scan(d, comment, 'DANGEROUS', ['R_ZW_BINARY']);
    await scan(d, desc, 'SAFE', ['R_CLEAN']);
    await scan(d, comment, 'SAFE', ['R_CLEAN']);
    expect(prop().level).toBe('SAFE');
  });
  it('treats an older property without parts as the description, so a comment scan does not erase it', async () => {
    const d = makeTestDeps();
    d.http.on('GET', PROP, { json: { key: 'plainsight.verdict', value: { level: 'SUSPICIOUS', reasons: ['R_HIDDEN_TEXT'], updatedAt: '2026-12-01T00:00:00Z' } } });
    let put: { level: Level; parts?: Record<string, unknown> } | undefined;
    d.http.on('PUT', PROP, (c) => ((put = c.body as never), { status: 204 }));
    await scan(d, comment, 'SAFE', ['R_CLEAN']);
    expect(put?.level).toBe('SUSPICIOUS');
    expect(Object.keys(put?.parts ?? {}).sort()).toEqual(['comment:9', 'description']);
  });
});
