// Plain-text extractor (§8.5): one visible segment. Used for raw text checks (check-text-safety) and text files.

import type { ContentRef, Extracted } from '../../shared/types';
import { assembleExtracted, DEFAULT_LIMITS, newSegment, type ExtractLimits } from './types';

export function extractPlaintext(text: string, ref: ContentRef, limits?: Readonly<ExtractLimits>, pathPrefix = 'text'): Extracted {
  const max = (limits ?? DEFAULT_LIMITS).maxBodyBytes;
  const bytes = new TextEncoder().encode(text);
  const truncated = bytes.length > max;
  const body = truncated ? new TextDecoder('utf-8').decode(bytes.slice(0, max)).replace(/�$/u, '') : text;
  const segments = body.trim() ? [newSegment({ text: body, channel: 'visible', path: pathPrefix, ordinal: 1 })] : [];
  return assembleExtracted(ref, segments, truncated ? { truncated, warnings: ['truncated'] } : {});
}
