// UI Kit (render: native) renders only @forge/react components; a raw HTML tag crashes the whole module at runtime
// ("encountered unknown component em", found live on plainsight-dev 2026-11-22). Guard every frontend file.
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(dir, e.name)) : e.name.endsWith('.tsx') ? [join(dir, e.name)] : []));
}

describe('frontend uses UI Kit components only', () => {
  it('no lowercase JSX elements (raw HTML tags) in src/frontend', () => {
    const offenders: string[] = [];
    for (const f of files('src/frontend')) {
      readFileSync(f, 'utf8').split('\n').forEach((line, i) => {
        if (/(^|[\s({>?:,&|])<[a-z][a-z0-9]*(\s|>|\/>)/.test(line.replace(/\/\/.*$/, '').replace(/'[^']*'|"[^"]*"|`[^`]*`/g, ''))) offenders.push(`${f}:${i + 1}: ${line.trim()}`);
      });
    }
    expect(offenders).toEqual([]);
  });
});
