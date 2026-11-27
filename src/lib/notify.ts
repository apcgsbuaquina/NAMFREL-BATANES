import { lookup } from 'node:dns/promises';
import { Agent, request } from 'undici';
import { publicIp, validateUrl } from './safe-http';
export async function safePostWebhook(id:string,payload:unknown) {
 const u=validateUrl(process.env.ALERT_WEBHOOK_URL??'');
 const addresses=await Promise.race([lookup(u.hostname,{all:true}),new Promise<never>((_,reject)=>{const t=setTimeout(()=>reject(new Error('Webhook DNS timeout')),2000);t.unref();})]);if(!addresses.length||addresses.some(a=>!publicIp(a.address))) throw new Error('Unsafe webhook');
 const a=addresses[0];const dispatcher=new Agent({connect:{autoSelectFamily:false,lookup:((_h:unknown,o:{all?:boolean},cb:Function)=>o.all?cb(null,[a]):cb(null,a.address,a.family)) as never}});
 try {const r=await request(u,{dispatcher,method:'POST',signal:AbortSignal.timeout(4500),headers:{'content-type':'application/json','idempotency-key':id,...(process.env.ALERT_WEBHOOK_TOKEN?{authorization:`Bearer ${process.env.ALERT_WEBHOOK_TOKEN}`}:{})},body:JSON.stringify({id,...payload as object})});r.body.destroy();if(r.statusCode<200||r.statusCode>=300) throw new Error('Webhook rejected');}
 finally {await dispatcher.close();}
}
