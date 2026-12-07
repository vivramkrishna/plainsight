// Author trust (§8.8, §9.6). trusted = reviewer (space admins are added by the caller when known);
// internal = licensed Atlassian account; low = guest, JSM customer, another app, or anonymous; unknown = lookup failed.

import type { Trust } from '../../shared/types';
import type { Kv, ProductClient } from '../platform/ports';
import { currentUser, getUser } from './confluence';
import { getJiraUser } from './jira';

export const APP_ACCOUNT_KEY = 'app:accountId';

/** Our app's own account id (loop prevention §9.3), fetched once and cached in KVS. */
export async function appAccountId(kv: Kv, asApp: ProductClient): Promise<string | undefined> {
  const hit = await kv.get<string>(APP_ACCOUNT_KEY);
  if (hit) return hit;
  try {
    const me = await currentUser(asApp.confluence);
    if (me.accountId) await kv.set(APP_ACCOUNT_KEY, me.accountId);
    return me.accountId;
  } catch {
    return undefined;
  }
}

export function trustFromAccount(a: { accountType?: string; isGuest?: boolean } | undefined, appId?: string, accountId?: string): Trust {
  if (!a) return 'unknown';
  if (accountId && appId && accountId === appId) return 'internal';
  if (a.isGuest) return 'low';
  if (a.accountType === 'atlassian') return 'internal';
  if (a.accountType === 'customer' || a.accountType === 'app' || a.accountType === 'anonymous') return 'low';
  return 'unknown';
}

export async function authorTrust(
  asApp: ProductClient,
  product: 'confluence' | 'jira' | 'none',
  accountId: string | undefined,
  opts: { reviewers: readonly string[]; spaceAdmins?: readonly string[]; appAccountId?: string },
): Promise<Trust> {
  if (product === 'none') return 'unknown';
  if (!accountId) return 'low'; // anonymous
  if (opts.reviewers.includes(accountId) || opts.spaceAdmins?.includes(accountId)) return 'trusted';
  try {
    const user = product === 'jira' ? await getJiraUser(asApp.jira, accountId) : await getUser(asApp.confluence, accountId);
    return trustFromAccount(user, opts.appAccountId, accountId);
  } catch {
    return 'unknown';
  }
}
