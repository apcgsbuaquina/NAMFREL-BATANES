import {z} from 'zod';
import {dashboardUser,failure} from '@/lib/auth';
import {db} from '@/lib/db';
import {checkLogQuery,loadCheckLog} from '@/lib/check-log-data';
export const dynamic='force-dynamic';
export async function GET(request:Request) {try {await dashboardUser(request);const query=checkLogQuery.parse(Object.fromEntries(new URL(request.url).searchParams));return Response.json(await loadCheckLog(db(),query));}catch(e){if(e instanceof z.ZodError)return Response.json({error:'Invalid check-log filters'},{status:400});return failure(e);}}
