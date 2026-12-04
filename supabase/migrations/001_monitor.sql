-- Isolated Supabase project only. Run as postgres in the SQL editor.
create extension if not exists pgcrypto;
create table public.team_members(user_id uuid primary key references auth.users(id) on delete cascade);
create function public.is_team() returns boolean language sql stable security definer set search_path=public as $$ select exists(select 1 from team_members where user_id=auth.uid()) $$;
create table public.monitor_config(
 id boolean primary key default true check(id), enabled boolean not null default false,
 starts_at timestamptz not null default now(), ends_at timestamptz not null default '2026-11-28 16:00:00+00',
 interval_minutes int not null default 5 check(interval_minutes between 1 and 60),
 last_started_at timestamptz, lock_token uuid, lock_until timestamptz,
 last_completed_at timestamptz, last_collection_at timestamptz, scheduled_verified_at timestamptz,
 check(ends_at>starts_at));
-- Fresh archive installations must also work after the historical end date.
-- Monitoring still defaults to paused; existing installations are unchanged.
insert into public.monitor_config(id,starts_at) values(true,least(now(),'2026-11-27 16:00:00+00'::timestamptz));
create table public.sources(id text primary key, config jsonb not null, enabled boolean not null default false,
 etag text, last_modified text, last_checked_at timestamptz, last_success_at timestamptz, last_error text);
create table public.runs(id uuid primary key, trigger_kind text not null, started_at timestamptz not null default now(),
 finished_at timestamptz, status text not null default 'running', collected int not null default 0, failures int not null default 0, note text);
create table public.source_checks(id bigint generated always as identity primary key, run_id uuid references runs(id),
 source_id text references sources(id), checked_at timestamptz default now(), status text not null, detail text);
create table public.collection_queue(id uuid primary key default gen_random_uuid(), source_id text references sources(id),
 url text not null, title text not null, snippet text, published_at timestamptz, last_checked_at timestamptz,
 last_error text, attempts int not null default 0, priority int not null default 0, unique(source_id,url));
create table public.incidents(id uuid primary key default gen_random_uuid(), data jsonb not null,
 first_discovered_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 last_verified_at timestamptz, reviewed_at timestamptz, needs_review boolean not null default true);
create table public.source_items(id uuid primary key default gen_random_uuid(), source_id text references sources(id),
 canonical_url text not null unique, publisher text not null, title text not null, published_at timestamptz,
 first_discovered_at timestamptz not null default now(), last_seen_at timestamptz not null default now(),
 last_verified_at timestamptz not null default now(), access text not null, fingerprint text not null,
 incident_id uuid references incidents(id));
create table public.item_versions(id uuid primary key default gen_random_uuid(), item_id uuid not null references source_items(id),
 fingerprint text not null, evidence text not null, title text not null, observed_at timestamptz not null default now(), unique(item_id,fingerprint));
create table public.incident_history(id bigint generated always as identity primary key, incident_id uuid references incidents(id),
 changed_at timestamptz not null default now(), actor text not null, reason text not null, previous jsonb, current jsonb not null);
create table public.notifications(id uuid primary key default gen_random_uuid(), incident_id uuid references incidents(id),
 event_key text not null unique, created_at timestamptz not null default now(), payload jsonb not null,
 delivery_status text not null default 'dashboard only', delivered_at timestamptz, detail text);
create table public.operational_status(kind text primary key check(kind in ('election','deployment','boat','materials')),
 statement text not null default 'Unverified', evidence_url text, evidence text, verified_at timestamptz, valid_until timestamptz);
insert into public.operational_status(kind) values('election'),('deployment'),('boat'),('materials');
create table public.final_summaries(id uuid primary key default gen_random_uuid(), window_end timestamptz not null unique,
 created_at timestamptz not null default now(), snapshot jsonb not null);
create index queue_due on public.collection_queue(last_checked_at nulls first);
create index incidents_updated on public.incidents(updated_at desc);

create function public.begin_monitor(p_manual boolean default false) returns jsonb
language plpgsql security definer set search_path=public as $$
declare c monitor_config; token uuid:=gen_random_uuid();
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
 if not p_manual and c.last_started_at>now()-make_interval(mins=>c.interval_minutes) then return jsonb_build_object('skip','not due'); end if;
 update runs set status='abandoned', finished_at=now(), note='Lease expired; reclaimed by subsequent invocation' where status='running';
 update monitor_config set lock_token=token,lock_until=now()+interval '110 seconds',last_started_at=now() where id;
 insert into runs(id,trigger_kind) values(token,case when p_manual then 'manual' else 'scheduled' end);
 return jsonb_build_object('token',token,'ends_at',c.ends_at);
end $$;

