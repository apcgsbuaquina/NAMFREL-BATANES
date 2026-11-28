# Configure, deploy and activate

The current production dashboard is https://namfrel-batanes.vercel.app/ and real scheduled collection has been verified. The following instructions also support a fresh installation in an isolated Supabase/Vercel project. No subscriptions were purchased.

## 1. Supabase database (no account sign-in)

1. In your own Supabase account create/select the isolated project. Apply `supabase/migrations/001_monitor.sql`, then `002_manual_audit.sql`, then `003_scheduler_slots.sql` through its SQL editor, or use Supabase CLI migrations with a linked new project. Do not repeatedly run the initial migrations on an existing database. Existing installations with 001 and 002 need only 003 for the timing repair.
2. The dashboard opens without sign-in. Supabase Auth invitations, passwords, site/recovery URLs and team membership are no longer required. Anyone who can reach the deployment URL can view reports and use its controls. Edits are recorded as `anonymous-dashboard`; the app does not claim to identify the individual editor.
3. Keep both existing database migrations. Their RLS policies still deny direct anonymous database reads/writes. The server routes intentionally expose dashboard access using a server-only database credential. No anon table grants or public privileged RPC permissions are added. Existing Auth/team tables may remain unused; do not drop them or weaken RLS.
4. Copy `.env.example` to `.env.local`, fill the project URL and server secret key, then run `npm.cmd run seed`. Re-seeding replaces registry config/enabled flags but preserves collection state. Monitoring defaults to paused. The no-sign-in access change needs no migration; the scheduler timing repair requires 003 as described above.

## 2. Environment variables

| Name | Where | Required / purpose |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Vercel build/runtime and local | Required project HTTPS URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Vercel build/runtime and local | Optional legacy variable; unused by the dashboard |
| `SUPABASE_SERVICE_ROLE_KEY` | Server only | Required server-side database reads and writes |
| `MONITOR_SECRET` | Server only and Supabase Vault | Required dedicated random secret, minimum 32 characters |
| `APP_ORIGIN` | Server only and local | Exact origin, e.g. `https://your-project.vercel.app`; no trailing slash; mutation CSRF/origin checks |
| `BRAVE_SEARCH_API_KEY` | Server only, optional | Brave Web Search integration; also enable its source row |
| `ALERT_WEBHOOK_URL` | Server only, optional | An explicitly approved **internal** HTTPS JSON receiver |
| `ALERT_WEBHOOK_TOKEN` | Server only, optional | Receiver bearer token |

Generate `MONITOR_SECRET` using a password manager or `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` on your own machine. Put the resulting value only in server environment configuration and Vault. Never use it as a URL query parameter. Do not commit `.env.local`, tokens, `.vercel` state or logs containing secrets.

There is no AI key: AI is deliberately disabled. No incident information is sent to an AI provider. Only public search terms go to Brave when enabled. External webhook payloads contain the finding, evidence excerpt, location, times and source URL; configure only a destination authorized to receive these reports.

## 3. Vercel

