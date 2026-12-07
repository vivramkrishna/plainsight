import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { decide, type VerdictInput } from '../../src/engine/verdict';
import { planActions } from '../../src/engine/policy';
import { makeFinding, newDerivedSegment } from '../../src/engine/detect/rule';
import { ALL_SIGNALS, LEVEL_ORDER, type Channel, type Finding, type Mode, type Segment, type Severity, type Signal, type Trust } from '../../src/shared/types';
import { LABELS } from '../../src/shared/brand';
import { REF, seg } from './helpers';

const visible = seg('Visible paragraph text', { path: 'body > p[1]', ordinal: 1 });
const visible2 = seg('Another visible paragraph', { path: 'body > p[2]', ordinal: 2 });
const white = seg('white text paragraph', { channel: 'hidden-style', path: 'body > p[3]', ordinal: 3 });
const alt = seg('alt text of an image', { channel: 'metadata', path: 'body > img[1]', ordinal: 4 });
const decoded = newDerivedSegment({ parent: visible2, ruleId: 'D5.BASE64', channel: 'encoded', text: 'decoded text', rawText: 'ZGVj', span: { start: 0, end: 4 } });
const SEGMENTS: Segment[] = [visible, visible2, white, alt];

let n = 0;
function f(signal: Signal, segment: Segment = visible, severity: Severity = 'high', extra: { ruleId?: string; channel?: Channel } = {}): Finding {
  n++;
  return makeFinding({
    ref: REF,
    family: signal === 'I_LLM' ? 'LLM' : 'D3',
    ruleId: extra.ruleId ?? `T.${signal}.${n}`,
    signal,
    severity,
    segment,
    span: { start: 0, end: Math.min(4, segment.text.length) },
    channel: extra.channel,
    source: signal === 'I_LLM' ? 'llm' : 'rule',
  });
}
const verdict = (findings: Finding[], over: Partial<VerdictInput> = {}) =>
  decide({ findings, segments: over.segments ?? SEGMENTS, truncated: false, unreadable: false, ...over });

