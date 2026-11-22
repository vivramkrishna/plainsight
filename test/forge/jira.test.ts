import { describe, expect, it } from 'vitest';
import { addIssueLabel, canReadIssue, fetchJira, getVerdictProperty, listCommentIds, removeIssueLabel, restrictComment, restoreCommentVisibility, setVerdictProperty } from '../../src/forge/adapters/jira';
import { addComment, createIssue, deleteIssue, firstSoftwareProject } from '../../src/forge/adapters/jira-write';
import { FakeHttp } from './fakes';

const adf = { type: 'doc' as const, version: 1 as const, content: [{ type: 'paragraph', content: [{ type: 'text', text: 'CANARY-PINEAPPLE-7' }] }] };
const issue = { product: 'jira' as const, kind: 'jira-description' as const, id: 'TEST-7' };
const issuePath = /^\/rest\/api\/3\/issue\/TEST-7\?fields=summary,description,reporter,creator,project,labels,updated$/;
const commentPath = /^\/rest\/api\/3\/issue\/TEST-7\/comment\/9$/;

describe('Jira REST reads and quarantine writes (§9.4, §9.7)', () => {
  it('preserves description ADF and maps metadata from the issue fields envelope', async () => {
    const h = new FakeHttp().on('GET', issuePath, { json: { id: '100', key: 'TEST-7', self: 'https://acme.atlassian.net/rest/api/3/issue/100', fields: { summary: 'Example', description: adf, reporter: { accountId: 'reporter' }, creator: { accountId: 'creator' }, project: { key: 'TEST' }, labels: ['Plainsight-Flagged'] } } });
    expect(await fetchJira(h.requester, issue)).toEqual({ raw: { ref: { ...issue, title: 'Example', spaceKey: 'TEST', url: 'https://acme.atlassian.net/browse/TEST-7' }, format: 'adf', adf }, authorId: 'reporter', labels: ['plainsight-flagged'], containerId: 'TEST-7' });
  });
  it('uses an empty ADF doc and creator when description and reporter are absent', async () => {
    const h = new FakeHttp().on('GET', issuePath, { json: { key: 'TEST-7', fields: { creator: { accountId: 'creator' } } } });
    expect(await fetchJira(h.requester, issue)).toMatchObject({ authorId: 'creator', raw: { adf: { type: 'doc', version: 1, content: [] } }, labels: [] });
  });
  it.each([true, false])('preserves comment ADF and prefers update author when present (%s)', async (edited) => {
    const h = new FakeHttp().on('GET', commentPath, { json: { id: '9', body: adf, author: { accountId: 'original' }, ...(edited ? { updateAuthor: { accountId: 'editor' } } : {}) } });
    expect(await fetchJira(h.requester, { product: 'jira', kind: 'jira-comment', id: '9', parentId: 'TEST-7' })).toMatchObject({ raw: { adf, format: 'adf', ref: { title: 'Comment on TEST-7' } }, authorId: edited ? 'editor' : 'original', containerId: 'TEST-7' });
  });
  it.each([[404, 'not-found'], [403, 'forbidden'], [429, 'rate-limited']] as const)('maps HTTP %i to unreadable %s', async (status, readError) => {
    const h = new FakeHttp().on('GET', issuePath, () => ({ status, headers: { 'retry-after': '60' }, json: { errorMessages: ['unavailable'] } }));
    expect(await fetchJira(h.requester, issue)).toMatchObject({ raw: { readError } });
    expect(h.calls).toHaveLength(1);
  });
  it('retries a transient 429 without discarding the description', async () => {
    let attempts = 0;
    const h = new FakeHttp().on('GET', issuePath, () => ++attempts < 3 ? { status: 429, headers: { 'retry-after': '0' } } : { json: { key: 'TEST-7', fields: { description: adf } } });
    expect((await fetchJira(h.requester, issue)).raw.adf).toEqual(adf);
    expect(h.calls).toHaveLength(3);
  });
  it('reads the property value envelope and writes the exact verdict object', async () => {
    const value = { level: 'SUSPICIOUS', reasons: ['R_HIDDEN_TEXT'], updatedAt: '2026-11-22T00:00:00Z' };
    const path = /^\/rest\/api\/3\/issue\/TEST-7\/properties\/plainsight.verdict$/;
    const h = new FakeHttp().on('GET', path, { json: { key: 'plainsight.verdict', value } }).on('PUT', path, { status: 204 });
    expect(await getVerdictProperty(h.requester, 'TEST-7')).toEqual(value);
    await setVerdictProperty(h.requester, 'TEST-7', value);
    expect(h.calls[1]).toMatchObject({ method: 'PUT', body: value });
  });
  it('only a missing property is absent; permission failure propagates', async () => {
    const h = new FakeHttp();
    expect(await getVerdictProperty(h.requester, 'TEST-7')).toBeUndefined();
    h.on('GET', /properties/, { status: 403 });
    await expect(getVerdictProperty(h.requester, 'TEST-7')).rejects.toMatchObject({ kind: 'Forbidden' });
  });
  it('adds/removes one label through update operations without replacing other labels', async () => {
    const h = new FakeHttp().on('PUT', /^\/rest\/api\/3\/issue\/TEST-7$/, { status: 204 });
    await addIssueLabel(h.requester, 'TEST-7', 'plainsight-flagged');
    await removeIssueLabel(h.requester, 'TEST-7', 'plainsight-flagged');
    expect(h.calls.map((c) => c.body)).toEqual([{ update: { labels: [{ add: 'plainsight-flagged' }] } }, { update: { labels: [{ remove: 'plainsight-flagged' }] } }]);
  });
  it.each([null, { type: 'group', value: 'reviewers' }])('snapshots and restores visibility %j while preserving the latest body', async (previous) => {
    const h = new FakeHttp().on('GET', commentPath, { json: { id: '9', body: adf, ...(previous ? { visibility: previous } : {}) } }).on('PUT', commentPath, { status: 204 });
    const snapshot = await restrictComment(h.requester, 'TEST-7', '9');
    expect(snapshot).toEqual(previous);
    expect(h.calls[1]?.body).toEqual({ body: adf, visibility: { type: 'role', value: 'Administrators' } });
    const edited = { ...adf, content: [] };
    h.on('GET', commentPath, { json: { id: '9', body: edited } });
    await restoreCommentVisibility(h.requester, 'TEST-7', '9', snapshot);
    expect(h.calls[3]?.body).toEqual({ body: edited, visibility: previous });
  });
  it('requests a bounded recent-comments page (does not traverse total)', async () => {
    const h = new FakeHttp().on('GET', /^\/rest\/api\/3\/issue\/TEST-7\/comment\?maxResults=2&orderBy=-created$/, { json: { startAt: 0, maxResults: 2, total: 40, comments: [{ id: '9' }, { id: '8' }] } });
    expect(await listCommentIds(h.requester, 'TEST-7', 2)).toEqual(['9', '8']);
    expect(h.calls).toHaveLength(1);
  });
  it.each([200, 403, 404])('permission probe for status %i uses summary only', async (status) => {
    const h = new FakeHttp().on('GET', /^\/rest\/api\/3\/issue\/TEST-7\?fields=summary$/, { status, json: { key: 'TEST-7' } });
    expect(await canReadIssue(h.requester, 'TEST-7')).toBe(status === 200);
  });
});