1. Authenticate with `vercel login`, then run `vercel` from this project, choosing **a new project**. Alternatively push to a new private repository and import it in Vercel. Framework is Next.js; build is `npm run build`; default output; Node 24 (pinned in `package.json`).
2. Add required environment variables for Production. The server secret must never have a `NEXT_PUBLIC_` prefix. The old anon/publishable key variable can remain but is no longer needed. Set `APP_ORIGIN` to the exact assigned production origin and redeploy with `vercel --prod`. Changing public variables requires rebuilding.
3. Verify that the production home page and register load without any sign-in. Verify manual intake/review, source controls, CSV and handover work. A dashboard bearer token is not needed. The scheduled endpoint must still return JSON 401 when its dedicated secret is missing.
4. `/api/monitor` uses Node runtime and `maxDuration=120`; its internal work budget is 80 seconds, with a 110-second database lease. Confirm your Vercel plan permits this duration and outbound requests. Normal requests are much shorter. See [Vercel duration configuration](https://vercel.com/docs/functions/configuring-functions/duration).
5. Vercel deployment protection must allow the Cron request to reach `/api/monitor`. App sign-in has been removed. Vercel platform protection is a separate setting; if organizational protection is mandatory, configure its documented machine-access mechanism in the Cron headers instead of disabling protection across unrelated projects. Do not place bypass secrets in URLs. A Vercel 401 HTML response is distinct from this application's JSON 401.

No alternative hosting service was substituted for Vercel. Fresh installations receive their own URL after these steps.

## 4. Source configuration

Run `npm.cmd run probe` on a network allowed to reach the sources. Inspect `artifacts/source-probe.json`. Local success does not prove Vercel egress works; inspect source checks after the first deployed run. The registry contains PNA listings, PAGASA daily/gale HTML, the official PAGASA weekly PDF and Philstar RSS. COMELEC, PCG and NAMFREL candidates are disabled because they lack verified adapters. Batanes local authorities/disaster offices/operators remain manual coverage gaps.

For an existing installation, update only the `pagasa-weekly` source using its current registry entry. Do not re-seed the entire registry if other sources have been customized. No database migration or new environment variable is needed for PDF support. Next's tracing includes the disposable worker, native PDF renderer, local OCR engine and English model in both collection endpoints. No model downloads or persistent filesystem writes occur at runtime. Arbitrary/manual PDF URLs remain unfetched.

Edit sources in the Sources tab, or change `sources/registry.json` and seed it. An edit requires an explicit selector for page content or listing links, and an exact hostname allowlist for source and article URLs. Do not enable arbitrary suspected phishing sites or use a broad page-body selector that incorporates changing navigation/ads. `official` is metadata, not automatic confidence. The optional Brave source requires both a key and enabling its row; it saves snippets and never auto-fetches arbitrary search destinations.

RSS/Atom adapter reads at most 80 entries; listing adapter reads at most 80 links. Up to 12 enabled sources per run, two source workers, one request per host per second within an invocation, four article retrievals, six-second article HTTP timeout, four-second robots timeout, and at most one retry with backoff. Robots blocks/unavailability and unsupported long crawl delays fail closed as coverage gaps. Redirect hosts must be allowlisted; private/reserved addresses are rejected and DNS is pinned.

## 5. Supabase Cron + Vault (works while your computer is closed)

Enable Supabase Cron (`pg_cron`), `pg_net`, and Vault for the isolated project. In the Vault UI create two secrets:

- `monitor_endpoint`: `https://YOUR-PRODUCTION-ORIGIN/api/monitor`
- `monitor_secret`: the exact dedicated `MONITOR_SECRET` configured in Vercel

Use Vault UI so the actual secret is not copied into a SQL migration or SQL query history. Apply `supabase/schedule.sql` once. It creates the named `batanes-monitor` HTTP POST job and sets its schedule to `*/5 * * * *`. Headers carry the dedicated bearer secret. See [Supabase HTTP scheduling with Vault](https://supabase.com/docs/guides/functions/schedule-functions) and [pg_net](https://supabase.com/docs/guides/database/extensions/pg_net).

The endpoint always authenticates first; the database then checks the enabled flag, start/end, due interval and lease under a row lock. The default end is **29 November 2026 at 12:00 a.m. PHT, exclusive** (`2026-11-28T16:00:00Z`), covering all of November 28 through 11:59 p.m. Start defaults to schema creation time and is editable. In the Controls tab save the correct start/end and resume monitoring. Enabling alone does not prove activation.

If you change interval to a value other than five minutes, make the scheduler tick every minute (the endpoint still admits work only at the configured interval), or install a matching schedule:

```sql
select cron.alter_job(
 (select jobid from cron.job where jobname='batanes-monitor'),
 schedule := '* * * * *'
);
```

The Controls tab now includes these Vault instructions and a Copy cron setup SQL button. The installer validates both Vault values and creates or updates only the named job. Resume does not install this job. Until a scheduled collection is verified, the dashboard shows Scheduler not verified instead of an estimated next-check time.

The first scheduled check occurs at the next due tick. Wait for an actual Cron execution; do not substitute clicking Check now. Inspect:

```sql
select jobname,schedule,active from cron.job where jobname='batanes-monitor';
select jobid,status,start_time,end_time,return_message
from cron.job_run_details order by start_time desc limit 10;
select id,status_code,timed_out,error_msg,created
from net._http_response order by created desc limit 10;
select id,trigger_kind,status,finished_at,collected,failures,note
from public.runs order by started_at desc limit 10;
select source_id,status,detail,checked_at
from public.source_checks order by checked_at desc limit 20;
```

`cron.job_run_details = succeeded` can mean only that HTTP was queued. Verify a 2xx HTTP response **and** a finished `trigger_kind='scheduled'` run with at least one successful collection. The dashboard must show that run, source outcomes and the resulting source register/findings. Nonrelevant reports do not create incidents. A successful 304 is a valid collection confirmation. No active banner appears before `scheduled_verified_at` is populated by a completed scheduled collection.

With `.env.local` set to the same production project, run `npm.cmd run verify:deployment`. It tests rejection of unauthorized scheduler requests, dashboard access without login, and persistent scheduled results. It does not fabricate or trigger a scheduled run. Then confirm the same run is visible in the dashboard without login. This verification is **not yet performed** because deployment credentials are missing.

The job keeps calling through one day after the end to create/recover the final snapshot; collection is blocked at the end inside the endpoint. Calls after that day are suppressed by SQL. For a changed monitoring window the SQL reads current config each tick. To stop all scheduled calls immediately, apply `supabase/shutdown.sql`.

## 6. Notifications

Dashboard history is always enabled. For external alerts, provide an explicitly approved internal webhook URL/token in Vercel and redeploy. The receiver must accept JSON POSTs, acknowledge 2xx, and deduplicate the `Idempotency-Key`/payload `id`. It receives HIGH/CRITICAL findings, operational impact, urgency/confidence, evidence, source URL and the next verification step. No alerts have been sent during implementation.

Delivery is bounded to five queued candidates per run. Timeout/non-2xx is marked `uncertain`; no automatic retry can cause silent repeated alerts. The Alerts tab allows a deliberate retry after checking recipient history. An abandoned `sending` record also needs this review. Exactly-once delivery across networks requires recipient idempotency; the app does not claim it can guarantee receipt.

Test in an approved internal channel using a clearly labeled synthetic manual finding, confirm the payload at the receiver, and inspect `delivery_status='sent'`. Keep such tests in a separate test project so the live incident register stays clean. No recipient was configured, so actual external delivery remains untested.

## 7. Costs and completion

At five-minute intervals there are at most **288 checks/day** (plus manual checks and post-window skip calls). The default sources need roughly 6–15 public HTTP requests per run, depending on queue work and conditional responses. No paid search, AI or notification service is required. PostgreSQL storage holds text excerpts capped at 18,000 characters/report version; monitor growth and egress.

- Vercel: free only if your use is eligible and within its plan quotas; organizational use may require a paid plan. Current Pro starts at $20/month plus usage. Confirm your organization's terms and function-duration limits: [Vercel pricing](https://vercel.com/pricing), [Hobby use restrictions](https://vercel.com/docs/plans/hobby).
- Supabase: Free currently $0 within quotas (500 MB DB, inactivity pausing); Pro starts at $25/month. See [Supabase pricing](https://supabase.com/pricing). Nothing was purchased.
- Optional Brave Web Search currently $5/1,000 requests with $5 monthly credits where eligible; 288 requests/day is $1.44/day before credits. See [Brave pricing](https://api-dashboard.search.brave.com/app/plans). It is disabled until you configure it.
- AI: $0, disabled. Webhook: receiver/provider-specific; no channel is configured and no notification charges incurred by this app.

Pricing was checked 27 November 2026 and can change. Activation is complete only after an actual scheduled production collection is persisted and visible to the team.
