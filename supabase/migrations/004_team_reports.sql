-- One new table; does not modify the automated register or monitoring settings.
create table if not exists public.team_reports (
 report_code text primary key check(report_code in ('BATANES-001','BATANES-002','BATANES-003')),
 submission_version text not null,
 payload jsonb not null check(payload->>'code'=report_code),
 encoded_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
alter table public.team_reports enable row level security;
revoke all on public.team_reports from public,anon,authenticated;
grant select,insert,update on public.team_reports to service_role;
-- No public mutation endpoint or anonymous database access is provided.
