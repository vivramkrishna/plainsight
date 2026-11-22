// Attachment extractor (§8.4 D7): the parser is chosen from the magic bytes, never the extension. Never throws:
// a lying, truncated or hostile file comes back `unsupported` (→ UNKNOWN, never SAFE) or `truncated`.

import type { Extracted, RawContent } from '../../../shared/types';
import { assembleExtracted, type ExtractLimits, type FileExtractor } from '../types';
import { extractStorage } from '../storage-xhtml';
import { extractPlaintext } from '../plaintext';
import { sniff } from './magic';
import { extractOffice } from './ooxml';
import { extractSvg } from './svg';
import { ZipGuardError } from './zip';
import { utf8 } from './xml';

const IMAGE_KINDS = new Set(['png', 'jpeg', 'gif', 'webp', 'heic', 'bmp', 'tiff']);

function decodeText(b: Uint8Array): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(b);
  } catch {
    return new TextDecoder('latin1').decode(b);
  }
}

export const extractFile: FileExtractor = (raw: RawContent, limits: Readonly<ExtractLimits>): Extracted => {
  const bytes = raw.bytes;
  const name = raw.filename ?? 'file';
  if (!bytes) return assembleExtracted(raw.ref, [], { unsupported: 'file content not available' });
  if (bytes.length > limits.maxFileBytes) return assembleExtracted(raw.ref, [], { unsupported: `file larger than ${limits.maxFileBytes} bytes` });
  try {
    const kind = sniff(bytes);
    if (kind === 'zip') return extractOffice(bytes, raw.ref, limits, name);
    if (kind === 'markup' || kind === 'text') {
      const truncated = bytes.length > limits.maxTextBytes;
      const text = (kind === 'markup' ? utf8 : decodeText)(truncated ? bytes.subarray(0, limits.maxTextBytes) : bytes);
      if (kind === 'markup') {
        const head = text.slice(0, 2000).toLowerCase();
        const ex = /<svg[\s>]/.test(head) ? extractSvg(text, raw.ref, limits, name) : extractStorage(text, raw.ref, { mode: 'html', limits, pathPrefix: `attachment ${name}` });
        const segments = ex.segments.map((s) => (s.channel === 'visible' ? { ...s, channel: 'attachment' as const } : s));
        return assembleExtracted(raw.ref, segments, { truncated: truncated || ex.truncated, warnings: ex.warnings });
      }
      const ex = extractPlaintext(text, raw.ref, { ...limits, maxBodyBytes: limits.maxTextBytes }, `attachment ${name}`);
      return assembleExtracted(raw.ref, ex.segments.map((s) => ({ ...s, channel: 'attachment' as const })), { truncated: truncated || ex.truncated });
    }
    if (IMAGE_KINDS.has(kind)) return assembleExtracted(raw.ref, [], { unsupported: `image (${kind}): text inside images is not read` });
    if (kind === 'pdf') return assembleExtracted(raw.ref, [], { unsupported: 'PDF text is not read yet' });
    return assembleExtracted(raw.ref, [], { unsupported: `file type ${kind} is not scanned` });
  } catch (e) {
    const why = e instanceof ZipGuardError ? `archive refused: ${e.message}` : `could not read file: ${(e as Error).message?.slice(0, 80)}`;
    return assembleExtracted(raw.ref, [], { unsupported: why });
  }
};
