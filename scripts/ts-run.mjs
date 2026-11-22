// Runs a TypeScript entry (bench/*.ts) through Vite's module runner, so the bench uses the same extensionless
// imports as the app without a build step or extra dependency. Usage: node scripts/ts-run.mjs bench/run.ts [args]
import { resolve } from 'node:path';
import { runnerImport } from 'vite';

const [entry, ...args] = process.argv.slice(2);
if (!entry) throw new Error('usage: node scripts/ts-run.mjs <file.ts> [args]');
const { module } = await runnerImport(resolve(entry));
if (typeof module.main !== 'function') throw new Error(`${entry} exports no main()`);
process.exitCode = (await module.main(args)) ?? 0;
