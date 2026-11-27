import { createClient } from '@supabase/supabase-js';
export class DatabaseError extends Error {
 constructor(public code:string,public operation='database',public httpStatus?:number){super('Database operation failed');}
}
export function db() { const url=process.env.NEXT_PUBLIC_SUPABASE_URL, key=process.env.SUPABASE_SERVICE_ROLE_KEY; if(!url||!key) throw new DatabaseError('MISSING_CONFIGURATION'); return createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false},global:{fetch:(input,init)=>fetch(input,{...init,signal:init?.signal?AbortSignal.any([init.signal,AbortSignal.timeout(8000)]):AbortSignal.timeout(8000)})}}); }
export function checked<T extends {error:unknown;status?:number}>(r:T,operation='database'): T {
 if(r.error){const error=r.error as {code?:unknown};const code=typeof error.code==='string'&&/^[A-Z0-9_]{1,40}$/.test(error.code)?error.code:'DATABASE_REQUEST_FAILED';throw new DatabaseError(code,operation,r.status);}
 return r;
}
