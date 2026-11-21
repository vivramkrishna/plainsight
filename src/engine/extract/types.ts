// Extractor contract (§8.5, §8.4 D7). CONTRACT (owner: Claude). Codex's extract/files/* implement `FileExtractor`.

import type { Channel, ContentRef, Extracted, RawContent, Segment, SegmentContext, SegmentStyle } from '../../shared/types';
import { segmentIdFor } from '../../shared/hash';
import { buildViews } from '../normalize';
import { NO_CONTEXT } from '../detect/rule';

/** Size and zip-bomb limits (§2.3, §8.4 D5/D7). Exceeding one yields `truncated` or `unsupported`, never a crash. */
export interface ExtractLimits {
  maxBodyBytes: number; // page / comment body
  maxFileBytes: number; // attachment download
  maxTextBytes: number; // text extracted from a file
  maxDecodedBytes: number; // D5 decoded output per segment
  zip: { maxEntries: number; maxTotalUncompressed: number; maxRatio: number };
}

export const DEFAULT_LIMITS: Readonly<ExtractLimits> = {
  maxBodyBytes: 2 * 1024 * 1024,
  maxFileBytes: 10 * 1024 * 1024,
  maxTextBytes: 1024 * 1024,
  maxDecodedBytes: 8 * 1024,
  zip: { maxEntries: 2000, maxTotalUncompressed: 20 * 1024 * 1024, maxRatio: 100 },
};

/**
 * File extractor (attachments). Picks the parser from the magic bytes, never the extension (§8.4 D7).
 * Must not throw on any input: a lying, truncated or hostile file returns `unsupported` / `truncated`.
 */
export type FileExtractor = (raw: RawContent, limits: Readonly<ExtractLimits>) => Extracted;

export interface SegmentInput {
  text: string;
  channel: Channel;
  path: string;
  ordinal: number;
  context?: Partial<SegmentContext>;
  style?: SegmentStyle;
  rawText?: string;
}

export function newSegment(s: SegmentInput): Segment {
  const seg: Segment = {
    id: segmentIdFor(s.path, s.ordinal),
    text: s.text,
    channel: s.channel,
    path: s.path,
    ordinal: s.ordinal,
    context: { ...NO_CONTEXT, ...s.context },
  };
  if (s.style) seg.style = s.style;
  if (s.rawText !== undefined) seg.rawText = s.rawText;
  return seg;
}

/**
 * Assemble an Extracted. visibleText = display views of visible segments; hiddenText = machine views of
 * every other channel, plus the invisible characters stripped from visible segments, so a stealth edit that
 * only adds zero-width text inside a visible paragraph still changes hiddenHash (§8.4 D8).
 */
export function assembleExtracted(
  ref: ContentRef,
  segments: Segment[],
  extra: { truncated?: boolean; unsupported?: string; warnings?: string[] } = {},
): Extracted {
  const visible: string[] = [];
  const hidden: string[] = [];
  for (const seg of segments) {
    const v = buildViews(seg.text);
    if (seg.channel === 'visible') {
      if (v.display) visible.push(v.display);
      if (v.residue) hidden.push(v.residue);
    } else if (v.machine) {
      hidden.push(v.machine);
    }
  }
  const out: Extracted = {
    ref,
    segments,
    visibleText: visible.join('\n'),
    hiddenText: hidden.join('\n'),
    truncated: extra.truncated ?? false,
    warnings: extra.warnings ?? [],
  };
  if (extra.unsupported !== undefined) out.unsupported = extra.unsupported;
  return out;
}
