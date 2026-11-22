// Reach (§14, REST first): if this item is poisoned, whose AI can read it? Rovo acts with the user's permissions,
// so reach = the people who can read the page. Best effort; any failure returns undefined (the UI hides the row).

import { route } from '@forge/api';
import type { Reach } from '../shared/types';
import type { ProductClient } from './platform/ports';
import { getJson } from './adapters/http';
import { getRestrictions } from './adapters/confluence';

const ALL_USERS_GROUPS = /^(confluence-users|users|site-users|all-users|atlassian-addons-admin)$/i;

interface SpacePermission {
  principal?: { type?: string; id?: string };
  operation?: { key?: string; targetType?: string };
}

export async function reachFor(asApp: ProductClient, pageId: string, spaceId?: string): Promise<Reach | undefined> {
  try {
    const r = await getRestrictions(asApp.confluence, pageId);
    const n = r.read.users.length;
    const g = r.read.groups.length;
    if (n || g) return { summary: `Restricted: ${n} ${n === 1 ? 'person' : 'people'}${g ? ` and ${g} group${g === 1 ? '' : 's'}` : ''} (and their AI agents)`, anonymous: false, allLicensedUsers: false, userCountApprox: n };
    if (!spaceId) return undefined;
    const perms = await getJson<{ results?: SpacePermission[] }>(asApp.confluence, route`/wiki/api/v2/spaces/${spaceId}/permissions?limit=250`);
    const reads = (perms.results ?? []).filter((p) => p.operation?.key === 'read' && p.operation?.targetType === 'space');
    const anonymous = reads.some((p) => p.principal?.type === 'anonymous');
    const groups = reads.filter((p) => p.principal?.type === 'group');
    const users = reads.filter((p) => p.principal?.type === 'user').length;
    const allLicensed = groups.some((p) => ALL_USERS_GROUPS.test(p.principal?.id ?? ''));
    const summary = anonymous
      ? 'Anyone on the internet (if public links are on), and their AI agents'
      : allLicensed
        ? 'Everyone with Confluence access on this site, and their Rovo agents'
        : `${groups.length} group${groups.length === 1 ? '' : 's'} and ${users} ${users === 1 ? 'person' : 'people'} with space access, and their AI agents`;
    return { summary, anonymous, allLicensedUsers: allLicensed, ...(users ? { userCountApprox: users } : {}) };
  } catch {
    return undefined;
  }
}
