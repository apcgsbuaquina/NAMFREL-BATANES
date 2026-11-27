import { Agent, request } from 'undici';
import { lookup } from 'node:dns/promises';
import ipaddr from 'ipaddr.js';
import robotsParser from 'robots-parser';
import {PAGASA_WEEKLY_PDF_URL} from './official-documents';

export const USER_AGENT='NAMFREL-BatanesMonitor/1.0';
const hostSlots=new Map<string,number>();
const robotCache=new Map<string,{at:number;result:HttpResult}>();
async function pace(host:string) {const now=Date.now(),slot=Math.max(now,hostSlots.get(host)??0);hostSlots.set(host,slot+1000);if(slot>now)await new Promise(r=>setTimeout(r,slot-now));}
export function validateUrl(raw:string, allowedHosts?:string[]) {
 const u=new URL(raw);
 if(u.protocol!=='https:'||u.username||u.password||u.port && u.port!=='443') throw new Error('Only credential-free HTTPS on port 443 is allowed');
 if(ipaddr.isValid(u.hostname.replace(/^\[|\]$/g,''))||!u.hostname.includes('.')||/\.(local|internal|localhost)$/i.test(u.hostname)||u.hostname==='localhost') throw new Error('Unsafe destination');
 if(allowedHosts&&!allowedHosts.includes(u.hostname.toLowerCase())) throw new Error('Destination is outside source host allowlist');
 return u;
}
export function publicIp(address:string) {try {return ipaddr.process(address).range()==='unicast';}catch{return false;}}
export type HttpResult={status:number;text:string;headers:Record<string,string>;url:string;bytes?:Uint8Array};
/** DNS is resolved once, checked, then pinned into the TLS connection. Redirects are rechecked. */
export async function safeGet(raw:string,opts:{hosts?:string[];headers?:Record<string,string>;timeout?:number;maxBytes?:number;weeklyPdf?:boolean}={}):Promise<HttpResult> {
 const deadline=Date.now()+(opts.timeout??8000); let url=raw;
 for(let n=0;n<4;n++) {
  const u=validateUrl(url,opts.hosts);
  if(opts.weeklyPdf&&u.href!==PAGASA_WEEKLY_PDF_URL)throw new Error('Document retrieval is restricted to the verified PAGASA weekly bulletin');
  const addresses=await Promise.race([lookup(u.hostname,{all:true}),new Promise<never>((_,reject)=>{const t=setTimeout(()=>reject(new Error('DNS timeout')),Math.max(1,deadline-Date.now()));t.unref();})]);
  if(!addresses.length||addresses.some(a=>!publicIp(a.address))) throw new Error('Private or reserved network destination blocked');
  const a=addresses[0];
  const dispatcher=new Agent({connect:{autoSelectFamily:false,lookup:((_host:unknown,options:{all?:boolean},cb:Function)=>options.all?cb(null,[a]):cb(null,a.address,a.family)) as never}});
  try {
   const r=await request(u,{method:'GET',dispatcher,signal:AbortSignal.timeout(Math.max(1,deadline-Date.now())),headers:{'user-agent':USER_AGENT,accept:'text/html,application/rss+xml,application/atom+xml,application/json,text/plain',...opts.headers}});
   const headers=Object.fromEntries(Object.entries(r.headers).map(([k,v])=>[k,Array.isArray(v)?v.join(','):v??'']));
   if([301,302,303,307,308].includes(r.statusCode)) {r.body.destroy(); if(!headers.location) throw new Error('Redirect without destination'); url=new URL(headers.location,u).href;continue;}
   const allowedType=opts.weeklyPdf?/^application\/pdf(?:;|$)/i:/^(?:text\/(?:html|plain|xml)|application\/(?:rss\+xml|atom\+xml|xml|json))(?:;|$)/i;
   if(r.statusCode===200&&!allowedType.test(headers['content-type']??'')){r.body.destroy();throw new Error('Unsupported media type; only configured text sources or the verified PAGASA bulletin are allowed');}
   let size=0;const chunks:Buffer[]=[];
   for await(const chunk of r.body) {size+=chunk.length;if(size>(opts.maxBytes??1500000)) {r.body.destroy();throw new Error('Response exceeds limit');}chunks.push(Buffer.from(chunk));}
   const body=Buffer.concat(chunks);
   if(opts.weeklyPdf&&r.statusCode===200&&body.subarray(0,5).toString()!=='%PDF-')throw new Error('Official bulletin did not contain a PDF');
   return {status:r.statusCode,text:opts.weeklyPdf?'':body.toString('utf8'),headers,url:u.href,...(opts.weeklyPdf?{bytes:new Uint8Array(body)}:{})};
  } finally {await dispatcher.close();}
 }
 throw new Error('Too many redirects');
}
export async function permittedGet(url:string,hosts:string[],headers:Record<string,string>={},options:{weeklyPdf?:boolean}={}) {
 const u=validateUrl(url,hosts);const robotUrl=new URL('/robots.txt',u).href;
 let robots=robotCache.get(robotUrl)?.result;
 if(!robots||Date.now()-(robotCache.get(robotUrl)?.at??0)>300000){await pace(u.hostname);robots=await safeGet(robotUrl,{hosts,timeout:4000,maxBytes:200000});robotCache.set(robotUrl,{at:Date.now(),result:robots});}
 if(robots.status!==404) {
  if(robots.status!==200) throw new Error(`robots.txt unavailable (${robots.status}); collection deferred`);
  const rules=robotsParser(robotUrl,robots.text);
  if(rules.isAllowed(url,USER_AGENT)===false) throw new Error('Source robots policy disallows collection');
  const delay=rules.getCrawlDelay(USER_AGENT);if(delay&&delay>1) throw new Error(`Source requires crawl delay ${delay}s; adapter disabled pending rate configuration`);
 }
 let result:HttpResult|undefined;
 for(let attempt=0;attempt<2;attempt++) {
  try{await pace(u.hostname);result=await safeGet(url,{hosts,headers,timeout:6000,...options,...(options.weeklyPdf?{maxBytes:2000000}: {})});}catch(e){if(attempt===1)throw e;await new Promise(r=>setTimeout(r,500));continue;}
  if(result.status<500) break;
  await new Promise(r=>setTimeout(r,500));
 }
 if(!result) throw new Error('No response');
 if(result.status!==200&&result.status!==304) throw new Error(`HTTP ${result.status}`);
 return result;
}
export function canonicalUrl(raw:string) {const u=new URL(raw);u.hash='';for(const key of [...u.searchParams.keys()]) if(/^utm_|^(fbclid|gclid|ref|source)$/i.test(key)) u.searchParams.delete(key);u.searchParams.sort();return u.href.replace(/\/$/,'');}
