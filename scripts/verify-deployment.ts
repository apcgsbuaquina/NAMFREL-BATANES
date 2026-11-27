import assert from 'node:assert/strict';
import {db,checked} from '../src/lib/db';
const origin=process.env.APP_ORIGIN;if(!origin?.startsWith('https://'))throw new Error('Set APP_ORIGIN to the deployed production HTTPS origin');
const base=new URL(origin);const client=db();
// Deliberately do not invoke the scheduler with its secret: this verifies a Cron-produced run.
const denied=await fetch(new URL('/api/monitor',base),{method:'POST',signal:AbortSignal.timeout(10000)});
assert.equal(denied.status,401,'Unauthenticated scheduler request must be rejected');
const publicData=await fetch(new URL('/api/dashboard',base),{signal:AbortSignal.timeout(10000)});assert.equal(publicData.status,200,'Dashboard API must load without sign-in');
const cfg=checked(await client.from('monitor_config').select('*').single()).data;
assert.ok(cfg.scheduled_verified_at,'No successful scheduled collection is recorded. Wait for actual Supabase Cron execution.');
const run=checked(await client.from('runs').select('*').eq('trigger_kind','scheduled').in('status',['completed','degraded']).gt('collected',0).order('finished_at',{ascending:false}).limit(1).single()).data;
const checks=checked(await client.from('source_checks').select('source_id,status').eq('run_id',run.id).eq('status','success')).data??[];
assert.ok(checks.length,'Scheduled run must contain actual successful source results');
const items=checked(await client.from('source_items').select('id',{count:'exact',head:true})).count;
console.log(JSON.stringify({verification:'Actual deployed endpoint and persisted scheduled run',run:run.id,finished_at:run.finished_at,sources:checks.map(s=>s.source_id),storedReports:items,failures:run.failures},null,2));
if(process.env.ALERT_WEBHOOK_URL){const sent=checked(await client.from('notifications').select('id,delivered_at').eq('delivery_status','sent').limit(1)).data;console.log(sent?.length?'Webhook has an acknowledged delivery; confirm content at recipient.':'External channel configured, but no acknowledged delivery exists. Delivery test remains incomplete.');}
