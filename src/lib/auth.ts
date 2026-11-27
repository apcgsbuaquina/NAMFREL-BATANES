import {timingSafeEqual} from 'node:crypto';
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
export function failure(e:unknown) {return Response.json({error:e instanceof HttpError?e.message:'Request failed. Check server configuration or submitted fields.'},{status:e instanceof HttpError?e.status:500});}
