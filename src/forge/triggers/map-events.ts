// Map product events to ContentRefs (§9.1). Pure, so it is unit-tested against the documented payload shapes
// (VERIFY-LOG V-020…V-024). Anything that isn't a page, blog post, comment, attachment or issue maps to undefined.

import type { ContentRef } from '../../shared/types';

interface CfContent {
  id?: string | number;
  type?: string;
  title?: string;
  space?: { key?: string };
  version?: { number?: number };
  container?: { id?: string | number; type?: string; title?: string; space?: { key?: string } };
  extensions?: { location?: string };
}

export interface ConfluenceEvent {
  eventType?: string;
  atlassianId?: string;
  selfGenerated?: boolean;
  eventCreatedDate?: string;
  content?: CfContent;
  comment?: CfContent;
  attachment?: CfContent;
}

export function mapConfluenceEvent(e: ConfluenceEvent): ContentRef | undefined {
  const t = e.eventType ?? '';
  if (!/^avi:confluence:(created|updated|restored):(page|blogpost|comment|attachment)$/.test(t)) return undefined;
  const kind = t.split(':')[3];
  const c = (kind === 'comment' ? (e.comment ?? e.content) : kind === 'attachment' ? (e.attachment ?? e.content) : e.content) ?? {};
  if (c.id === undefined || c.id === null) return undefined;
  const id = String(c.id);
  const spaceKey = c.space?.key ?? c.container?.space?.key;
  const base = { product: 'confluence' as const, id, ...(spaceKey ? { spaceKey } : {}), ...(c.version?.number !== undefined ? { version: c.version.number } : {}), ...(c.title ? { title: c.title } : {}) };
  if (kind === 'page' || kind === 'blogpost') return { ...base, kind: c.type === 'blogpost' || kind === 'blogpost' ? 'blogpost' : 'page' };
  const parentId = c.container?.id !== undefined ? String(c.container.id) : undefined;
  if (kind === 'comment') return { ...base, kind: c.extensions?.location === 'inline' ? 'inline-comment' : 'footer-comment', ...(parentId ? { parentId } : {}) };
  return { ...base, kind: 'attachment', ...(parentId ? { parentId } : {}) };
}

/** A page or blog post moved to the trash or deleted: its id, so Plainsight can forget it (restores rescan). */
export function mapConfluenceRemoval(e: ConfluenceEvent): string | undefined {
  if (!/^avi:confluence:(trashed|deleted):(page|blogpost)$/.test(e.eventType ?? '')) return undefined;
  const id = e.content?.id;
  return id === undefined || id === null ? undefined : String(id);
}

export interface JiraEvent {
  eventType?: string;
  atlassianId?: string;
  selfGenerated?: boolean;
  timestamp?: number;
  issue?: { id?: string; key?: string; fields?: { project?: { key?: string }; summary?: string } };
  comment?: { id?: string | number };
}

/** A Jira event can touch the description and a comment; return every ref it implies. */
export function mapJiraEvent(e: JiraEvent): ContentRef[] {
  const t = e.eventType ?? '';
  const key = e.issue?.key;
  if (!key) return [];
  const spaceKey = e.issue?.fields?.project?.key ?? key.split('-')[0];
  const title = e.issue?.fields?.summary;
  const desc: ContentRef = { product: 'jira', kind: 'jira-description', id: key, ...(spaceKey ? { spaceKey } : {}), ...(title ? { title } : {}) };
  if (t === 'avi:jira:created:issue' || t === 'avi:jira:updated:issue') return [desc];
  if (t === 'avi:jira:commented:issue' && e.comment?.id !== undefined) {
    return [{ product: 'jira', kind: 'jira-comment', id: String(e.comment.id), parentId: key, ...(spaceKey ? { spaceKey } : {}), title: `Comment on ${key}` }];
  }
  return [];
}

export function eventTime(e: { eventCreatedDate?: string; timestamp?: number }, fallback: number): number {
  if (typeof e.timestamp === 'number') return e.timestamp;
  const t = e.eventCreatedDate ? Date.parse(e.eventCreatedDate) : NaN;
  return Number.isFinite(t) ? t : fallback;
}
