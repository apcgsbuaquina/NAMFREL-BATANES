-- First deploy Vercel and configure its secret. Enable pg_cron, pg_net and Vault in Supabase.
create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;
-- In Vault UI create monitor_endpoint = https://YOUR-APP.vercel.app/api/monitor
-- and monitor_secret = the exact server-side MONITOR_SECRET (never put secrets in source).
select cron.schedule('batanes-monitor','* * * * *', $$
 select net.http_post(
  url := (select decrypted_secret from vault.decrypted_secrets where name='monitor_endpoint'),
  headers := jsonb_build_object('Content-Type','application/json','Authorization','Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name='monitor_secret')),
  body := '{}'::jsonb, timeout_milliseconds := 105000
 ) where exists(select 1 from public.monitor_config where id and now() >= starts_at and now() < ends_at + interval '1 day');
$$);
-- A one-minute tick supports any configurable interval; begin_monitor gates collection to five
-- minutes by default. To call HTTP only every five minutes use cron.alter_job below instead.
select cron.alter_job((select jobid from cron.job where jobname='batanes-monitor'),schedule := '*/5 * * * *');
-- When changing interval in dashboard, use '* * * * *' tick or change cron schedule to match.
-- After the end, the first tick snapshots the final register; subsequent calls skip collection.