create function public.ingest_report(p_token uuid,p_source text,p_item jsonb,p_hash text,p_finding jsonb) returns text
language plpgsql security definer set search_path=public as $$
declare si source_items; v uuid; incident uuid; olddata jsonb; already boolean;
begin
 -- Row lock fences every write against a reclaimed lease and shutdown.
 perform 1 from monitor_config where id and enabled and lock_token=p_token and lock_until>now() and ends_at>now() for update;
 if not found then raise exception 'Inactive lease'; end if;
 select * into si from source_items where canonical_url=p_item->>'url' for update;
 if found then
   update source_items set last_seen_at=now(),last_verified_at=now() where id=si.id;
   if si.fingerprint=p_hash then return 'unchanged'; end if;
 else
   insert into source_items(source_id,canonical_url,publisher,title,published_at,access,fingerprint)
    values(p_source,p_item->>'url',p_item->>'publisher',p_item->>'title',nullif(p_item->>'publishedAt','')::timestamptz,p_item->>'access',p_hash) returning * into si;
 end if;
 select exists(select 1 from item_versions where item_id=si.id and fingerprint=p_hash) into already;
 if already then return 'previously seen version'; end if;
 insert into item_versions(item_id,fingerprint,evidence,title) values(si.id,p_hash,p_item->>'text',p_item->>'title') returning id into v;
 update source_items set fingerprint=p_hash,title=p_item->>'title',published_at=nullif(p_item->>'publishedAt','')::timestamptz,access=p_item->>'access' where id=si.id;
 incident:=si.incident_id;
 if p_finding is null and incident is not null then
   select data into olddata from incidents where id=incident;
   p_finding:=olddata||jsonb_build_object('classification_state','Source changed and relevance is unclear; manual review required','evidence',left(p_item->>'text',2000));
 end if;
 if p_finding is null then return 'saved; no relevant finding'; end if;
 if incident is null then
   insert into incidents(data) values(p_finding) returning id into incident;
   update source_items set incident_id=incident where id=si.id;
   insert into incident_history(incident_id,actor,reason,current) values(incident,'collector','New provisional finding',p_finding);
 else
   select data into olddata from incidents where id=incident for update;
   update incidents set data=case when reviewed_at is null then p_finding||jsonb_build_object('status','Updated') else data end,needs_review=true,updated_at=now() where id=incident;
   insert into incident_history(incident_id,actor,reason,previous,current) values(incident,'collector','Source changed; manual findings preserved if reviewed',olddata,p_finding);
 end if;
 insert into notifications(incident_id,event_key,payload) values(incident,v::text,p_finding||jsonb_build_object('source_url',p_item->>'url','published_at',p_item->>'publishedAt','observed_at',now(),'incident_id',incident)) on conflict do nothing;
 return 'finding saved';
end $$;

create function public.finish_monitor(p_token uuid,p_collected int,p_failures int,p_note text default null) returns boolean
language plpgsql security definer set search_path=public as $$
begin
 perform 1 from monitor_config where id and lock_token=p_token and lock_until>now() for update;
 if not found then return false; end if;
 update runs set finished_at=now(),collected=p_collected,failures=p_failures,status=case when p_failures>0 then 'degraded' else 'completed' end,note=p_note where id=p_token;
 update monitor_config set last_completed_at=now(),last_collection_at=case when p_collected>0 then now() else last_collection_at end,
 scheduled_verified_at=case when p_collected>0 and (select trigger_kind='scheduled' from runs where id=p_token) then now() else scheduled_verified_at end,
 lock_token=null,lock_until=null where id;
 return true;
end $$;

create function public.review_incident(p_id uuid,p_data jsonb,p_reason text,p_actor text) returns void
language plpgsql security definer set search_path=public as $$
declare olddata jsonb;
begin
 select data into olddata from incidents where id=p_id for update;
 if not found then raise exception 'Incident not found'; end if;
 update incidents set data=p_data,reviewed_at=now(),last_verified_at=now(),needs_review=false,updated_at=now() where id=p_id;
 insert into incident_history(incident_id,actor,reason,previous,current) values(p_id,p_actor,p_reason,olddata,p_data);
end $$;
create function public.link_report(p_item uuid,p_incident uuid,p_actor text,p_reason text) returns void
language plpgsql security definer set search_path=public as $$
declare old_id uuid; d jsonb;
begin
 select incident_id into old_id from source_items where id=p_item for update;
 if not found then raise exception 'Report not found'; end if;
 select data into d from incidents where id=p_incident for update;
 if not found then raise exception 'Incident not found'; end if;
 update source_items set incident_id=p_incident where id=p_item;
 insert into incident_history(incident_id,actor,reason,current) values(p_incident,p_actor,'Linked source with manual evidence: '||p_reason,d);
 if old_id is not null and old_id<>p_incident and not exists(select 1 from source_items where incident_id=old_id) then
   update incidents set data=data||jsonb_build_object('status','Resolved','operational_impact','Manually consolidated into incident '||p_incident),updated_at=now() where id=old_id;
   insert into incident_history(incident_id,actor,reason,current) select id,p_actor,'Consolidated source into '||p_incident,data from incidents where id=old_id;
 end if;
end $$;

-- Only allowlisted authenticated users may read. All writes use validated server endpoints.
do $$ declare t text; begin
 foreach t in array array['team_members','monitor_config','sources','runs','source_checks','collection_queue','incidents','source_items','item_versions','incident_history','notifications','operational_status','final_summaries'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('revoke all on public.%I from anon, authenticated',t);
 if t<>'team_members' then
 execute format('grant select on public.%I to authenticated',t);
 execute format('create policy team_read on public.%I for select to authenticated using (public.is_team())',t);
 end if;
 end loop;
end $$;
revoke all on function public.is_team() from public;
grant execute on function public.is_team() to authenticated,service_role;
revoke all on function public.begin_monitor(boolean),public.ingest_report(uuid,text,jsonb,text,jsonb),public.finish_monitor(uuid,int,int,text),public.review_incident(uuid,jsonb,text,text),public.link_report(uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.begin_monitor(boolean),public.ingest_report(uuid,text,jsonb,text,jsonb),public.finish_monitor(uuid,int,int,text),public.review_incident(uuid,jsonb,text,text),public.link_report(uuid,uuid,text,text) to service_role;
grant all on all tables in schema public to service_role;
grant usage,select on all sequences in schema public to service_role;
