import {dashboardUser,failure} from '@/lib/auth';
import {db} from '@/lib/db';
import {loadDashboard} from '@/lib/dashboard-data';
export const dynamic='force-dynamic';
export async function GET(request:Request) {try {await dashboardUser(request);const client=db();
 const result=await loadDashboard(client);
 return Response.json({...result,configuration:{search:!!process.env.BRAVE_SEARCH_API_KEY,externalAlerts:!!process.env.ALERT_WEBHOOK_URL,ai:false},serverTime:new Date().toISOString(),limits:'Dashboard shows up to 2,000 incidents / 4,000 reports; complete export uses server pagination.'});
 }catch(e){return failure(e);}}
