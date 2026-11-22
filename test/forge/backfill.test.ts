import { describe, expect, it } from 'vitest';
import { nightlySweep, processBackfillJob, startBackfill } from '../../src/forge/queue/backfill';
import { makeTestDeps, type TestDeps } from './fakes';

const NOW = Date.parse('2026-12-03T10:00:00Z');
const iso = (hoursAgo: number) => new Date(NOW - hoursAgo * 3_600_000).toISOString();

function site(d: TestDeps) {
  d.http.on('GET', /^\/wiki\/api\/v2\/spaces\?limit=50/, { json: { results: [{ id: '100', key: 'ENG', name: 'Engineering' }, { id: '200', key: 'OPS', name: 'Ops' }] } });
  d.http.on('GET', /^\/wiki\/api\/v2\/spaces\?keys=ENG/, { json: { results: [{ id: '100', key: 'ENG' }] } });
  d.http.on('GET', /^\/wiki\/api\/v2\/spaces\?keys=OPS/, { json: { results: [{ id: '200', key: 'OPS' }] } });
  d.http.on('GET', /^\/wiki\/api\/v2\/spaces\/100\/pages\?sort=-modified-date/, {
    json: { results: [{ id: 1, title: 'New', version: { createdAt: iso(2) } }, { id: 2, title: 'Recent', version: { createdAt: iso(20) } }], _links: { next: '/wiki/api/v2/spaces/100/pages?cursor=abc' } },
  });
  d.http.on('GET', /^\/wiki\/api\/v2\/spaces\/100\/pages\?cursor=abc/, { json: { results: [{ id: 3, title: 'Old', version: { createdAt: iso(72) } }] } });
  d.http.on('GET', /^\/wiki\/api\/v2\/spaces\/100\/blogposts/, { json: { results: [{ id: 9, title: 'Blog', version: { createdAt: iso(1) } }] } });
  d.http.on('GET', /^\/wiki\/api\/v2\/spaces\/200\/(pages|blogposts)/, { json: { results: [] } });
}

const ids = (d: TestDeps) => d.scanQueue.jobs.map((j) => `${j.body.ref.kind}:${j.body.ref.id}`);

describe('backfill and nightly sweep through the v2 API (no search scope needed)', () => {
  it('"Scan existing content" lists every page and blog post in a space, following next links', async () => {
    const d = makeTestDeps();
    site(d);
    const p = await startBackfill(d, 'admin', ['ENG']);
    expect(d.backfillQueue.jobs).toHaveLength(1);
    await processBackfillJob(d, d.backfillQueue.jobs[0]!.body);
    expect(ids(d)).toEqual(['page:1', 'page:2', 'page:3', 'blogpost:9']);
    expect(d.scanQueue.jobs[0]!.body.ref).toMatchObject({ product: 'confluence', spaceKey: 'ENG', title: 'New' });
    expect(d.http.calls.some((c) => c.path.includes('/content/search'))).toBe(false);
    expect((await d.kv.get<{ status: string; queued: number }>(`backfill:${p.runId}`))).toMatchObject({ status: 'done', queued: 4 });
  });

  it('respects the per-space cap', async () => {
    const d = makeTestDeps();
    site(d);
    await processBackfillJob(d, { runId: 'r', spaceKey: 'ENG', maxItems: 2, reason: 'backfill' });
    expect(ids(d)).toEqual(['page:1', 'page:2']);
  });

  it('the nightly sweep queues one job per space and only content modified in the last day', async () => {
    const d = makeTestDeps();
    site(d);
    await nightlySweep(d);
    expect(d.backfillQueue.jobs.map((j) => j.body.spaceKey)).toEqual(['ENG', 'OPS']);
    for (const j of d.backfillQueue.jobs) await processBackfillJob(d, j.body);
    expect(ids(d)).toEqual(['page:1', 'page:2', 'blogpost:9']); // page 3 is 3 days old: listing stops there
  });

  it('an unknown space queues nothing', async () => {
    const d = makeTestDeps();
    d.http.on('GET', /^\/wiki\/api\/v2\/spaces\?keys=/, { json: { results: [] } });
    expect(await processBackfillJob(d, { runId: 'r', spaceKey: 'NOPE', maxItems: 10, reason: 'backfill' })).toBe(0);
  });
});
