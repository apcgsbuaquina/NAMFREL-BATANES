import {test,mock} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {renderToStaticMarkup} from 'react-dom/server';
import {approvedReports,validateTeamReports,allEvidence,displayTime,submissionVersion} from '../src/lib/team-reports';
import {loadTeamReports} from '../src/lib/team-report-data';
import {PrintReport,TeamTable,ReportDetails} from '../src/components/submission';
import SuppliedPoster from '../src/components/supplied-poster';
import {posterAsset} from '../src/lib/poster-asset';

test('three submitted reports retain one attached update, dates, qualifications and supported transmission channel',()=>{
 const [a,b,c]=approvedReports;assert.equal(approvedReports.length,3);assert.equal(a.updates.length,1);assert.equal(a.logged.time,'02:07');assert.equal(a.updates[0].logged.time,'13:26');
 assert.equal(a.evidence[0].published.date,'2026-11-27');assert.equal(a.evidence[0].published.time,'16:00');assert.equal(a.updates[0].evidence[0].published.time,'11:00');
 assert.ok(allEvidence(a).every(e=>e.sourceItemId&&e.versionId));assert.equal(b.logged.time,'16:12');assert.equal(c.logged.time,'16:24');assert.match(displayTime(b.logged),/4:12 pm PHT/i);assert.match(displayTime(c.logged),/4:24 pm PHT/i);assert.match(displayTime({date:'2026-11-28',time:null}),/time not recorded/);
 assert.equal(b.evidence[0].published.date,'2026-10-09');assert.equal(c.evidence[0].published.date,'2026-11-26');assert.ok(approvedReports.every(r=>r.occurrence===null));
 assert.match(c.summary,/Viber/);assert.doesNotMatch(c.summary,/SMS|text-message/i);assert.match(c.summary,/Physical originals still required delivery/);assert.ok(c.corrections.some(x=>x.field==='Transmission method'&&/Corrected/.test(x.reason)));assert.ok([b,c].every(r=>r.corrections.some(x=>x.field==='Team logging time'&&x.date==='2026-12-11')));
 assert.match(b.sourceVerification,/not independently reviewed/);assert.match(c.impactVerification,/not established/);
 const duplicate=structuredClone(approvedReports);duplicate[2].code='BATANES-002';assert.throws(()=>validateTeamReports(duplicate));
 const fourth=structuredClone(approvedReports);fourth[1].updates=structuredClone(a.updates);assert.throws(()=>validateTeamReports(fourth));
});
test('curated report materials preserve the release and the supplied poster is image-only',async()=>{
 for(const element of [<TeamTable reports={approvedReports}/>,<PrintReport reports={approvedReports}/>,<SuppliedPoster/>,<ReportDetails report={approvedReports[1]}/>]){
  const html=renderToStaticMarkup(element);assert.doesNotMatch(html,/<form|<textarea|Rosas Marlon/i);
 }
 const html=await readFile('public/submission/final-report.html','utf8');for(const r of approvedReports)assert.match(html,new RegExp(r.code));assert.match(html,/4 December 2026/);assert.match(html,/Viber/);assert.doesNotMatch(html,/Rosas Marlon/);
 const poster=await readFile('public/submission/poster.html','utf8');assert.ok(poster.includes('data:'+posterAsset.mime+';base64'));assert.ok(poster.includes((await readFile('public'+posterAsset.path)).toString('base64')));
 const supplied=renderToStaticMarkup(<SuppliedPoster/>);assert.doesNotMatch(supplied,/<header|<nav|<p>|<h[1-6]/);assert.equal((supplied.match(/<img /g)??[]).length,1);
});
test('single-table setup is repeatable, preserves the archive and denies direct anonymous reads and writes',async()=>{
 const p=new PGlite();try{
  await p.exec("create role anon;create role authenticated;create role service_role bypassrls;create table incidents(id int);insert into incidents values(42);create table monitor_config(enabled boolean,ends_at timestamptz);insert into monitor_config values(false,'2026-11-28T16:00:00Z')");
  const sql=await readFile('supabase/submission-setup.sql','utf8');await p.exec(sql);await p.exec(sql);
  const rows=(await p.query<any>('select * from team_reports order by report_code')).rows;assert.equal(rows.length,3);assert.deepEqual(validateTeamReports(rows.map(r=>r.payload)),approvedReports);assert.ok(rows.every(r=>r.submission_version===submissionVersion));
  assert.equal((await p.query<any>('select count(*)::int as n from incidents')).rows[0].n,1);assert.equal((await p.query<any>('select enabled from monitor_config')).rows[0].enabled,false);
  await p.exec('set role anon');await assert.rejects(p.query('select * from team_reports'),/permission denied/);await assert.rejects(p.query("delete from team_reports"),/permission denied/);await p.exec('reset role');
 }finally{await p.close();}
});
test('database and release-file storage are distinguished without pretending a missing table was imported',async()=>{
 const oldUrl=process.env.NEXT_PUBLIC_SUPABASE_URL,oldKey=process.env.SUPABASE_SERVICE_ROLE_KEY;process.env.NEXT_PUBLIC_SUPABASE_URL='https://example.org';process.env.SUPABASE_SERVICE_ROLE_KEY='TEST_ONLY';
 let available=false;const transport=mock.method(globalThis,'fetch',async()=>available?Response.json(approvedReports.map(payload=>({report_code:payload.code,submission_version:submissionVersion,payload}))):Response.json({code:'PGRST205'},{status:404}));
 try{assert.equal((await loadTeamReports()).storage,'versioned-release');available=true;assert.equal((await loadTeamReports()).storage,'supabase');}
 finally{transport.mock.restore();if(oldUrl===undefined)delete process.env.NEXT_PUBLIC_SUPABASE_URL;else process.env.NEXT_PUBLIC_SUPABASE_URL=oldUrl;if(oldKey===undefined)delete process.env.SUPABASE_SERVICE_ROLE_KEY;else process.env.SUPABASE_SERVICE_ROLE_KEY=oldKey;}
});
