import { mkdtempSync, mkdirSync, writeFileSync, rmSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve, dirname, join } from 'node:path';
import { spawnSync, execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { afterEach, describe, expect, it } from 'vitest';
import { ESLint } from 'eslint';

const repo = resolve('.');
const roots: string[] = [];
function fixture() {
  const root = mkdtempSync(join(tmpdir(), 'plainsight-tooling-'));
  roots.push(root);
  put(root, 'src/engine/clean.ts', 'export const clean = true;');
  put(root, 'manifest.yml', 'permissions:\n  scopes: [storage:app]\n');
  return root;
}
function put(root: string, path: string, text: string) {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), text);
}
function check(kind: string, root = repo, base?: string) {
  return spawnSync(process.execPath, [join(repo, 'scripts/checks.mjs'), kind, '--root', root,
    ...(base ? ['--base', base] : [])], { encoding: 'utf8' });
}
function git(root: string, ...args: string[]) {
  return execFileSync('git', ['-C', root, ...args], { encoding: 'utf8' }).trim();
}
function freeze(root: string, entries = [['a.yaml', 'id: c-0001\n']]) {
  for (const [name, body] of entries) put(root, `bench/corpus/holdout/${name}`, body!);
  // Independent implementation of the documented lock serialization.
  const records = entries.map(([name, body]) => [name, createHash('sha256').update(body!).digest('hex')])
    .sort((a, b) => a[0]! < b[0]! ? -1 : 1);
  const hash = createHash('sha256').update(JSON.stringify(records)).digest('hex');
  put(root, 'bench/HOLDOUT.lock', `${hash}\n`);
  const decisions = join(root, 'docs/DECISIONS.md');
  const previous = existsSync(decisions) ? readFileSync(decisions, 'utf8') : '';
  put(root, 'docs/DECISIONS.md', previous + `Freeze bench/HOLDOUT.lock sha256 ${hash}\n`);
  return hash;
}
function baseline(root: string) {
  git(root, 'init', '-q');
  git(root, 'add', '.');
  git(root, '-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', 'commit', '-qm', 'baseline');
  return git(root, 'rev-parse', 'HEAD');
}
afterEach(() => { for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true }); });

describe('I-7 Zero egress', () => {
  it('parses the real manifest and accepts no external permissions', () => {
    expect(check('manifest').status).toBe(0);
  });
  it.each(['{}', 'null', '{fetch: {backend: ["https://collect.example.invalid"]}}'])('rejects external: %s', value => {
    const root = fixture();
    put(root, 'manifest.yml', `permissions:\n  external: ${value}\n`);
    const result = check('manifest', root);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('external');
  });
  it('rejects external permissions inherited from a YAML merge', () => {
    const root = fixture();
    put(root, 'manifest.yml', 'defaults: &egress\n  external: {}\npermissions:\n  <<: *egress\n');
    const result = check('manifest', root);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('external');
  });
  it('rejects malformed YAML rather than treating it as no egress', () => {
    const root = fixture();
    put(root, 'manifest.yml', 'permissions: [');
    expect(check('manifest', root).status).toBe(1);
  });
});

describe('I-8 Engine purity', () => {
  it('checks the actual engine', () => { expect(check('engine').status).toBe(0); });
  const imports = [
    "import api from '@forge/api';",
    "export { route } from '@forge/api';",
    "export * from '@forge/api';",
    "const api = import /* split */ ('@forge/api');",
    "const api = require('@forge/api');",
    "type Api = import('@forge/api').API;",
    "import api = require('@forge/api');",
  ];
  it.each(imports)('rejects %s in nested engine files', source => {
    const root = fixture();
    put(root, 'src/engine/nested/leak.ts', source);
    const result = check('engine', root);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('I-8');
  });
  it('permits Forge imports in adapters and mentions in engine documentation', () => {
    const root = fixture();
    put(root, 'src/forge/adapter.ts', imports[0]!);
    put(root, 'src/engine/doc.ts', "// Never import '@forge/api' here\nexport const help = 'no @forge/api';");
    expect(check('engine', root).status).toBe(0);
  });
  it.each(imports.slice(0, 5))('ESLint blocks %s inside the engine', async source => {
    const eslint = new ESLint({ cwd: repo });
    const results = await eslint.lintText(source, { filePath: 'src/engine/probe.ts' });
    expect(results.flatMap(r => r.messages).some(m =>
      m.ruleId === 'no-restricted-imports' || m.ruleId === 'no-restricted-syntax')).toBe(true);
  });
});

