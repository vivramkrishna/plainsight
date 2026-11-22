import { describe, expect, it } from 'vitest';
import { checkContentSafety, getSafeContent, listFlaggedContent } from '../../src/forge/actions/core';
import { makeTestDeps } from './fakes';

function flagged() {
  const d = makeTestDeps();
  for (let i = 0; i < 25; i++) {
    d.db.rows('content_state').push({ product: 'confluence', content_id: String(100 + i), kind: 'page', space_key: 'ENG', title: `Page ${i}`, level: 'DANGEROUS', status: 'flagged', reasons: '["R_HIDDEN_INSTRUCTION"]', updated_at: '2026-11-22 00:00:00' });
  }
  return d;
}

describe('agent action permission boundary (§9.8, §12.1)', () => {
  it('rechecks every returned item asUser, omits inaccessible items and caps results at 20', async () => {
    const d = flagged();
    d.http.on('GET', /\/pages\/\d+$/, { json: { id: 'app-can-read-everything' } });
    d.userHttp.on('GET', /^\/wiki\/api\/v2\/pages\/\d+$/, ({ path }) => ({ status: /\/10[01]$/.test(path) ? 403 : 200, json: { id: path.split('/').at(-1) } }));
    const out = JSON.parse(await listFlaggedContent(d, {}));
    expect(out.count).toBe(20);
    expect(out.items.map((i: { title: string }) => i.title)).toEqual(Array.from({ length: 20 }, (_, i) => `Page ${i + 2}`));
    expect(d.userHttp.calls).toHaveLength(22);
    expect(d.userHttp.calls.every((c) => c.method === 'GET')).toBe(true);
    expect(d.http.calls).toEqual([]);
  });
  it('checks Jira comment visibility on the comment itself, and Confluence items by kind', async () => {
    const d = makeTestDeps();
    for (const row of [
      { product: 'jira', content_id: '9', kind: 'jira-comment', parent_id: 'TEST-7', title: 'Comment' },
      { product: 'jira', content_id: 'TEST-8', kind: 'jira-description', title: 'Description' },
      { product: 'confluence', content_id: '42', kind: 'blogpost', title: 'Blog' },
    ]) d.db.rows('content_state').push({ ...row, level: 'SUSPICIOUS', status: 'flagged', reasons: '[]' });
    d.userHttp.on('GET', /^\/rest\/api\/3\/issue\/TEST-8\?fields=summary$/, { json: {} });
    d.userHttp.on('GET', /^\/rest\/api\/3\/issue\/TEST-7\/comment\/9$/, { json: { id: '9' } });
    d.userHttp.on('GET', /^\/wiki\/api\/v2\/blogposts\/42$/, { json: {} });
    expect(JSON.parse(await listFlaggedContent(d, {})).count).toBe(3);
    expect(d.userHttp.calls.map((c) => c.path)).toEqual(['/rest/api/3/issue/TEST-7/comment/9', '/rest/api/3/issue/TEST-8?fields=summary', '/wiki/api/v2/blogposts/42']);
    expect(d.http.calls).toEqual([]);
  });
  it('does not disclose a restricted comment finding to a user who can read its issue', async () => {
    const d = makeTestDeps();
    d.db.rows('content_state').push({ product: 'jira', content_id: '9', parent_id: 'TEST-7', kind: 'jira-comment', title: 'Restricted comment', headline: 'Private finding', level: 'DANGEROUS', status: 'flagged', reasons: '[]' });
    d.userHttp.on('GET', /^\/rest\/api\/3\/issue\/TEST-7\?fields=summary$/, { json: { key: 'TEST-7' } });
    d.userHttp.on('GET', /^\/rest\/api\/3\/issue\/TEST-7\/comment\/9$/, { status: 403 });
    const out = JSON.parse(await listFlaggedContent(d, {}));
    expect(out).toMatchObject({ count: 0, items: [] });
    expect(d.userHttp.calls.map((c) => c.path)).toEqual(['/rest/api/3/issue/TEST-7/comment/9']);
  });
  it.each(['confluence', 'jira'])('list returns UNKNOWN on %s consent failure without leaking partial results', async (product) => {
    const d = makeTestDeps();
    d.db.rows('content_state').push({ product: 'confluence', content_id: '1', kind: 'page', title: 'Visible', level: 'DANGEROUS', status: 'flagged', reasons: '[]' });
    d.db.rows('content_state').push({ product, content_id: product === 'jira' ? 'TEST-7' : '42', kind: product === 'jira' ? 'jira-description' : 'page', title: 'Private', level: 'DANGEROUS', status: 'flagged', reasons: '[]' });
    d.userHttp.on('GET', /./, () => { throw Object.assign(new Error('Authorization required'), { code: 'NEEDS_AUTHENTICATION_ERR' }); });
    d.userHttp.on('GET', /^\/wiki\/api\/v2\/pages\/1$/, { json: { id: '1' } });
    const out = JSON.parse(await listFlaggedContent(d, {}));
    expect(d.userHttp.calls).toHaveLength(2);
    expect(out).toMatchObject({ verdict: 'UNKNOWN', note: expect.stringMatching(/allow access|authorize|consent/i) });
    expect(out.items).toBeUndefined();
    expect(d.http.calls).toEqual([]);
  });
  it('filters requested space and minimum level before permission reads', async () => {
    const d = flagged();
    d.db.rows('content_state')[0]!.level = 'SUSPICIOUS';
    d.db.rows('content_state')[1]!.space_key = 'OTHER';
    d.userHttp.on('GET', /\/pages\/\d+$/, { json: {} });
    const out = JSON.parse(await listFlaggedContent(d, { level: 'DANGEROUS', spaceKey: 'ENG' }));
    expect(out.items.every((item: { level: string; space: string }) => item.level === 'DANGEROUS' && item.space === 'ENG')).toBe(true);
    expect(d.userHttp.calls.some((c) => /\/10[01]$/.test(c.path))).toBe(false);
  });
  it.each([['checkContentSafety', checkContentSafety], ['getSafeContent', getSafeContent]] as const)('%s returns UNKNOWN with a consent instruction for Confluence reads', async (_name, action) => {
    const d = makeTestDeps();
    d.userHttp.on('GET', /^\/wiki\/api\/v2\/pages\/42\?body-format=storage$/, () => { throw Object.assign(new Error('NEEDS_AUTHENTICATION_ERR'), { code: 'NEEDS_AUTHENTICATION_ERR' }); });
    const out = JSON.parse(await action(d, { contentId: '42' }));
    expect(out).toMatchObject({ verdict: 'UNKNOWN', reasons: ['R_UNREADABLE'], spans: [], note: expect.stringMatching(/allow access|authorize|consent/i) });
    expect(out.safeContent).toBeUndefined();
    expect(d.scanQueue.jobs).toEqual([]);
    expect(d.http.calls).toEqual([]);
  });
  it.each([['checkContentSafety', checkContentSafety], ['getSafeContent', getSafeContent]] as const)('%s returns UNKNOWN with a consent instruction for Jira reads', async (_name, action) => {
    const d = makeTestDeps();
    d.userHttp.on('GET', /^\/rest\/api\/3\/issue\/TEST-7\?fields=/, () => { throw Object.assign(new Error('NEEDS_AUTHENTICATION_ERR'), { name: 'NEEDS_AUTHENTICATION_ERR' }); });
    expect(JSON.parse(await action(d, { issueKey: 'TEST-7' }))).toMatchObject({ verdict: 'UNKNOWN', note: expect.stringMatching(/allow access|authorize|consent/i) });
    expect(d.http.calls).toEqual([]);
    expect(d.scanQueue.jobs).toEqual([]);
  });
});
