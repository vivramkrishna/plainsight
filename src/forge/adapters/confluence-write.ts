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

/** Moves a page to the trash (not a purge, §15). */
export async function trashPage(req: Requester, pageId: string): Promise<boolean> {
  try {
    await sendJson(req, 'DELETE', route`/wiki/api/v2/pages/${pageId}`);
    return true;
  } catch (e) {
    if (isNotFound(e)) return false;
    throw e;
  }
}
