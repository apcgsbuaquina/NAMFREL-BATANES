import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {PGlite} from '@electric-sql/pglite';
import {classify} from '../src/lib/classify';
import {fingerprint} from '../src/lib/collection';
import type {Item} from '../src/lib/types';
import {dashboardQueries} from '../src/lib/dashboard-data';
import {encodeCheckDetail} from '../src/lib/check-log';

test('PostgreSQL engine integration: persistence, RLS, lease fencing, versions, corrections and end enforcement (isolated fixtures)',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'batanes-db-test-'));let p=new PGlite(dir);
 try {
 await p.exec(`create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;grant usage on schema auth to authenticated;grant execute on function auth.uid() to authenticated;`);
 for(const name of ['001_monitor.sql','002_manual_audit.sql']){const sql=await readFile('supabase/migrations/'+name,'utf8');await p.exec(sql.replace('create extension if not exists pgcrypto;',''));}
 const timingSql=await readFile('supabase/migrations/003_scheduler_slots.sql','utf8');
 assert.equal((await readFile('public/scheduler-timing-fix.sql','utf8')).trim(),timingSql.trim(),'dashboard repair download must match the tested migration');
 await p.exec("insert into runs(id,trigger_kind,started_at,finished_at,status) values(gen_random_uuid(),'scheduled',now()-interval '2 hours',now()-interval '119 minutes','completed'),(gen_random_uuid(),'manual',now()-interval '1 hour',now()-interval '59 minutes','completed')");
 await p.exec(timingSql);await p.exec(timingSql);
 assert.equal((await p.query<any>("select last_scheduled_started_at=(select max(started_at) from runs where trigger_kind='scheduled') as correct from monitor_config")).rows[0].correct,true,'repeatable migration backfills from real scheduled history, not manual history');
 // Exercise every dashboard table/sort combination against actual PostgreSQL columns.
 // This catches the operational_status.id regression that permissive HTTP mocks missed.
 for(const {table,order,limit} of dashboardQueries) await p.query(`select * from public."${table}" order by "${order}" desc limit ${limit}`);
 const scalar=async(sql:string,args:unknown[]=[])=>Object.values((await p.query<any>(sql,args)).rows[0])[0] as any;
 await p.exec(`update monitor_config set enabled=true,starts_at=now()-interval '1 hour',ends_at=now()+interval '1 day';insert into sources(id,config,enabled)values('fixture','{}',true);`);
 const token=(await scalar('select begin_monitor(false)')).token;assert.ok(token);
 assert.equal((await scalar('select begin_monitor(false)')).skip,'locked');
 const item:Item={url:'https://example.org/test-only',title:'SIMULATED Batanes phishing report',text:'SIMULATED: Batanes phishing report for database tests only.',publisher:'TEST FIXTURE',publishedAt:'2026-11-27T00:00:00Z',access:'full content'};
 const finding=classify(item,{scope:'Batanes'})!;
 const ingest=async(t=token,i=item,f:any=finding)=>scalar('select ingest_report($1,$2,$3::jsonb,$4,$5::jsonb)',[t,'fixture',JSON.stringify(i),fingerprint(i.title+' '+i.text),f===null?null:JSON.stringify(f)]);
 assert.equal(await ingest(),'finding saved');assert.equal(await ingest(),'unchanged');
 assert.equal(await scalar('select count(*)::int from incidents'),1);assert.equal(await scalar('select count(*)::int from notifications'),1);
 const changed={...item,text:item.text+' Meaningfully changed evidence: fraudulent forms.'};assert.equal(await ingest(token,changed),'finding saved');
 assert.equal(await scalar('select count(*)::int from item_versions'),2);assert.equal(await scalar('select count(*)::int from notifications'),2);
 await ingest(token,{...changed,text:'SIMULATED: correction removes prior geographic relevance.'},null);
 assert.equal(await scalar('select needs_review from incidents limit 1'),true);
 assert.equal(await scalar('select count(*)::int from notifications'),3);
 const id=await scalar('select id from incidents limit 1');
 const reviewed={...finding,urgency:'LOW',status:'Resolved',summary:'SIMULATED corrected finding'};
 await p.query('select review_incident($1,$2::jsonb,$3,$4)',[id,JSON.stringify(reviewed),'Synthetic correction test','test reviewer']);
 await ingest(token,{...changed,text:changed.text+' Another source correction.'});
 assert.equal(await scalar("select data->>'summary' from incidents where id=$1",[id]),reviewed.summary);assert.equal(await scalar('select needs_review from incidents where id=$1',[id]),true);
 // Similar wording and same location do not auto-merge distinct URLs.
 await ingest(token,{...item,url:'https://example.org/separate-incident'});
 assert.equal(await scalar('select count(*)::int from incidents'),2);
 const priorAlerts=await scalar('select count(*)::int from notifications');
 assert.equal(await ingest(token,{...item,url:'https://example.org/no-finding',title:'SIMULATED unrelated report',text:'SIMULATED: unrelated news without an applicable geographic category.'},null),'saved; no relevant finding');
 assert.equal(await scalar('select count(*)::int from incidents'),2);assert.equal(await scalar('select count(*)::int from notifications'),priorAlerts);
 const logDetail=encodeCheckDetail({v:1,scope:'report',outcome:'no_finding',url:'https://example.org/no-finding',title:'SIMULATED unflagged report',publisher:'TEST FIXTURE',access:'full content',reason:'SIMULATED automated screening result, not a verified all-clear.'});
 await p.query('insert into source_checks(run_id,source_id,status,detail) values($1,$2,$3,$4)',[token,'fixture','report no finding',logDetail]);
 assert.equal(await scalar("select count(*)::int from source_checks where status='report no finding'"),1);
 assert.equal(await scalar("select detail::jsonb->>'outcome' from source_checks where status='report no finding'"),'no_finding');
 assert.equal(await scalar('select finish_monitor($1,1,1,null)',[token]),true);
 assert.ok(await scalar('select scheduled_verified_at from monitor_config'));
 assert.equal((await scalar('select begin_monitor(false)')).skip,'not due');
 // Freeze SQL time and reproduce late arrival in the preceding slot. A full
 // elapsed-interval gate skipped this; each new UTC slot must still be admitted.
 await p.exec('begin');
 for(const minutes of [1,5,7,60]){
  await p.query(`update monitor_config set interval_minutes=$1,last_started_at=now(),last_scheduled_started_at=date_bin(make_interval(mins=>$1),now(),'1970-01-01'::timestamptz)-interval '1 microsecond'`,[minutes]);
  const scheduled=(await scalar('select begin_monitor(false)')).token;assert.ok(scheduled,`new ${minutes}-minute slot must run despite arrival jitter`);
  await p.query('select finish_monitor($1,1,0,null)',[scheduled]);
  assert.equal((await scalar('select begin_monitor(false)')).skip,'not due','completed duplicate in the same slot is suppressed');
  const cadence=await scalar('select last_scheduled_started_at from monitor_config');
  const manual=(await scalar('select begin_monitor(true)')).token;assert.ok(manual);
  assert.deepEqual(await scalar('select last_scheduled_started_at from monitor_config'),cadence,'manual check preserves scheduled cadence');
  await p.query('select finish_monitor($1,1,0,null)',[manual]);
 }
 await p.exec('update monitor_config set interval_minutes=5;commit');
 // Separate engine instance reopens on-disk database and sees prior state.
 await p.close();p=new PGlite(dir);assert.equal(await scalar('select count(*)::int from incidents'),2);
 const newer=(await scalar('select begin_monitor(true)')).token;
 await p.exec("update monitor_config set lock_until=now()-interval '1 second'");
 await assert.rejects(ingest(newer,{...item,text:'Expired lease write'}),/Inactive lease/);
 const replacement=(await scalar('select begin_monitor(true)')).token;assert.ok(replacement);assert.notEqual(newer,replacement);
 assert.equal(await scalar('select finish_monitor($1,1,0,null)',[newer]),false);
 assert.equal(await scalar("select status from runs where id=$1",[newer]),'abandoned');
 await p.query('select finish_monitor($1,1,0,null)',[replacement]);
 const manual1=await scalar('select manual_report(null,$1,null,$2::jsonb,$3)',['TEST ONLY',JSON.stringify(finding),'reviewer']);
 const manual2=await scalar('select manual_report(null,$1,null,$2::jsonb,$3)',['TEST ONLY',JSON.stringify(finding),'reviewer']);assert.equal(manual1,manual2);
 assert.equal(await scalar("select count(*)::int from source_items where canonical_url like 'urn:manual:%'"),1);
 // RLS under real PostgreSQL role evaluation, with simulated Supabase auth context.
 const member='00000000-0000-4000-8000-000000000001',outsider='00000000-0000-4000-8000-000000000002';
 await p.exec(`insert into auth.users values('${member}'),('${outsider}');insert into team_members values('${member}');`);
 await p.exec('set role anon');await assert.rejects(p.query('select * from incidents'),/permission denied/);await p.exec('reset role');
 await p.exec(`set role authenticated;set "request.jwt.claim.sub"='${outsider}'`);assert.equal(await scalar('select count(*)::int from incidents'),0);
 await assert.rejects(p.query('select begin_monitor(false)'),/permission denied/);await assert.rejects(p.query("insert into incidents(data) values('{}')"),/permission denied/);
 await p.exec(`set "request.jwt.claim.sub"='${member}'`);assert.equal(await scalar('select count(*)::int from incidents'),3);await assert.rejects(p.query('select * from team_members'),/permission denied/);await p.exec('reset role');
 await p.exec("update monitor_config set starts_at=now()-interval '1 day',ends_at=now()-interval '1 second',enabled=false");
 assert.equal((await scalar('select begin_monitor(false)')).skip,'ended');assert.equal((await scalar('select begin_monitor(true)')).skip,'ended');assert.equal(await scalar('select count(*)::int from final_summaries'),1);
 assert.equal(await scalar("select jsonb_array_length(snapshot->'incidents') from final_summaries"),3);
 }finally {await p.close();await rm(dir,{recursive:true,force:true});}
});
