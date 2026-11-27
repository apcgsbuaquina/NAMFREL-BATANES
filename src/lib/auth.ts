import {timingSafeEqual} from 'node:crypto';
import {DatabaseError} from './db';
export class HttpError extends Error {constructor(public status:number,message:string){super(message);}}
export function schedulerAuthorized(request:Request) {const secret=process.env.MONITOR_SECRET;if(!secret||secret.length<32) return false;const expected=Buffer.from('Bearer '+secret),actual=Buffer.from(request.headers.get('authorization')??'');return expected.length===actual.length&&timingSafeEqual(expected,actual);}
/** Dashboard access is intentionally open, per the team's current preference.
 * RLS still denies direct public database access; all data travels through server routes.
 * Origin validation prevents cross-site browser submissions; it is not authentication.
 */
export async function dashboardUser(request:Request,mutation=false) {
 if(mutation) {const origin=process.env.APP_ORIGIN;if(!origin||request.headers.get('origin')!==origin) throw new HttpError(403,'Invalid request origin');}
 return {id:'anonymous-dashboard'};
}
export function failure(e:unknown) {
 if(e instanceof DatabaseError){
  // Codes and static operation names only: never log keys, headers or database rows.
  console.error('Database request failed',{code:e.code,operation:e.operation});
  let message='The database could not be reached. Retry the connection or check that the Supabase project is available.';
  if(e.code==='MISSING_CONFIGURATION')message='The server database connection is not configured. Set the Supabase project URL and server key in Vercel, then redeploy.';
  else if(e.code==='MONITOR_CONFIG_MISSING')message='Monitoring settings have not been initialized. Apply the supplied Supabase migrations, then retry.';
  else if(['42703','42P01','PGRST204','PGRST205','PGRST202'].includes(e.code))message='The database setup does not match this deployment. Check the supplied migrations and deployed app version, then retry.';
  else if(e.httpStatus===401||e.httpStatus===403||e.code==='42501')message='The server database key was rejected or lacks permission. Check SUPABASE_SERVICE_ROLE_KEY in Vercel, then redeploy.';
  return Response.json({error:message,code:e.code},{status:503});
 }
 return Response.json({error:e instanceof HttpError?e.message:'Request failed. Check server configuration or submitted fields.'},{status:e instanceof HttpError?e.status:500});
}
