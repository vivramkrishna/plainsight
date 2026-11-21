// ADF extractor (§8.5). Owner: Claude. Signature is a CONTRACT. Body lands in Phase 1.

import type { ContentRef, Extracted } from '../../shared/types';
import type { ExtractLimits } from './types';

export function extractAdf(doc: unknown, ref: ContentRef, limits?: Readonly<ExtractLimits>): Extracted {
  void doc;
  void ref;
  void limits;
  throw new Error('extractAdf: not implemented yet (Phase 1, Claude)');
}
