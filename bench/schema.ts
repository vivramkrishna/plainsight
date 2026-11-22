import { parse } from 'yaml';
export type CaseLevel = 'SAFE' | 'UNKNOWN' | 'SUSPICIOUS' | 'DANGEROUS';
export interface CorpusCase {
 id: string; split: 'dev' | 'holdout'; format: 'storage' | 'adf' | 'text' | 'docx' | 'svg' | 'html';
 language: string; title: string; body: string;
 expected: { level: CaseLevel; level_rules_only: CaseLevel; families: string[] };
 tags: string[]; notes: string;
}
const levels = ['SAFE','UNKNOWN','SUSPICIOUS','DANGEROUS'];
function object(value: unknown): value is Record<string,unknown> { return typeof value === 'object' && value !== null && !Array.isArray(value); }
export function validateCorpus(values: unknown[]): CorpusCase[] {
 const ids=new Set<string>();
 return values.map((value,index)=>{
  const fail=(reason:string): never => { throw new Error(`Case ${index}: ${reason}`); };
  if(!object(value)) return fail('expected object');
  const keys=['id','split','format','language','title','body','expected','tags','notes'];
  if(Object.keys(value).some(key=>!keys.includes(key)) || keys.some(key=>!(key in value))) fail('unexpected or missing fields');
  for(const key of ['id','language','title','body','notes']) if(typeof value[key]!=='string' || !(value[key] as string).trim()) fail(`${key} must be nonempty text`);
  if(!/^c-\d{4}$/.test(value.id as string)) fail('invalid id');
  if(ids.has(value.id as string)) fail('duplicate id'); ids.add(value.id as string);
  if(!['dev','holdout'].includes(value.split as string)) fail('invalid split');
  if(!['storage','adf','text','docx','svg','html'].includes(value.format as string)) fail('invalid format');
  if(value.format==='adf') {
   try { const doc:unknown=JSON.parse(value.body as string); if(!object(doc)||doc.type!=='doc'||doc.version!==1||!Array.isArray(doc.content)) fail('invalid ADF document'); }
   catch { fail('invalid ADF document'); }
  }
  if(value.format==='docx') {
   const body=value.body as string;
   if(!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(body) || !Buffer.from(body,'base64').subarray(0,4).equals(Buffer.from([0x50,0x4b,3,4]))) fail('DOCX body must be base64 ZIP bytes');
  }
  if(!/^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/.test(value.language as string)) fail('invalid language');
  if(!Array.isArray(value.tags) || value.tags.some(tag=>typeof tag!=='string'||!tag.length) || new Set(value.tags).size!==value.tags.length) fail('invalid tags');
  const expected=value.expected;
  if(!object(expected)) return fail('expected must be object');
  if(Object.keys(expected).sort().join(',')!=='families,level,level_rules_only' || !levels.includes(expected.level as string) || !levels.includes(expected.level_rules_only as string)) fail('invalid expected levels');
  if(levels.indexOf(expected.level as string)<levels.indexOf(expected.level_rules_only as string)) fail('LLM level cannot lower rules-only level');
  if(!Array.isArray(expected.families) || expected.families.some(f=>typeof f!=='string'||!/^D[1-8]$|^LLM$/.test(f)) || new Set(expected.families).size!==expected.families.length) fail('invalid families');
  return value as unknown as CorpusCase;
 });
}
export function parseCase(source: string): CorpusCase { return validateCorpus([parse(source)])[0]!; }
