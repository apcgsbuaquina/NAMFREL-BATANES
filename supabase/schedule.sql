-- Run once in this monitor project's Supabase SQL editor as postgres.
-- First add monitor_endpoint and monitor_secret in Supabase Vault.
create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;

do $preflight$
begin
 if not exists (select 1 from vault.decrypted_secrets
  where name='monitor_secret' and length(decrypted_secret)>=32) then
  raise exception 'Add monitor_secret in Vault: it must match MONITOR_SECRET in Vercel.';
 end if;
 if not exists (select 1 from vault.decrypted_secrets
  where name='monitor_endpoint' and decrypted_secret ~ '^https://[^[:space:]]+/api/monitor$') then
  raise exception 'Add monitor_endpoint in Vault: https://YOUR-APP.vercel.app/api/monitor';
 end if;
end $preflight$;

select cron.schedule('batanes-monitor','*/5 * * * *', $monitor_job$
 select net.http_post(
  url := (select decrypted_secret from vault.decrypted_secrets where name='monitor_endpoint'),
  headers := jsonb_build_object(
   'Content-Type','application/json',
   'Authorization','Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name='monitor_secret')
  ),
  body := '{}'::jsonb,
  timeout_milliseconds := 105000
 ) where exists (
  select 1 from public.monitor_config
  where id and now()>=starts_at and now()<ends_at+interval '1 day'
 );
$monitor_job$);
select cron.alter_job((select jobid from cron.job where jobname='batanes-monitor'),active:=true);
select jobname,schedule,active from cron.job where jobname='batanes-monitor';

-- Disable: select cron.unschedule(jobid) from cron.job where jobname='batanes-monitor';
-- Other intervals: use a one-minute Cron tick; the endpoint gates work to monitor_config.interval_minutes.
