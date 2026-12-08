// Confluence REST adapter (§9.4, §9.7). Read paths turn a ContentRef into RawContent for the engine; write paths
// are the side effects policy-exec.ts runs (labels, restrictions, footer comments). Every call takes a Requester,
// so the same code serves asApp (worker) and asUser (Rovo actions, §5.4).

import { assumeTrustedRoute, route } from '@forge/api';
import type { ContentKind, ContentRef, RawContent } from '../../shared/types';
import type { Requester } from '../platform/ports';
import { getJson, HttpError, isForbidden, isNotFound, paginate, sendJson, send } from './http';

export const MAX_ATTACHMENT_BYTES = 20 * 1024 * 1024;

interface V2Body {
  storage?: { value?: string };
}
interface V2Version {
  number?: number;
  authorId?: string;
  createdAt?: string;
}
interface V2Page {
  id: string;
  title?: string;
  spaceId?: string;
  status?: string;
  version?: V2Version;
  body?: V2Body;
  authorId?: string;
  ownerId?: string;
  _links?: { webui?: string; base?: string };
}
interface V2Comment {
  id: string;
  pageId?: string;
  blogPostId?: string;
  title?: string;
  version?: V2Version;
  body?: V2Body;
  _links?: { webui?: string };
}
interface V2Attachment {
  id: string;
  title?: string;
  pageId?: string;
  blogPostId?: string;
  mediaType?: string;
  fileSize?: number;
  downloadLink?: string;
  version?: V2Version;
  _links?: { download?: string; webui?: string };
}

export interface FetchedContent {
  raw: RawContent;
  authorId?: string;
  labels: string[];
  /** Page/blog id that owns this item (the content itself for pages). Restrictions and labels go here. */
  containerId: string;
  /** The page or blog post is in the trash (a plain GET still answers 200 with status "trashed"). */
  trashed?: boolean;
}

export async function spaceKeyFor(req: Requester, spaceId: string | undefined): Promise<string | undefined> {
  // No module-level cache: a warm runtime may serve several installations.
  if (!spaceId) return undefined;
  try {
    return (await getJson<{ key?: string }>(req, route`/wiki/api/v2/spaces/${spaceId}`)).key;
  } catch {
    return undefined;
  }
}

async function labelsFor(req: Requester, kind: 'pages' | 'blogposts', id: string): Promise<string[]> {
  try {
    const r = await getJson<{ results?: { name?: string }[] }>(req, route`/wiki/api/v2/${kind}/${id}/labels?limit=100`);
    return (r.results ?? []).map((l) => (l.name ?? '').toLowerCase()).filter(Boolean);
  } catch {
    return [];
  }
}

