update public.monitor_config set enabled=false where id;
select cron.unschedule(jobid) from cron.job where jobname='batanes-monitor';
-- Revoke/rotate MONITOR_SECRET in Vercel and Vault if retiring the monitor.
