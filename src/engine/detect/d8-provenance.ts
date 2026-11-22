// D8: provenance (§8.4 D8). Pure: the Forge layer supplies the previous hashes and the author's trust; version
// attribution (which version and author introduced a span, §9.5) is added to the rationale by the Forge layer.
//
// D8.STEALTH  visible text identical to the previous scan, hidden text changed and non-empty (high, STEALTH)
// D8.LOW_TRUST  the author is low trust and some other finding is above info (low, P_LOW)

import { SEVERITY_ORDER, type Segment } from '../../shared/types';
import { EMPTY_SHA256 } from '../../shared/hash';
import { makeFinding, type DocumentDetector } from './rule';

const RULE_IDS = ['D8.STEALTH', 'D8.LOW_TRUST'] as const;

export const D8: DocumentDetector = {
  id: 'D8',
  family: 'D8',
  ruleIds: RULE_IDS,
  runDocument({ extracted, ctx, hashes, findings }) {
    const out = [];
    const prev = ctx.scan.previous;
    const anchor = anchorSegment(extracted.segments, ctx.viewsOf);
    if (prev && anchor && hashes.visibleHash === prev.visibleHash && hashes.hiddenHash !== prev.hiddenHash && hashes.hiddenHash !== EMPTY_SHA256) {
      const note = prev.version !== undefined ? `visible text unchanged since version ${prev.version}; hidden content changed` : 'visible text unchanged; hidden content changed';
      out.push(makeFinding({ ref: ctx.ref, family: 'D8', ruleId: 'D8.STEALTH', signal: 'STEALTH', severity: 'high', segment: anchor, span: { start: 0, end: anchor.text.length }, note }));
    }
    const top = findings.find((f) => SEVERITY_ORDER[f.severity] > 0);
    if (ctx.scan.trust === 'low' && top) {
      const seg = extracted.segments.find((s) => s.id === top.segmentId) ?? ctx.segments.find((s) => s.id === top.segmentId);
      if (seg) out.push(makeFinding({ ref: ctx.ref, family: 'D8', ruleId: 'D8.LOW_TRUST', signal: 'P_LOW', severity: 'low', segment: seg, span: top.span, matched: top.matched, note: 'author is low trust (guest, customer, other app or anonymous)' }));
    }
    return { findings: out };
  },
};

/** Where to attach a stealth finding: the first hidden segment, else the first visible one carrying invisible characters. */
function anchorSegment(segments: readonly Segment[], viewsOf: (s: Segment) => { residue: string }): Segment | undefined {
  return segments.find((s) => s.channel !== 'visible') ?? segments.find((s) => viewsOf(s).residue.length > 0) ?? segments[0];
}
