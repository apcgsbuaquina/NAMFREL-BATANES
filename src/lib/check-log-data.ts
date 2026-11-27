import {z} from 'zod';
import type {SupabaseClient} from '@supabase/supabase-js';
import {checked} from './db';
import {checkEntry,outcomeStatuses,reportCheckStatuses,sourceCheckStatuses} from './check-log';
export const checkLogQuery=z.object({page:z.coerce.number().int().min(0).max(20000).default(0),scope:z.enum(['all','source','report','pending']).default('all'),result:z.enum(['all','flagged','no_finding','limited','failed','collected','unknown']).default('all'),source:z.string().regex(/^[a-z0-9-]{1,60}$/).optional(),q:z.string().trim().max(120).default(''),before:z.string().datetime({offset:true}).optional()});
export async function loadCheckLog(client:SupabaseClient,input:z.infer<typeof checkLogQuery>) {
 const pageSize=50,asOf=input.before??new Date().toISOString();
 if(input.scope==='pending'){
  let query=client.from('collection_queue').select('*',{count:'exact'}).is('last_checked_at',null).order('priority',{ascending:false}).order('id',{ascending:false});
  if(input.source)query=query.eq('source_id',input.source);if(input.q)query=query.ilike('title','%'+input.q.replace(/[\\%_]/g,'\\$&')+'%');
  const result=checked(await query.range(input.page*pageSize,input.page*pageSize+pageSize-1),'check-log:pending');
  const ids=[...new Set((result.data??[]).map(row=>row.source_id).filter(Boolean))];
  const sources=ids.length?checked(await client.from('sources').select('id,config').in('id',ids),'check-log:pending sources').data??[]:[];
  return {entries:(result.data??[]).map(row=>({id:'queued-'+row.id,run_id:null,checked_at:null,source_id:row.source_id,scope:'report',outcome:'pending',label:'Awaiting full report',publisher:sources.find(s=>s.id===row.source_id)?.config.name??row.source_id,title:row.title,url:row.url,access:row.snippet?'headline/snippet only':'not retrieved',reason:'This link was discovered, but its full article has not been checked. A separate headline assessment may already appear in the check log.',published_at:row.published_at,change:null,retrieval_error:null,discovered:null,defang:false,legacy:false})),count:result.count??0,page:input.page,pageSize,asOf};
 }
 let statuses:string[]|undefined=input.scope==='report'?reportCheckStatuses:input.scope==='source'?sourceCheckStatuses:undefined;
 if(input.result!=='all')statuses=statuses?statuses.filter(s=>outcomeStatuses[input.result].includes(s)):outcomeStatuses[input.result];
 if(statuses?.length===0)return {entries:[],count:0,page:input.page,pageSize,asOf};
 let query=client.from('source_checks').select('*',{count:'exact'}).lte('checked_at',asOf).order('checked_at',{ascending:false}).order('id',{ascending:false});
 if(statuses)query=query.in('status',statuses);
 if(input.source)query=query.eq('source_id',input.source);
 if(input.q)query=query.ilike('detail','%'+input.q.replace(/[\\%_]/g,'\\$&')+'%');
 const result=checked(await query.range(input.page*pageSize,input.page*pageSize+pageSize-1),'check-log:source_checks');
 const ids=[...new Set((result.data??[]).map(row=>row.source_id).filter(Boolean))];
 const sources:Record<string,{name:string;url:string}>={};
 if(ids.length){const rows=checked(await client.from('sources').select('id,config').in('id',ids),'check-log:sources').data??[];for(const row of rows)sources[row.id]={name:row.config.name,url:row.config.url};}
 return {entries:(result.data??[]).map(row=>checkEntry(row,sources)),count:result.count??0,page:input.page,pageSize,asOf};
}
