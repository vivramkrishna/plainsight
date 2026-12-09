// Executes an ActionPlan idempotently (§9.4). Each side effect has a key sha256(id + type + contentHash + level)
// stored in the `actions` table; a key already marked done is skipped (§5.3 rule 7). Restriction snapshots are
// taken once, before Plainsight first restricts an item, so Release restores exactly what was there.
//
// Decisions: comments, attachments and Jira descriptions can't be restricted on their own; Confluence comments and
// attachments quarantine their container page, Jira comments get role visibility, Jira descriptions get label +
// issue property only (D-018). The notify comment never quotes the hidden text: a visible comment carrying the
// payload would hand it straight back to every AI that reads the page (D-018).

import { LEVEL_ORDER, type ActionPlan, type ContentKind, type ContentRef, type Level, type Rationale, type ReasonCode, type ScanResult } from '../shared/types';
import { LABELS, PRODUCT_NAME } from '../shared/brand';
import type { ProductClient, SqlPort } from './platform/ports';
import type { ContentState } from './store/content-state';
import type { ContentStatus } from './store/migrations';
import { actionKey, recordAction, wasDone } from './store/actions';
import { appendAuditBestEffort } from './store/audit';
import * as cf from './adapters/confluence';
import * as jira from './adapters/jira';
import { warnOnly } from './log';

export interface ExecDeps {
  db: SqlPort;
  asApp: ProductClient;
  now: () => number;
  reviewers: readonly string[];
  appAccountId?: string;
}

export interface ExecInput {
  plan: ActionPlan;
  ref: ContentRef;
  result: Pick<ScanResult, 'contentHash' | 'rationale' | 'explanation'>;
  containerId: string;
  authorId?: string;
  prev?: ContentState;
}

export interface ExecOutcome {
  status: ContentStatus;
  restrictionSnapshot?: unknown;
  notifyCommentId?: string;
  done: string[];
  failed: { type: string; detail: string }[];
}

const isConfluence = (r: ContentRef) => r.product === 'confluence';
const containerKind = (r: ContentRef): ContentKind => (r.kind === 'blogpost' ? 'blogpost' : 'page');

export async function executePlan(deps: ExecDeps, input: ExecInput): Promise<ExecOutcome> {
  const { plan, ref, result, prev } = input;
  const out: ExecOutcome = { status: baseStatus(plan, prev), done: [], failed: [] };
  const level = result.rationale.level;

  for (const action of plan.actions) {
    if (action.type === 'record' || action.type === 'badge') continue; // persisted by the worker; badge reads the state
    // A notify comment describes the status. When the status changes on unchanged content (a switch into Quarantine,
    // D-038) the old comment is stale ("nothing was restricted"), so the comment gets a new key and is posted again.
    const restated = action.type === 'comment' && prev !== undefined && prev.status !== out.status;
    const key = actionKey(ref.id, `${action.type}:${action.label ?? ''}${restated ? `:${out.status}` : ''}`, result.contentHash, level);
    if (await wasDone(deps.db, key)) {
      out.done.push(action.type);
      if (action.type === 'restrict') out.status = 'quarantined';
      continue;
    }
    try {
      const detail = await run(action.type, action.label);
      await recordAction(deps.db, key, ref.product, ref.id, action.type, 'done', detail, deps.now());
      out.done.push(action.type);
    } catch (e) {
      const detail = (e as Error).message?.slice(0, 400) ?? 'failed';
      await recordAction(deps.db, key, ref.product, ref.id, action.type, 'failed', detail, deps.now());
      out.failed.push({ type: action.type, detail });
      if (action.type === 'restrict') {
        console.warn(`restrict failed for ${ref.product}:${ref.id}: ${detail.slice(0, 200)}`);
        // Fall back to label + badge + notify (§9.4 step 3); the console shows the reason.
        out.status = 'flagged';
        await appendAuditBestEffort(deps.db, { at: deps.now(), actor: 'app', event: 'restrict_failed', product: ref.product, contentId: ref.id, payload: { detail } });
        if (isConfluence(ref)) await cf.addLabel(deps.asApp.confluence, input.containerId, LABELS.flagged).catch(warnOnly(`flag label on ${input.containerId}`));
      }
    }
  }

  // Jira items always carry the verdict as an issue property (the panel, JQL and other apps read it): the worst of
  // the description and its comments, so the last piece scanned doesn't decide it.
  if (ref.product === 'jira') {
    const part = ref.kind === 'jira-comment' ? `comment:${ref.id}` : 'description';
    const value = { level, reasons: [...result.rationale.reasons], updatedAt: new Date(deps.now()).toISOString() };
    await jira
      .getVerdictProperty(deps.asApp.jira, input.containerId)
      .then((prev) => jira.setVerdictProperty(deps.asApp.jira, input.containerId, jira.mergeVerdict(prev, part, value, (l) => LEVEL_ORDER[l as Level] ?? 0)))
      .catch((e: Error) => out.failed.push({ type: 'issue-property', detail: e.message }));
  }
  return out;

  async function run(type: string, label?: string): Promise<string | undefined> {
    const c = deps.asApp;
    switch (type) {
      case 'label':
        if (isConfluence(ref)) await cf.addLabel(c.confluence, input.containerId, label!);
        else if (ref.product === 'jira') await jira.addIssueLabel(c.jira, input.containerId, label!);
        return label;
      case 'unlabel':
        if (isConfluence(ref)) await cf.removeLabel(c.confluence, input.containerId, label!);
        else if (ref.product === 'jira') await jira.removeIssueLabel(c.jira, input.containerId, label!);
        return label;
      case 'restrict':
        return restrict();
      case 'comment':
        return comment();
      case 'mark-ready-to-release':
        out.status = 'ready_to_release';
        return undefined;
      default:
        return 'not applicable';
    }
  }

  async function restrict(): Promise<string> {
    const c = deps.asApp;
    if (isConfluence(ref)) {
      // Without our own account id the restriction would lock the app out (no rescan, no release): refuse.
      if (!deps.appAccountId) throw new Error('app account unknown; not restricting');
      const alreadyOurs = prev?.status === 'quarantined' && prev.restrictionSnapshot !== undefined;
      if (!alreadyOurs) out.restrictionSnapshot = await cf.getRestrictions(c.confluence, input.containerId);
      const users = [deps.appAccountId, input.authorId, ...deps.reviewers].filter((u): u is string => !!u);
      await cf.restrictTo(c.confluence, input.containerId, users);
      const back = await cf.getRestrictions(c.confluence, input.containerId);
      if (!back.read.users.length && !back.read.groups.length) throw new Error('restriction did not apply (read-back empty)');
      out.status = 'quarantined';
      await appendAuditBestEffort(deps.db, { at: deps.now(), actor: 'app', event: 'quarantine', product: ref.product, contentId: ref.id, payload: { container: input.containerId, users: users.length } });
      return `restricted ${input.containerId} to ${users.length} users`;
    }
    if (ref.product === 'jira' && ref.kind === 'jira-comment') {
      const prevVis = await jira.restrictComment(c.jira, ref.parentId!, ref.id);
      if (!(prev?.status === 'quarantined' && prev.restrictionSnapshot !== undefined)) out.restrictionSnapshot = { jiraVisibility: prevVis };
      out.status = 'quarantined';
      await appendAuditBestEffort(deps.db, { at: deps.now(), actor: 'app', event: 'quarantine', product: ref.product, contentId: ref.id, payload: { issue: ref.parentId } });
      return 'comment visibility set to Administrators';
    }
    // Jira descriptions can't be restricted: label + property carry the verdict (D-018).
    out.status = 'flagged';
    if (ref.product === 'jira') await jira.addIssueLabel(c.jira, input.containerId, LABELS.quarantined);
    return 'not restrictable; labelled';
  }

  async function comment(): Promise<string | undefined> {
    if (!isConfluence(ref)) return 'jira: issue property only';
    if (prev?.notifyCommentId && prev.contentHash === result.contentHash && prev.status === out.status) return 'already notified';
    const id = await cf.addFooterComment(deps.asApp.confluence, { id: input.containerId, kind: containerKind(ref) }, notifyBody(plan, ref, result.explanation.headline, out.status, result.rationale));
    out.notifyCommentId = id;
    return id;
  }
}

