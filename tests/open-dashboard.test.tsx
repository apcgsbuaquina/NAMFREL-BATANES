import {test,mock} from 'node:test';
import assert from 'node:assert/strict';
import {renderToStaticMarkup} from 'react-dom/server';
import Dashboard,{ConnectionPanel} from '../src/components/dashboard';
import {GET} from '../src/app/api/dashboard/route';
import {POST} from '../src/app/api/actions/route';
import {classify} from '../src/lib/classify';

test('dashboard renders immediately without login fields or an auth session',()=>{
 const html=renderToStaticMarkup(<Dashboard configured={true}/>);
 assert.match(html,/Dashboard navigation/);assert.match(html,/Connecting to your incident register/);
 assert.doesNotMatch(html,/Sign in|Sign out|type="password"|type="email"/);
});

test('failed data load shows an inline error and retry instead of staying in the connecting state',()=>{
 const html=renderToStaticMarkup(<ConnectionPanel loading={false} error="The database setup does not match this deployment." onRetry={()=>{}}/>);
 assert.match(html,/Unable to load the incident register/);assert.match(html,/role="alert"/);assert.match(html,/The database setup does not match/);assert.match(html,/Retry connection/);assert.doesNotMatch(html,/Connecting to your incident register|disabled/);
});

test('dashboard schema errors are actionable and never expose upstream messages or keys (simulated transport)',async()=>{
 const beforeUrl=process.env.NEXT_PUBLIC_SUPABASE_URL,beforeKey=process.env.SUPABASE_SERVICE_ROLE_KEY;
 process.env.NEXT_PUBLIC_SUPABASE_URL='https://example.org';process.env.SUPABASE_SERVICE_ROLE_KEY='SIMULATED_SERVER_KEY';
 const log=mock.method(console,'error',()=>{});
 const transport=mock.method(globalThis,'fetch',async(input:RequestInfo|URL)=>{
  const url=String(input);if(url.includes('/operational_status?'))return Response.json({code:'42703',message:'SIMULATED_SERVER_KEY upstream private message'},{status:400});
  return Response.json(url.includes('/monitor_config?')?[{id:true}]:[]);
 });
 try {const response=await GET(new Request('https://example.org/api/dashboard'));assert.equal(response.status,503);const body=await response.text();assert.match(body,/database setup does not match/);assert.match(body,/42703/);assert.doesNotMatch(body,/SIMULATED_SERVER_KEY|upstream private message/);}
 finally {transport.mock.restore();log.mock.restore();if(beforeUrl===undefined)delete process.env.NEXT_PUBLIC_SUPABASE_URL;else process.env.NEXT_PUBLIC_SUPABASE_URL=beforeUrl;if(beforeKey===undefined)delete process.env.SUPABASE_SERVICE_ROLE_KEY;else process.env.SUPABASE_SERVICE_ROLE_KEY=beforeKey;}
});

test('missing monitoring settings report incomplete initialization instead of returning a broken dashboard (simulated transport)',async()=>{
 const beforeUrl=process.env.NEXT_PUBLIC_SUPABASE_URL,beforeKey=process.env.SUPABASE_SERVICE_ROLE_KEY;
 process.env.NEXT_PUBLIC_SUPABASE_URL='https://example.org';process.env.SUPABASE_SERVICE_ROLE_KEY='SIMULATED_SERVER_KEY';
 const log=mock.method(console,'error',()=>{}),transport=mock.method(globalThis,'fetch',async()=>Response.json([]));
 try {const response=await GET(new Request('https://example.org/api/dashboard'));assert.equal(response.status,503);const body=await response.json();assert.equal(body.code,'MONITOR_CONFIG_MISSING');assert.match(body.error,/not been initialized/);}
 finally {transport.mock.restore();log.mock.restore();if(beforeUrl===undefined)delete process.env.NEXT_PUBLIC_SUPABASE_URL;else process.env.NEXT_PUBLIC_SUPABASE_URL=beforeUrl;if(beforeKey===undefined)delete process.env.SUPABASE_SERVICE_ROLE_KEY;else process.env.SUPABASE_SERVICE_ROLE_KEY=beforeKey;}
});

test('public dashboard API reads through the server without exposing its credential (simulated Supabase transport)',async()=>{
 const beforeUrl=process.env.NEXT_PUBLIC_SUPABASE_URL,beforeKey=process.env.SUPABASE_SERVICE_ROLE_KEY;
 process.env.NEXT_PUBLIC_SUPABASE_URL='https://example.org';process.env.SUPABASE_SERVICE_ROLE_KEY='SIMULATED_SERVER_KEY';
 const requests:string[]=[];
 const transport=mock.method(globalThis,'fetch',async(input:RequestInfo|URL)=>{requests.push(String(input));return Response.json(String(input).includes('/monitor_config?')?[{id:true,enabled:false}]:[]);});
 try {
  const response=await GET(new Request('https://example.org/api/dashboard'));
  assert.equal(response.status,200);const body=await response.text();assert.doesNotMatch(body,/SIMULATED_SERVER_KEY/);assert.deepEqual(JSON.parse(body).incidents,[]);
  assert.equal(requests.length,10);assert.ok(requests.every(url=>url.startsWith('https://example.org/rest/v1/')));
 }finally {transport.mock.restore();if(beforeUrl===undefined)delete process.env.NEXT_PUBLIC_SUPABASE_URL;else process.env.NEXT_PUBLIC_SUPABASE_URL=beforeUrl;if(beforeKey===undefined)delete process.env.SUPABASE_SERVICE_ROLE_KEY;else process.env.SUPABASE_SERVICE_ROLE_KEY=beforeKey;}
});

test('manual review works without login and records an anonymous actor; cross-site mutation rejected (simulated Supabase transport)',async()=>{
 const names=['NEXT_PUBLIC_SUPABASE_URL','SUPABASE_SERVICE_ROLE_KEY','APP_ORIGIN'] as const;const before=names.map(n=>process.env[n]);
 process.env.NEXT_PUBLIC_SUPABASE_URL='https://example.org';process.env.SUPABASE_SERVICE_ROLE_KEY='SIMULATED_SERVER_KEY';process.env.APP_ORIGIN='https://example.org';
 const calls:{url:string;body:any}[]=[];
 const transport=mock.method(globalThis,'fetch',async(input:RequestInfo|URL,init?:RequestInit)=>{calls.push({url:String(input),body:JSON.parse(String(init?.body??'{}'))});return new Response(null,{status:204});});
 try {
  const finding=classify({url:'https://example.org/test',publisher:'TEST ONLY',title:'SIMULATED Batanes phishing notice',text:'SIMULATED fixture for review only.',publishedAt:null,access:'headline/snippet only'},{scope:'Batanes'})!;
  const payload=JSON.stringify({action:'review',id:'00000000-0000-4000-8000-000000000001',finding,reason:'Simulated reviewer correction'});
  const response=await POST(new Request('https://example.org/api/actions',{method:'POST',headers:{origin:'https://example.org','content-type':'application/json'},body:payload}));
  assert.equal(response.status,200);assert.equal(calls.length,1);assert.match(calls[0].url,/rpc\/review_incident$/);assert.equal(calls[0].body.p_actor,'anonymous-dashboard');
  const denied=await POST(new Request('https://example.org/api/actions',{method:'POST',headers:{origin:'https://elsewhere.example.org'},body:payload}));assert.equal(denied.status,403);assert.equal(calls.length,1);
 }finally {transport.mock.restore();names.forEach((n,i)=>{if(before[i]===undefined)delete process.env[n];else process.env[n]=before[i];});}
});
