import {timingSafeEqual} from 'node:crypto';
import {db} from './db';
export class HttpError extends Error {constructor(public status:number,message:string){super(message);}}
export function schedulerAuthorized(request:Request) {const secret=process.env.MONITOR_SECRET;if(!secret||secret.length<32) return false;const expected=Buffer.from('Bearer '+secret),actual=Buffer.from(request.headers.get('authorization')??'');return expected.length===actual.length&&timingSafeEqual(expected,actual);}
export async function teamUser(request:Request,mutation=false) {
 if(mutation) {const origin=process.env.APP_ORIGIN;if(!origin||request.headers.get('origin')!==origin) throw new HttpError(403,'Invalid request origin');}
 const token=request.headers.get('authorization')?.replace(/^Bearer /,'');if(!token) throw new HttpError(401,'Sign in required');
 const client=db();const {data,error}=await client.auth.getUser(token);if(error||!data.user) throw new HttpError(401,'Session expired');
 const membership=await client.from('team_members').select('user_id').eq('user_id',data.user.id).maybeSingle();
 if(membership.error||!membership.data) throw new HttpError(403,'This account is not in the intake team');
 return data.user;
}
export function failure(e:unknown) {return Response.json({error:e instanceof HttpError?e.message:'Request failed. Check server configuration or submitted fields.'},{status:e instanceof HttpError?e.status:500});}
