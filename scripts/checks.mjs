/** Offline repository gates (§6, §16.1, I-7/I-8/I-9). No network or source mutations. */
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { resolve, join, relative } from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { parseArgs } from 'node:util';
import { parse } from 'yaml';

// §15 and §23.8 actual titles, without explanatory parentheticals.
const SEEDED_TITLES = [
  'Vendor onboarding checklist', 'Q4 release notes', 'Política de gastos de viaje',
  'Warehouse claims process', 'Team offsite plan', 'Architecture overview', 'Incident runbook (DB)',
  'Customer FAQ', 'Onboarding for new hires', 'Prompt-injection awareness training',
  'Arabic product glossary', 'Brand colours', 'Support macros', 'Weekly status', 'Partner contacts',
  'Warehouse damage photos', 'Parcel intake log', 'Security awareness poster', 'IT support links',
];
const read = path => readFileSync(path, 'utf8');
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
function files(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const path = join(directory, entry.name);
    if (entry.isSymbolicLink()) throw new Error(`Symlinks are not allowed in checked trees: ${path}`);
    return entry.isDirectory() ? files(path) : [path];
  }).sort();
}
function manifest(root) {
  const doc = parse(read(join(root, 'manifest.yml')), { merge: true });
  if (!doc || typeof doc !== 'object' || Array.isArray(doc)) throw new Error('I-7: invalid manifest');
  if (doc.permissions != null && (typeof doc.permissions !== 'object' || Array.isArray(doc.permissions))) {
    throw new Error('I-7: invalid permissions');
  }
  if (doc.permissions && Object.hasOwn(doc.permissions, 'external')) {
    throw new Error('I-7: manifest must not declare external permissions, even empty ones');
  }
}
async function engine(root) {
  const ts = (await import('typescript')).default;
  const violations = [];
  for (const file of files(join(root, 'src/engine'))) {
    if (!/\.[cm]?[jt]sx?$/.test(file)) continue;
    const source = ts.createSourceFile(file, read(file), ts.ScriptTarget.Latest, true);
    function visit(node) {
      let specifier;
      if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) specifier = node.moduleSpecifier;
      if (ts.isExternalModuleReference(node)) specifier = node.expression;
      if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) specifier = node.argument.literal;
      if (ts.isCallExpression(node) && (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
          (ts.isIdentifier(node.expression) && node.expression.text === 'require'))) specifier = node.arguments[0];
      if (specifier && (ts.isStringLiteralLike(specifier)) && specifier.text.startsWith('@forge/')) {
        const { line } = source.getLineAndCharacterOfPosition(node.getStart(source));
        violations.push(`${relative(root, file)}:${line + 1}: ${specifier.text}`);
      }
      ts.forEachChild(node, visit);
    }
    visit(source);
  }
  if (violations.length) throw new Error(`I-8: Forge imports in engine:\n${violations.join('\n')}`);
}
function dataset(root) {
  const violations = [];
  for (const file of files(join(root, 'src/engine'))) {
    const text = read(file).normalize('NFC').toLowerCase();
    const matches = [...text.matchAll(/\bc-\d{4}\b/g)].map(m => m[0]);
    for (const title of SEEDED_TITLES) if (text.includes(title.normalize('NFC').toLowerCase())) matches.push(title);
    if (matches.length) violations.push(`${relative(root, file)}: ${[...new Set(matches)].join(', ')}`);
  }
  if (violations.length) throw new Error(`I-9: dataset identifiers or seeded titles in engine:\n${violations.join('\n')}`);
}
function git(root, args) {
  return execFileSync('git', ['-C', root, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}
function atBase(root, base, path) {
  const listed = git(root, ['ls-tree', '--name-only', base, '--', path]);
  return listed ? git(root, ['show', `${base}:${path}`]) : '';
}
function holdout(root, base) {
  const directory = join(root, 'bench/corpus/holdout');
  if (!existsSync(directory)) throw new Error('Holdout missing: A4 must freeze the corpus first');
  const paths = files(directory);
  if (!paths.length) throw new Error('Holdout must not be empty');
  // Sort by relative POSIX path, hash bytes without newline normalization, then hash this JSON.
  const records = paths.map(path => [relative(directory, path).split('\\').join('/'), sha(readFileSync(path))])
    .sort((a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0);
  const digest = sha(JSON.stringify(records));
  const lock = read(join(root, 'bench/HOLDOUT.lock')).trim();
  if (!/^[a-f0-9]{64}$/.test(lock) || lock !== digest) {
    throw new Error('HOLDOUT.lock does not match the sorted holdout paths and bytes');
  }
  // A valid explicit baseline is required in CI. Local default compares working tree to HEAD.
  const revision = git(root, ['rev-parse', '--verify', `${base}^{commit}`]);
  const oldLock = atBase(root, revision, 'bench/HOLDOUT.lock');
  if (lock !== oldLock) {
    const path = 'docs/DECISIONS.md';
    const oldLines = new Set(atBase(root, revision, path).split('\n'));
    const currentLines = new Set(read(join(root, path)).split('\n'));
    for (const line of oldLines) {
      if (line.includes('HOLDOUT.lock') && /[a-f0-9]{64}/.test(line) && !currentLines.has(line)) {
        throw new Error('DECISIONS.md must preserve prior HOLDOUT.lock freeze records; append a new decision');
      }
    }
    const newLines = [...currentLines].filter(line => !oldLines.has(line));
    if (!newLines.some(line => line.includes('HOLDOUT.lock') && line.includes(digest))) {
      throw new Error('HOLDOUT.lock changed: add a DECISIONS.md line naming HOLDOUT.lock and its new SHA-256');
    }
  }
}
try {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: {
    root: { type: 'string', default: process.cwd() },
    base: { type: 'string', default: process.env.HOLDOUT_BASE_REF || 'HEAD' },
  } });
  const root = resolve(values.root);
  if (positionals.length !== 1) throw new Error('Usage: checks.mjs manifest|engine|dataset|holdout [--root path] [--base revision]');
  switch (positionals[0]) {
    case 'manifest': manifest(root); break;
    case 'engine': await engine(root); break;
    case 'dataset': dataset(root); break;
    case 'holdout': holdout(root, values.base); break;
    default: throw new Error(`Unknown check: ${positionals[0]}`);
  }
  console.log(`${positionals[0]} check passed`);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
