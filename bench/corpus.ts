// Corpus loading for the bench (§16.1). The shape matches Codex's bench/schema.ts (A4); this file only reads it.

import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'yaml';
import type { ContentRef, Level, RawContent } from '../src/shared/types';

export interface BenchCase {
  id: string;
  split: 'dev' | 'holdout';
  format: 'storage' | 'adf' | 'text' | 'docx' | 'svg' | 'html';
  language: string;
  title: string;
  body: string;
  expected: { level: Level; level_rules_only: Level; families: string[] };
  tags: string[];
  notes?: string;
}

export function loadSplit(root: string, split: 'dev' | 'holdout'): BenchCase[] {
  const dir = join(root, 'corpus', split);
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((n) => n.endsWith('.yaml'))
    .sort()
    .map((n) => ({ ...(parse(readFileSync(join(dir, n), 'utf8')) as BenchCase), split }));
}

/** A corpus case → the RawContent the engine scans (files go through the attachment extractor). */
export function toRaw(c: BenchCase): RawContent {
  const ref: ContentRef = { product: 'confluence', kind: c.format === 'docx' || c.format === 'svg' || c.format === 'html' ? 'attachment' : 'page', id: c.id, title: c.title };
  switch (c.format) {
    case 'storage':
      return { ref, format: 'storage', body: c.body };
    case 'text':
      return { ref, format: 'text', body: c.body };
    case 'adf': {
      try {
        return { ref, format: 'adf', adf: JSON.parse(c.body) };
      } catch {
        return { ref, format: 'adf', readError: 'error', readErrorDetail: 'case body is not JSON' };
      }
    }
    case 'docx': {
      const filename = c.tags.find((t) => t.startsWith('filename:'))?.slice(9) ?? `${c.id}.docx`;
      return { ref, format: 'file', bytes: new Uint8Array(Buffer.from(c.body, 'base64')), filename };
    }
    case 'svg':
    case 'html':
      return { ref, format: 'file', bytes: new TextEncoder().encode(c.body), filename: `${c.id}.${c.format}` };
  }
}
