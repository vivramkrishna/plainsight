// Event → debounced scan job (§9.1, §9.3). Our own edits are dropped by `filter.ignoreSelf` in the manifest and
// again here (selfGenerated, or the app's own account id).

import type { Deps } from '../deps';
import { appAccountId } from '../adapters/users';
import { loadSettings } from '../store/settings';
import { enqueueDebounced } from '../queue/jobs';
import { forgetContent } from '../store/content-state';
import { eventTime, mapConfluenceEvent, mapConfluenceRemoval, mapJiraEvent, type ConfluenceEvent, type JiraEvent } from './map-events';

export async function onConfluenceEvent(deps: Deps, e: ConfluenceEvent): Promise<boolean> {
  // Trash or delete (ours too, e.g. Remove demo data): forget the item and what hangs off it. A restore rescans.
  const removed = mapConfluenceRemoval(e);
  if (removed) {
    const children = await deps.db.query<{ content_id: string }>('SELECT content_id FROM content_state WHERE product = ? AND parent_id = ?', ['confluence', removed]);
    for (const id of [removed, ...children.map((c) => c.content_id)]) await forgetContent(deps.db, 'confluence', id);
    return false;
  }
  if (e.selfGenerated) return false;
  const ref = mapConfluenceEvent(e);
  if (!ref) return false;
  if (e.atlassianId && e.atlassianId === (await deps.kv.get<string>('app:accountId'))) return false;
  const now = deps.clock.now();
  return enqueueDebounced(deps.kv, deps.scanQueue, { ref, reason: 'event', eventAt: eventTime(e, now) }, now);
}

export async function onJiraEvent(deps: Deps, e: JiraEvent): Promise<number> {
  if (e.selfGenerated) return 0;
  const refs = mapJiraEvent(e);
  if (!refs.length) return 0;
  const settings = await loadSettings(deps.kv);
  const project = refs[0]!.spaceKey;
  if (settings.jiraProjects.length && project && !settings.jiraProjects.includes(project)) return 0;
  const app = await appAccountId(deps.kv, deps.asApp);
  if (e.atlassianId && e.atlassianId === app) return 0;
  const now = deps.clock.now();
  let n = 0;
  for (const ref of refs) if (await enqueueDebounced(deps.kv, deps.scanQueue, { ref, reason: 'event', eventAt: eventTime(e, now) }, now)) n++;
  return n;
}