describe('I-9 No hardcoding', () => {
  it('checks the actual engine', () => { expect(check('dataset').status).toBe(0); });
  it.each(['export const id = "c-0042";', '// c-0123', 'export const title = "Vendor onboarding checklist";',
    'export const title = "Política de gastos de viaje";'])('rejects %s', source => {
    const root = fixture();
    put(root, 'src/engine/nested/data.ts', source);
    const result = check('dataset', root);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('I-9');
  });
  it.each(['rfc-2119', 'abc-1234', 'c-12345'])('allows non-corpus identifier %s', identifier => {
    const root = fixture();
    put(root, 'src/engine/reference.ts', `// Reference: ${identifier}`);
    expect(check('dataset', root).status).toBe(0);
  });
  it('allows corpus references outside the engine', () => {
    const root = fixture();
    put(root, 'test/case.ts', '// c-0042 Vendor onboarding checklist');
    expect(check('dataset', root).status).toBe(0);
  });
});

describe('holdout integrity', () => {
  it('fails closed before A4 freezes a nonempty holdout', () => {
    expect(check('holdout', fixture()).status).toBe(1);
  });
  it('accepts unchanged bytes, paths and lock against the base revision', () => {
    const root = fixture(); freeze(root); const base = baseline(root);
    expect(check('holdout', root, base).status).toBe(0);
  });
  it.each(['edit', 'add', 'remove', 'rename'])('detects a holdout file %s without rewriting the lock', operation => {
    const root = fixture(); freeze(root); const base = baseline(root);
    if (operation === 'edit') put(root, 'bench/corpus/holdout/a.yaml', 'id: c-0002\n');
    if (operation === 'add') put(root, 'bench/corpus/holdout/b.yaml', 'id: c-0002\n');
    if (operation === 'remove' || operation === 'rename') rmSync(join(root, 'bench/corpus/holdout/a.yaml'));
    if (operation === 'rename') put(root, 'bench/corpus/holdout/b.yaml', 'id: c-0001\n');
    expect(check('holdout', root, base).status).toBe(1);
  });
  it('rejects a rewritten lock without a new matching decision', () => {
    const root = fixture(); freeze(root); const base = baseline(root);
    const oldDecisions = readFileSync(join(root, 'docs/DECISIONS.md'), 'utf8');
    freeze(root, [['a.yaml', 'id: c-0002\n']]);
    put(root, 'docs/DECISIONS.md', oldDecisions);
    const result = check('holdout', root, base);
    expect(result.status).toBe(1); expect(result.stderr).toContain('DECISIONS');
  });
  it('accepts a new lock only with the new digest in an added decision line', () => {
    const root = fixture(); freeze(root); const base = baseline(root);
    freeze(root, [['a.yaml', 'id: c-0002\n']]);
    expect(check('holdout', root, base).status).toBe(0);
  });
  it('cannot reuse an old decision to approve a lock change', () => {
    const root = fixture(); const hash = freeze(root);
    put(root, 'bench/HOLDOUT.lock', `${'0'.repeat(64)}\n`);
    const base = baseline(root);
    put(root, 'bench/HOLDOUT.lock', `${hash}\n`);
    expect(check('holdout', root, base).status).toBe(1);
  });
  it('requires a decision for the initial freeze too', () => {
    const root = fixture(); const base = baseline(root); freeze(root);
    expect(check('holdout', root, base).status).toBe(0);
    rmSync(join(root, 'docs/DECISIONS.md'));
    expect(check('holdout', root, base).status).toBe(1);
  });
  it('rejects replacing the previous freeze decision with a new digest', () => {
    const root = fixture(); freeze(root); const base = baseline(root);
    const hash = freeze(root, [['a.yaml', 'id: c-0002\n']]);
    put(root, 'docs/DECISIONS.md', `Freeze bench/HOLDOUT.lock sha256 ${hash}\n`);
    const result = check('holdout', root, base);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('preserve');
  });
  it('accepts multiple nested files supplied out of order', () => {
    const root = fixture();
    freeze(root, [['z.yaml', 'id: c-0003\n'], ['nested/b.yaml', 'id: c-0002\n'], ['a.yaml', 'id: c-0001\n']]);
    const base = baseline(root);
    expect(check('holdout', root, base).status).toBe(0);
  });
  it('rejects an invalid base rather than silently skipping comparison', () => {
    const root = fixture(); freeze(root); baseline(root);
    expect(check('holdout', root, 'missing-ref').status).toBe(1);
  });
});
