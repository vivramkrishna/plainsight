import { describe, expect, it } from 'vitest';
import { BACKFILL_IDLE_MS, effectiveStatus, nightlySweep, processBackfillJob, startBackfill, type BackfillProgress } from '../../src/forge/queue/backfill';
import { makeTestDeps, type TestDeps } from './fakes';
import { toSqlTime } from '../../src/forge/store/sql-util';
import { ENGINE_VERSION } from '../../src/engine/version';
import { EDITION } from '../../src/shared/edition';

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

  it('the nightly sweep also rechecks open items untouched for a day (so a page trashed without an event is forgotten)', async () => {
    const d = makeTestDeps();
    d.http.on('GET', /^\/wiki\/api\/v2\/spaces\?limit=50/, { json: { results: [] } });
    const row = (id: string, status: string, hoursAgo: number) => ({
      product: 'confluence', content_id: id, kind: 'page', parent_id: null, space_key: 'PSDEMO', title: id, url: null, version: 1,
      level: 'DANGEROUS', status, reasons: '[]', headline: null, content_hash: 'h', visible_hash: 'v', hidden_hash: 'x',
      engine_version: ENGINE_VERSION, author_id: null, author_trust: null, restriction_snapshot: null, notify_comment_id: null,
      first_flagged_at: null, updated_at: toSqlTime(NOW - hoursAgo * 3_600_000),
    });
    d.db.rows('content_state').push(row('old-q', 'quarantined', 48), row('old-f', 'flagged', 30), row('fresh', 'quarantined', 2), row('done', 'released', 72));
    await nightlySweep(d);
    expect(ids(d).sort()).toEqual(['page:old-f', 'page:old-q']);
  });

  it('a run stuck on "running" counts as done after 15 idle minutes, so the console stops polling', () => {
    const p: BackfillProgress = { runId: 'r', spaces: ['ENG', 'OPS'], queued: 3, done: 1, startedAt: NOW, updatedAt: NOW, status: 'running' };
    expect(effectiveStatus(p, NOW + BACKFILL_IDLE_MS - 1)).toBe('running');
    expect(effectiveStatus(p, NOW + BACKFILL_IDLE_MS + 1)).toBe('done');
    expect(effectiveStatus({ ...p, updatedAt: undefined }, NOW + BACKFILL_IDLE_MS + 1)).toBe('done');
    expect(effectiveStatus({ ...p, status: 'failed' }, NOW)).toBe('failed');
  });
});

