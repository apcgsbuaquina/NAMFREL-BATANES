import {test} from 'node:test';
import assert from 'node:assert/strict';
import {PGlite} from '@electric-sql/pglite';
import {schedulerInstallSql} from '../src/lib/scheduler-sql';

test('Cron install template validates Vault, updates only its named job, and queues bounded HTTP (simulated extensions)',async()=>{
 const pg=new PGlite();
 try {
  // Extension behavior is simulated; no real job, network call or secret is created.
  await pg.exec(`create schema vault;create table vault.decrypted_secrets(name text primary key,decrypted_secret text);
   create schema cron;create table cron.job(jobid bigserial primary key,jobname text unique,schedule text,command text,active boolean default true);
   create function cron.schedule(text,text,text) returns bigint language sql as $$ insert into cron.job(jobname,schedule,command) values($1,$2,$3) on conflict(jobname) do update set schedule=excluded.schedule,command=excluded.command returning jobid $$;
   create function cron.alter_job(bigint,active boolean) returns void language sql as $$ update cron.job set active=$2 where jobid=$1 $$;
   create schema net;create table net.test_requests(id bigserial,url text,headers jsonb,body jsonb,timeout_ms int);
   create function net.http_post(url text,headers jsonb,body jsonb,timeout_milliseconds int) returns bigint language sql as $$ insert into net.test_requests(url,headers,body,timeout_ms) values($1,$2,$3,$4) returning id $$;
   create table public.monitor_config(id boolean,starts_at timestamptz,ends_at timestamptz);
   insert into monitor_config values(true,now()-interval '1 hour',now()+interval '1 hour');
   insert into cron.job(jobname,schedule,command) values('unrelated-job','0 0 * * *','select 1');`);
  const sql=schedulerInstallSql.replace(/^create extension[^\n]*\n/gm,'');
  await assert.rejects(pg.exec(sql),/Add monitor_secret in Vault/);
  await pg.query('insert into vault.decrypted_secrets values($1,$2)',['monitor_secret','SIMULATED_ONLY_'+'x'.repeat(40)]);
  await assert.rejects(pg.exec(sql),/Add monitor_endpoint in Vault/);
  await pg.query('insert into vault.decrypted_secrets values($1,$2)',['monitor_endpoint','https://example.org/api/monitor']);
  await pg.exec(sql);await pg.exec(sql);
  const jobs=(await pg.query<any>("select * from cron.job where jobname='batanes-monitor'")).rows;assert.equal(jobs.length,1);assert.equal(jobs[0].active,true);assert.equal(jobs[0].schedule,'*/5 * * * *');
  await pg.exec(jobs[0].command);
  const request=(await pg.query<any>('select * from net.test_requests')).rows[0];assert.equal(request.url,'https://example.org/api/monitor');assert.equal(request.timeout_ms,105000);assert.match(request.headers.Authorization,/Bearer SIMULATED_ONLY_/);
  await pg.exec("update monitor_config set starts_at=now()-interval '4 days',ends_at=now()-interval '2 days'");await pg.exec(jobs[0].command);assert.equal((await pg.query('select * from net.test_requests')).rows.length,1);
  assert.equal((await pg.query("select * from cron.job where jobname='unrelated-job'")).rows.length,1);
 }finally{await pg.close();}
});