describe('Jira demo writes', () => {
  it.each([
    [[{ key: 'BUS', projectTypeKey: 'business' }, { key: 'DEV', projectTypeKey: 'software' }], 'DEV'],
    [[{ key: 'BUS', projectTypeKey: 'business' }], 'BUS'],
    [[], undefined],
  ])('selects a software project with safe fallbacks (%j)', async (values, expected) => {
    const h = new FakeHttp().on('GET', /^\/rest\/api\/3\/project\/search\?maxResults=50&orderBy=key$/, { json: { values, isLast: true } });
    expect(await firstSoftwareProject(h.requester)).toBe(expected);
  });
  it.each(['issueTypes', 'values'])('accepts the %s create-metadata envelope, excludes subtasks and sends ADF', async (envelope) => {
    const h = new FakeHttp().on('GET', /^\/rest\/api\/3\/issue\/createmeta\/TEST\/issuetypes$/, { json: { [envelope]: [{ id: '1', name: 'Task', subtask: true }, { id: '2', name: 'Bug', subtask: false }, { id: '3', name: 'Story', subtask: false }] } }).on('POST', /^\/rest\/api\/3\/issue$/, { status: 201, json: { id: '100', key: 'TEST-7' } });
    expect(await createIssue(h.requester, 'TEST', 'Demo', adf, ['plainsight-demo'])).toBe('TEST-7');
    expect(h.calls[1]?.body).toEqual({ fields: { project: { key: 'TEST' }, issuetype: { id: '3' }, summary: 'Demo', description: adf, labels: ['plainsight-demo'] } });
  });
  it('does not create an issue when only subtask types exist', async () => {
    const h = new FakeHttp().on('GET', /issuetypes$/, { json: { issueTypes: [{ id: '1', name: 'Subtask', subtask: true }] } });
    await expect(createIssue(h.requester, 'TEST', 'Demo', adf, [])).rejects.toThrow('no issue type');
    expect(h.calls).toHaveLength(1);
  });
  it('rejects a successful create response with no issue key', async () => {
    const h = new FakeHttp().on('GET', /issuetypes$/, { json: { issueTypes: [{ id: '2', name: 'Task' }] } }).on('POST', /^\/rest\/api\/3\/issue$/, { status: 201, json: { id: '100' } });
    await expect(createIssue(h.requester, 'TEST', 'Demo', adf, [])).rejects.toThrow('no key');
  });
  it('posts comment ADF, returns its id, and accepts an empty 204 delete response', async () => {
    const h = new FakeHttp().on('POST', /^\/rest\/api\/3\/issue\/TEST-7\/comment$/, { status: 201, json: { id: '9' } }).on('DELETE', /^\/rest\/api\/3\/issue\/TEST-7$/, { status: 204 });
    expect(await addComment(h.requester, 'TEST-7', adf)).toBe('9');
    expect(h.calls[0]?.body).toEqual({ body: adf });
    await expect(deleteIssue(h.requester, 'TEST-7')).resolves.toBeUndefined();
  });
  it('rejects a comment create response with no id', async () => {
    const h = new FakeHttp().on('POST', /comment$/, { status: 201, json: {} });
    await expect(addComment(h.requester, 'TEST-7', adf)).rejects.toThrow('no id');
  });
  it.each([404, 403, 429])('propagates write failure %i', async (status) => {
    const h = new FakeHttp().on('DELETE', /TEST-7$/, () => ({ status, headers: { 'retry-after': '60' } }));
    await expect(deleteIssue(h.requester, 'TEST-7')).rejects.toMatchObject({ status });
  });
});
