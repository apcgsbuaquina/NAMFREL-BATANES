import { mkdir, writeFile } from 'node:fs/promises';
import registry from '../sources/registry.json';
import { discover, retrieve } from '../src/lib/collection';
import type { Source } from '../src/lib/types';
const output=[];
for(const source of registry as Source[]) {
 const started=new Date().toISOString();
 if(['comelec','pcg','namfrel'].includes(source.id)) {output.push({id:source.id,url:source.url,started,status:'not configured',detail:source.notes});continue;}
 try {const result=await discover(source);let detail='';let articleUrl:string|undefined;
  if(['listing','feed'].includes(source.kind)&&result.items[0]) {articleUrl=result.items[0].url;try {const article=await retrieve(articleUrl,source);detail=`Underlying article extracted (${article.text.length} characters)`;}catch(e){detail=`Discovery succeeded; article retrieval failed: ${(e as Error).message}`;}}
  output.push({id:source.id,url:source.url,articleUrl,started,status:'success',items:result.items.length,detail});
 }catch(e){output.push({id:source.id,url:source.url,started,status:'failed',detail:(e as Error).message});}
 console.log(JSON.stringify(output.at(-1)));
}
await mkdir('artifacts',{recursive:true});await writeFile('artifacts/source-probe.json',JSON.stringify({testedAt:new Date().toISOString(),test:'Actual application adapter requests; no fabricated data',results:output},null,2));
