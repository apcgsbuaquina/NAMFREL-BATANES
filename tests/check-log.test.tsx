import {test,mock} from 'node:test';
import assert from 'node:assert/strict';
import {renderToStaticMarkup} from 'react-dom/server';
import {encodeCheckDetail,decodeCheckDetail,checkEntry,reportOutcome,reportCheckStatus,type CheckDetail} from '../src/lib/check-log';
import {checkLogQuery,loadCheckLog} from '../src/lib/check-log-data';
import {db} from '../src/lib/db';
import {CheckLogTable} from '../src/components/check-log';
import {monitor} from '../src/lib/monitor';
import type {Item} from '../src/lib/types';
const detail:CheckDetail={v:1,scope:'report',outcome:'no_finding',url:'https://example.org/test-only',title:'SIMULATED unflagged report',publisher:'TEST FIXTURE',access:'full content',reason:'SIMULATED screening: no matching monitoring issue in the extracted text.'};

test('screening does not turn limited content or failed collection into neutral results',()=>{
 assert.equal(reportOutcome(false,'full content'),'no_finding');assert.equal(reportOutcome(false,'headline/snippet only'),'limited');assert.equal(reportOutcome(false,'headline/snippet only','HTTP 403'),'failed');assert.equal(reportOutcome(true,'headline/snippet only','HTTP 403'),'flagged');
 assert.equal(reportCheckStatus('no_finding'),'report no finding');assert.equal(reportCheckStatus('flagged'),'report flagged');
});
test('structured check metadata round-trips and legacy logs remain outcome-unknown',()=>{
 assert.deepEqual(decodeCheckDetail(encodeCheckDetail(detail)),detail);assert.equal(decodeCheckDetail('Underlying content collected'),null);assert.equal(decodeCheckDetail('{"v":1}'),null);
 const legacy=checkEntry({id:1,status:'article success',source_id:'test',detail:'Underlying content collected'},{});assert.equal(legacy.outcome,'unknown');assert.equal(legacy.url,null);assert.equal(legacy.label,'Outcome not recorded');
 const noFinding=checkEntry({id:2,status:'report no finding',detail:encodeCheckDetail(detail)},{});assert.equal(noFinding.label,'No finding detected');assert.equal(noFinding.access,'full content');
});
test('check table includes unflagged evidence and defangs suspected links (simulated records)',()=>{
 const entry={...checkEntry({id:2,status:'report no finding',checked_at:'2026-11-27T08:00:00Z',detail:encodeCheckDetail(detail)},{}),defang:true};
 const html=renderToStaticMarkup(<CheckLogTable entries={[entry]}/>);assert.match(html,/No finding detected/);assert.match(html,/SIMULATED unflagged report/);assert.match(html,/hxxps:\/\/example.org/);assert.doesNotMatch(html,/href="https:\/\/example.org/);assert.match(html,/Full extracted content/);
});
test('check-log filters are validated, including bounded pages and timestamps',()=>{
 assert.equal(checkLogQuery.parse({}).page,0);assert.equal(checkLogQuery.safeParse({page:-1}).success,false);assert.equal(checkLogQuery.safeParse({result:'safe'}).success,false);assert.equal(checkLogQuery.safeParse({before:'tomorrow'}).success,false);assert.equal(checkLogQuery.parse({scope:'pending'}).scope,'pending');
});
test('history API query applies filters and stable pagination across all records (simulated Supabase transport)',async()=>{
 const priorUrl=process.env.NEXT_PUBLIC_SUPABASE_URL,priorKey=process.env.SUPABASE_SERVICE_ROLE_KEY;process.env.NEXT_PUBLIC_SUPABASE_URL='https://example.org';process.env.SUPABASE_SERVICE_ROLE_KEY='TEST_KEY_ONLY';const requests:URL[]=[];
 const transport=mock.method(globalThis,'fetch',async(input:RequestInfo|URL)=>{const url=new URL(String(input));requests.push(url);if(url.pathname.endsWith('/sources'))return Response.json([{id:'test',config:{name:'Fixture publisher',url:'https://example.org'}}]);return Response.json([{id:51,source_id:'test',status:'report no finding',detail:encodeCheckDetail(detail),checked_at:'2026-11-27T08:00:00Z'}],{headers:{'content-range':'50-50/51'}});});
 try {const result=await loadCheckLog(db(),checkLogQuery.parse({page:1,scope:'report',result:'no_finding',source:'test',q:'SIMULATED',before:'2026-11-27T09:00:00Z'}));assert.equal(result.count,51);assert.equal(result.entries[0].outcome,'no_finding');const query=requests[0].searchParams;assert.equal(query.get('offset'),'50');assert.equal(query.get('limit'),'50');assert.equal(query.get('source_id'),'eq.test');assert.equal(query.get('checked_at'),'lte.2026-11-27T09:00:00Z');assert.equal(query.get('status'),'in.(report no finding)');assert.ok(query.get('order')?.includes('checked_at.desc,id.desc'));assert.equal(requests.length,2);}
 finally{transport.mock.restore();if(priorUrl===undefined)delete process.env.NEXT_PUBLIC_SUPABASE_URL;else process.env.NEXT_PUBLIC_SUPABASE_URL=priorUrl;if(priorKey===undefined)delete process.env.SUPABASE_SERVICE_ROLE_KEY;else process.env.SUPABASE_SERVICE_ROLE_KEY=priorKey;}
});

test('a real monitoring invocation records a neutral report check without creating an incident (simulated collector and database transport)',async()=>{
 const names=['NEXT_PUBLIC_SUPABASE_URL','SUPABASE_SERVICE_ROLE_KEY','ALERT_WEBHOOK_URL'] as const,prior=names.map(name=>process.env[name]);process.env.NEXT_PUBLIC_SUPABASE_URL='https://example.org';process.env.SUPABASE_SERVICE_ROLE_KEY='TEST_KEY_ONLY';delete process.env.ALERT_WEBHOOK_URL;
 const records:any[]=[],ingested:any[]=[];
 const transport=mock.method(globalThis,'fetch',async(input:RequestInfo|URL,init?:RequestInit)=>{
  const url=new URL(String(input)),body=JSON.parse(String(init?.body??'null'));
  if(url.pathname.endsWith('/rpc/begin_monitor'))return Response.json({token:'00000000-0000-4000-8000-000000000001',ends_at:new Date(Date.now()+3600000).toISOString()});
  if(url.pathname.endsWith('/rpc/ingest_report')){ingested.push(body);return Response.json('saved; no relevant finding');}
  if(url.pathname.endsWith('/rpc/finish_monitor'))return Response.json(true);
  if(url.pathname.endsWith('/sources')&&(!init?.method||init.method==='GET'))return Response.json([{id:'fixture',enabled:true,config:{name:'SIMULATED source',kind:'page',url:'https://example.org/advisory',selector:'article',allowedHosts:['example.org'],official:false,scope:'regional',notes:'TEST ONLY'}}]);
  if(url.pathname.endsWith('/source_checks')){records.push(body);return new Response(null,{status:201});}
  if(url.pathname.endsWith('/collection_queue'))return Response.json([]);
  return new Response(null,{status:204});
 });
 try {const item:Item={url:'https://example.org/advisory',title:'SIMULATED unrelated advisory',text:'SIMULATED unrelated public notice with no monitoring category.',publisher:'SIMULATED source',publishedAt:null,access:'full content'};
  const result=await monitor(true,{discover:async()=>({items:[item]}),retrieve:async()=>{throw new Error('Unexpected article retrieval');}});
  assert.equal(result.failures,0);assert.equal(result.collected,1);assert.equal(ingested.length,1);assert.equal(ingested[0].p_finding,null);
  const report=records.find(record=>record.status==='report no finding');assert.ok(report);assert.equal(decodeCheckDetail(report.detail)?.outcome,'no_finding');assert.ok(records.some(record=>record.status==='success'));
 }finally{transport.mock.restore();names.forEach((name,i)=>{if(prior[i]===undefined)delete process.env[name];else process.env[name]=prior[i];});}
});
