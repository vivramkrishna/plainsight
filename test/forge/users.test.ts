import { describe, expect, it } from 'vitest';
import { appAccountId, authorTrust } from '../../src/forge/adapters/users';
import { makeTestDeps } from './fakes';

describe('author trust (§8.8, §9.6)', () => {
  it.each([
    ['confluence', { accountType: 'atlassian' }, 'internal'],
    ['jira', { accountType: 'atlassian' }, 'internal'],
    ['jira', { accountType: 'customer' }, 'low'],
    ['jira', { accountType: 'app' }, 'low'],
    ['confluence', { accountType: 'atlassian', isGuest: true }, 'low'],
    ['confluence', { accountType: 'anonymous' }, 'low'],
    ['confluence', { accountType: 'future-type' }, 'unknown'],
  ] as const)('%s account %j has trust %s', async (product, user, expected) => {
    const d = makeTestDeps();
    const path = product === 'jira' ? /^\/rest\/api\/3\/user\?accountId=u$/ : /^\/wiki\/rest\/api\/user\?accountId=u$/;
    d.http.on('GET', path, { json: { accountId: 'u', ...user } });
    expect(await authorTrust(d.asApp, product, 'u', { reviewers: [] })).toBe(expected);
  });
  it('treats absent authors as anonymous without making a lookup', async () => {
    const d = makeTestDeps();
    expect(await authorTrust(d.asApp, 'jira', undefined, { reviewers: [] })).toBe('low');
    expect(await authorTrust(d.asApp, 'none', undefined, { reviewers: [] })).toBe('unknown');
    expect(d.http.calls).toEqual([]);
  });
  it.each([{ reviewers: ['u'] }, { reviewers: [], spaceAdmins: ['u'] }])('trusts configured reviewers/admins without lookup (%j)', async (opts) => {
    const d = makeTestDeps();
    expect(await authorTrust(d.asApp, 'confluence', 'u', opts)).toBe('trusted');
    expect(d.http.calls).toEqual([]);
  });
  it.each([403, 404, 500])('lookup failure %i is unknown', async (status) => {
    const d = makeTestDeps();
    d.http.on('GET', /user\?accountId=u$/, { status });
    expect(await authorTrust(d.asApp, 'confluence', 'u', { reviewers: [] })).toBe('unknown');
    expect(await authorTrust(d.asApp, 'jira', 'u', { reviewers: [] })).toBe('unknown');
  });
  it('recognizes our app without trusting a different app', async () => {
    const d = makeTestDeps();
    d.http.on('GET', /user\?accountId=/, { json: { accountType: 'app' } });
    expect(await authorTrust(d.asApp, 'jira', 'ours', { reviewers: [], appAccountId: 'ours' })).toBe('internal');
    expect(await authorTrust(d.asApp, 'jira', 'theirs', { reviewers: [], appAccountId: 'ours' })).toBe('low');
  });
  it('caches the app identity in installation KVS, never across installations', async () => {
    const a = makeTestDeps();
    const b = makeTestDeps();
    a.http.on('GET', /^\/wiki\/rest\/api\/user\/current$/, { json: { accountId: 'app-a' } });
    b.http.on('GET', /^\/wiki\/rest\/api\/user\/current$/, { json: { accountId: 'app-b' } });
    expect(await appAccountId(a.kv, a.asApp)).toBe('app-a');
    expect(await appAccountId(a.kv, a.asApp)).toBe('app-a');
    expect(await appAccountId(b.kv, b.asApp)).toBe('app-b');
    expect(a.http.calls).toHaveLength(1);
    expect(b.http.calls).toHaveLength(1);
  });
  it('does not cache failed identity lookups', async () => {
    const d = makeTestDeps();
    expect(await appAccountId(d.kv, d.asApp)).toBeUndefined();
    d.http.on('GET', /^\/wiki\/rest\/api\/user\/current$/, { json: { accountId: 'app' } });
    expect(await appAccountId(d.kv, d.asApp)).toBe('app');
    expect(d.http.calls).toHaveLength(2);
  });
});
