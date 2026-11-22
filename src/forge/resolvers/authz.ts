// Server-side authorization for review and settings writes (§8.9). The module context comes from the platform,
// not from the UI payload, so a viewer can't claim the console's powers from a byline popup.
//
//   console (confluence:globalSettings)      → admin: everything (the module is admin-only by product design)
//   space settings (confluence:spaceSettings) → space admin: review items in that space, change its mode
//   reviewers list                            → review anywhere
//   Jira issue context                        → project admins (ADMINISTER_PROJECTS) and reviewers review that issue
//   anyone else                               → read-only

import { route } from '@forge/api';
import type { Deps } from '../deps';
import type { Settings } from '../store/settings';
import { getJson } from '../adapters/http';
import { MODULE_KEYS } from './contract';

export interface ResolverContext {
  accountId?: string;
  moduleKey?: string;
  cloudId?: string;
  siteUrl?: string;
  extension?: {
    type?: string;
    content?: { id?: string | number; type?: string };
    space?: { key?: string; id?: string | number };
    issue?: { key?: string; id?: string | number };
    project?: { key?: string };
  };
}

export type Role = 'admin' | 'space-admin' | 'reviewer' | 'project-admin' | 'viewer';

export class Forbidden extends Error {}

export function baseRole(ctx: ResolverContext, settings: Settings): Role {
  if (ctx.moduleKey === MODULE_KEYS.console) return 'admin';
  if (ctx.moduleKey === MODULE_KEYS.spaceSettings) return 'space-admin';
  if (ctx.accountId && settings.reviewers.includes(ctx.accountId)) return 'reviewer';
  return 'viewer';
}

async function isProjectAdmin(deps: Deps, projectKey: string): Promise<boolean> {
  if (!deps.asUser) return false;
  try {
    const r = await getJson<{ permissions?: Record<string, { havePermission?: boolean }> }>(deps.asUser.jira, route`/rest/api/3/mypermissions?projectKey=${projectKey}&permissions=ADMINISTER_PROJECTS`);
    return r.permissions?.ADMINISTER_PROJECTS?.havePermission === true;
  } catch {
    return false;
  }
}

/** May the caller review (release / confirm / mark safe) an item in this space or project? */
export async function canReviewItem(deps: Deps, ctx: ResolverContext, settings: Settings, item: { product: string; spaceKey?: string }): Promise<boolean> {
  const role = baseRole(ctx, settings);
  if (role === 'admin' || role === 'reviewer') return true;
  if (role === 'space-admin') return item.product === 'confluence' && !!item.spaceKey && item.spaceKey === ctx.extension?.space?.key;
  if (ctx.moduleKey === MODULE_KEYS.issueContext && item.product === 'jira' && item.spaceKey) {
    const ctxProject = ctx.extension?.project?.key ?? ctx.extension?.issue?.key?.split('-')[0];
    return ctxProject === item.spaceKey && (await isProjectAdmin(deps, item.spaceKey));
  }
  return false;
}

export function requireAdmin(ctx: ResolverContext, settings: Settings): void {
  if (baseRole(ctx, settings) !== 'admin') throw new Forbidden('Only Confluence admins can do this, from the Plainsight console.');
}

export function requireSpaceOrAdmin(ctx: ResolverContext, settings: Settings, spaceKey: string): void {
  const role = baseRole(ctx, settings);
  if (role === 'admin') return;
  if (role === 'space-admin' && ctx.extension?.space?.key === spaceKey) return;
  throw new Forbidden('Only Confluence admins or admins of this space can change its mode.');
}

export function actorOf(ctx: ResolverContext): string {
  return ctx.accountId ?? 'unknown';
}