// Installed on a site that already has content: "Scan existing content" must reach what hangs off old pages
// (comments, attachments) and old Jira work items, not only pages and blog posts. These were never scanned
// unless someone edited them.
describe('backfill reaches comments, attachments and Jira work items that existed before install', () => {
  const kids = (d: TestDeps) => {
    d.http.on('GET', /^\/wiki\/api\/v2\/(pages|blogposts)\/\d+\/(footer-comments|inline-comments|attachments)/, { json: { results: [] } });
    d.http.on('GET', /^\/wiki\/api\/v2\/pages\/1\/footer-comments/, { json: { results: [{ id: 'c1' }] } });
    d.http.on('GET', /^\/wiki\/api\/v2\/pages\/1\/inline-comments/, { json: { results: [{ id: 'c2' }] } });
    d.http.on('GET', /^\/wiki\/api\/v2\/pages\/1\/attachments/, { json: { results: [{ id: 'att5', title: 'spec.docx' }] } });
    d.http.on('GET', /^\/wiki\/api\/v2\/blogposts\/9\/footer-comments/, { json: { results: [{ id: 'c3' }] } });
  };
  const drain = async (d: TestDeps) => {
    for (let i = 0; i < d.backfillQueue.jobs.length; i++) await processBackfillJob(d, d.backfillQueue.jobs[i]!.body);
  };

  it('Scan existing content also queues the comments and attachments of every page and blog post', async () => {
    const d = makeTestDeps();
    site(d);
    kids(d);
    const p = await startBackfill(d, 'admin', ['ENG']);
    await drain(d);
    expect(ids(d)).toEqual(expect.arrayContaining(['footer-comment:c1', 'inline-comment:c2', 'attachment:att5', 'footer-comment:c3']));
    const byId = (id: string) => d.scanQueue.jobs.find((j) => j.body.ref.id === id)!.body.ref;
    expect(byId('c1')).toMatchObject({ product: 'confluence', kind: 'footer-comment', parentId: '1', spaceKey: 'ENG' });
    expect(byId('att5')).toMatchObject({ kind: 'attachment', parentId: '1', spaceKey: 'ENG', title: 'spec.docx' });
    expect(byId('c3')).toMatchObject({ parentId: '9' });
    expect((await d.kv.get<{ queued: number }>(`backfill:${p.runId}`))!.queued).toBe(8);
  });

  it('a page whose comments cannot be listed is skipped, the rest still queue', async () => {
    const d = makeTestDeps();
    site(d);
    kids(d);
    d.http.on('GET', /^\/wiki\/api\/v2\/pages\/2\/footer-comments/, { status: 403, json: { message: 'no' } });
    await startBackfill(d, 'admin', ['ENG']);
    await drain(d);
    expect(ids(d)).toEqual(expect.arrayContaining(['footer-comment:c1', 'footer-comment:c3']));
  });

  it('children are listed in jobs of at most 25 pages each', async () => {
    const d = makeTestDeps();
    site(d);
    kids(d);
    const many = Array.from({ length: 30 }, (_, i) => ({ id: 100 + i, title: `P${i}`, version: { createdAt: iso(1) } }));
    d.http.on('GET', /^\/wiki\/api\/v2\/spaces\/100\/pages\?sort=-modified-date/, { json: { results: many } });
    await processBackfillJob(d, { runId: 'r', spaceKey: 'ENG', maxItems: 2000, reason: 'backfill' });
    const child = d.backfillQueue.jobs.filter((j) => j.body.kind === 'children');
    expect(child.map((j) => j.body.parents!.length)).toEqual([25, 6]);
  });

  it('the nightly sweep does not list children (new comments arrive as events)', async () => {
    const d = makeTestDeps();
    site(d);
    kids(d);
    await nightlySweep(d);
    await drain(d);
    expect(d.backfillQueue.jobs.some((j) => j.body.kind === 'children')).toBe(false);
  });

  const jira = (d: TestDeps) => {
    d.http.on('GET', /^\/rest\/api\/3\/project\/search/, { json: { values: [{ key: 'PLAT' }, { key: 'HR' }], isLast: true } });
    d.http.on('GET', /^\/rest\/api\/3\/search\/jql\?/, (c) =>
      !c.path.includes('PLAT') ? { json: { issues: [] } }
      : c.path.includes('nextPageToken=t2') ? { json: { issues: [{ id: '3', key: 'PLAT-1', fields: { summary: 'Oldest' } }], isLast: true } }
      : { json: { issues: [{ id: '1', key: 'PLAT-3', fields: { summary: 'Newest' } }, { id: '2', key: 'PLAT-2', fields: { summary: 'Middle' } }], nextPageToken: 't2' } });
    d.http.on('GET', /^\/rest\/api\/3\/issue\/[A-Z]+-\d+\/comment\?/, { json: { comments: [] } });
    d.http.on('GET', /^\/rest\/api\/3\/issue\/PLAT-3\/comment\?/, { json: { comments: [{ id: '10001' }, { id: '10002' }] } });
  };

  it('Scan existing content also scans every Jira work item description and its comments', async () => {
    const d = makeTestDeps();
    site(d);
    kids(d);
    jira(d);
    const p = await startBackfill(d, 'admin');
    expect(p.projects).toEqual(['PLAT', 'HR']);
    await drain(d);
    expect(ids(d)).toEqual(expect.arrayContaining(['jira-description:PLAT-3', 'jira-description:PLAT-2', 'jira-description:PLAT-1', 'jira-comment:10001', 'jira-comment:10002']));
    const desc = d.scanQueue.jobs.find((j) => j.body.ref.id === 'PLAT-3')!.body.ref;
    expect(desc).toMatchObject({ product: 'jira', kind: 'jira-description', spaceKey: 'PLAT', title: 'Newest' });
    const com = d.scanQueue.jobs.find((j) => j.body.ref.id === '10001')!.body.ref;
    expect(com).toMatchObject({ product: 'jira', kind: 'jira-comment', parentId: 'PLAT-3', spaceKey: 'PLAT' });
    const prog = (await d.kv.get<{ status: string; done: number }>(`backfill:${p.runId}`))!;
    expect(prog).toMatchObject({ status: 'done', done: 4 }); // 2 spaces + 2 projects
  });

  it('only the Jira projects chosen in Settings are scanned', async () => {
    const d = makeTestDeps();
    site(d);
    jira(d);
    await d.kv.set('settings:v1', { jiraProjects: ['PLAT'] });
    const p = await startBackfill(d, 'admin');
    expect(p.projects).toEqual(['PLAT']);
    expect(d.http.calls.some((c) => c.path.startsWith('/rest/api/3/project/search'))).toBe(false);
  });

  it('Scan now for one space does not scan Jira', async () => {
    const d = makeTestDeps();
    site(d);
    jira(d);
    const p = await startBackfill(d, 'admin', ['ENG']);
    expect(p.projects ?? []).toEqual([]);
    expect(d.backfillQueue.jobs.every((j) => j.body.kind !== 'jira-project')).toBe(true);
  });

  it('the Confluence-only edition never lists or scans Jira', async () => {
    const d = makeTestDeps();
    site(d);
    jira(d);
    EDITION.jira = false;
    try {
      const p = await startBackfill(d, 'admin');
      expect(p.projects).toEqual([]);
      expect(d.http.calls.some((c) => c.path.startsWith('/rest/api/3/'))).toBe(false);
    } finally {
      EDITION.jira = true;
    }
  });

  it('a site without Jira still scans Confluence', async () => {
    const d = makeTestDeps();
    site(d);
    d.http.on('GET', /^\/rest\/api\/3\/project\/search/, { status: 404, json: { message: 'no jira' } });
    const p = await startBackfill(d, 'admin');
    expect(p.spaces).toEqual(['ENG', 'OPS']);
    expect(p.projects).toEqual([]);
  });

  it('the per-project cap limits the work items listed', async () => {
    const d = makeTestDeps();
    jira(d);
    await processBackfillJob(d, { kind: 'jira-project', runId: 'r', projectKey: 'PLAT', maxItems: 2, reason: 'backfill' });
    expect(ids(d)).toEqual(['jira-description:PLAT-3', 'jira-description:PLAT-2']);
  });
});
