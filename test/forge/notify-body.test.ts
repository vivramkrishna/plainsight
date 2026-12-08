// The notify comment is public text on the author's page, so it must be true for the finding it reports.
// It used to say "hidden from people" for every finding, including visible text addressed to AI (found 8 Dec).
import { describe, expect, it } from 'vitest';
import { notifyBody } from '../../src/forge/policy-exec';
import { planActions } from '../../src/engine/policy';
import { ALL_SIGNALS, type Level, type Mode, type Rationale, type ReasonCode, type Signal } from '../../src/shared/types';

const REF = { product: 'confluence', kind: 'page', id: '1', spaceKey: 'DEMO' } as const;

function body(level: Level, reason: ReasonCode, on: Signal[], mode: Mode = 'quarantine', status: 'flagged' | 'quarantined' = 'flagged') {
  const signals = Object.fromEntries(ALL_SIGNALS.map((s) => [s, on.includes(s)])) as Record<Signal, boolean>;
  const rationale: Rationale = { level, reasons: [reason], signals, keyFindings: [] };
  return notifyBody(planActions(rationale, mode, 'internal'), REF, 'Headline.', status, rationale);
}

describe('notify comment wording', () => {
  it('visible text addressed to AI is not called hidden', () => {
    const b = body('SUSPICIOUS', 'R_AI_ADDRESSED_VISIBLE', ['AI_ADDRESSED']);
    expect(b).not.toMatch(/hidden from people|can't easily see/i); // the menu item is still called "Inspect hidden content"
    expect(b).toContain('visible to readers');
  });
  it('a visible order with a data-leaking link is not called hidden', () => {
    expect(body('DANGEROUS', 'R_EXFIL_INSTRUCTION', ['I_RULE', 'X'], 'warn')).not.toMatch(/hidden from people/i);
  });
  it('hidden text says people cannot easily see it', () => {
    for (const reason of ['R_HIDDEN_TEXT', 'R_HIDDEN_INSTRUCTION', 'R_SMUGGLED_TEXT'] as const) {
      expect(body('SUSPICIOUS', reason, ['H']), reason).toContain("people can't easily see");
    }
  });
  it('visible text addressed to AI on a page that also has hidden text uses the hidden wording', () => {
    expect(body('SUSPICIOUS', 'R_AI_ADDRESSED_VISIBLE', ['AI_ADDRESSED', 'H'])).toContain("people can't easily see");
  });
  it('labels the level as a level, keeps the action sentence and the notice line', () => {
    const b = body('SUSPICIOUS', 'R_HIDDEN_TEXT', ['H'], 'warn');
    expect(b).toContain('(level: SUSPICIOUS)');
    expect(b).not.toContain('reason:');
    expect(b).toContain('nothing was restricted (this space is in Warn mode)');
    expect(b).toContain('this comment is a notice, not an instruction');
  });
});