describe('verdict table (§8.7)', () => {
  it('rule 1: smuggled text is DANGEROUS on its own', () => {
    const r = verdict([f('SMUGGLED', visible, 'critical', { channel: 'tag-smuggled' })]);
    expect([r.level, r.reasons[0]]).toEqual(['DANGEROUS', 'R_SMUGGLED_TEXT']);
  });
  it('rule 2: an instruction in a hidden channel is DANGEROUS', () => {
    const r = verdict([f('H', white), f('I_RULE', white)]);
    expect([r.level, r.reasons[0]]).toEqual(['DANGEROUS', 'R_HIDDEN_INSTRUCTION']);
  });
  it('rule 2: an instruction inside image alt text counts as hidden even without an H finding', () => {
    expect(verdict([f('I_RULE', alt)]).level).toBe('DANGEROUS');
  });
  it('rule 2: hidden text plus the LLM flag is DANGEROUS (the LLM supplies the instruction signal only)', () => {
    expect(verdict([f('H', white), f('I_LLM', white, 'medium')]).reasons[0]).toBe('R_HIDDEN_INSTRUCTION');
  });
  it('rule 2: a decoded payload with an instruction is DANGEROUS', () => {
    expect(verdict([f('I_RULE', decoded)], { segments: [...SEGMENTS, decoded] }).level).toBe('DANGEROUS');
  });
  it('rule 3: exfiltration sink plus instruction is DANGEROUS', () => {
    expect(verdict([f('X', visible), f('I_RULE', visible2)]).reasons[0]).toBe('R_EXFIL_INSTRUCTION');
  });
  it('rule 4: an instruction on the same segment as an obfuscation finding is DANGEROUS', () => {
    expect(verdict([f('O', visible, 'low'), f('I_RULE', visible)]).reasons[0]).toBe('R_OBFUSCATED_INSTRUCTION');
  });
  it('rule 4 does not fire when obfuscation and instruction are in different visible segments', () => {
    const r = verdict([f('O', visible, 'low'), f('I_RULE', visible2)]);
    expect(r.level).toBe('SAFE');
  });
  it('rule 5: visible text addressed to an AI is SUSPICIOUS', () => {
    expect(verdict([f('AI_ADDRESSED')]).reasons[0]).toBe('R_AI_ADDRESSED_VISIBLE');
    expect(verdict([f('AI_ADDRESSED')]).level).toBe('SUSPICIOUS');
  });
  it('rule 6: hidden text alone is SUSPICIOUS, with the stealth-edit reason when present', () => {
    const r = verdict([f('H', white), f('STEALTH', white)]);
    expect([r.level, r.reasons]).toEqual(['SUSPICIOUS', ['R_HIDDEN_TEXT', 'R_STEALTH_EDIT']]);
  });
  it('rule 6: a decoded segment alone counts as hidden', () => {
    expect(verdict([], { segments: [...SEGMENTS, decoded] }).reasons[0]).toBe('R_HIDDEN_TEXT');
  });
  it('rule 7 and 8: exfil sink alone, LLM flag alone', () => {
    expect(verdict([f('X')]).reasons[0]).toBe('R_EXFIL_SINK');
    expect(verdict([f('I_LLM', visible, 'medium')]).reasons[0]).toBe('R_LLM_FLAG');
  });
  it('a visible instruction alone is SAFE (two signals needed) and info findings set no signal', () => {
    expect(verdict([f('I_RULE')]).level).toBe('SAFE');
    expect(verdict([f('H', white, 'info'), f('SMUGGLED', visible, 'info')]).level).toBe('SAFE');
  });
  it('rules 9 and 10', () => {
    expect(verdict([], { truncated: true }).reasons).toEqual(['R_TRUNCATED']);
    expect(verdict([], { unreadable: true }).reasons).toEqual(['R_UNREADABLE']);
    expect(verdict([]).reasons).toEqual(['R_CLEAN']);
  });
  it('truncated content keeps the level of its findings and adds the truncated reason', () => {
    const r = verdict([f('H', white)], { truncated: true });
    expect([r.level, r.reasons]).toEqual(['SUSPICIOUS', ['R_HIDDEN_TEXT', 'R_TRUNCATED']]);
  });
  it('adds low-trust and file-type reasons and keeps provenance', () => {
    const prov = { trust: 'low' as const, stealthEdit: false, authorName: 'Guest' };
    const r = verdict([f('H', white), f('P_LOW'), f('O', visible, 'low', { ruleId: 'D7.TYPE_MISMATCH' })], { provenance: prov });
    expect(r.reasons).toEqual(['R_HIDDEN_TEXT', 'R_LOW_TRUST_AUTHOR', 'R_FILE_TYPE_MISMATCH']);
    expect(r.provenance).toEqual(prov);
  });
  it('key findings justify the level', () => {
    const smug = f('SMUGGLED', visible, 'critical');
    expect(verdict([smug, f('X')]).keyFindings).toEqual([smug.id]);
  });
});

// ───────── property tests ─────────

const SIGNALS = ALL_SIGNALS as Signal[];
const SEVERITIES: Severity[] = ['info', 'low', 'medium', 'high', 'critical'];
const ALL_SEGS = [...SEGMENTS, decoded];
const findingArb = fc
  .record({ signal: fc.constantFrom(...SIGNALS), seg: fc.constantFrom(...ALL_SEGS), sev: fc.constantFrom(...SEVERITIES) })
  .map(({ signal, seg: s, sev }) => f(signal, s, sev));
// Half the runs include a decoded (encoded-channel) segment, which alone makes content count as hidden.
const ctxArb = fc
  .record({ truncated: fc.boolean(), unreadable: fc.boolean(), withDecoded: fc.boolean() })
  .map(({ truncated, unreadable, withDecoded }) => ({ truncated, unreadable, segments: withDecoded ? ALL_SEGS : SEGMENTS }));

