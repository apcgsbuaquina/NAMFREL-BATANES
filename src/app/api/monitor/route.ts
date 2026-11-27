import {schedulerAuthorized} from '@/lib/auth';
import {monitor} from '@/lib/monitor';
export const runtime='nodejs';export const maxDuration=120;
// Read-only secret validation. Never starts a run or marks scheduling verified.
export async function GET(request:Request) {
 if(!schedulerAuthorized(request))return Response.json({error:'Unauthorized'},{status:401});
 return Response.json({authorized:true,collectionStarted:false});
}
export async function POST(request:Request) {
 if(!schedulerAuthorized(request)) return Response.json({error:'Unauthorized'},{status:401});
 try {return Response.json(await monitor(false));}catch {return Response.json({error:'Monitoring failed; check configuration and persisted run history'},{status:503});}
}
