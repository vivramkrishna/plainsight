// Jira writes for the demo seeder (§15 "Jira demo"): pick a project, create work items, add comments.

import { route } from '@forge/api';
import type { Requester } from '../platform/ports';
import { getJson, sendJson } from './http';

export type Adf = { type: 'doc'; version: 1; content: unknown[] };

export async function firstSoftwareProject(req: Requester): Promise<string | undefined> {
  const r = await getJson<{ values?: { key: string; projectTypeKey?: string }[] }>(req, route`/rest/api/3/project/search?maxResults=50&orderBy=key`);
  const vals = r.values ?? [];
  return (vals.find((p) => p.projectTypeKey === 'software') ?? vals[0])?.key;
}

async function issueTypeFor(req: Requester, projectKey: string): Promise<string | undefined> {
  const r = await getJson<{ issueTypes?: { id: string; name: string; subtask?: boolean }[]; values?: { id: string; name: string; subtask?: boolean }[] }>(req, route`/rest/api/3/issue/createmeta/${projectKey}/issuetypes`);
  const types = (r.issueTypes ?? r.values ?? []).filter((t) => !t.subtask);
  return (types.find((t) => /^(task|story)$/i.test(t.name)) ?? types[0])?.id;
}

export async function createIssue(req: Requester, projectKey: string, summary: string, description: Adf, labels: string[]): Promise<string> {
  const typeId = await issueTypeFor(req, projectKey);
  if (!typeId) throw new Error(`no issue type available in ${projectKey}`);
  const r = await sendJson<{ key: string }>(req, 'POST', route`/rest/api/3/issue`, { fields: { project: { key: projectKey }, summary, issuetype: { id: typeId }, description, labels } });
  if (!r?.key) throw new Error('issue create returned no key');
  return r.key;
}

export async function addComment(req: Requester, issueKey: string, body: Adf): Promise<string> {
  const r = await sendJson<{ id: string }>(req, 'POST', route`/rest/api/3/issue/${issueKey}/comment`, { body });
  if (!r?.id) throw new Error('comment create returned no id');
  return String(r.id);
}

export async function deleteIssue(req: Requester, issueKey: string): Promise<void> {
  await sendJson(req, 'DELETE', route`/rest/api/3/issue/${issueKey}`);
}
