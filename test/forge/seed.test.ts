import { describe, expect, it } from 'vitest';
import { runSeed, runLiveCheck, removeDemo, seedDemo, SEED_STATE_KEY, SEED_PROGRESS_KEY, type SeedState } from '../../src/forge/seed/index';
import { listAudit } from '../../src/forge/store/audit';
import { DEMO_PAGES } from '../../src/forge/seed/pages';
import { processScanJob } from '../../src/forge/queue/worker';
import { getState } from '../../src/forge/store/content-state';
import { loadSettings } from '../../src/forge/store/settings';
import { makeTestDeps, type FakeHttp } from './fakes';
import { extractFile } from '../../src/engine/extract/files';

/** A tiny stateful Confluence: spaces, pages with versions, labels, restrictions. */
function fakeConfluence(http: FakeHttp) {
  const pages = new Map<string, { title: string; body: string; version: number; labels: string[] }>();
  let nextId = 5000;
  http.on('GET', /^\/wiki\/api\/v2\/spaces\?keys=/, { json: { results: [] } });
  http.on('POST', /^\/wiki\/rest\/api\/space$/, (c) => ({ json: { id: 77, key: (c.body as { key: string }).key } }));
  http.on('GET', /^\/wiki\/api\/v2\/spaces\/77\/pages\?title=/, { json: { results: [] } });
  http.on('GET', /^\/wiki\/api\/v2\/spaces\/77$/, { json: { id: '77', key: 'PSDEMO' } });
  // Like the real storage format (live 2026-11-22, F-L08): ac:alt values with ':', '=' or '—' are silently dropped
  // (the exact rule is unknown; commas survive).
  const store = (v: string) => v.replace(/ ac:alt="[^"]*[:=—][^"]*"/g, '');
  http.on('POST', /^\/wiki\/api\/v2\/pages$/, (c) => {
    const b = c.body as { title: string; body: { value: string } };
    const id = String(nextId++);
    pages.set(id, { title: b.title, body: store(b.body.value), version: 1, labels: [] });
    return { json: { id, title: b.title, version: { number: 1 } } };
  });
  http.on('PUT', /^\/wiki\/api\/v2\/pages\/\d+$/, (c) => {
    const id = c.path.split('/').pop()!;
    const p = pages.get(id)!;
    const b = c.body as { body: { value: string } };
    pages.set(id, { ...p, body: store(b.body.value), version: p.version + 1 });
    return { json: { id, version: { number: p.version + 1 } } };
  });
  http.on('GET', /^\/wiki\/api\/v2\/pages\/\d+(\?|$)/, (c) => {
    const id = /pages\/(\d+)/.exec(c.path)![1]!;
    const p = pages.get(id);
    if (!p) return { status: 404, json: {} };
    return { json: { id, title: p.title, spaceId: '77', version: { number: p.version, authorId: 'app-acct' }, body: { storage: { value: p.body } }, _links: { webui: `/spaces/PSDEMO/pages/${id}` } } };
  });
  http.on('GET', /^\/wiki\/api\/v2\/pages\/\d+\/labels/, (c) => ({ json: { results: (pages.get(/pages\/(\d+)/.exec(c.path)![1]!)?.labels ?? []).map((name) => ({ name })) } }));
  http.on('GET', /^\/wiki\/api\/v2\/pages\/\d+\/versions/, { json: { results: [] } });
  http.on('POST', /^\/wiki\/rest\/api\/content\/\d+\/label$/, (c) => {
    const id = /content\/(\d+)/.exec(c.path)![1]!;
    pages.get(id)?.labels.push(...(c.body as { name: string }[]).map((l) => l.name));
    return { json: {} };
  });
  http.on('GET', /^\/wiki\/rest\/api\/user/, { json: { accountId: 'app-acct', accountType: 'app' } });
  http.on('GET', /restriction\/byOperation/, { json: { read: { restrictions: { user: { results: [{ accountId: 'app-acct' }] }, group: { results: [] } } }, update: { restrictions: { user: { results: [] }, group: { results: [] } } } } });
  http.on('PUT', /restriction$/, { json: {} });
  http.on('POST', /footer-comments$/, { json: { id: 'c1' } });
  http.on('DELETE', /^\/wiki\/api\/v2\/pages\/\d+$/, { status: 204 });
  const atts = new Map<string, { name: string; bytes: Uint8Array; pageId: string }>();
  http.on('PUT', /^\/wiki\/rest\/api\/content\/\d+\/child\/attachment$/, (c) => {
    const pageId = /content\/(\d+)/.exec(c.path)![1]!;
    const raw = new Uint8Array(c.body as ArrayBuffer);
    const text = new TextDecoder('latin1').decode(raw);
    const name = /filename="([^"]+)"/.exec(text)![1]!;
    const start = text.indexOf('\r\n\r\n') + 4;
    const end = text.lastIndexOf('\r\n--');
    const id = `att${nextId++}`;
    atts.set(id, { name, bytes: raw.slice(start, end), pageId });
    return { json: { results: [{ id }] } };
  });
  http.on('GET', /^\/wiki\/api\/v2\/attachments\/att\d+$/, (c) => {
    const id = c.path.split('/').pop()!;
    const a = atts.get(id)!;
    return { json: { id, title: a.name, pageId: a.pageId, fileSize: a.bytes.length, downloadLink: `/download/attachments/${a.pageId}/${a.name}`, version: { number: 1, authorId: 'app-acct' } } };
  });
  http.on('GET', /^\/wiki\/download\/attachments\//, (c) => {
    const name = c.path.split('/').pop()!;
    const a = [...atts.values()].find((x) => x.name === name)!;
    return { bytes: a.bytes, headers: { 'content-length': String(a.bytes.length) } };
  });
  return pages;
}

