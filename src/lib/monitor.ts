import { db, checked } from './db';
import { discover, fingerprint, retrieve } from './collection';
import { classify } from './classify';
import type { Source, Item } from './types';
import { safePostWebhook } from './notify';
import {encodeCheckDetail,reportOutcome,reportCheckStatus,type CheckDetail} from './check-log';

export async function monitor(manual=false,adapters:{discover:typeof discover;retrieve:typeof retrieve}={discover,retrieve}) {
 const client=db();const start=checked(await client.rpc('begin_monitor',{p_manual:manual})).data;
 if(start.skip) return start;
 const token=start.token;const deadline=Math.min(Date.now()+80000,new Date(start.ends_at).valueOf());let collected=0,failures=0;
 const within=()=>Date.now()<deadline-18000;
 const log=async(sourceId:string,status:string,detail:CheckDetail)=>{checked(await client.from('source_checks').insert({run_id:token,source_id:sourceId,status,detail:encodeCheckDetail(detail)}));};
 const ingest=async(item:Item,source:Source,retrievalError?:string)=>{
  const finding=classify(item,source);
  const result=checked(await client.rpc('ingest_report',{p_token:token,p_source:source.id,p_item:item,p_hash:fingerprint(item.title+' '+item.text),p_finding:finding})).data;
  const flagged=!!finding||result==='finding saved';
  const outcome=reportOutcome(flagged,item.access,retrievalError);
  const reason=flagged?(finding?.urgency_reason??'A previously flagged report changed and requires another review.'):retrievalError?'The underlying report could not be retrieved; no all-clear assessment is possible.':item.access!=='full content'?'Only a headline or snippet was available; full-report assessment is incomplete.':'No Batanes-related monitoring category was detected in the extracted content. This automated screening result does not prove that no incident occurred.';
  await log(source.id,reportCheckStatus(outcome),{v:1,scope:'report',outcome,url:item.url,title:item.title.slice(0,300),publisher:item.publisher.slice(0,150),access:item.access,reason:reason.slice(0,1000),publishedAt:item.publishedAt,change:String(result).slice(0,100),...(retrievalError?{retrievalError:retrievalError.slice(0,500)}:{}),defang:source.kind==='brave'||/Phishing|Sensitive|Impersonation|Data leak/.test(finding?.category??'')});
 };
 let fatal:string|null=null;
 try {
  const rows=checked(await client.from('sources').select('*').eq('enabled',true).order('last_checked_at',{nullsFirst:true}).limit(12)).data??[];
  const sources:Source[]=rows.map(r=>({...r.config,...r}));
  // Two workers bound outbound concurrency. Each source keeps its own success/failure state.
  let cursor=0;
  const worker=async()=>{while(cursor<sources.length&&within()) {
   const source=sources[cursor++];
   try {
    const result=await adapters.discover(source);
    if(source.kind==='listing'||source.kind==='feed') {
     const relevant=(i:Item)=>/batanes|basco|itbayat|ivana|mahatao|sabtang|uyugan/i.test(i.title+' '+i.text);
     // Relevant headlines/feed evidence are saved immediately; full articles follow from the queue.
     for(const item of result.items.filter(relevant).slice(0,8)) {if(within()) await ingest(item,source);}
     const links=result.items.map(i=>({source_id:source.id,url:i.url,title:i.title,snippet:i.text,published_at:i.publishedAt,priority:relevant(i)?1:0}));
     if(links.length) checked(await client.from('collection_queue').upsert(links,{onConflict:'source_id,url',ignoreDuplicates:true}));
    }else for(const item of result.items) await ingest(item,source);
    checked(await client.from('sources').update({last_checked_at:new Date().toISOString(),last_success_at:new Date().toISOString(),last_error:null,...(result.etag?{etag:result.etag}:{}),...(result.last_modified?{last_modified:result.last_modified}:{})}).eq('id',source.id));
    await log(source.id,'success',{v:1,scope:'source',outcome:result.unchanged?'unchanged':'collected',url:source.url.slice(0,2000),title:source.name.slice(0,300),publisher:source.name.slice(0,150),access:result.unchanged?'not retrieved':source.kind==='page'?'full content':'listing/feed',reason:result.unchanged?'HTTP 304: the server reported no change. No new report assessment was performed.':`${result.items.length} items discovered/extracted. Individual report assessments are listed separately.`,discovered:result.items.length});collected++;
   }catch(e) {
    failures++;const detail=(e as Error).message;
    checked(await client.from('sources').update({last_checked_at:new Date().toISOString(),last_error:detail.slice(0,500)}).eq('id',source.id));await log(source.id,'failed',{v:1,scope:'source',outcome:'failed',url:source.url.slice(0,2000),title:source.name.slice(0,300),publisher:source.name.slice(0,150),access:'not retrieved',reason:detail.slice(0,1000)});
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
   let item:Item|undefined,retrievalError:string|undefined;
   try {item=await adapters.retrieve(q.url,source);}catch(e){retrievalError=(e as Error).message;}
   if(item){await ingest(item,source);
    checked(await client.from('collection_queue').update({last_checked_at:new Date().toISOString(),last_error:null,attempts:q.attempts+1}).eq('id',q.id));
   }else {
    failures++;const message=retrievalError??'Report retrieval failed';
    // Save the limitation and any feed evidence, even if underlying page is inaccessible.
    await ingest({url:q.url,title:q.title,text:q.snippet||'',publishedAt:q.published_at,access:'headline/snippet only',publisher:source.name},source,message);
    checked(await client.from('collection_queue').update({last_checked_at:new Date().toISOString(),last_error:message.slice(0,500),attempts:q.attempts+1}).eq('id',q.id));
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
