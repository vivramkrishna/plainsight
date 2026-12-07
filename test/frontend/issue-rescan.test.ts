import { describe, expect, it } from 'vitest';
import { allRefreshed, checkedAt, isTryAgainShortly, MAX_COMMENT_RESCANS, rescanNotice, rescanTargets } from '../../src/frontend/issue-context/rescan';
import type { IssueContextView, VerdictView } from '../../src/forge/resolvers/contract';

const item = (contentId: string, kind: string, scannedAt?: string): VerdictView => ({
  item: { product: 'jira', contentId, kind }, scanned: !!scannedAt, level: scannedAt ? 'SAFE' : 'UNKNOWN', status: scannedAt ? 'clean' as VerdictView['status'] : 'not_scanned',
  headline: '', detail: [], reasons: [], canReview: false, ...(scannedAt ? { scannedAt } : {}),
});
const view = (items: VerdictView[]): IssueContextView => ({ issueKey: 'DEMO-1', items, canReview: false });

describe('Jira panel Rescan now', () => {
  it('rescans the description (by issue key) and then the known comments', () => {
    const v = view([item('DEMO-1', 'jira-description'), item('10001', 'jira-comment', 't1'), item('10002', 'jira-comment', 't1')]);
    expect(rescanTargets(v)).toEqual(['DEMO-1', '10001', '10002']);
  });

  it('caps comment rescans per press', () => {
    const comments = Array.from({ length: MAX_COMMENT_RESCANS + 5 }, (_, i) => item(String(20000 + i), 'jira-comment', 't1'));
    expect(rescanTargets(view([item('DEMO-1', 'jira-description'), ...comments]))).toHaveLength(MAX_COMMENT_RESCANS + 1);
  });

  it('stops polling only when every rescanned item has a newer check', () => {
    const v = view([item('DEMO-1', 'jira-description'), item('10001', 'jira-comment', 't1')]);
    const before = checkedAt(v, ['DEMO-1', '10001']);
    expect(allRefreshed(before, v)).toBe(false);
    expect(allRefreshed(before, view([item('DEMO-1', 'jira-description', 't2'), item('10001', 'jira-comment', 't1')]))).toBe(false);
    expect(allRefreshed(before, view([item('DEMO-1', 'jira-description', 't2'), item('10001', 'jira-comment', 't2')]))).toBe(true);
  });

  it('treats a rate-limit refusal as a wait, not an error', () => {
    const limited = { ok: false as const, error: 'This item was checked moments ago. Try again shortly.', status: 429 };
    expect(isTryAgainShortly(limited)).toBe(true);
    expect(isTryAgainShortly({ ok: false, error: 'Try again shortly.' })).toBe(true);
    expect(rescanNotice(0, [limited], false)).toEqual({ appearance: 'warning', text: 'Plainsight checked this work item moments ago. Try again in a minute.' });
    expect(rescanNotice(1, [limited], false)?.appearance).toBe('information');
  });

  it('reports real failures and timeouts', () => {
    expect(rescanNotice(0, [{ ok: false, error: 'No page or work item in context.' }], false)).toEqual({ appearance: 'error', text: "Couldn't start the check: No page or work item in context." });
    expect(rescanNotice(1, [], true)).toEqual({ appearance: 'information', text: 'Still checking. Reopen Content safety in a minute to see the result.' });
    expect(rescanNotice(1, [], false)).toBeUndefined();
  });
});