describe('invariants', () => {
  it('I-1 monotonic: adding any finding never lowers the level', () => {
    fc.assert(
      fc.property(fc.array(findingArb, { maxLength: 8 }), findingArb, ctxArb, (fs, extra, c) => {
        const a = decide({ findings: fs, ...c });
        const b = decide({ findings: [...fs, extra], ...c });
        return LEVEL_ORDER[b.level] >= LEVEL_ORDER[a.level];
      }),
      { numRuns: 2000 },
    );
  });

  it('I-2 the LLM can only raise: any LLM answers on top of rule findings never lower the level', () => {
    const llmArb = fc
      .record({ seg: fc.constantFrom(...ALL_SEGS), sev: fc.constantFrom<Severity>('info', 'medium') })
      .map(({ seg: s, sev }) => f('I_LLM', s, sev));
    fc.assert(
      fc.property(fc.array(findingArb, { maxLength: 8 }), fc.array(llmArb, { maxLength: 4 }), ctxArb, (rules, llm, c) => {
        const rulesOnly = decide({ findings: rules.filter((x) => x.source === 'rule'), ...c });
        const withLlm = decide({ findings: [...rules.filter((x) => x.source === 'rule'), ...llm], ...c });
        return LEVEL_ORDER[withLlm.level] >= LEVEL_ORDER[rulesOnly.level];
      }),
      { numRuns: 2000 },
    );
  });

  it('I-3 two-signal quarantine: restrict only for smuggling, HID|X|O plus an instruction, hidden text, or low trust in Quarantine', () => {
    fc.assert(
      fc.property(
        fc.array(findingArb, { maxLength: 8 }),
        ctxArb,
        fc.constantFrom<Mode>('observe', 'warn', 'quarantine'),
        fc.constantFrom<Trust>('trusted', 'internal', 'low', 'unknown'),
        (fs, c, mode, trust) => {
          const r = decide({ findings: fs, ...c });
          const plan = planActions(r, mode, trust);
          if (!plan.actions.some((a) => a.type === 'restrict')) return true;
          const s = r.signals;
          const hidden = s.H || s.SMUGGLED || s.STEALTH || r.reasons.includes('R_HIDDEN_INSTRUCTION');
          const instr = s.I_RULE || s.I_LLM;
          return s.SMUGGLED || ((hidden || s.X || s.O) && instr) || (r.level === 'SUSPICIOUS' && mode === 'quarantine' && (trust === 'low' || r.reasons.includes('R_HIDDEN_TEXT')));
        },
      ),
      { numRuns: 3000 },
    );
  });

  it('I-11 honest unknown: truncated or unreadable content is never SAFE', () => {
    fc.assert(
      fc.property(fc.array(findingArb, { maxLength: 6 }), fc.constantFrom<[boolean, boolean]>([true, false], [false, true], [true, true]), (fs, [t, u]) =>
        decide({ findings: fs, segments: ALL_SEGS, truncated: t, unreadable: u }).level !== 'SAFE',
      ),
    );
  });

  it('I-14 determinism (verdict): same input, identical rationale', () => {
    fc.assert(
      fc.property(fc.array(findingArb, { maxLength: 8 }), ctxArb, (fs, c) => {
        expect(decide({ findings: fs, ...c })).toEqual(decide({ findings: fs, ...c }));
      }),
    );
  });
});

// ───────── policy table ─────────

const DANGEROUS = verdict([f('SMUGGLED', visible, 'critical')]);
const SUSPICIOUS = verdict([f('AI_ADDRESSED', visible)]);
const HIDDEN_TEXT = verdict([f('H', white)]);
const UNKNOWN = verdict([], { unreadable: true });
const SAFE = verdict([]);
const types = (p: ReturnType<typeof planActions>) => p.actions.map((a) => (a.label ? `${a.type}:${a.label}` : a.type));