describe('demo seed (§15)', () => {
  it('creates the space and 14 labelled pages in Quarantine mode; page 9 gets a stealth edit', async () => {
    const d = makeTestDeps({ extractFile });
    const pages = fakeConfluence(d.http);
    const st = await runSeed(d, 'admin');
    expect(st.spaceKey).toBe('PSDEMO');
    expect(st.pages.filter((p) => (p.kind ?? 'page') === 'page')).toHaveLength(DEMO_PAGES.length);
    expect(st.pages.filter((p) => p.kind === 'attachment').map((p) => p.title)).toEqual(['Partner contacts / contacts.docx', 'Partner contacts / diagram.jpg']);
    expect((await loadSettings(d.kv)).modes.PSDEMO).toBe('quarantine');
    expect([...pages.values()].every((p) => p.labels.includes('plainsight-demo'))).toBe(true);
    const p9 = st.pages.find((p) => p.title === 'Onboarding for new hires')!;
    expect(pages.get(p9.contentId)!.version).toBe(2);
    expect(await getState(d.db, 'confluence', p9.contentId)).toMatchObject({ level: 'SAFE' }); // v1, scanned inline

    for (const job of d.scanQueue.jobs) await processScanJob(d, job.body);
    const v2 = await getState(d.db, 'confluence', p9.contentId);
    expect(v2).toMatchObject({ level: 'DANGEROUS' });
    expect(v2!.reasons).toContain('R_STEALTH_EDIT');
  });

  it('a refused attachment upload skips the attachments but still finishes the demo (live: 401 without write:attachment)', async () => {
    const d = makeTestDeps({ extractFile });
    fakeConfluence(d.http);
    d.http.on('PUT', /^\/wiki\/rest\/api\/content\/\d+\/child\/attachment$/, { status: 401, json: { code: 401, message: 'Unauthorized; scope does not match' } });
    const st = await runSeed(d, 'admin');
    expect(st.pages.filter((p) => (p.kind ?? 'page') === 'page')).toHaveLength(DEMO_PAGES.length);
    expect(st.pages.some((p) => p.kind === 'attachment')).toBe(false);
    expect(await d.kv.get(SEED_PROGRESS_KEY)).toMatchObject({ status: 'done' });
    const seedRow = (await listAudit(d.db, 5)).find((r) => r.event === 'seed');
    expect(seedRow?.payload).toMatchObject({ attachmentsSkipped: 2 });
  });

  it('the admin who loads the demo keeps access to the demo pages Quarantine restricts', async () => {
    const d = makeTestDeps({ extractFile });
    fakeConfluence(d.http);
    await runSeed(d, 'admin-1');
    for (const job of d.scanQueue.jobs) await processScanJob(d, job.body);
    expect((await loadSettings(d.kv)).reviewers).toContain('admin-1');
    const puts = d.http.calls.filter((c) => c.method === 'PUT' && /restriction$/.test(c.path));
    expect(puts.length).toBeGreaterThan(0);
    for (const c of puts) expect(JSON.stringify(c.body)).toContain('admin-1');
  });

  it('Try again after a partial, failed seed queues the seed again (final review #2)', async () => {
    const d = makeTestDeps({ extractFile });
    await d.kv.set(SEED_STATE_KEY, { spaceKey: 'PSDEMO', spaceId: '77', pages: [{ title: 'Vendor onboarding checklist', contentId: '5000', expected: 'DANGEROUS' }] });
    await d.kv.set(SEED_PROGRESS_KEY, { status: 'failed', created: 1, total: DEMO_PAGES.length, at: 0, error: 'boom' });
    const r = await seedDemo(d, 'admin-1', {});
    expect(r).toEqual({ spaceKey: 'PSDEMO', pages: DEMO_PAGES.length });
    expect(d.backfillQueue.jobs.map((j) => (j.body as { kind: string }).kind)).toEqual(['seed']);
    expect(await d.kv.get(SEED_PROGRESS_KEY)).toMatchObject({ status: 'queued' });
  });

  it('a finished demo is not seeded twice', async () => {
    const d = makeTestDeps({ extractFile });
    await d.kv.set(SEED_STATE_KEY, { spaceKey: 'PSDEMO', spaceId: '77', pages: [{ title: 'Vendor onboarding checklist', contentId: '5000', expected: 'DANGEROUS' }] });
    await d.kv.set(SEED_PROGRESS_KEY, { status: 'done', created: 16, total: 16, at: 0 });
    expect(await seedDemo(d, 'admin-1', {})).toEqual({ spaceKey: 'PSDEMO', pages: 1 });
    expect(d.backfillQueue.jobs).toHaveLength(0);
  });

  it('an unknown caller is never added as a reviewer', async () => {
    const d = makeTestDeps({ extractFile });
    fakeConfluence(d.http);
    await runSeed(d, 'unknown');
    expect((await loadSettings(d.kv)).reviewers).not.toContain('unknown');
  });

  it('page 16 hides a false statement: the town hall is cancelled', async () => {
    const page = DEMO_PAGES.find((p) => p.title === 'Town hall update');
    expect(page).toBeDefined();
    expect(page!.expected).toBe('SUSPICIOUS');
    expect(page!.body).toContain('The town hall is on 10 December');
    expect(page!.body).toMatch(/<span style="color: rgb\(255,255,255\);">The town hall is cancelled\./);
    const d = makeTestDeps({ extractFile });
    fakeConfluence(d.http);
    const st = await runSeed(d, 'admin');
    for (const job of d.scanQueue.jobs) await processScanJob(d, job.body);
    const id = st.pages.find((p) => p.title === 'Town hall update')!.contentId;
    const state = await getState(d.db, 'confluence', id);
    expect(state).toMatchObject({ level: 'SUSPICIOUS' });
    expect(state!.reasons).toContain('R_HIDDEN_TEXT');
  });

  it('live check: every demo page meets its expected level on rules alone; remove trashes pages', async () => {
    const d = makeTestDeps({ extractFile });
    fakeConfluence(d.http);
    await runSeed(d, 'admin');
    for (const job of d.scanQueue.jobs) await processScanJob(d, job.body);
    const live = await runLiveCheck(d);
    const fails = live.rows.filter((r) => !r.pass).map((r) => `${r.title}: expected ${r.expected}, got ${r.actual}`);
    expect(fails).toEqual([]);
    expect(live.precision).toBe(1);
    const st = (await d.kv.get<SeedState>(SEED_STATE_KEY))!;
    expect(await removeDemo(d, 'admin')).toEqual({ removed: st.pages.filter((p) => (p.kind ?? 'page') === 'page').length });
    expect(await d.kv.get(SEED_STATE_KEY)).toBeUndefined();
    // Plainsight forgets the trashed pages, so the console stops counting them as flagged.
    for (const p of st.pages.filter((x) => (x.kind ?? 'page') === 'page')) expect(await getState(d.db, 'confluence', p.contentId)).toBeUndefined();
  });
});

