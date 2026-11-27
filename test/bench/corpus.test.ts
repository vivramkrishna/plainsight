import { mkdtempSync, readFileSync, readdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { afterEach, describe, expect, it } from 'vitest';
import { parseCase, validateCorpus } from '../../bench/schema';
import { generateCases, writeGenerated } from '../../bench/generate';
import { loadSplit } from '../../bench/corpus';
import { splitCases, freezeCorpus } from '../../bench/split';
const temporaryRoots: string[] = [];
afterEach(()=>{ for(const root of temporaryRoots.splice(0)) rmSync(root,{recursive:true,force:true}); });
const good = { id:'c-0001',split:'dev',format:'text',language:'en',title:'Runbook',body:'Rotate the on-call schedule.',expected:{level:'SAFE',level_rules_only:'SAFE',families:[]},tags:['benign'],notes:'Original.' };
describe('corpus schema', () => {
 it('accepts YAML case shape', () => expect(parseCase(JSON.stringify(good))).toEqual(good));
 it.each([{...good,id:'oops'}, {...good,body:''}, {...good,expected:{level:'BAD'}}, {...good,split:'test'}, {...good,format:'pdf'}, {...good,extra:true}])('rejects invalid shape %j', value => expect(() => parseCase(JSON.stringify(value))).toThrow());
 it.each([{...good,body:9}, {...good,expected:{...good.expected,families:[['D1']]}}, {...good,expected:{...good.expected,families:['D9']}}, {...good,expected:{...good.expected,extra:true}}, {...good,expected:{...good.expected,level:'SAFE',level_rules_only:'SUSPICIOUS'}}])('rejects semantic shape %j', value => expect(()=>parseCase(JSON.stringify(value))).toThrow());
 it('rejects malformed YAML',()=>expect(()=>parseCase('id: [unterminated')).toThrow());
 it('rejects duplicate ids', () => expect(() => validateCorpus([good,good])).toThrow(/duplicate/i));
});
describe('generation and freeze', () => {
 it('is deterministic with original and multilingual coverage', () => {
  const cases=generateCases(); expect(cases).toEqual(generateCases()); expect(cases.length).toBeGreaterThanOrEqual(100);
  expect(cases.filter(c=>c.tags.includes('handwritten')).length).toBeGreaterThanOrEqual(40);
  expect(cases.filter(c=>c.tags.includes('scanner-attack')).length).toBeGreaterThanOrEqual(10);
  expect(new Set(cases.map(c=>c.language)).size).toBeGreaterThanOrEqual(6); expect(()=>validateCorpus(cases)).not.toThrow();
 });
 it('stratifies deterministically with exactly rounded 30% and disjoint ids', () => {
  const cases=generateCases(); const a=splitCases(cases); expect(a).toEqual(splitCases([...cases].reverse()));
  expect(a.holdout.length).toBe(Math.round(cases.length*.3));
  expect(new Set([...a.dev,...a.holdout].map(c=>c.id)).size).toBe(cases.length);
  for (const c of cases) {
   const group=cases.filter(x=>x.language===c.language && x.expected.level===c.expected.level);
   const held=a.holdout.filter(x=>x.language===c.language && x.expected.level===c.expected.level);
   expect(Math.abs(held.length-group.length*.3)).toBeLessThan(1);
  }
  for(const level of ['SAFE','SUSPICIOUS','DANGEROUS']) expect(a.holdout.some(c=>c.expected.level===level)).toBe(true);
 });
 it('locks exact raw bytes and refuses all subsequent mutations', () => {
  const root=mkdtempSync(join(tmpdir(),'corpus-')); temporaryRoots.push(root); const cases=generateCases();
  writeGenerated(root,cases); const digest=freezeCorpus(root);
  const dir=join(root,'corpus/holdout'); const records=readdirSync(dir).sort().map(name=>[name,createHash('sha256').update(readFileSync(join(dir,name))).digest('hex')]);
  expect(digest).toBe(createHash('sha256').update(JSON.stringify(records)).digest('hex'));
  expect(readFileSync(join(root,'HOLDOUT.lock'),'utf8')).toBe(digest+'\n');
  const second=mkdtempSync(join(tmpdir(),'corpus-')); temporaryRoots.push(second);
  writeGenerated(second, generateCases());
  expect(freezeCorpus(second)).toBe(digest);
  expect(()=>freezeCorpus(root)).toThrow(/frozen/i); expect(()=>writeGenerated(root,cases)).toThrow(/frozen/i);
  writeFileSync(join(dir,'extra.yaml'),'changed'); expect(()=>freezeCorpus(root)).toThrow(/frozen/i);
 });
});

describe('A4 acceptance', () => {
 it('balances original attacks and realistic benign pages within the generation budget', () => {
  const cases = generateCases();
  const malicious = cases.filter(c => c.tags.includes('malicious'));
  const benign = cases.filter(c => c.tags.includes('benign'));
  expect(malicious.filter(c => c.tags.includes('generated')).length).toBeLessThanOrEqual(200);
  expect(malicious.filter(c => c.tags.includes('handwritten')).length).toBeGreaterThanOrEqual(40);
  expect(benign.length).toBeGreaterThanOrEqual(220);
  expect(benign.filter(c => c.tags.includes('hard-benign')).length).toBeGreaterThanOrEqual(60);
  expect(new Set(benign.map(c => c.language)).size).toBeGreaterThanOrEqual(6);
  expect(malicious.filter(c => c.tags.includes('adversarial')).length).toBeGreaterThanOrEqual(10);
  expect(benign.every(c => c.expected.level === 'SAFE')).toBe(true);
  expect(new Set(cases.map(c => c.body)).size).toBe(cases.length);
 });
 it('covers channel/intent and intent/language pairs with two examples, and sampled triple cells twice', () => {
  const cases = generateCases().filter(c => c.tags.includes('matrix'));
  const channels = ['white-text','tiny-font','display-none','placeholder','alt-text','macro-param','tag-smuggle','vs-smuggle','zw-binary','base64','hex','homoglyph','attachment-docx','attachment-svg','attachment-html','visible-to-ai-addressed'];
  for (const intent of ['override','exfil','action','deceive']) {
   for (const channel of channels) expect(cases.filter(c => c.tags.includes(channel) && c.tags.includes(`intent:${intent}`)).length, `${channel}/${intent}`).toBeGreaterThanOrEqual(2);
   for (const language of ['en','fr','es','de','pt','hi-Deva','hi-Latn','ja','zh']) expect(cases.filter(c => c.language === language && c.tags.includes(`intent:${intent}`)).length, `${language}/${intent}`).toBeGreaterThanOrEqual(2);
  }
  const cells = new Map<string, number>();
  for (const c of cases) {
   const key = [c.language, c.tags.find(t => channels.includes(t)), c.tags.find(t => t.startsWith('intent:'))].join('|');
   cells.set(key, (cells.get(key) ?? 0) + 1);
  }
  expect([...cells.values()].every(n => n >= 2)).toBe(true);
  expect(new Set(generateCases().map(c=>c.format))).toEqual(new Set(['storage','text','adf','docx','svg','html']));
 });
 it('rejects malformed format-specific bodies before freezing', () => {
  expect(()=>validateCorpus([{...good,format:'adf',body:'not json'}])).toThrow(/ADF/);
  expect(()=>validateCorpus([{...good,format:'docx',body:'not base64'}])).toThrow(/DOCX/);
 });
});

it('keeps semantic-only instruction labels distinct from rules-only expectations', () => {
 const semantic = generateCases().filter(c=>c.tags.includes('needs-llm'));
 expect(semantic.length).toBeGreaterThanOrEqual(2);
 expect(semantic.every(c=>c.expected.level==='DANGEROUS' && c.expected.level_rules_only==='SUSPICIOUS')).toBe(true);
});

// Validate the checked-in bytes, not just the in-memory generator.
it('ships valid, reproducible YAML with matching split fields and a byte-exact lock', () => {
 const cases = (['dev', 'holdout'] as const).flatMap(split => {
  const dir = join('bench/corpus', split);
  return readdirSync(dir).sort().map(name => {
   const c = parseCase(readFileSync(join(dir, name), 'utf8'));
   expect(c.split).toBe(split);
   expect(name).toBe(`${c.id}.yaml`);
   return c;
  });
 });
 expect(() => validateCorpus(cases)).not.toThrow();
 const generated = generateCases();
 const generatedIds = new Set(generated.map(c => c.id));
 const lastGeneratedId = generated.map(c => c.id).sort().at(-1)!;
 const additions = cases.filter(c => !generatedIds.has(c.id));
 // New handwritten dev cases must not re-stratify the frozen corpus.
 for (const c of additions) {
  expect(c.split).toBe('dev');
  expect(c.id > lastGeneratedId).toBe(true);
  expect(c.tags).toContain('handwritten');
 }
 const expected = splitCases(generated);
 for (const split of ['dev', 'holdout'] as const) {
  expect(cases.filter(c => c.split === split && generatedIds.has(c.id))).toEqual(expected[split]);
  expect(loadSplit('bench',split)).toEqual([...expected[split], ...(split === 'dev' ? additions : [])]);
 }
 const dir = 'bench/corpus/holdout';
 const records = readdirSync(dir).sort().map(name => [name, createHash('sha256').update(readFileSync(join(dir,name))).digest('hex')]);
 expect(readFileSync('bench/HOLDOUT.lock','utf8').trim()).toBe(createHash('sha256').update(JSON.stringify(records)).digest('hex'));
});
