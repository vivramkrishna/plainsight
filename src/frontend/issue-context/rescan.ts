// Rescan now for the Jira work item panel: which items to rescan, when polling can stop, and what to tell the user.
// Pure so it can be unit-tested; index.tsx does the calls.
import type { Fail, IssueContextView } from '../../forge/resolvers/contract';

/** Most comments one press rescans, so a long thread can't burn the AI check budget. */
export const MAX_COMMENT_RESCANS = 20;
export const POLL_ATTEMPTS = 10;
export const POLL_INTERVAL_MS = 2000;

/** The description (keyed by the issue key) first, then the comments Plainsight already knows about. */
export function rescanTargets(v: IssueContextView): string[] {
  const comments = v.items.filter((i) => i.item.kind === 'jira-comment').map((i) => i.item.contentId).slice(0, MAX_COMMENT_RESCANS);
  return [v.issueKey, ...comments.filter((c) => c !== v.issueKey)];
}

/** Each item's last check time before the rescan, so polling can tell a fresh result from the old one. */
export function checkedAt(v: IssueContextView, ids: string[]): Record<string, string | undefined> {
  return Object.fromEntries(ids.map((id) => [id, v.items.find((i) => i.item.contentId === id)?.scannedAt]));
}

/** True once every rescanned item shows a check newer than before. */
export function allRefreshed(before: Record<string, string | undefined>, after: IssueContextView): boolean {
  return Object.entries(before).every(([id, was]) => {
    const now = after.items.find((i) => i.item.contentId === id)?.scannedAt;
    return !!now && now !== was;
  });
}

/** The rescan resolver limits how often one item can be rescanned; that's a wait, not an error. */
export function isTryAgainShortly(f: Fail): boolean {
  return f.status === 429 || /try again (shortly|in a|later)|too many|recently/i.test(f.error);
}

export interface RescanNotice {
  appearance: 'information' | 'warning' | 'error';
  text: string;
}

/**
 * What to show after a press. `queued` items were accepted; `fails` were refused; `timedOut` means polling ended before
 * every accepted item had a fresh result.
 */
export function rescanNotice(queued: number, fails: Fail[], timedOut: boolean): RescanNotice | undefined {
  const hard = fails.filter((f) => !isTryAgainShortly(f));
  if (hard.length) return { appearance: 'error', text: `Couldn't start the check: ${hard[0]!.error}` };
  if (fails.length && !queued) return { appearance: 'warning', text: 'Plainsight checked this work item moments ago. Try again in a minute.' };
  if (timedOut) return { appearance: 'information', text: 'Still checking. Reopen Content safety in a minute to see the result.' };
  if (fails.length) return { appearance: 'information', text: 'Some items were checked moments ago and were skipped; the rest are up to date.' };
  return undefined;
}