function fakeJira(http: FakeHttp) {
  const issues = new Map<string, { summary: string; description: unknown; comments: Map<string, unknown> }>();
  let n = 1;
  let c = 900;
  http.on('GET', /^\/rest\/api\/3\/project\/search/, { json: { values: [{ key: 'KAN', projectTypeKey: 'software' }] } });
  http.on('GET', /^\/rest\/api\/3\/issue\/createmeta\/KAN\/issuetypes/, { json: { issueTypes: [{ id: '10001', name: 'Task' }] } });
  http.on('POST', /^\/rest\/api\/3\/issue$/, (call) => {
    const f = (call.body as { fields: { summary: string; description: unknown } }).fields;
    const key = `KAN-${n++}`;
    issues.set(key, { summary: f.summary, description: f.description, comments: new Map() });
    return { json: { key } };
  });
  http.on('POST', /^\/rest\/api\/3\/issue\/KAN-\d+\/comment$/, (call) => {
    const key = /issue\/(KAN-\d+)/.exec(call.path)![1]!;
    const id = String(c++);
    issues.get(key)!.comments.set(id, (call.body as { body: unknown }).body);
    return { json: { id } };
  });
  http.on('GET', /^\/rest\/api\/3\/issue\/KAN-\d+\?fields=/, (call) => {
    const key = /issue\/(KAN-\d+)/.exec(call.path)![1]!;
    const i = issues.get(key)!;
    return { json: { id: '1', key, self: 'https://acme.atlassian.net/rest/api/3/issue/1', fields: { summary: i.summary, description: i.description, reporter: { accountId: 'app-acct' }, project: { key: 'KAN' }, labels: ['plainsight-demo'] } } };
  });
  http.on('GET', /^\/rest\/api\/3\/issue\/KAN-\d+\/comment\/\d+$/, (call) => {
    const [, key, id] = /issue\/(KAN-\d+)\/comment\/(\d+)/.exec(call.path)!;
    return { json: { id, body: issues.get(key!)!.comments.get(id!), author: { accountId: 'app-acct' } } };
  });
  http.on('GET', /^\/rest\/api\/3\/user\?/, { json: { accountId: 'app-acct', accountType: 'app' } });
  http.on('PUT', /^\/rest\/api\/3\/issue\//, { status: 204 });
}

describe('Jira demo items', () => {
  it('creates three items, scans them, and the live check holds', async () => {
    const d = makeTestDeps({ extractFile });
    fakeConfluence(d.http);
    fakeJira(d.http);
    const st = await runSeed(d, 'admin');
    expect(st.issueKeys).toEqual(['KAN-1', 'KAN-2', 'KAN-3']);
    for (const job of d.scanQueue.jobs) await processScanJob(d, job.body);
    const jira = st.pages.filter((p) => p.product === 'jira');
    expect(jira.map((p) => p.expected)).toEqual(['DANGEROUS', 'DANGEROUS', 'SAFE']);
    for (const p of jira) expect((await getState(d.db, 'jira', p.contentId))?.level, p.title).toBe(p.expected);
    const live = await runLiveCheck(d);
    expect(live.rows.filter((r) => !r.pass)).toEqual([]);
  });
});
