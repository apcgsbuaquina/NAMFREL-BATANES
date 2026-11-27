import {test} from 'node:test';
import assert from 'node:assert/strict';
import {discoverWeekly,weeklyItem,readWeeklyPdf,type BulletinText} from '../src/lib/pagasa-weekly';
import {PAGASA_WEEKLY_PDF_URL} from '../src/lib/official-documents';
import {safeGet} from '../src/lib/safe-http';
import type {Source} from '../src/lib/types';

const source:Source={id:'pagasa-weekly',name:'SIMULATED weekly bulletin',url:PAGASA_WEEKLY_PDF_URL,kind:'page',enabled:true,official:true,allowedHosts:['pubfiles.pagasa.dost.gov.ph'],scope:'regional',notes:'SIMULATED TEST ONLY'};
const fixture:BulletinText={method:'PDF OCR',confidence:94,text:'SIMULATED TEST ONLY. WEEKLY WEATHER OUTLOOK. Batanes rains forecast. Issued At: 12:00 PM, 27 November 2026. Valid Until: 12:00 PM, 04 December 2026. This is a fixture, not an actual advisory.'};
const now=new Date('2026-11-27T18:00:00Z').valueOf();
test('weekly PDF evidence keeps OCR limitation, explicit Philippine issue time and official URL',()=>{
 const item=weeklyItem(fixture,source,now);assert.equal(item.url,PAGASA_WEEKLY_PDF_URL);assert.equal(item.publishedAt,'2026-11-27T04:00:00.000Z');assert.match(item.text,/OCR transcription/);assert.match(item.text,/recognition may contain errors/);
 for(const text of ['WEEKLY WEATHER OUTLOOK with no dates',fixture.text.replace('Issued At:','Missing:'),fixture.text.replace('04 December 2026','26 November 2026')])assert.throws(()=>weeklyItem({...fixture,text},source,now),/dates/);
 assert.throws(()=>weeklyItem(fixture,source,new Date('2026-12-05T00:00:00Z').valueOf()),/stale/);
});
test('official PDF conditional requests avoid OCR on HTTP 304 (simulated transport)',async()=>{
 let parsed=false;
 const result=await discoverWeekly({...source,etag:'official-v1'},async(url,hosts,headers,options)=>{assert.equal(url,PAGASA_WEEKLY_PDF_URL);assert.deepEqual(hosts,['pubfiles.pagasa.dost.gov.ph']);assert.equal(headers?.['If-None-Match'],'official-v1');assert.equal(options?.weeklyPdf,true);return {status:304,text:'',headers:{},url};},async()=>{parsed=true;return fixture;});
 assert.equal(result.unchanged,true);assert.equal(parsed,false);
});
test('PDF source errors and OCR failures remain failures, never neutral',async()=>{
 await assert.rejects(discoverWeekly(source,async()=>{throw new Error('robots policy disallows collection');}),/robots/);
 await assert.rejects(discoverWeekly(source,async()=>({status:200,text:'',headers:{},url:source.url,bytes:new Uint8Array([1])}),async()=>{throw new Error('OCR timed out');}),/OCR timed out/);
 await assert.rejects(readWeeklyPdf(new Uint8Array([1,2])),/Invalid/);
 await assert.rejects(readWeeklyPdf(Buffer.from('%PDF-1.7\n%%EOF'),1),/timed out/);
 await assert.rejects(safeGet('https://example.org/untrusted.pdf',{weeklyPdf:true}),/restricted/);
});
