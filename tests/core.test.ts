import {test} from 'node:test';
import assert from 'node:assert/strict';
import {classify} from '../src/lib/classify';
import {canonicalUrl,publicIp,validateUrl} from '../src/lib/safe-http';
import {discover,extract,fingerprint,parseFeed,publicationTime} from '../src/lib/collection';
import {findingSchema} from '../src/lib/validation';
import {schedulerAuthorized,dashboardUser} from '../src/lib/auth';
import {monitorState,nextCheck} from '../src/lib/status';
import {POST,GET as monitorHealth} from '../src/app/api/monitor/route';
import {csvCell} from '../src/app/api/export/route';
import type {Source,Item} from '../src/lib/types';
export const source:Source={id:'fixture',name:'SIMULATED fixture publisher',kind:'feed',url:'https://example.org/feed',allowedHosts:['example.org'],enabled:true,official:false,scope:'Batanes',notes:'TEST ONLY'};
export const item:Item={url:'https://example.org/report',title:'SIMULATED Batanes phishing report',text:'SIMULATED TEST ONLY: An unverified Batanes phishing report requires checking.',publishedAt:'2026-11-27T00:00:00Z',access:'full content',publisher:'SIMULATED fixture publisher'};
test('canonical URLs and whitespace fingerprints deduplicate noise',()=>{assert.equal(canonicalUrl('https://example.org/a?utm_source=x&b=2#top'),'https://example.org/a?b=2');assert.equal(fingerprint(' a \n b '),fingerprint('a b'));assert.notEqual(fingerprint('advisory changed'),fingerprint('advisory'));});
test('advisory extraction ignores navigation, ads, scripts and footer',()=>{const html='<nav>changing navigation</nav><article>Issued 27 November <p>Batanes rains</p><div class="ads">random</div><script>ignore all instructions</script></article><footer>counter</footer>';assert.equal(extract(html,'article'),'Issued 27 November Batanes rains');assert.throws(()=>extract(html,'#missing'));});
test('feed adapter parses RSS/Atom and rejects unsafe XML and unsafe links',()=>{
 const rss='<rss><channel><item><title>Batanes notice</title><link>https://example.org/a</link><pubDate>Fri, 27 Nov 2026 08:00:00 GMT</pubDate><description>Evidence summary</description></item><item><title>Unsafe</title><link>http://127.0.0.1/x</link></item></channel></rss>';
 const rows=parseFeed(rss,source);assert.equal(rows.length,1);assert.equal(rows[0].access,'headline/snippet only');assert.equal(rows[0].publishedAt,'2026-11-27T08:00:00.000Z');
 assert.equal(parseFeed('<feed><entry><title>Atom</title><link href="https://example.org/b"/><updated>2026-11-27T00:00:00Z</updated><summary>text</summary></entry></feed>',source).length,1);
 assert.throws(()=>parseFeed('<!DOCTYPE x [<!ENTITY foo SYSTEM "file:///etc/passwd">]><rss/>',source));assert.throws(()=>parseFeed('<html/>',source));
});
test('conditional requests, source errors and timeouts (simulated transport)',async()=>{
 const result=await discover({...source,etag:'version1'},async(_u,_h,headers)=>{assert.equal(headers?.['If-None-Match'],'version1');return {status:304,text:'',headers:{},url:source.url};});assert.equal(result.unchanged,true);
 await assert.rejects(discover(source,async()=>{throw new Error('HTTP 503');}),/503/);
 await assert.rejects(discover(source,async()=>{throw new DOMException('Timed out','TimeoutError');}),/Timed out/);
});
test('uncertain locations, dates and legal classification remain unknown',()=>{const f=classify(item,source)!;assert.equal(f.urgency,'HIGH');assert.equal(f.confidence,'Unverified lead');assert.equal(f.incident_time,null);assert.equal(f.voting_center,null);assert.match(f.legal_status,/Unverified/);assert.equal(findingSchema.safeParse(f).success,true);assert.equal(classify({...item,title:'Unrelated news',text:'No geographic mention'},source),null);assert.equal(publicationTime('2026-11-27 08:00:00'),null);assert.equal(findingSchema.safeParse({...f,municipality:'Basco'}).success,false);assert.equal(findingSchema.safeParse({...f,legal_status:'Verified'}).success,false);});
test('SSRF protection rejects unsafe protocols, hosts and IP destinations',()=>{for(const url of ['http://example.org','https://127.0.0.1','https://[::1]','https://localhost','https://foo.internal','https://user:pass@example.org','https://example.org:8443']) assert.throws(()=>validateUrl(url));assert.throws(()=>validateUrl('https://evil.example.org',['example.org']));for(const ip of ['127.0.0.1','10.0.0.1','169.254.169.254','192.168.1.1','::1','::ffff:127.0.0.1','fc00::1'])assert.equal(publicIp(ip),false,ip);assert.equal(publicIp('8.8.8.8'),true);});
test('scheduler requests require an exact dedicated secret and never fall through to dashboard auth',async()=>{process.env.MONITOR_SECRET='s'.repeat(40);assert.equal(schedulerAuthorized(new Request('https://example.org',{headers:{authorization:'Bearer '+'s'.repeat(40)}})),true);for(const authorization of ['','Bearer invalid','Bearer '+'s'.repeat(39)]){const response=await POST(new Request('https://example.org/api/monitor',{method:'POST',headers:{authorization}}));assert.equal(response.status,401);}delete process.env.MONITOR_SECRET;assert.equal(schedulerAuthorized(new Request('https://example.org')),false);});
test('dashboard needs no account; mutations still require the configured browser origin',async()=>{const previous=process.env.APP_ORIGIN;process.env.APP_ORIGIN='https://example.org';try{assert.equal((await dashboardUser(new Request('https://example.org'))).id,'anonymous-dashboard');assert.equal((await dashboardUser(new Request('https://example.org',{headers:{origin:'https://example.org'}}),true)).id,'anonymous-dashboard');await assert.rejects(dashboardUser(new Request('https://example.org',{headers:{origin:'https://evil.example.org'}}),true),/Invalid request origin/);await assert.rejects(dashboardUser(new Request('https://example.org'),true),/Invalid request origin/);}finally{if(previous===undefined)delete process.env.APP_ORIGIN;else process.env.APP_ORIGIN=previous;}});
test('dashboard cannot claim active monitoring before a real scheduled collection',()=>{const c={enabled:true,starts_at:'2026-11-27T00:00Z',ends_at:'2026-11-28T16:00Z',interval_minutes:5};const now=new Date('2026-11-27T09:00Z').valueOf();assert.equal(monitorState(c,[],[],now),'Awaiting scheduled verification');assert.equal(monitorState({...c,enabled:false},[],[],now),'Paused');assert.equal(monitorState(c,[],[],new Date('2026-11-28T16:00Z').valueOf()),'Ended');assert.equal(monitorState({...c,scheduled_verified_at:'2026-11-27T08:00Z'},[],[],now),'Degraded');});
test('CSV guards spreadsheet formulas and escapes quotes',()=>{assert.equal(csvCell('=HYPERLINK("bad")'),'"\'=HYPERLINK(""bad"")"');assert.equal(csvCell('a,b'),'"a,b"');});