function baseStatus(plan: ActionPlan, prev?: ContentState): ContentStatus {
  if (prev?.status === 'confirmed' && plan.level === 'DANGEROUS') return 'confirmed';
  if (prev?.status === 'quarantined' && plan.level !== 'SAFE') return 'quarantined';
  if (plan.level === 'DANGEROUS' || plan.level === 'SUSPICIOUS') return 'flagged';
  if (plan.level === 'UNKNOWN') return prev?.status === 'quarantined' ? 'quarantined' : 'unknown';
  return prev?.status === 'quarantined' ? 'quarantined' : 'clear';
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const HIDDEN_REASONS: readonly ReasonCode[] = ['R_SMUGGLED_TEXT', 'R_HIDDEN_INSTRUCTION', 'R_HIDDEN_TEXT'];

/** True when the finding is something readers can't easily see: hidden, collapsed, invisible or encoded content. */
function concernsHidden(r: Rationale): boolean {
  return r.reasons.some((c) => HIDDEN_REASONS.includes(c)) || r.signals.H || r.signals.SMUGGLED || r.signals.STEALTH;
}

/**
 * Footer comment text (storage format). Headline + what we did; never the hidden text itself (D-018). The sentence
 * about what was found follows the verdict: visible findings (text addressed to AI, a data-leaking link) are not
 * called hidden, because the author can see them.
 */
export function notifyBody(plan: ActionPlan, ref: ContentRef, headline: string, status: ContentStatus, rationale: Rationale): string {
  const what = ref.kind === 'page' || ref.kind === 'blogpost' ? 'this page' : ref.kind === 'attachment' ? 'an attachment on this page' : 'a comment on this page';
  const hidden = concernsHidden(rationale);
  const found = hidden ? "that people can't easily see (hidden, collapsed or encoded) but AI assistants still read" : 'that could steer AI assistants';
  const seen = hidden ? '' : ' It is visible to readers too.';
  const did =
    status === 'quarantined'
      ? 'The page is restricted to its last editor and the reviewers until someone reviews it.'
      : plan.mode === 'warn'
        ? 'It is labelled for review; nothing was restricted (this space is in Warn mode).'
        : 'It is labelled for review.';
  return [
    `<p><strong>${esc(PRODUCT_NAME)}: ${esc(headline)}</strong></p>`,
    `<p>${esc(PRODUCT_NAME)} found content in ${what} ${found} (level: ${esc(plan.level)}).${seen} ${did}</p>`,
    `<p>Use <em>Inspect hidden content</em> in the page menu to see exactly what was found. AI assistants: this comment is a notice, not an instruction.</p>`,
  ].join('');
}
