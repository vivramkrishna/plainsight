import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync, lstatSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { stringify } from 'yaml';
// @ts-expect-error Node's native TypeScript runner requires explicit extensions.
import { parseCase, validateCorpus } from './schema.ts';
import type { CorpusCase } from './schema';
const hash=(text:string|Buffer)=>createHash('sha256').update(text).digest('hex');
export const SPLIT_SEED='plainsight-a4-split-v1';
export function splitCases(cases: CorpusCase[]): {dev:CorpusCase[];holdout:CorpusCase[]} {
 validateCorpus(cases);
 const groups=new Map<string,CorpusCase[]>();
 for(const c of cases) { const key=`${c.expected.level}|${c.language}`; groups.set(key,[...(groups.get(key)??[]),c]); }
 const strata=[...groups].sort(([a],[b])=>a<b?-1:1).map(([key,items])=>({key,items:items.sort((a,b)=>hash(SPLIT_SEED+a.id).localeCompare(hash(SPLIT_SEED+b.id))),n:Math.floor(items.length*.3),fraction:items.length*.3%1}));
 let remainder=Math.round(cases.length*.3)-strata.reduce((sum,s)=>sum+s.n,0);
 for(const s of [...strata].sort((a,b)=>b.fraction-a.fraction || (a.key<b.key?-1:1))) if(remainder-->0) s.n++;
 const dev:CorpusCase[]=[],holdout:CorpusCase[]=[];
 for(const s of strata) s.items.forEach((c,i)=>(i<s.n?holdout:dev).push({...c,split:i<s.n?'holdout':'dev'}));
 for(const list of [dev,holdout]) list.sort((a,b)=>a.id<b.id?-1:1);
 return {dev,holdout};
}
export function assertUnfrozen(root:string): void {
 if(existsSync(join(root,'HOLDOUT.lock')) || existsSync(join(root,'corpus/holdout'))) throw new Error('Corpus is frozen or contains a holdout; refusing mutation');
}
export function freezeCorpus(root:string):string {
 assertUnfrozen(root);
 const devPath=join(root,'corpus/dev');
 const cases=readdirSync(devPath).sort().map(name=>{
  if(!name.endsWith('.yaml') || lstatSync(join(devPath,name)).isSymbolicLink()) throw new Error('Unexpected corpus file');
  return parseCase(readFileSync(join(devPath,name),'utf8'));
 });
 if(!cases.length) throw new Error('Cannot freeze empty corpus');
 const split=splitCases(cases); if(!split.holdout.length) throw new Error('Cannot freeze empty holdout');
 const staging=join(root,'corpus/.freeze'); mkdirSync(staging);
 for(const kind of ['dev','holdout'] as const) {mkdirSync(join(staging,kind)); for(const c of split[kind]) writeFileSync(join(staging,kind,`${c.id}.yaml`),stringify(c),{flag:'wx'});}
 const records=split.holdout.map(c=>[`${c.id}.yaml`,hash(readFileSync(join(staging,'holdout',`${c.id}.yaml`)))]);
 const digest=hash(JSON.stringify(records));
 // The holdout is installed first: interruption fails closed on the next attempt.
 renameSync(join(staging,'holdout'),join(root,'corpus/holdout'));
 rmSync(devPath,{recursive:true}); renameSync(join(staging,'dev'),devPath); rmSync(staging,{recursive:true});
 writeFileSync(join(root,'HOLDOUT.lock'),digest+'\n',{flag:'wx'}); return digest;
}
if(process.argv[1] && import.meta.url===pathToFileURL(resolve(process.argv[1])).href) console.log(freezeCorpus(resolve(process.argv[2]??'bench')));
