import {dashboardUser,failure} from '@/lib/auth';
import {db,checked} from '@/lib/db';
import {phTime} from '@/lib/types';
export const maxDuration=60;
export function csvCell(value:unknown) {let s=String(value??'');if(/^[\s]*[=+\-@\t\r]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"';}
export async function GET(request:Request) {try {await dashboardUser(request);const c=db();let rows:any[]=[];
 for(let offset=0;offset<20000;offset+=1000){const page=checked(await c.from('incidents').select('*,source_items(canonical_url,publisher,published_at)').order('id').range(offset,offset+999)).data??[];rows.push(...page);if(page.length<1000)break;if(offset===19000)throw new Error('Export exceeds 20,000 incident safety cap');}
 const headers=['ID','Incident time (PHT)','Publication times (PHT)','Location','Summary','Record type','Possible category','Legal classification','Urgency','Confidence','Operational impact','Status','First discovered (PHT)','Last verified (PHT)','Sources'];
 const out=[headers,...rows.map(i=>[i.id,phTime(i.data.incident_time),(i.source_items??[]).map((s:any)=>s.publisher+': '+phTime(s.published_at)).join(' | '),i.data.location,i.data.summary,i.data.record_type,i.data.category,i.data.legal_status,i.data.urgency,i.data.confidence,i.data.operational_impact,i.data.status,phTime(i.first_discovered_at),phTime(i.last_verified_at),(i.source_items??[]).map((s:any)=>s.publisher+': '+s.canonical_url).join(' | ')])].map(r=>r.map(csvCell).join(',')).join('\r\n');
 return new Response('\uFEFF'+out,{headers:{'Content-Type':'text/csv; charset=utf-8','Content-Disposition':'attachment; filename="batanes-incident-register.csv"'}});
 }catch(e){return failure(e);}}
