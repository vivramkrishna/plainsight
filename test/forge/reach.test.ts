import { describe, expect, it } from 'vitest';
import { reachFor } from '../../src/forge/reach';
import { getRestrictions } from '../../src/forge/adapters/confluence';
import { makeTestDeps } from './fakes';

// V-154: a generic restrictions.user expansion returns no user list at all.
function setup(users: string[] = [], groups: string[] = []) {
  const d = makeTestDeps();
  d.http.on('GET', /^\/wiki\/rest\/api\/content\/42\/restriction\/byOperation\?/, ({ path }) => {
    const expand = new URL(path, 'https://acme.atlassian.net').searchParams.get('expand')?.split(',') ?? [];
    const operation = (op: string, ids: string[]) => ({ restrictions: {
      ...(expand.includes(`${op}.restrictions.user`) ? { user: { results: ids.map((accountId) => ({ accountId, displayName: `Name ${accountId}` })) } } : {}),
      ...(expand.includes(`${op}.restrictions.group`) ? { group: { results: groups.map((id) => ({ id })) } } : {}),
    } });
    return { json: { read: operation('read', users), update: operation('update', ['editor']) } };
  });
  return d;
}
const permission = (type: string, id: string, key = 'read', targetType = 'space') => ({ principal: { type, id }, operation: { key, targetType } });
const permissionPath = /^\/wiki\/api\/v2\/spaces\/100\/permissions\?limit=250$/;

describe('reach (§14) using real restriction expansion semantics', () => {
  it('counts named read principals and groups, ignoring editors and broad space access', async () => {
    const d = setup(['alice', 'bob'], ['reviewers']);
    d.http.on('GET', permissionPath, { json: { results: [permission('anonymous', '')] } });
    expect(await reachFor(d.asApp, '42', '100')).toEqual({ summary: 'Restricted: 2 people and 1 group (and their AI agents)', anonymous: false, allLicensedUsers: false, userCountApprox: 2 });
    expect(d.http.calls.some((c) => c.path.includes('/permissions'))).toBe(false);
  });
  it('includes restricted user display names in the reach summary (§14)', async () => {
    const d = setup(['alice', 'bob']);
    d.http.on('GET', /^\/wiki\/rest\/api\/user\?accountId=alice$/, { json: { accountId: 'alice', displayName: 'Alice' } });
    d.http.on('GET', /^\/wiki\/rest\/api\/user\?accountId=bob$/, { json: { accountId: 'bob', displayName: 'Bob' } });
    const reach = await reachFor(d.asApp, '42', '100');
    expect(reach).toMatchObject({ userCountApprox: 2, anonymous: false, allLicensedUsers: false });
    expect(reach?.summary).toContain('Alice');
    expect(reach?.summary).toContain('Bob');
  });
  it('bounds named-user lookups at ten and counts the remaining restricted people', async () => {
    const d = setup(Array.from({ length: 12 }, (_, i) => `u${i}`));
    d.http.on('GET', /^\/wiki\/rest\/api\/user\?accountId=u\d+$/, ({ path }) => ({ json: { displayName: `Person ${path.split('=')[1]}` } }));
    const reach = await reachFor(d.asApp, '42', '100');
    expect(reach?.userCountApprox).toBe(12);
    expect(reach?.summary).toContain('Person u0');
    expect(reach?.summary).toContain('Person u9');
    expect(reach?.summary).not.toContain('Person u10');
    expect(reach?.summary).toContain('2 more');
    expect(d.http.calls.filter((c) => c.path.includes('/user?'))).toHaveLength(10);
  });
  it('keeps the restricted count if display names cannot be fetched', async () => {
    const d = setup(['alice']);
    d.http.on('GET', /^\/wiki\/rest\/api\/user\?accountId=alice$/, { status: 500 });
    expect(await reachFor(d.asApp, '42', '100')).toMatchObject({ userCountApprox: 1, anonymous: false, allLicensedUsers: false });
    expect(d.http.calls.some((c) => c.path.includes('/permissions'))).toBe(false);
  });
  it('requests both read and update lists so a snapshot never loses editors (V-154)', async () => {
    const d = setup(['alice'], ['reviewers']);
    expect(await getRestrictions(d.asApp.confluence, '42')).toEqual({ read: { users: ['alice'], groups: ['reviewers'] }, update: { users: ['editor'], groups: ['reviewers'] } });
  });
  it('does not invent a group membership count', async () => {
    const d = setup([], ['group-a', 'group-b']);
    expect(await reachFor(d.asApp, '42', '100')).toMatchObject({ userCountApprox: 0, anonymous: false, allLicensedUsers: false, summary: expect.stringContaining('2 groups') });
  });
  it('reports anonymous space read permission but ignores unrelated operations', async () => {
    const d = setup();
    d.http.on('GET', permissionPath, { json: { results: [permission('anonymous', ''), permission('user', 'alice'), permission('user', 'editor', 'administer')] } });
    expect(await reachFor(d.asApp, '42', '100')).toMatchObject({ anonymous: true, allLicensedUsers: false, userCountApprox: 1, summary: expect.stringContaining('Anyone on the internet') });
  });
  it.each(['confluence-users', 'users', 'site-users', 'all-users'])('recognizes the known broad group %s', async (id) => {
    const d = setup();
    d.http.on('GET', permissionPath, { json: { results: [permission('group', id)] } });
    expect(await reachFor(d.asApp, '42', '100')).toMatchObject({ anonymous: false, allLicensedUsers: true, summary: expect.stringContaining('Everyone with Confluence access') });
  });
  it('counts read users/groups only and does not guess membership from opaque group ids', async () => {
    const d = setup();
    d.http.on('GET', permissionPath, { json: { results: [permission('group', 'opaque-id'), permission('user', 'alice'), permission('user', 'bob'), permission('anonymous', '', 'administer'), permission('group', 'all-users', 'read', 'page')] } });
    expect(await reachFor(d.asApp, '42', '100')).toEqual({ anonymous: false, allLicensedUsers: false, userCountApprox: 2, summary: '1 group and 2 people with space access, and their AI agents' });
  });
  it('returns no estimate when unrestricted and the space is unknown', async () => {
    const d = setup();
    expect(await reachFor(d.asApp, '42')).toBeUndefined();
    expect(d.http.calls).toHaveLength(1);
  });
  it.each(['restrictions', 'permissions'])('hides the estimate if %s cannot be read', async (failing) => {
    const d = setup();
    d.http.on('GET', failing === 'restrictions' ? /restriction\/byOperation/ : permissionPath, { status: 403 });
    expect(await reachFor(d.asApp, '42', '100')).toBeUndefined();
  });
});
