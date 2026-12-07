// Policy (§8.8): verdict + mode + trust → action plan. Pure; policy-exec.ts runs the plan idempotently (§9.4).
//
// Only DANGEROUS (rules 1–4, each a two-signal or smuggling condition), SUSPICIOUS from a low-trust author, or
// SUSPICIOUS hidden text (D-030) in Quarantine mode can produce `restrict` (I-3). The policy never releases: quarantined content that turns SAFE
// is marked ready to release for a human (§8.8, rug-pull defence §8.9).

import type { ActionPlan, Badge, Level, Mode, PlannedAction, Rationale, Trust } from '../shared/types';
import { LABELS } from '../shared/brand';

export interface PolicyPrevious {
  /** Plainsight labels currently on the content. */
  labels: readonly string[];
  /** Read restriction applied by Plainsight and not yet released. */
  quarantined: boolean;
  /** Content hash differs from the last scan. */
  contentChanged: boolean;
}

const BADGE: Readonly<Record<Level, Badge>> = { SAFE: 'green', SUSPICIOUS: 'amber', DANGEROUS: 'red', UNKNOWN: 'grey' };

export function planActions(rationale: Rationale, mode: Mode, trust: Trust, prev?: PolicyPrevious): ActionPlan {
  const level = rationale.level;
  const badge = BADGE[level];
  const actions: PlannedAction[] = [{ type: 'record' }];
  const add = (a: PlannedAction) => actions.push(a);
  const has = (label: string) => prev?.labels.includes(label) ?? false;
  const flag = () => {
    if (!has(LABELS.flagged)) add({ type: 'label', label: LABELS.flagged });
  };
  const quarantine = () => {
    add({ type: 'restrict' });
    if (!has(LABELS.quarantined)) add({ type: 'label', label: LABELS.quarantined });
    if (has(LABELS.flagged)) add({ type: 'unlabel', label: LABELS.flagged });
  };

  if (mode !== 'observe') {
    if (level === 'DANGEROUS') {
      if (mode === 'quarantine') quarantine();
      else flag();
      add({ type: 'badge', badge });
      add({ type: 'comment' });
    } else if (level === 'SUSPICIOUS') {
      const low = trust === 'low';
      // D-030: Rovo repeats hidden statements as fact (V-174), so hidden text is quarantined whoever wrote it.
      const hiddenText = rationale.reasons.includes('R_HIDDEN_TEXT');
      if (mode === 'quarantine' && (low || hiddenText)) quarantine(); // same input, different outcome
      else flag();
      add({ type: 'badge', badge });
      // Hidden text also notifies in Warn, so the owner learns Rovo may repeat it as fact.
      if (low || hiddenText || mode === 'quarantine') add({ type: 'comment' });
    } else if (level === 'UNKNOWN') {
      add({ type: 'badge', badge });
    }
  }

  if (level === 'SAFE' && prev?.contentChanged) {
    if (has(LABELS.flagged)) add({ type: 'unlabel', label: LABELS.flagged });
    if (prev.quarantined) add({ type: 'mark-ready-to-release' });
  }

  return { level, mode, trust, badge, actions };
}
