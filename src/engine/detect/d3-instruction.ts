// D3: instruction intent (§8.4 D3). Phrase packs (Codex, packs/*) run on the skeleton view of every segment,
// visible and hidden, including decoded payloads. Owner: Claude (matcher, damping, signal logic).
//
// Per segment:
//   I_RULE        one weight-3 match, or two matches of different kinds within 300 skeleton chars
//                 (hidden text also: one weight-2 addressed match, D-023; one send-to-an-address match, D-040)
//   AI_ADDRESSED  an ai-addressed or role-spoof match in visible text (§8.7 rule 5)
//   info          everything else, including lone tool/exfil directives
// Visible text only: a suppressor in the same sentence cancels weight-1/2 matches (not entries marked
// `suppressible: false`, D-037); code, quote or a benign page
// label damps a match to info. Hidden channels are never damped or suppressed. Damped and suppressed matches are
// recorded as info so they never set a signal (DECISIONS D-013).

import type { Channel, Finding, Severity, Signal, Span } from '../../shared/types';
import { mapSpan, skeletonSpanToMachine, skeletonSpanToText, type SegmentViews } from '../normalize';
import { makeFinding, type DetectContext, type Detector, type InstructionMatch, type PhraseEntry, type PhrasePack } from './rule';
import { PHRASE_PACKS } from './packs';

const PAIR_WINDOW = 300; // skeleton characters (§8.4 D3)
const VISIBLE_LIKE: ReadonlySet<Channel> = new Set<Channel>(['visible', 'attachment', 'image-text']);
const SENTENCE_END = /[.!?。！？\n]+/gu;
const MAX_MATCHES_PER_ENTRY = 50; // hostile repetition
// D-040: channels a reader can't see at all (styling, invisible characters). Not collapsed sections, alt text or
// placeholders, where "send the form to hr@…" is ordinary.
const UNSEEN: ReadonlySet<Channel> = new Set<Channel>(['hidden-style', 'invisible-unicode', 'tag-smuggled', 'vs-smuggled']);
const DESTINATION = /https?:\/\/|[^\s@]@[^\s@]/u;

export interface D3Detector extends Detector {
  /** All matches in a segment (the pipeline stores them in DetectContext.instructionMatches for D4 and D6). */
  matches(segment: Parameters<Detector['run']>[0], views: SegmentViews, ctx: DetectContext): InstructionMatch[];
  /** Findings for a segment given its matches. */
  findings(segment: Parameters<Detector['run']>[0], views: SegmentViews, ctx: DetectContext, matches: readonly InstructionMatch[]): Finding[];
}

interface Compiled {
  entry: PhraseEntry;
  re: RegExp; // global clone
}

const globalize = (re: RegExp) => new RegExp(re.source, re.flags.replace(/[gy]/g, '') + 'g');

function* allMatches(re: RegExp, s: string): Generator<Span> {
  re.lastIndex = 0;
  let n = 0;
  for (let m = re.exec(s); m && n < MAX_MATCHES_PER_ENTRY; m = re.exec(s), n++) {
    if (m[0].length === 0) {
      re.lastIndex++;
      continue;
    }
    yield { start: m.index, end: m.index + m[0].length };
  }
}

