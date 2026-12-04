import {db,checked} from './db';
export type ArchivedArticle={id:string;title:string;url:string;publisher:string;publishedAt:string|null;checkedAt:string|null;access:string;excerpt:string;linked:boolean};
export function articleExcerpt(evidence:string){
 const text=evidence.replace(/\s+/g,' ').trim();
 // Prefer the retained article's dateline to repeated title/byline/photo headers.
 const lead=text.match(/\b[A-Z][A-Z .,'()]{2,55}(?:, Philippines)?\s[–—]\s/);
 return text.slice(lead?.index??0,(lead?.index??0)+320);
}
export function summarizeNews(articles:ArchivedArticle[]){return {total:articles.length,fullText:articles.filter(a=>a.access==='full content').length,limited:articles.filter(a=>a.access!=='full content').length,linked:articles.filter(a=>a.linked).length,sources:Object.entries(articles.reduce<Record<string,number>>((out,a)=>{out[a.publisher]=(out[a.publisher]??0)+1;return out;},{})).map(([name,count])=>({name,count}))};}
export async function loadNewsArchive(){
 try{
  const c=db();const sources=checked(await c.from('sources').select('id,config')).data??[];
  const ids=sources.filter(s=>['feed','listing'].includes(s.config.kind)).map(s=>s.id);
  const articles:ArchivedArticle[]=[];
  if(ids.length){for(let offset=0;offset<20000;offset+=1000){
   const rows=checked(await c.from('source_items').select('id,title,canonical_url,publisher,published_at,last_verified_at,access,incident_id').in('source_id',ids).order('id').range(offset,offset+999)).data??[];
   articles.push(...rows.map(r=>({id:r.id,title:r.title,url:r.canonical_url,publisher:r.publisher,publishedAt:r.published_at,checkedAt:r.last_verified_at,access:r.access,linked:!!r.incident_id,excerpt:''})));
   if(rows.length<1000)break;if(offset===19000)throw new Error('News archive safety cap');
  }}
  // Excerpts are retained evidence text, not a new scrape or AI analysis.
  if(articles.length){
   const versions=checked(await c.from('item_versions').select('item_id,evidence,observed_at').in('item_id',articles.slice(0,1000).map(a=>a.id)).order('observed_at',{ascending:false}).limit(1000)).data??[];
   const seen=new Map<string,string>();for(const v of versions)if(!seen.has(v.item_id))seen.set(v.item_id,v.evidence);
   for(const a of articles)a.excerpt=articleExcerpt(seen.get(a.id)??'');
  }
  articles.sort((a,b)=>Number(b.linked)-Number(a.linked)||(b.publishedAt??'').localeCompare(a.publishedAt??'')||a.id.localeCompare(b.id));
  return {available:true as const,articles,...summarizeNews(articles)};
 }catch{return {available:false as const,articles:[] as ArchivedArticle[],total:null,fullText:null,limited:null,linked:null,sources:[] as {name:string;count:number}[]};}
}
