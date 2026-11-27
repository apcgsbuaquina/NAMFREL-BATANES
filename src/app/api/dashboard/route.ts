import {dashboardUser,failure} from '@/lib/auth';
import {db,checked} from '@/lib/db';
export const dynamic='force-dynamic';
export async function GET(request:Request) {try {await dashboardUser(request);const client=db();
 const specs=[['config','monitor_config',1],['incidents','incidents',2000],['items','source_items',4000],['sources','sources',100],['runs','runs',30],['checks','source_checks',100],['notifications','notifications',200],['operational','operational_status',4],['summaries','final_summaries',10],['queue','collection_queue',200]] as const;
 const result=await Promise.all(specs.map(async([key,table,limit])=>{
 const order=table==='incidents'?'updated_at':table==='runs'?'started_at':table==='source_checks'?'checked_at':table==='notifications'||table==='final_summaries'?'created_at':table==='source_items'?'last_seen_at':'id';
 const r=checked(await client.from(table).select('*').order(order,{ascending:false}).limit(limit));return [key,r.data];}));
 return Response.json({...Object.fromEntries(result),configuration:{search:!!process.env.BRAVE_SEARCH_API_KEY,externalAlerts:!!process.env.ALERT_WEBHOOK_URL,ai:false},serverTime:new Date().toISOString(),limits:'Dashboard shows up to 2,000 incidents / 4,000 reports; complete export uses server pagination.'});
 }catch(e){return failure(e);}}