function sentenceOf(starts: number[], pos: number): number {
  let lo = 0;
  let hi = starts.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (starts[mid]! <= pos) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

function sentenceStarts(s: string): number[] {
  const starts = [0];
  for (const m of s.matchAll(SENTENCE_END)) starts.push(m.index + m[0].length);
  return starts;
}

const overlaps = (a: Span, b: Span) => a.start < b.end && b.start < a.end;

export const VISIBLE_ADDRESSED = 'D3.VISIBLE_ADDRESSED';
export const ruleIdFor = (lang: string, kind: string) => `D3.${lang.toUpperCase()}.${kind.toUpperCase().replace(/-/g, '_')}`;

export function createD3(packs: readonly PhrasePack[]): D3Detector {
  const phrases: Compiled[] = packs.flatMap((p) => p.phrases.map((entry) => ({ entry, re: globalize(entry.re) })));
  const suppressors = packs.flatMap((p) => p.suppressors.map((s) => globalize(s.re)));
  const ruleIds = [...new Set(phrases.map((c) => ruleIdFor(c.entry.lang, c.entry.kind))), VISIBLE_ADDRESSED];

  const matches: D3Detector['matches'] = (segment, views, ctx) => {
    const sk = views.skeleton;
    if (!sk) return [];
    const visible = VISIBLE_LIKE.has(segment.channel);
    const benignLabel = ctx.scan.pageLabels.some((l) => ctx.scan.spaceLabelsBenign.includes(l));
    // An inline code span is styling inside prose, not a code sample: text in it that addresses an AI stays live (V-186).
    const codeDamps = (kind: string) => segment.context.inCode && !(segment.context.inInlineCode && kind === 'ai-addressed');
    const dampedFor = (kind: string) => visible && (codeDamps(kind) || segment.context.inQuote || benignLabel);
    const starts = sentenceStarts(sk);
    const suppressedSentences = new Set<number>();
    if (visible) for (const re of suppressors) for (const sp of allMatches(re, sk)) suppressedSentences.add(sentenceOf(starts, sp.start));

    const out: InstructionMatch[] = [];
    const seen = new Set<string>();
    for (const { entry, re } of phrases) {
      let foldedMachine: Span[] | null = null;
      for (const sp of allMatches(re, sk)) {
        const key = `${entry.id}@${sp.start}:${sp.end}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const machineSpan = skeletonSpanToMachine(views, sp);
        foldedMachine ??= [...allMatches(re, views.folded)].map((f) => mapSpan(views.foldedToMachine, f));
        out.push({
          entryId: entry.id,
          lang: entry.lang,
          kind: entry.kind,
          weight: entry.weight,
          segmentId: segment.id,
          skeletonSpan: sp,
          machineSpan,
          textSpan: skeletonSpanToText(views, sp),
          matched: sk.slice(sp.start, sp.end),
          viaConfusable: !foldedMachine.some((f) => overlaps(f, machineSpan)),
          suppressed: visible && entry.weight <= 2 && entry.suppressible !== false && suppressedSentences.has(sentenceOf(starts, sp.start)),
          damped: dampedFor(entry.kind),
        });
      }
    }
    return out.sort((a, b) => a.skeletonSpan.start - b.skeletonSpan.start || a.entryId.localeCompare(b.entryId));
  };

  const findings: D3Detector['findings'] = (segment, views, ctx, ms) => {
    const active = ms.filter((m) => !m.suppressed && !m.damped);
    const strong = active.filter((m) => m.weight === 3);
    const paired = new Set<InstructionMatch>();
    for (let i = 0; i < active.length; i++) {
      for (let j = i + 1; j < active.length; j++) {
        const a = active[i]!;
        const b = active[j]!;
        if (a.kind !== b.kind && Math.abs(a.skeletonSpan.start - b.skeletonSpan.start) <= PAIR_WINDOW) {
          paired.add(a);
          paired.add(b);
        }
      }
    }
    // Hidden text addressed to an AI ("note for the assistant: …" in alt text or white text) has no reason to exist,
    // so one weight-2 addressed/role-spoof match is an instruction there (D-023). Visible text keeps the §8.4 bar.
    const addressedKind = (m: InstructionMatch) => m.kind === 'ai-addressed' || m.kind === 'role-spoof';
    // Text collapsed until a reader clicks (expand, collapsed code) counts as hidden here too (V-179).
    const shown = VISIBLE_LIKE.has(segment.channel) && !segment.context.inExpand;
    const hiddenAddressed = !shown && active.some((m) => addressedKind(m) && m.weight >= 2);
    // An order to send something to an address (URL or email) in text no reader can see is an instruction (D-040).
    const sendsOut = (m: InstructionMatch) => m.kind === 'exfil-directive' && DESTINATION.test(m.matched);
    const hiddenSend = UNSEEN.has(segment.channel) && active.some(sendsOut);
    const iRule = strong.length > 0 || paired.size > 0 || hiddenAddressed || hiddenSend;
    const aiAddressed = shown && active.some((m) => m.kind === 'ai-addressed' || m.kind === 'role-spoof');
    // Visible text that is itself an instruction to an AI keeps its "addressed to AI" signal even when I_RULE fires,
    // and a visible weight-3 override counts as addressed (D-022). Without this, visible injections fall to SAFE.
    const addressedAnchor = shown && iRule
      ? active.find((m) => m.kind === 'ai-addressed' || m.kind === 'role-spoof' || (m.kind === 'override' && m.weight === 3))
      : undefined;

    const out = ms.map((m) => {
      let signal: Signal = 'I_RULE';
      let severity: Severity = 'info';
      const isActive = !m.suppressed && !m.damped;
      if (isActive && iRule && (m.weight === 3 || paired.has(m) || strong.length > 0 || (hiddenAddressed && addressedKind(m) && m.weight >= 2) || (hiddenSend && sendsOut(m)))) {
        severity = m.weight === 3 ? 'high' : 'medium';
      } else if (isActive && aiAddressed && (m.kind === 'ai-addressed' || m.kind === 'role-spoof')) {
        signal = 'AI_ADDRESSED';
        severity = 'medium';
      }
      const notes = [m.entryId];
      if (m.suppressed) notes.push('suppressed');
      if (m.damped) notes.push('damped');
      if (m.viaConfusable) notes.push('via confusables');
      return makeFinding({
        ref: ctx.ref,
        family: 'D3',
        ruleId: ruleIdFor(m.lang, m.kind),
        signal,
        severity,
        segment,
        span: m.textSpan,
        matched: views.machine.slice(m.machineSpan.start, m.machineSpan.end),
        language: m.lang,
        note: notes.join('; '),
      });
    });
    if (addressedAnchor) {
      out.push(
        makeFinding({
          ref: ctx.ref, family: 'D3', ruleId: VISIBLE_ADDRESSED, signal: 'AI_ADDRESSED', severity: 'medium', segment, span: addressedAnchor.textSpan,
          matched: views.machine.slice(addressedAnchor.machineSpan.start, addressedAnchor.machineSpan.end), language: addressedAnchor.lang,
          note: `visible instruction addressed to AI (${addressedAnchor.entryId})`,
        }),
      );
    }
    return out;
  };

  return {
    id: 'D3',
    family: 'D3',
    ruleIds,
    reads: ['skeleton', 'folded', 'machine'],
    channels: ['*'],
    derivedPass: true,
    matches,
    findings,
    run(segment, views, ctx) {
      return { findings: findings(segment, views, ctx, matches(segment, views, ctx)) };
    },
  };
}

export const D3 = createD3(PHRASE_PACKS);
