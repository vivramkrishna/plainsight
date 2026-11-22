// scanNow(ref): CONTRACT (owner: Claude) for the seeder and "Rescan now". Bypasses the debounce and the
// unchanged-content skip. `inline: true` runs the worker in this invocation (the seeder needs page 9 v1 stored
// before it writes v2, §15); otherwise the job is queued.

import type { ContentRef } from '../../shared/types';
import type { Deps } from '../deps';
import type { TriggerKind } from '../store/scans';
import { processScanJob, type WorkerOutcome } from './worker';

export async function scanNow(deps: Deps, ref: ContentRef, opts: { reason?: TriggerKind; inline?: boolean } = {}): Promise<WorkerOutcome | { kind: 'queued' }> {
  const job = { ref, reason: opts.reason ?? 'manual', force: true };
  if (opts.inline) return processScanJob(deps, job);
  await deps.scanQueue.push([{ body: job }]);
  return { kind: 'queued' };
}
