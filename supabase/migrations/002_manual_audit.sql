create table public.audit_log(id bigint generated always as identity primary key,changed_at timestamptz default now(),actor text,entity text,previous jsonb,current jsonb);
alter table public.audit_log enable row level security;
revoke all on public.audit_log from anon,authenticated;
grant select on public.audit_log to authenticated;
create policy team_read on public.audit_log for select to authenticated using(public.is_team());
create function public.audit_settings() returns trigger language plpgsql security definer set search_path=public as $$ begin
 insert into audit_log(actor,entity,previous,current) values('authenticated server operation',TG_TABLE_NAME,to_jsonb(OLD),to_jsonb(NEW));return NEW;
end $$;
create trigger config_audit after update of enabled,starts_at,ends_at,interval_minutes on public.monitor_config for each row execute function public.audit_settings();
create trigger source_audit after insert or update of config,enabled on public.sources for each row execute function public.audit_settings();
create function public.save_operational(p_data jsonb,p_actor text) returns void language plpgsql security definer set search_path=public as $$
declare olddata jsonb;begin
 select to_jsonb(s) into olddata from operational_status s where kind=p_data->>'kind' for update;
 update operational_status set statement=p_data->>'statement',evidence_url=p_data->>'evidence_url',evidence=p_data->>'evidence',valid_until=(p_data->>'valid_until')::timestamptz,verified_at=now() where kind=p_data->>'kind';
 insert into audit_log(actor,entity,previous,current) values(p_actor,'operational_status',olddata,p_data);
end $$;
create function public.manual_report(p_url text,p_publisher text,p_published timestamptz,p_finding jsonb,p_actor text) returns uuid
language plpgsql security definer set search_path=public as $$
declare incident uuid; item uuid; h text;begin
 h:=encode(sha256(convert_to(p_finding::text,'UTF8')),'hex');
 -- Advisory lock serializes duplicate manual submissions, including URL-less reports.
 perform pg_advisory_xact_lock(hashtextextended(coalesce(p_url,h),0));
 if p_url is not null then select incident_id into incident from source_items where canonical_url=p_url; end if;
 if incident is not null then return incident; end if;
 if p_url is null then select incident_id into incident from notifications where event_key='manual:'||h; if incident is not null then return incident;end if;end if;
 insert into incidents(data,needs_review) values(p_finding,true) returning id into incident;
 insert into source_items(canonical_url,publisher,title,published_at,access,fingerprint,incident_id)
   values(coalesce(p_url,'urn:manual:'||h),p_publisher,p_finding->>'summary',p_published,'Manually submitted; not fetched',h,incident)
   on conflict(canonical_url) do update set incident_id=excluded.incident_id returning id into item;
  insert into item_versions(item_id,fingerprint,evidence,title) values(item,h,p_finding->>'evidence',p_finding->>'summary') on conflict do nothing;
 insert into incident_history(incident_id,actor,reason,current) values(incident,p_actor,'Manual intake; supplied URL was not fetched',p_finding);
 insert into notifications(incident_id,event_key,payload) values(incident,'manual:'||h,p_finding||jsonb_build_object('source_url',p_url,'publisher',p_publisher,'published_at',p_published,'incident_id',incident)) on conflict do nothing;
 return incident;
end $$;
revoke all on function public.save_operational(jsonb,text),public.manual_report(text,text,timestamptz,jsonb,text),public.audit_settings() from public,anon,authenticated;
grant execute on function public.save_operational(jsonb,text),public.manual_report(text,text,timestamptz,jsonb,text) to service_role;
grant all on public.audit_log to service_role;
grant usage,select on sequence public.audit_log_id_seq to service_role;