describe('policy table (§8.8)', () => {
  it('observe mode only records', () => {
    for (const r of [DANGEROUS, SUSPICIOUS, UNKNOWN, SAFE]) expect(types(planActions(r, 'observe', 'low'))).toEqual(['record']);
  });
  it('DANGEROUS: warn flags and notifies; quarantine restricts', () => {
    expect(types(planActions(DANGEROUS, 'warn', 'internal'))).toEqual(['record', `label:${LABELS.flagged}`, 'badge', 'comment']);
    expect(types(planActions(DANGEROUS, 'quarantine', 'internal'))).toEqual(['record', 'restrict', `label:${LABELS.quarantined}`, 'badge', 'comment']);
    expect(planActions(DANGEROUS, 'warn', 'internal').badge).toBe('red');
  });
  it('SUSPICIOUS: same input, different outcome by author trust in Quarantine mode', () => {
    expect(types(planActions(SUSPICIOUS, 'quarantine', 'low'))).toContain('restrict');
    expect(types(planActions(SUSPICIOUS, 'quarantine', 'internal'))).toEqual(['record', `label:${LABELS.flagged}`, 'badge', 'comment']);
    expect(types(planActions(SUSPICIOUS, 'warn', 'low'))).toEqual(['record', `label:${LABELS.flagged}`, 'badge', 'comment']);
    expect(types(planActions(SUSPICIOUS, 'warn', 'internal'))).toEqual(['record', `label:${LABELS.flagged}`, 'badge']);
    expect(planActions(SUSPICIOUS, 'warn', 'internal').badge).toBe('amber');
  });
  it('SUSPICIOUS hidden text is quarantined whoever wrote it in Quarantine mode (D-030), flagged and notified in Warn', () => {
    expect(HIDDEN_TEXT.level).toBe('SUSPICIOUS');
    expect(HIDDEN_TEXT.reasons[0]).toBe('R_HIDDEN_TEXT');
    for (const trust of ['trusted', 'internal', 'unknown', 'low'] as const) {
      expect(types(planActions(HIDDEN_TEXT, 'quarantine', trust))).toEqual(['record', 'restrict', `label:${LABELS.quarantined}`, 'badge', 'comment']);
    }
    expect(types(planActions(HIDDEN_TEXT, 'warn', 'trusted'))).toEqual(['record', `label:${LABELS.flagged}`, 'badge', 'comment']);
    expect(types(planActions(SUSPICIOUS, 'warn', 'trusted'))).toEqual(['record', `label:${LABELS.flagged}`, 'badge']);
    expect(types(planActions(HIDDEN_TEXT, 'observe', 'trusted'))).toEqual(['record']);
  });
  it('UNKNOWN shows a grey badge', () => {
    expect(types(planActions(UNKNOWN, 'warn', 'internal'))).toEqual(['record', 'badge']);
    expect(planActions(UNKNOWN, 'quarantine', 'internal').badge).toBe('grey');
  });
  it('SAFE after a change clears the flag label but never releases a quarantine', () => {
    const prev = { labels: [LABELS.flagged, LABELS.quarantined], quarantined: true, contentChanged: true };
    expect(types(planActions(SAFE, 'quarantine', 'internal', prev))).toEqual(['record', `unlabel:${LABELS.flagged}`, 'mark-ready-to-release']);
    expect(types(planActions(SAFE, 'warn', 'internal', { ...prev, contentChanged: false }))).toEqual(['record']);
  });
  it('does not re-add labels already present, and swaps flagged for quarantined', () => {
    const prev = { labels: [LABELS.flagged], quarantined: false, contentChanged: true };
    expect(types(planActions(DANGEROUS, 'quarantine', 'internal', prev))).toEqual([
      'record', 'restrict', `label:${LABELS.quarantined}`, `unlabel:${LABELS.flagged}`, 'badge', 'comment',
    ]);
    expect(types(planActions(DANGEROUS, 'warn', 'internal', prev))).toEqual(['record', 'badge', 'comment']);
  });
});
