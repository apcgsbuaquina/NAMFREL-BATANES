-- Apply once to the existing monitor project. Preserves records, settings and Cron.
-- Scheduled checks claim UTC time slots instead of measuring request-arrival gaps.
begin;
alter table public.monitor_config add column if not exists last_scheduled_started_at timestamptz;
update public.monitor_config set last_scheduled_started_at=(
 select max(started_at) from public.runs where trigger_kind='scheduled'
) where id and last_scheduled_started_at is null;

create or replace function public.begin_monitor(p_manual boolean default false) returns jsonb
language plpgsql security definer set search_path=public as $$
declare c monitor_config; token uuid:=gen_random_uuid(); slot_start timestamptz;
begin
 select * into c from monitor_config where id for update;
 if now()>=c.ends_at then
   insert into final_summaries(window_end,snapshot) values(c.ends_at,jsonb_build_object(
    'incidents',coalesce((select jsonb_agg(to_jsonb(i)) from incidents i),'[]'::jsonb),
    'operational_status',coalesce((select jsonb_agg(to_jsonb(s)) from operational_status s),'[]'::jsonb),
    'source_items',coalesce((select jsonb_agg(to_jsonb(s)) from source_items s),'[]'::jsonb),
    'coverage',coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'enabled',s.enabled,'last_success_at',s.last_success_at,'last_error',s.last_error)) from sources s),'[]'::jsonb),
    'last_collection_at',c.last_collection_at)) on conflict do nothing;
   return jsonb_build_object('skip','ended');
 end if;
 if not c.enabled then return jsonb_build_object('skip','paused'); end if;
 if now()<c.starts_at then return jsonb_build_object('skip','before start'); end if;
 if c.lock_until>now() then return jsonb_build_object('skip','locked'); end if;
 slot_start:=date_bin(make_interval(mins=>c.interval_minutes),now(),'1970-01-01 00:00:00+00'::timestamptz);
 if not p_manual and c.last_scheduled_started_at>=slot_start then return jsonb_build_object('skip','not due'); end if;
 update runs set status='abandoned',finished_at=now(),note='Lease expired; reclaimed by subsequent invocation' where status='running';
 update monitor_config set lock_token=token,lock_until=now()+interval '110 seconds',last_started_at=now(),
  last_scheduled_started_at=case when p_manual then c.last_scheduled_started_at else now() end where id;
 insert into runs(id,trigger_kind) values(token,case when p_manual then 'manual' else 'scheduled' end);
 return jsonb_build_object('token',token,'ends_at',c.ends_at);
end $$;
revoke all on function public.begin_monitor(boolean) from public,anon,authenticated;
grant execute on function public.begin_monitor(boolean) to service_role;
commit;
