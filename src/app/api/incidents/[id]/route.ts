import {dashboardUser,failure} from '@/lib/auth';
import {db,checked} from '@/lib/db';
export async function GET(request:Request,{params}:{params:Promise<{id:string}>}) {try {await dashboardUser(request);const {id}=await params;const c=db();
 const items=checked(await c.from('source_items').select('*').eq('incident_id',id)).data??[];
 const [history,versions]=await Promise.all([c.from('incident_history').select('*').eq('incident_id',id).order('changed_at',{ascending:false}).limit(100),items.length?c.from('item_versions').select('*').in('item_id',items.map(i=>i.id)).order('observed_at',{ascending:false}).limit(100):Promise.resolve({data:[],error:null})]);
 return Response.json({items,history:checked(history).data,versions:checked(versions).data});
 }catch(e){return failure(e);}}
