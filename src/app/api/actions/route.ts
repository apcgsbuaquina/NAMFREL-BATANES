import {z} from 'zod';
import {dashboardUser,failure,HttpError} from '@/lib/auth';
import {db,checked} from '@/lib/db';
import {monitor} from '@/lib/monitor';
import {findingSchema,safeUrl,sourceSchema} from '@/lib/validation';
import {canonicalUrl} from '@/lib/safe-http';
export const maxDuration=120;
export async function POST(request:Request) {try {
 const user=await dashboardUser(request,true);if(Number(request.headers.get('content-length')??0)>50000) throw new HttpError(413,'Request too large');
 const body=await request.text();if(body.length>50000) throw new HttpError(413,'Request too large');
 const {action,...input}=JSON.parse(body);const client=db();
 if(action==='check') return Response.json(await monitor(true));
 if(action==='config') {const s=z.object({enabled:z.boolean(),starts_at:z.string().datetime({offset:true}),ends_at:z.string().datetime({offset:true}),interval_minutes:z.number().int().min(1).max(60)}).parse(input);if(new Date(s.ends_at)<=new Date(s.starts_at)) throw new HttpError(400,'End must be after start');checked(await client.from('monitor_config').update(s).eq('id',true));}
 else if(action==='manual') {
  const s=z.object({url:safeUrl.nullable(),publisher:z.string().min(2).max(200),published_at:z.string().datetime({offset:true}).nullable(),finding:findingSchema}).parse(input);
  checked(await client.rpc('manual_report',{p_url:s.url?canonicalUrl(s.url):null,p_publisher:s.publisher,p_published:s.published_at,p_finding:s.finding,p_actor:user.id}));
 }
 else if(action==='review') {const s=z.object({id:z.string().uuid(),finding:findingSchema,reason:z.string().trim().min(8).max(2000)}).parse(input);checked(await client.rpc('review_incident',{p_id:s.id,p_data:s.finding,p_reason:s.reason,p_actor:user.id}));}
 else if(action==='link') {const s=z.object({item:z.string().uuid(),incident:z.string().uuid(),reason:z.string().min(8).max(2000)}).parse(input);checked(await client.rpc('link_report',{p_item:s.item,p_incident:s.incident,p_actor:user.id,p_reason:s.reason}));}
 else if(action==='operational') {const s=z.object({kind:z.enum(['election','deployment','boat','materials']),statement:z.string().trim().min(5).max(1500),evidence_url:safeUrl,evidence:z.string().trim().min(10).max(2000),valid_until:z.string().datetime({offset:true})}).parse(input);checked(await client.rpc('save_operational',{p_data:s,p_actor:user.id}));}
 else if(action==='source') {const s=sourceSchema.parse(input.source);const {id,enabled,...config}=s;checked(await client.from('sources').upsert({id,enabled,config}));}
 else if(action==='retryAlert') {const id=z.string().uuid().parse(input.id);checked(await client.from('notifications').update({delivery_status:'dashboard only',detail:'Manual retry requested after checking recipient history'}).eq('id',id).in('delivery_status',['uncertain','sending']));}
 else throw new HttpError(400,'Unknown action');
 return Response.json({ok:true});
 }catch(e){if(e instanceof z.ZodError) return Response.json({error:e.issues.map(i=>`${i.path.join('.')}: ${i.message}`).join('; ')},{status:400});return failure(e);}}