export function siteUrl(baseUrl: string | undefined, webui: string | undefined): string | undefined {
  if (!webui) return undefined;
  if (/^https?:\/\//.test(webui)) return webui;
  if (!baseUrl) return undefined;
  // The base may be the site root or already end in /wiki (v2 `_links.base`, scan-service), never both (V-190).
  const base = baseUrl.replace(/\/$/, '');
  return `${base}${base.endsWith('/wiki') || webui.startsWith('/wiki') ? '' : '/wiki'}${webui}`;
}

/** Fetch a Confluence item for scanning. Read failures come back as RawContent.readError (→ UNKNOWN, I-11). */
export async function fetchConfluence(req: Requester, ref: ContentRef, opts: { baseUrl?: string; version?: number } = {}): Promise<FetchedContent> {
  try {
    switch (ref.kind) {
      case 'page':
      case 'blogpost': {
        const kind = ref.kind === 'page' ? 'pages' : 'blogposts';
        const p = opts.version
          ? await getJson<V2Page>(req, route`/wiki/api/v2/${kind}/${ref.id}?body-format=storage&version=${opts.version}`)
          : await getJson<V2Page>(req, route`/wiki/api/v2/${kind}/${ref.id}?body-format=storage`);
        const spaceKey = ref.spaceKey ?? (await spaceKeyFor(req, p.spaceId));
        const labels = await labelsFor(req, kind, ref.id);
        return {
          raw: {
            ref: { ...ref, spaceKey, title: p.title ?? ref.title, version: p.version?.number, url: siteUrl(opts.baseUrl ?? p._links?.base, p._links?.webui) ?? ref.url },
            format: 'storage',
            body: p.body?.storage?.value ?? '',
          },
          authorId: p.version?.authorId ?? p.authorId,
          labels,
          containerId: ref.id,
          ...(p.status === 'trashed' ? { trashed: true } : {}),
        };
      }
      case 'footer-comment':
      case 'inline-comment': {
        const kind = ref.kind === 'footer-comment' ? 'footer-comments' : 'inline-comments';
        const c = await getJson<V2Comment>(req, route`/wiki/api/v2/${kind}/${ref.id}?body-format=storage`);
        const parent = c.pageId ?? c.blogPostId ?? ref.parentId;
        return {
          raw: { ref: { ...ref, parentId: parent, version: c.version?.number, title: ref.title ?? 'Comment', url: siteUrl(opts.baseUrl, c._links?.webui) ?? ref.url }, format: 'storage', body: c.body?.storage?.value ?? '' },
          authorId: c.version?.authorId,
          labels: [],
          containerId: parent ?? ref.id,
        };
      }
      case 'attachment': {
        const a = await getJson<V2Attachment>(req, route`/wiki/api/v2/attachments/${ref.id}`);
        const parent = a.pageId ?? a.blogPostId ?? ref.parentId;
        const base: RawContent = {
          ref: { ...ref, parentId: parent, title: a.title ?? ref.title, version: a.version?.number, url: siteUrl(opts.baseUrl, a._links?.webui) ?? ref.url },
          format: 'file',
          filename: a.title,
          mediaType: a.mediaType,
          declaredSize: a.fileSize,
        };
        const meta = { authorId: a.version?.authorId, labels: [], containerId: parent ?? ref.id };
        if ((a.fileSize ?? 0) > MAX_ATTACHMENT_BYTES) return { raw: { ...base, readError: 'too-large', readErrorDetail: `${a.fileSize} bytes` }, ...meta };
        const link = a.downloadLink ?? a._links?.download;
        if (!link) return { raw: { ...base, readError: 'unsupported', readErrorDetail: 'no download link' }, ...meta };
        const res = await send(req, assumeTrustedRoute(`/wiki${assumeRelative(link)}`), { method: 'GET', headers: { Accept: '*/*' } });
        const len = Number(res.headers.get('content-length') ?? 0);
        if (len > MAX_ATTACHMENT_BYTES) return { raw: { ...base, readError: 'too-large', readErrorDetail: `${len} bytes` }, ...meta };
        const bytes = new Uint8Array(await res.arrayBuffer());
        if (bytes.length > MAX_ATTACHMENT_BYTES) return { raw: { ...base, readError: 'too-large' }, ...meta };
        return { raw: { ...base, bytes }, ...meta };
      }
      default:
        return { raw: { ref, format: 'text', readError: 'unsupported', readErrorDetail: `kind ${ref.kind}` }, labels: [], containerId: ref.id };
    }
  } catch (e) {
    if (needsUserConsent(e)) throw e; // the caller decides: resolvers let Forge prompt, actions answer UNKNOWN
    return { raw: { ref, format: 'storage', readError: readErrorOf(e), readErrorDetail: (e as Error).message?.slice(0, 200) }, labels: [], containerId: ref.parentId ?? ref.id };
  }
}

/** Forge's asUser consent error (`NEEDS_AUTHENTICATION_ERR`). */
export function needsUserConsent(e: unknown): boolean {
  const x = e as { name?: unknown; code?: unknown; message?: unknown } | null;
  return !!x && [x.name, x.code, x.message].some((v) => typeof v === 'string' && v.includes('NEEDS_AUTHENTICATION_ERR'));
}

/** Download links are relative paths like `/download/attachments/…`; reject anything absolute or traversing. */
function assumeRelative(link: string): string {
  if (!link.startsWith('/') || link.startsWith('//') || link.includes('..')) throw new HttpError(400, 'BadRequest', 'unexpected download link');
  return link.replace(/^\/wiki(?=\/)/, '');
}

export function readErrorOf(e: unknown): NonNullable<RawContent['readError']> {
  if (isNotFound(e)) return 'not-found';
  if (isForbidden(e)) return 'forbidden';
  if (e instanceof HttpError && e.kind === 'RateLimited') return 'rate-limited';
  return 'error';
}

// ───── Versions (attribution, §9.5) ─────

export async function listPageVersions(req: Requester, pageId: string, max = 10): Promise<{ number: number; authorId?: string; createdAt?: string }[]> {
  const r = await getJson<{ results?: { number?: number; authorId?: string; createdAt?: string }[] }>(req, route`/wiki/api/v2/pages/${pageId}/versions?limit=${max}&sort=-modified-date`);
  return (r.results ?? []).filter((v): v is { number: number; authorId?: string; createdAt?: string } => typeof v.number === 'number').slice(0, max);
}

// ───── Restrictions (§9.4) ─────

export interface RestrictionPrincipal {
  users: string[]; // accountIds
  groups: string[]; // group ids (or names on old sites)
}
export interface RestrictionSnapshot {
  read: RestrictionPrincipal;
  update: RestrictionPrincipal;
}

interface V1Restriction {
  restrictions?: { user?: { results?: { accountId?: string }[] }; group?: { results?: { id?: string; name?: string }[] } };
}

/** The expand must name each operation (`read.restrictions.user`); `restrictions.user` returns no users at all (V-154). */
export async function getRestrictions(req: Requester, contentId: string): Promise<RestrictionSnapshot> {
  const r = await getJson<{ read?: V1Restriction; update?: V1Restriction }>(req, route`/wiki/rest/api/content/${contentId}/restriction/byOperation?expand=read.restrictions.user,read.restrictions.group,update.restrictions.user,update.restrictions.group`);
  const principal = (x?: V1Restriction): RestrictionPrincipal => ({
    users: (x?.restrictions?.user?.results ?? []).map((u) => u.accountId).filter((v): v is string => !!v),
    groups: (x?.restrictions?.group?.results ?? []).map((g) => g.id ?? g.name).filter((v): v is string => !!v),
  });
  return { read: principal(r.read), update: principal(r.update) };
}

const restrictionBody = (op: 'read' | 'update', p: RestrictionPrincipal) => ({
  operation: op,
  restrictions: { user: p.users.map((accountId) => ({ type: 'known', accountId })), group: p.groups.map((id) => ({ type: 'group', id })) },
});

/** Restrict reading (and editing) to the given users. Replaces existing restrictions. */
export async function restrictTo(req: Requester, contentId: string, accountIds: string[]): Promise<void> {
  const p = { users: [...new Set(accountIds)], groups: [] };
  await sendJson(req, 'PUT', route`/wiki/rest/api/content/${contentId}/restriction`, [restrictionBody('read', p), restrictionBody('update', p)]);
}

/** Restore an exact snapshot: clear, then put back whatever was there (§9.4 Release). */
export async function restoreRestrictions(req: Requester, contentId: string, snap: RestrictionSnapshot): Promise<void> {
  await sendJson(req, 'DELETE', route`/wiki/rest/api/content/${contentId}/restriction`);
  const ops = (['read', 'update'] as const).filter((op) => snap[op].users.length || snap[op].groups.length);
  if (ops.length) await sendJson(req, 'PUT', route`/wiki/rest/api/content/${contentId}/restriction`, ops.map((op) => restrictionBody(op, snap[op])));
}

// ───── Labels and comments ─────

export async function addLabel(req: Requester, contentId: string, name: string): Promise<void> {
  await sendJson(req, 'POST', route`/wiki/rest/api/content/${contentId}/label`, [{ prefix: 'global', name }]);
}

export async function removeLabel(req: Requester, contentId: string, name: string): Promise<void> {
  try {
    await sendJson(req, 'DELETE', route`/wiki/rest/api/content/${contentId}/label/${name}`);
  } catch (e) {
    if (!isNotFound(e)) throw e;
  }
}

export async function addFooterComment(req: Requester, container: { id: string; kind: ContentKind }, storageHtml: string): Promise<string | undefined> {
  const target = container.kind === 'blogpost' ? { blogPostId: container.id } : { pageId: container.id };
  const r = await sendJson<{ id?: string }>(req, 'POST', route`/wiki/api/v2/footer-comments`, { ...target, body: { representation: 'storage', value: storageHtml } });
  return r?.id;
}

// ───── Users, spaces, search ─────

export interface ConfluenceUser {
  accountId: string;
  accountType?: string; // atlassian | app | customer
  displayName?: string;
  isGuest?: boolean;
}

export async function currentUser(req: Requester): Promise<ConfluenceUser> {
  return getJson<ConfluenceUser>(req, route`/wiki/rest/api/user/current`);
}

export async function getUser(req: Requester, accountId: string): Promise<ConfluenceUser | undefined> {
  try {
    return await getJson<ConfluenceUser>(req, route`/wiki/rest/api/user?accountId=${accountId}`);
  } catch (e) {
    if (isNotFound(e) || isForbidden(e)) return undefined;
    throw e;
  }
}

export interface SpaceSummary {
  id: string;
  key: string;
  name: string;
  type?: string;
}

export async function listSpaces(req: Requester, max = 250): Promise<SpaceSummary[]> {
  return paginate<SpaceSummary>(req, route`/wiki/api/v2/spaces?limit=50&status=current`, (next) => assumeTrustedRoute(`/wiki${relNext(next)}`), max);
}

export interface SpaceContentItem {
  id: string;
  kind: 'page' | 'blogpost';
  title?: string;
  modifiedAt?: number;
}

/**
 * Pages and blog posts in a space, most recently modified first, through the v2 API (§9.2). Replaces CQL search,
 * which needs the extra `search:confluence` scope (live 401 "scope does not match", VERIFY-LOG V-150). With
 * `sinceMs`, listing stops at the first item modified before it (the lists are sorted newest first).
 */
export async function listSpaceContent(req: Requester, spaceId: string, opts: { sinceMs?: number; max: number }): Promise<SpaceContentItem[]> {
  const out: SpaceContentItem[] = [];
  const kinds = [
    { kind: 'page' as const, first: route`/wiki/api/v2/spaces/${spaceId}/pages?sort=-modified-date&limit=250&status=current` },
    { kind: 'blogpost' as const, first: route`/wiki/api/v2/spaces/${spaceId}/blogposts?sort=-modified-date&limit=250&status=current` },
  ];
  for (const { kind, first } of kinds) {
    let r: { results?: { id: string | number; title?: string; version?: { createdAt?: string } }[]; _links?: { next?: string } } = await getJson(req, first);
    let stop = false;
    for (;;) {
      for (const item of r.results ?? []) {
        const modifiedAt = item.version?.createdAt ? Date.parse(item.version.createdAt) : undefined;
        if (opts.sinceMs !== undefined && modifiedAt !== undefined && modifiedAt < opts.sinceMs) {
          stop = true;
          break;
        }
        out.push({ id: String(item.id), kind, ...(item.title ? { title: item.title } : {}), ...(modifiedAt !== undefined ? { modifiedAt } : {}) });
        if (out.length >= opts.max) return out;
      }
      const next = r._links?.next;
      if (stop || !next) break;
      r = await getJson(req, assumeTrustedRoute(`/wiki${relNext(next)}`));
    }
  }
  return out;
}

export interface ContentChild {
  id: string;
  kind: 'footer-comment' | 'inline-comment' | 'attachment';
  title?: string;
}

/**
 * Top-level footer comments, inline comments and attachments of a page or blog post (v2 API, no search scope), for
 * "Scan existing content" on a site that already had content before install. Replies to comments are not listed.
 */
export async function listContentChildren(req: Requester, parent: { kind: 'page' | 'blogpost'; id: string }, max = 250): Promise<ContentChild[]> {
  const toRoute = (next: string) => assumeTrustedRoute(`/wiki${relNext(next)}`);
  const lists = parent.kind === 'page'
    ? [
        { kind: 'footer-comment' as const, first: route`/wiki/api/v2/pages/${parent.id}/footer-comments?limit=100` },
        { kind: 'inline-comment' as const, first: route`/wiki/api/v2/pages/${parent.id}/inline-comments?limit=100` },
        { kind: 'attachment' as const, first: route`/wiki/api/v2/pages/${parent.id}/attachments?limit=100` },
      ]
    : [
        { kind: 'footer-comment' as const, first: route`/wiki/api/v2/blogposts/${parent.id}/footer-comments?limit=100` },
        { kind: 'inline-comment' as const, first: route`/wiki/api/v2/blogposts/${parent.id}/inline-comments?limit=100` },
        { kind: 'attachment' as const, first: route`/wiki/api/v2/blogposts/${parent.id}/attachments?limit=100` },
      ];
  const out: ContentChild[] = [];
  for (const { kind, first } of lists) {
    const items = await paginate<{ id: string | number; title?: string }>(req, first, toRoute, max);
    for (const it of items) out.push({ id: String(it.id), kind, ...(it.title ? { title: it.title } : {}) });
  }
  return out;
}

function relNext(next: string): string {
  const path = next.replace(/^https?:\/\/[^/]+/, '').replace(/^\/wiki(?=\/)/, '');
  if (!path.startsWith('/') || path.startsWith('//') || path.includes('..')) throw new HttpError(400, 'BadRequest', 'unexpected next link');
  return path;
}

/** Light read used to check whether a user can see an item (list-flagged-content, §12.1). */
export async function canRead(req: Requester, kind: ContentKind, id: string): Promise<boolean> {
  const path = kind === 'blogpost' ? 'blogposts' : kind === 'footer-comment' ? 'footer-comments' : kind === 'inline-comment' ? 'inline-comments' : kind === 'attachment' ? 'attachments' : 'pages';
  try {
    await getJson(req, route`/wiki/api/v2/${path}/${id}`);
    return true;
  } catch {
    return false;
  }
}
