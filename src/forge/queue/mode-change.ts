// Mode changes apply to content already scanned (D-038). The worker skips unchanged content, so without this a page
// flagged in Warn stayed unrestricted after its space switched to Quarantine until someone edited it. When an item's
// effective mode becomes Quarantine, its flagged items are rescanned with `force` and the policy decides again.
// Leaving Quarantine queues nothing: lifting a restriction is a reviewer's decision (release), not a settings side
// effect. Released, confirmed and allowlisted items are reviewer decisions too, so only `flagged` items are rescanned.

import type { Deps } from '../deps';
import { listStates } from '../store/content-state';
import { modeFor, type Settings } from '../store/settings';
import { refOf } from '../review';
import { enqueueNow, type ScanJob } from './jobs';

export const MODE_CHANGE_MAX = 1000;
const PAGE = 200;

/** Queues forced rescans for flagged items whose effective mode went into Quarantine. Returns how many. */
export async function rescanForModeChange(deps: Deps, before: Settings, after: Settings, spaceKey?: string): Promise<number> {
  const jobs: ScanJob[] = [];
  for (let offset = 0; offset < MODE_CHANGE_MAX; offset += PAGE) {
    const states = await listStates(deps.db, { statuses: ['flagged'], ...(spaceKey ? { spaceKey } : {}), limit: PAGE, offset });
    for (const s of states) {
      if (modeFor(before, s.spaceKey) !== 'quarantine' && modeFor(after, s.spaceKey) === 'quarantine') jobs.push({ ref: refOf(s), reason: 'mode-change', force: true });
    }
    if (states.length < PAGE) break;
  }
  await enqueueNow(deps.scanQueue, jobs.slice(0, MODE_CHANGE_MAX));
  return Math.min(jobs.length, MODE_CHANGE_MAX);
}
