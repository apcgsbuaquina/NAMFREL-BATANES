import {Worker} from 'node:worker_threads';
import {join} from 'node:path';
import {z} from 'zod';
import {permittedGet,canonicalUrl} from './safe-http';
import {PAGASA_WEEKLY_PDF_URL} from './official-documents';
import type {Item,Source} from './types';

const resultSchema=z.object({text:z.string().min(100).max(18000),method:z.enum(['PDF text','PDF OCR']),confidence:z.number().min(80).max(100).nullable()});
export type BulletinText=z.infer<typeof resultSchema>;
export function readWeeklyPdf(bytes:Uint8Array,timeout=18000):Promise<BulletinText>{
 if(bytes.byteLength>2000000||Buffer.from(bytes.subarray(0,5)).toString()!=='%PDF-')return Promise.reject(new Error('Invalid or oversized bulletin PDF'));
 return new Promise((resolve,reject)=>{
  // Hosting instrumentation may spread workerData into a plain object. A typed array
  // then loses its length; use a named string field that survives that wrapping.
  const worker=new Worker(join(process.cwd(),'scripts/workers/pagasa-pdf.cjs'),{workerData:{pdfBase64:Buffer.from(bytes).toString('base64')},execArgv:[],resourceLimits:{maxOldGenerationSizeMb:256,maxYoungGenerationSizeMb:32},stdout:true,stderr:true});
  // Do not print untrusted PDF text or worker output into hosting logs.
  worker.stdout?.resume();worker.stderr?.resume();
  let settled=false;
  const finish=(error?:Error,value?:BulletinText)=>{if(settled)return;settled=true;clearTimeout(timer);void worker.terminate();if(error)reject(error);else resolve(value!);};
  const timer=setTimeout(()=>finish(new Error('PAGASA PDF processing timed out; manual review required')),timeout);
  worker.once('message',message=>{const parsed=resultSchema.safeParse(message);const diagnostic=z.object({error:z.string().max(200)}).safeParse(message);finish(parsed.success?undefined:new Error(diagnostic.success?diagnostic.data.error:'PAGASA PDF text unavailable; manual review required'),parsed.success?parsed.data:undefined);});
  worker.once('error',()=>finish(new Error('PAGASA PDF reader failed; manual review required')));
  worker.once('exit',()=>{if(!settled)finish(new Error('PAGASA PDF reader exited without usable text'));});
 });
}
export function weeklyItem(result:BulletinText,source:Source,now=Date.now()):Item {
 const text=result.text.replace(/\s+/g,' ').trim();
 if(!/WEEKLY WEATHER OUTLOOK/i.test(text))throw new Error('Weekly bulletin title missing; manual review required');
 const datePattern='(\\d{1,2}:\\d{2}\\s*[AP]M),?\\s*(\\d{1,2}\\s+[A-Za-z]+\\s+\\d{4})';
 const issued=text.match(new RegExp('Issued\\s+At:\\s*'+datePattern,'i'));
 const valid=text.match(new RegExp('Valid\\s+Until:\\s*'+datePattern,'i'));
 const stamp=(match:RegExpMatchArray|null)=>match?new Date(`${match[2]} ${match[1]} +0800`).valueOf():NaN;
 const from=stamp(issued),until=stamp(valid);
 if(!Number.isFinite(from)||!Number.isFinite(until)||until<=from||from>now+5*60000||until<=now||until-from>9*86400000)throw new Error('Weekly bulletin issue/validity dates missing, stale or invalid; manual review required');
 // OCR is evidence to review, not independent corroboration or a legal determination.
 const note=result.method==='PDF OCR'?'[PDF OCR transcription; recognition may contain errors. Verify against the linked official PDF.] ':'[Official PDF text extraction.] ';
 return {url:canonicalUrl(PAGASA_WEEKLY_PDF_URL),title:source.name,text:note+text,publishedAt:new Date(from).toISOString(),publisher:source.name,access:'full content'};
}
export async function discoverWeekly(source:Source,get=permittedGet,read=readWeeklyPdf){
 const headers:Record<string,string>={};if(source.etag)headers['If-None-Match']=source.etag;if(source.last_modified)headers['If-Modified-Since']=source.last_modified;
 const r=await get(PAGASA_WEEKLY_PDF_URL,['pubfiles.pagasa.dost.gov.ph'],headers,{weeklyPdf:true});
 if(r.status===304)return {items:[] as Item[],unchanged:true};
 if(!r.bytes)throw new Error('Official weekly bulletin PDF was not retrieved');
 return {items:[weeklyItem(await read(r.bytes),source)],etag:r.headers.etag,last_modified:r.headers['last-modified']};
}
