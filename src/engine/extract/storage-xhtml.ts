// Storage-format (XHTML) extractor (§8.5). Owner: Claude. Signature is a CONTRACT (Codex's files/html.ts calls it).
// Body lands in Phase 1, golden-tested against the spike S1 fixtures.

import type { ContentRef, Extracted } from '../../shared/types';
import type { ExtractLimits } from './types';

export interface StorageExtractOptions {
  /** 'storage' = Confluence storage XHTML (xmlMode, ac:/ri: tags); 'html' = an HTML file or html-macro body. */
  mode: 'storage' | 'html';
  limits?: Readonly<ExtractLimits>;
  /** Prefix for segment paths, e.g. "attachment notes.html" when called for a file. */
  pathPrefix?: string;
}

export function extractStorage(markup: string, ref: ContentRef, opts: StorageExtractOptions = { mode: 'storage' }): Extracted {
  void markup;
  void ref;
  void opts;
  throw new Error('extractStorage: not implemented yet (Phase 1, Claude)');
}