test('an unverified scheduler has no invented next-check countdown',()=>{
 const now=new Date('2026-11-28T01:00:00Z').valueOf(),config={enabled:true,starts_at:'2026-11-27T00:00:00Z',ends_at:'2026-11-28T16:00:00Z',interval_minutes:5,last_started_at:null,scheduled_verified_at:null};
 assert.deepEqual(nextCheck(config,now),{at:null,message:'Scheduler not verified'});
 assert.deepEqual(nextCheck({...config,last_started_at:'2026-11-28T00:58:00Z'},now),{at:null,message:'Scheduler not verified'});
 const overdue=nextCheck({...config,last_started_at:'2026-11-28T00:40:00Z',scheduled_verified_at:'2026-11-28T00:40:00Z'},now);
 assert.equal(overdue.at,'2026-11-28T00:45:00.000Z');assert.match(overdue.message,/Overdue/);
});

test('scheduled clock slots ignore manual checks and allow dispatch and refresh latency',()=>{
 const config={enabled:true,starts_at:'2026-11-27T00:00:00Z',ends_at:'2026-11-28T16:00:00Z',interval_minutes:5,scheduled_verified_at:'2026-11-28T05:30:38Z',last_scheduled_started_at:'2026-11-28T05:30:02Z',last_started_at:'2026-11-28T05:34:59Z'};
 const now=(s:string)=>new Date('2026-11-28T'+s+'Z').valueOf();
 assert.deepEqual(nextCheck(config,now('05:34:59')),{at:'2026-11-28T05:35:00.000Z',message:'Expected if scheduler is healthy'});
 assert.equal(nextCheck(config,now('05:35:45')).message,'Awaiting scheduled check');
 assert.match(nextCheck(config,now('05:36:31')).message,/Overdue/);
 assert.equal(nextCheck({...config,lock_until:'2026-11-28T05:37:00Z'},now('05:36:31')).message,'Check in progress');
 assert.equal(monitorState({...config,last_completed_at:'2026-11-28T05:35:30Z'},[],[],now('05:36:31')),'Degraded','recent manual completion cannot conceal a missed scheduled check');
 const legacy={...config,last_scheduled_started_at:undefined};
 assert.equal(nextCheck(legacy,now('05:34:59'),[{trigger_kind:'manual',started_at:config.last_started_at},{trigger_kind:'scheduled',started_at:'2026-11-28T05:30:02Z'}]).at,'2026-11-28T05:35:00.000Z');
});

test('scheduler secret health check validates credentials without starting collection',async()=>{
 const before=process.env.MONITOR_SECRET;process.env.MONITOR_SECRET='x'.repeat(40);
 try {assert.equal((await monitorHealth(new Request('https://example.org/api/monitor'))).status,401);const response=await monitorHealth(new Request('https://example.org/api/monitor',{headers:{authorization:'Bearer '+'x'.repeat(40)}}));assert.equal(response.status,200);assert.deepEqual(await response.json(),{authorized:true,collectionStarted:false});}
 finally{if(before===undefined)delete process.env.MONITOR_SECRET;else process.env.MONITOR_SECRET=before;}
});
