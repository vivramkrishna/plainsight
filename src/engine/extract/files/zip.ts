// Guarded unzip (§8.4 D7): ≤ 2,000 entries, ≤ 20 MB declared uncompressed in total, per-entry ratio ≤ 100.
// fflate sizes each output buffer from the declared size, so a lying header can only truncate, never inflate past it.

import { unzipSync } from 'fflate';
import type { ExtractLimits } from '../types';

export class ZipGuardError extends Error {}

export interface ZipEntries {
  names: string[];
  files: Record<string, Uint8Array>;
}

/** Unzip only entries `want(name)` accepts; throws ZipGuardError when the archive breaks a limit. */
export function safeUnzip(bytes: Uint8Array, limits: Readonly<ExtractLimits>, want: (name: string) => boolean): ZipEntries {
  const names: string[] = [];
  let total = 0;
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(bytes, {
      filter: (f) => {
        names.push(f.name);
        if (names.length > limits.zip.maxEntries) throw new ZipGuardError(`more than ${limits.zip.maxEntries} entries`);
        if (f.name.includes('..') || f.name.startsWith('/')) return false;
        total += f.originalSize;
        if (total > limits.zip.maxTotalUncompressed) throw new ZipGuardError(`more than ${limits.zip.maxTotalUncompressed} bytes uncompressed`);
        if (f.originalSize > 0 && f.size > 0 && f.originalSize / f.size > limits.zip.maxRatio) throw new ZipGuardError(`compression ratio above ${limits.zip.maxRatio} in ${f.name.slice(0, 80)}`);
        if (f.originalSize > 0 && f.size === 0) throw new ZipGuardError('entry with impossible sizes');
        return want(f.name);
      },
    });
  } catch (e) {
    if (e instanceof ZipGuardError) throw e;
    throw new ZipGuardError(`unreadable archive: ${(e as Error).message?.slice(0, 80)}`);
  }
  return { names, files };
}
