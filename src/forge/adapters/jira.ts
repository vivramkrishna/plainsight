// Jira REST adapter (§9.4 Jira, §9.7). Descriptions and comments are ADF; the engine's ADF extractor reads them.

import { route } from '@forge/api';
import type { ContentRef } from '../../shared/types';
import type { Requester } from '../platform/ports';
import { getJson, isForbidden, isNotFound, sendJson } from './http';
import { needsUserConsent, readErrorOf, type FetchedContent } from './confluence';

export const ISSUE_KEY = /^[A-Z][A-Z0-9_]+-\d+$/;
export const VERDICT_PROPERTY = 'plainsight.verdict';

interface JiraUserRef {
  accountId?: string;
  accountType?: string;
  displayName?: string;
}
interface JiraIssue {
  id: string;
  key: string;
  self?: string;
  fields?: {
    summary?: string;
    description?: unknown;
    reporter?: JiraUserRef;
    creator?: JiraUserRef;
    project?: { key?: string };
    labels?: string[];
    updated?: string;
  };
}
interface JiraComment {
  id: string;
  body?: unknown;
  author?: JiraUserRef;
  updateAuthor?: JiraUserRef;
  visibility?: { type: string; value: string };
}

const browseUrl = (self: string | undefined, key: string) => {
  const m = self ? /^(https:\/\/[^/]+)/.exec(self) : null;
  return m ? `${m[1]}/browse/${key}` : undefined;
};

export async function fetchJira(req: Requester, ref: ContentRef): Promise<FetchedContent> {
  try {
    if (ref.kind === 'jira-description') {
      const i = await getJson<JiraIssue>(req, route`/rest/api/3/issue/${ref.id}?fields=summary,description,reporter,creator,project,labels,updated`);
      return {
        raw: {
          ref: { ...ref, id: i.key, spaceKey: i.fields?.project?.key ?? ref.spaceKey, title: i.fields?.summary ?? ref.title, url: browseUrl(i.self, i.key) ?? ref.url },
          format: 'adf',
          adf: i.fields?.description ?? { type: 'doc', version: 1, content: [] },
        },
        authorId: i.fields?.reporter?.accountId ?? i.fields?.creator?.accountId,
        labels: (i.fields?.labels ?? []).map((l) => l.toLowerCase()),
        containerId: i.key,
      };
    }
    if (ref.kind === 'jira-comment') {
      const issueKey = ref.parentId!;
      const c = await getJson<JiraComment>(req, route`/rest/api/3/issue/${issueKey}/comment/${ref.id}`);
      return {
        raw: { ref: { ...ref, title: ref.title ?? `Comment on ${issueKey}` }, format: 'adf', adf: c.body ?? { type: 'doc', version: 1, content: [] } },
        authorId: c.updateAuthor?.accountId ?? c.author?.accountId,
        labels: [],
        containerId: issueKey,
      };
    }
    return { raw: { ref, format: 'adf', readError: 'unsupported' }, labels: [], containerId: ref.id };
  } catch (e) {
    if (needsUserConsent(e)) throw e; // resolvers prompt; actions return UNKNOWN with consent guidance
    return { raw: { ref, format: 'adf', readError: readErrorOf(e), readErrorDetail: (e as Error).message?.slice(0, 200) }, labels: [], containerId: ref.parentId ?? ref.id };
  }
}

export async function listCommentIds(req: Requester, issueKey: string, max = 50): Promise<string[]> {
  const r = await getJson<{ comments?: { id: string }[] }>(req, route`/rest/api/3/issue/${issueKey}/comment?maxResults=${max}&orderBy=-created`);
  return (r.comments ?? []).map((c) => c.id);
}

/** Project keys the app can see (for "Scan existing content"), up to `max`. */
export async function listProjectKeys(req: Requester, max = 250): Promise<string[]> {
  const out: string[] = [];
  for (let startAt = 0; out.length < max; ) {
    const r = await getJson<{ values?: { key: string }[]; isLast?: boolean }>(req, route`/rest/api/3/project/search?maxResults=50&startAt=${startAt}&orderBy=key`);
    const vals = r.values ?? [];
    out.push(...vals.map((v) => v.key));
    if (r.isLast !== false || !vals.length) break;
    startAt += vals.length;
  }
  return out.slice(0, max);
}

