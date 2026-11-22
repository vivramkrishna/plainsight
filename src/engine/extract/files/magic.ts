// File type sniffing from magic bytes (Appendix F). The extension is a claim; these bytes decide (§8.4 D7).

export type FileKind = 'png' | 'jpeg' | 'gif' | 'webp' | 'heic' | 'pdf' | 'zip' | 'gzip' | 'bmp' | 'tiff' | 'elf' | 'pe' | 'markup' | 'text' | 'unknown';

const SIGS: readonly { kind: FileKind; bytes: readonly (number | null)[] }[] = [
  { kind: 'png', bytes: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] },
  { kind: 'jpeg', bytes: [0xff, 0xd8, 0xff] },
  { kind: 'gif', bytes: [0x47, 0x49, 0x46, 0x38] },
  { kind: 'webp', bytes: [0x52, 0x49, 0x46, 0x46, null, null, null, null, 0x57, 0x45, 0x42, 0x50] },
  { kind: 'heic', bytes: [null, null, null, null, 0x66, 0x74, 0x79, 0x70] },
  { kind: 'pdf', bytes: [0x25, 0x50, 0x44, 0x46] },
  { kind: 'zip', bytes: [0x50, 0x4b, 0x03, 0x04] },
  { kind: 'gzip', bytes: [0x1f, 0x8b] },
  { kind: 'bmp', bytes: [0x42, 0x4d] },
  { kind: 'tiff', bytes: [0x49, 0x49, 0x2a, 0x00] },
  { kind: 'tiff', bytes: [0x4d, 0x4d, 0x00, 0x2a] },
  { kind: 'elf', bytes: [0x7f, 0x45, 0x4c, 0x46] },
  { kind: 'pe', bytes: [0x4d, 0x5a] },
];

export const BINARY_KINDS: ReadonlySet<FileKind> = new Set(['png', 'jpeg', 'gif', 'webp', 'heic', 'pdf', 'zip', 'gzip', 'bmp', 'tiff', 'elf', 'pe']);

const matches = (b: Uint8Array, sig: readonly (number | null)[]) => sig.length <= b.length && sig.every((v, i) => v === null || b[i] === v);

export function hasBinaryMagic(b: Uint8Array): boolean {
  return SIGS.some((s) => matches(b, s.bytes));
}

export function sniff(b: Uint8Array): FileKind {
  for (const s of SIGS) if (matches(b, s.bytes)) return s.kind;
  let i = b[0] === 0xef && b[1] === 0xbb && b[2] === 0xbf ? 3 : 0; // UTF-8 BOM
  while (i < b.length && (b[i] === 0x20 || b[i] === 0x09 || b[i] === 0x0a || b[i] === 0x0d)) i++;
  if (b[i] === 0x3c) return 'markup';
  const sample = b.subarray(0, 4096);
  if (!sample.length) return 'unknown';
  let bad = 0;
  for (const x of sample) if (x === 0 || (x < 0x09) || (x > 0x0d && x < 0x20 && x !== 0x1b)) bad++;
  return bad / sample.length < 0.02 ? 'text' : 'unknown';
}

/** What a file name's extension claims; undefined when we have no opinion. */
export function claimedKind(filename: string | undefined): FileKind | 'office' | undefined {
  const ext = filename?.toLowerCase().match(/\.([a-z0-9]{1,8})$/)?.[1];
  if (!ext) return undefined;
  const map: Record<string, FileKind | 'office'> = {
    png: 'png', jpg: 'jpeg', jpeg: 'jpeg', gif: 'gif', webp: 'webp', heic: 'heic', avif: 'heic', pdf: 'pdf', zip: 'zip', gz: 'gzip', bmp: 'bmp',
    tif: 'tiff', tiff: 'tiff', exe: 'pe', dll: 'pe', docx: 'office', xlsx: 'office', pptx: 'office', svg: 'markup', html: 'markup', htm: 'markup',
    xml: 'markup', txt: 'text', md: 'text', csv: 'text', json: 'text', log: 'text', yaml: 'text', yml: 'text',
  };
  return map[ext];
}

/** True when the bytes contradict the extension (a "diagram.jpg" that is really a PNG, an "invoice.pdf" that is a ZIP). */
export function typeMismatch(filename: string | undefined, bytes: Uint8Array): { claimed: string; actual: FileKind } | undefined {
  const claimed = claimedKind(filename);
  if (!claimed) return undefined;
  const actual = sniff(bytes);
  if (actual === 'unknown') return undefined;
  if (claimed === 'office') return actual === 'zip' ? undefined : { claimed: filename!.split('.').pop()!, actual };
  if (claimed === 'text') return BINARY_KINDS.has(actual) ? { claimed: filename!.split('.').pop()!, actual } : undefined;
  if (claimed === 'markup') return actual === 'markup' || actual === 'text' ? undefined : { claimed: filename!.split('.').pop()!, actual };
  return claimed === actual ? undefined : { claimed: filename!.split('.').pop()!, actual };
}
