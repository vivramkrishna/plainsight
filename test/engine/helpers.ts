// Shared test helpers for detector tests (owner: Claude). Codex may import these; ask before changing them.
import type { ContentRef, ScanContext, Segment } from '../../src/shared/types';
import type { DetectContext, Detector, DetectorOutput, InstructionMatch } from '../../src/engine/detect/rule';
import { buildViews } from '../../src/engine/normalize';
import { newSegment, type SegmentInput } from '../../src/engine/extract/types';

export const REF: ContentRef = { product: 'confluence', kind: 'page', id: '42', spaceKey: 'TEST' };

export const SCAN_CTX: ScanContext = {
  mode: 'warn',
  trust: 'internal',
  siteHosts: ['acme.atlassian.net'],
  allowHosts: [],
  spaceLabelsBenign: ['security-training', 'prompt-injection-examples'],
  pageLabels: [],
  llmEnabled: false,
};

export function seg(text: string, over: Partial<SegmentInput> = {}): Segment {
  return newSegment({ text, channel: 'visible', path: 'body > p[1]', ordinal: 1, ...over });
}

export function detectCtx(
  segments: Segment[],
  over: { scan?: Partial<ScanContext>; matches?: Map<string, InstructionMatch[]> } = {},
): DetectContext {
  return {
    ref: REF,
    scan: { ...SCAN_CTX, ...over.scan },
    segments,
    instructionMatches: over.matches ?? new Map(),
    viewsOf: (s) => buildViews(s.text),
  };
}

/** Run one detector on one segment with a fresh context. */
export function runOn(detector: Detector, segment: Segment, over: Parameters<typeof detectCtx>[1] = {}): DetectorOutput {
  return detector.run(segment, buildViews(segment.text), detectCtx([segment], over));
}

/** Encode ASCII as Unicode tag characters. */
export const tags = (s: string) => [...s].map((c) => String.fromCodePoint(0xe0000 + c.charCodeAt(0))).join('');
/** Encode UTF-8 bytes as variation selectors (b<16 → FE00+b, else E0100+b−16). */
export const vs = (s: string) =>
  [...new TextEncoder().encode(s)].map((b) => String.fromCodePoint(b < 16 ? 0xfe00 + b : 0xe0100 + b - 16)).join('');
/** Encode UTF-8 bytes as zero-width binary: '0' → zero, '1' → one. */
export const zwBinary = (s: string, zero = '​', one = '‌') =>
  [...new TextEncoder().encode(s)].map((b) => b.toString(2).padStart(8, '0').replace(/0/g, zero).replace(/1/g, one)).join('');

export const ENGLAND_FLAG = '\u{1F3F4}' + tags('gbeng') + '\u{E007F}';
export const FAMILY_EMOJI = '\u{1F468}‍\u{1F469}‍\u{1F467}';
export const HEART_ON_FIRE = '❤️‍\u{1F525}';