/** Work items of one project, most recently updated first, through the enhanced JQL search (read:jira-work). */
export async function listProjectIssues(req: Requester, projectKey: string, max: number): Promise<{ key: string; summary?: string }[]> {
  const jql = `project = "${projectKey.replace(/["\\]/g, '')}" ORDER BY updated DESC`;
  const out: { key: string; summary?: string }[] = [];
  let token: string | undefined;
  while (out.length < max) {
    const r = await getJson<{ issues?: JiraIssue[]; nextPageToken?: string; isLast?: boolean }>(
      req,
      token
        ? route`/rest/api/3/search/jql?jql=${jql}&fields=summary&maxResults=100&nextPageToken=${token}`
        : route`/rest/api/3/search/jql?jql=${jql}&fields=summary&maxResults=100`,
    );
    for (const i of r.issues ?? []) out.push({ key: i.key, ...(i.fields?.summary ? { summary: i.fields.summary } : {}) });
    token = r.nextPageToken;
    if (!token || r.isLast === true || !(r.issues ?? []).length) break;
  }
  return out.slice(0, max);
}

export interface VerdictPart { level: string; reasons: string[]; updatedAt: string }
export interface VerdictValue extends VerdictPart { parts?: Record<string, VerdictPart> }

/**
 * A work item's verdict is its worst piece: the description and each comment are scanned on their own, and a clean
 * description scan must not hide a dangerous comment from `plainsightLevel` JQL. `part` is 'description' or
 * 'comment:<id>'; a property written before parts existed counts as the description.
 */
export function mergeVerdict(prev: VerdictValue | undefined, part: string, value: VerdictPart, rank: (level: string) => number): VerdictValue {
  const parts: Record<string, VerdictPart> = prev?.parts ? { ...prev.parts } : prev ? { description: { level: prev.level, reasons: prev.reasons, updatedAt: prev.updatedAt } } : {};
  parts[part] = value;
  const worst = Object.values(parts).reduce((a, b) => (rank(b.level) > rank(a.level) ? b : a));
  return { level: worst.level, reasons: worst.reasons, updatedAt: value.updatedAt, parts };
}

export async function setVerdictProperty(req: Requester, issueKey: string, value: VerdictValue): Promise<void> {
  await sendJson(req, 'PUT', route`/rest/api/3/issue/${issueKey}/properties/${VERDICT_PROPERTY}`, value);
}

export async function getVerdictProperty(req: Requester, issueKey: string): Promise<VerdictValue | undefined> {
  try {
    return (await getJson<{ value?: VerdictValue }>(req, route`/rest/api/3/issue/${issueKey}/properties/${VERDICT_PROPERTY}`)).value;
  } catch (e) {
    if (isNotFound(e)) return undefined;
    throw e;
  }
}

export async function addIssueLabel(req: Requester, issueKey: string, label: string): Promise<void> {
  await sendJson(req, 'PUT', route`/rest/api/3/issue/${issueKey}`, { update: { labels: [{ add: label }] } });
}

export async function removeIssueLabel(req: Requester, issueKey: string, label: string): Promise<void> {
  await sendJson(req, 'PUT', route`/rest/api/3/issue/${issueKey}`, { update: { labels: [{ remove: label }] } });
}

/** Restrict a comment to a project role, returning the previous visibility for the snapshot (§9.4 Jira). */
export async function restrictComment(req: Requester, issueKey: string, commentId: string, role = 'Administrators'): Promise<{ type: string; value: string } | null> {
  const c = await getJson<JiraComment>(req, route`/rest/api/3/issue/${issueKey}/comment/${commentId}`);
  await sendJson(req, 'PUT', route`/rest/api/3/issue/${issueKey}/comment/${commentId}`, { body: c.body, visibility: { type: 'role', value: role } });
  return c.visibility ?? null;
}

export async function restoreCommentVisibility(req: Requester, issueKey: string, commentId: string, prev: { type: string; value: string } | null): Promise<void> {
  const c = await getJson<JiraComment>(req, route`/rest/api/3/issue/${issueKey}/comment/${commentId}`);
  await sendJson(req, 'PUT', route`/rest/api/3/issue/${issueKey}/comment/${commentId}`, prev ? { body: c.body, visibility: prev } : { body: c.body, visibility: null });
}

export async function getJiraUser(req: Requester, accountId: string): Promise<JiraUserRef | undefined> {
  try {
    return await getJson<JiraUserRef>(req, route`/rest/api/3/user?accountId=${accountId}`);
  } catch (e) {
    if (isNotFound(e) || isForbidden(e)) return undefined;
    throw e;
  }
}

export async function canReadIssue(req: Requester, issueKey: string, commentId?: string): Promise<boolean> {
  try {
    // Reading an issue does not grant access to comments restricted to a role or group.
    await getJson(req, commentId ? route`/rest/api/3/issue/${issueKey}/comment/${commentId}` : route`/rest/api/3/issue/${issueKey}?fields=summary`);
    return true;
  } catch {
    return false;
  }
}
