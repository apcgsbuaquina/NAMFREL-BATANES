import { db, checked } from './db';
import { discover, fingerprint, retrieve } from './collection';
import { classify } from './classify';
import type { Source, Item } from './types';
import { safePostWebhook } from './notify';

export async function monitor(manual=false) {
 const client=db();const start=checked(await client.rpc('begin_monitor',{p_manual:manual})).data;
 if(start.skip) return start;
 const token=start.token;const deadline=Math.min(Date.now()+80000,new Date(start.ends_at).valueOf());let collected=0,failures=0;
 const within=()=>Date.now()<deadline-18000;
 const log=async(sourceId:string,status:string,detail:string)=>{checked(await client.from('source_checks').insert({run_id:token,source_id:sourceId,status,detail:detail.slice(0,500)}));};
 const ingest=async(item:Item,source:Source)=>{checked(await client.rpc('ingest_report',{p_token:token,p_source:source.id,p_item:item,p_hash:fingerprint(item.title+' '+item.text),p_finding:classify(item,source)}));};
 let fatal:string|null=null;
 try {
  const rows=checked(await client.from('sources').select('*').eq('enabled',true).order('last_checked_at',{nullsFirst:true}).limit(12)).data??[];
  const sources:Source[]=rows.map(r=>({...r.config,...r}));
  // Two workers bound outbound concurrency. Each source keeps its own success/failure state.
  let cursor=0;
  const worker=async()=>{while(cursor<sources.length&&within()) {
   const source=sources[cursor++];
   try {
    const result=await discover(source);
    if(source.kind==='listing'||source.kind==='feed') {
     const relevant=(i:Item)=>/batanes|basco|itbayat|ivana|mahatao|sabtang|uyugan/i.test(i.title+' '+i.text);
     // Relevant headlines/feed evidence are saved immediately; full articles follow from the queue.
     for(const item of result.items.filter(relevant).slice(0,8)) {if(within()) await ingest(item,source);}
     const links=result.items.map(i=>({source_id:source.id,url:i.url,title:i.title,snippet:i.text,published_at:i.publishedAt,priority:relevant(i)?1:0}));
     if(links.length) checked(await client.from('collection_queue').upsert(links,{onConflict:'source_id,url',ignoreDuplicates:true}));
    }else for(const item of result.items) await ingest(item,source);
    checked(await client.from('sources').update({last_checked_at:new Date().toISOString(),last_success_at:new Date().toISOString(),last_error:null,...(result.etag?{etag:result.etag}:{}),...(result.last_modified?{last_modified:result.last_modified}:{})}).eq('id',source.id));
    await log(source.id,'success',result.unchanged?'HTTP 304; extracted content unchanged':`${result.items.length} items discovered/extracted`);collected++;
   }catch(e) {
    failures++;const detail=(e as Error).message;
    checked(await client.from('sources').update({last_checked_at:new Date().toISOString(),last_error:detail.slice(0,500)}).eq('id',source.id));await log(source.id,'failed',detail);
   }
  }};
  await Promise.all([worker(),worker()]);
  // Persisted queue survives serverless invocations. Null checks first, then oldest revisits.
  // No publication-time discard: current listing overlap and all persisted URLs survive missed runs.
  const queue=checked(await client.from('collection_queue').select('*').order('priority',{ascending:false}).order('last_checked_at',{nullsFirst:true}).limit(12)).data??[];
  let processed=0;
  for(const q of queue) {
   if(!within()||processed>=4) break;
   if(q.last_checked_at && Date.now()-new Date(q.last_checked_at).valueOf()<5*60000) continue;
   const source=sources.find(s=>s.id===q.source_id);if(!source) continue;
   processed++;
   try {const item=await retrieve(q.url,source);await ingest(item,source);
    checked(await client.from('collection_queue').update({last_checked_at:new Date().toISOString(),last_error:null,attempts:q.attempts+1}).eq('id',q.id));
    await log(source.id,'article success','Underlying content collected');
   }catch(e) {
    failures++;const message=(e as Error).message;
    // Save the limitation and any feed evidence, even if underlying page is inaccessible.
    await ingest({url:q.url,title:q.title,text:q.snippet||'',publishedAt:q.published_at,access:'headline/snippet only',publisher:source.name},source);
    checked(await client.from('collection_queue').update({last_checked_at:new Date().toISOString(),last_error:message.slice(0,500),attempts:q.attempts+1}).eq('id',q.id));
    await log(source.id,'article failure',message);
   }
  }
  if(!within()&&cursor<sources.length) {failures++;fatal='Work budget reached; remaining sources resume next invocation';}
  if(process.env.ALERT_WEBHOOK_URL&&Date.now()<deadline-8000) {
   const pending=checked(await client.from('notifications').select('*').eq('delivery_status','dashboard only').in('payload->>urgency',['CRITICAL','HIGH']).order('created_at').limit(5)).data??[];
   for(const alert of pending) {
    if(!['CRITICAL','HIGH'].includes(alert.payload.urgency)||Date.now()>deadline-6000) continue;
    const claimed=checked(await client.from('notifications').update({delivery_status:'sending'}).eq('id',alert.id).eq('delivery_status','dashboard only').select('id')).data;
    if(!claimed?.length) continue;
    try {await safePostWebhook(alert.id,alert.payload);checked(await client.from('notifications').update({delivery_status:'sent',delivered_at:new Date().toISOString()}).eq('id',alert.id));}
    catch {failures++;checked(await client.from('notifications').update({delivery_status:'uncertain',detail:'Delivery failed or timed out; verify recipient history before retrying to avoid duplicates.'}).eq('id',alert.id));}
   }
  }
 }catch {failures++;fatal='Run interrupted by database or processing error; inspect persisted source checks. No secrets logged.';}
 finally {checked(await client.rpc('finish_monitor',{p_token:token,p_collected:collected,p_failures:failures,p_note:fatal}));}
 return {run_id:token,collected,failures,note:fatal};
}
