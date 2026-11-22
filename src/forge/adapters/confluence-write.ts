// Confluence writes used by the demo seeder (§15): spaces, pages, versions, trash. The seeder is the only caller;
// policy side effects (labels, restrictions, comments) live in confluence.ts.

import { route } from '@forge/api';
import type { Requester } from '../platform/ports';
import { getJson, isNotFound, sendJson } from './http';

export interface PageRef {
  id: string;
  version: number;
  title: string;
}

export async function findSpace(req: Requester, key: string): Promise<{ id: string; key: string } | undefined> {
  const r = await getJson<{ results?: { id: string; key: string }[] }>(req, route`/wiki/api/v2/spaces?keys=${key}&limit=1`);
  return r.results?.[0];
}

export async function createSpace(req: Requester, key: string, name: string, description: string): Promise<{ id: string; key: string }> {
  const r = await sendJson<{ id: number | string; key: string }>(req, 'POST', route`/wiki/rest/api/space`, { key, name, description: { plain: { value: description, representation: 'plain' } } });
  if (!r) throw new Error('space create returned no body');
  return { id: String(r.id), key: r.key };
}

export async function createPage(req: Requester, spaceId: string, title: string, storage: string, parentId?: string): Promise<PageRef> {
  const r = await sendJson<{ id: string; version?: { number?: number }; title: string }>(req, 'POST', route`/wiki/api/v2/pages`, {
    spaceId, status: 'current', title, ...(parentId ? { parentId } : {}), body: { representation: 'storage', value: storage },
  });
  if (!r) throw new Error('page create returned no body');
  return { id: String(r.id), version: r.version?.number ?? 1, title: r.title };
}

export async function updatePage(req: Requester, page: PageRef, storage: string, message?: string): Promise<PageRef> {
  const r = await sendJson<{ id: string; version?: { number?: number }; title: string }>(req, 'PUT', route`/wiki/api/v2/pages/${page.id}`, {
    id: page.id, status: 'current', title: page.title, body: { representation: 'storage', value: storage }, version: { number: page.version + 1, ...(message ? { message } : {}) },
  });
  return { id: page.id, version: r?.version?.number ?? page.version + 1, title: page.title };
}

export async function findPageByTitle(req: Requester, spaceId: string, title: string): Promise<PageRef | undefined> {
  const r = await getJson<{ results?: { id: string; title: string; version?: { number?: number } }[] }>(req, route`/wiki/api/v2/spaces/${spaceId}/pages?title=${title}&limit=1`);
  const p = r.results?.[0];
  return p ? { id: String(p.id), title: p.title, version: p.version?.number ?? 1 } : undefined;
}

/**
 * Moves a page to the trash (not a purge, §15). v1 on purpose: v2 `DELETE /wiki/api/v2/pages/{id}` needs the extra
 * `delete:page:confluence` scope (live 401 "scope does not match", V-156); v1 runs on `write:confluence-content`.
 * Never pass `status=trashed` here: on v1 that purges a page that is already in the trash.
 */
export async function trashPage(req: Requester, pageId: string): Promise<boolean> {
  try {
    await sendJson(req, 'DELETE', route`/wiki/rest/api/content/${pageId}`);
    return true;
  } catch (e) {
    if (isNotFound(e)) return false;
    throw e;
  }
}

/** A page or blog post as the editor stores it, for an owner-initiated edit (strip hidden content). */
export interface EditableContent extends PageRef {
  kind: 'page' | 'blogpost';
  storage: string;
  ownerId?: string;
  authorId?: string;
}

export async function getForEdit(req: Requester, kind: 'page' | 'blogpost', id: string): Promise<EditableContent> {
  const path = kind === 'page' ? route`/wiki/api/v2/pages/${id}?body-format=storage` : route`/wiki/api/v2/blogposts/${id}?body-format=storage`;
  const r = await getJson<{ id: string; title: string; ownerId?: string; authorId?: string; version?: { number?: number }; body?: { storage?: { value?: string } } }>(req, path);
  return { kind, id: String(r.id), title: r.title, version: r.version?.number ?? 1, storage: r.body?.storage?.value ?? '', ...(r.ownerId ? { ownerId: r.ownerId } : {}), ...(r.authorId ? { authorId: r.authorId } : {}) };
}

/**
 * New version of a page or blog post (reversible from page history). As the user this v2 call needs the granular
 * `write:page:confluence` / `write:blogpost:confluence` scopes: without them Forge answers NEEDS_AUTHENTICATION_ERR,
 * and the v1 `PUT /wiki/rest/api/content/{id}` is gone (410). VERIFY-LOG V-152.
 */
export async function updateContent(req: Requester, c: EditableContent, storage: string, message: string): Promise<number> {
  const body = { id: c.id, status: 'current', title: c.title, body: { representation: 'storage', value: storage }, version: { number: c.version + 1, message } };
  const path = c.kind === 'page' ? route`/wiki/api/v2/pages/${c.id}` : route`/wiki/api/v2/blogposts/${c.id}`;
  const r = await sendJson<{ version?: { number?: number } }>(req, 'PUT', path, body);
  return r?.version?.number ?? c.version + 1;
}
