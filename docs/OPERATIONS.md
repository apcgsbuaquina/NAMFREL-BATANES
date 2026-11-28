# Intake team operations

## Five-minute check lifecycle

Supabase Cron HTTP POST → Vercel secret authentication → SQL enabled/window/due check → database lease → source discovery/extraction → persist URLs and provisional evidence → drain bounded article queue → transactional versions/findings/history/alerts → optional internal webhook → persist run outcome and release lease.

Every successful source has its own timestamp; one failure does not erase other successful collections. An interrupted invocation's lease expires after 110 seconds. A later invocation marks it abandoned and takes a new lease. Source/incident ingestion checks the lease token, expiry, enabled flag and end boundary under a row lock, so an expired collector cannot write over the new owner. Source-check logs are diagnostic and may finish after a pause; pause prevents subsequent incident ingestion. Existing queued notifications may still complete an in-flight delivery. For immediate full shutdown, disable the job and remove the webhook configuration as well as pausing.

Due time is based on last start, preventing duplicate scheduler ticks from doing repeated work. The scheduler's HTTP body contains no keys; the dedicated secret is an Authorization header. Manual Check now is available without sign-in and uses the same lock/window gate; it bypasses only the due interval. No dashboard timer performs collection. The visible dashboard and first page of the check log refresh stored data every 30 seconds; those read-only requests never invoke collection, never mark a scheduled check verified and do not keep the collector alive. Older history pages stay anchored until manually refreshed.

## Dashboard access

The dashboard and all its controls are intentionally available without an account. Anyone who can reach the URL can read and edit reports, update sources, change monitoring controls or submit a check. Origin checks reject cross-site browser submissions; they do not authenticate users or stop a direct client from supplying an Origin header. Audit entries use `anonymous-dashboard`, with no claim of individual identity. Server credentials and the scheduler secret remain private, and direct anonymous database access remains denied by RLS.

## Installing the scheduler

Resume enables the database gate only. It does not create a Supabase Cron job. In Controls, Automatic five-minute checks lists the two required Vault values and provides copyable installer SQL. Run it once through your project SQL editor, then verify a real scheduled run and its HTTP result. Until that happens, Next expected reads Scheduler not verified. An already verified but overdue check keeps its past due time instead of continually moving forward.

## Reading the dashboard

- **Paused:** database configuration disabled. **Ended:** exclusive end boundary passed. **Awaiting scheduled verification:** enabled but no real scheduled collection has completed. **Enabled:** scheduled collection verified and recent. **Degraded:** scheduled operation verified but active-source errors, stale checks, or a degraded last run exist. Disabled priority sources remain explicit coverage gaps even when working sources are healthy.
- Last collection means at least one discovery/advisory request succeeded (including conditional 304), not that an incident occurred or every underlying article was retrieved.
- Official election schedule, NAMFREL deployment, boat travel and materials/results transport are separate manually verified scopes. Each needs a source URL, supporting evidence and expiry. An undated/no-gale page does not establish safe passage or an actual boat departure.
- Automated rule classifications are provisional unverified leads or advisories. A credible allegation remains an allegation. High urgency never raises confidence. Only manual review can set confirmed confidence, specific locations, incident times, resolved/debunked status or verified legal context.
- Incident time remains unknown unless supported. Publication and discovery times are separate. A republished older incident requires correcting its incident time and linking evidence to its existing incident; it must not be described as a newly occurring event based on discovery alone.

## Check log and unflagged reports

Open **Check log** in the navigation to see persisted source requests and report assessments. Filter by source, result or review type; search titles/URLs, and page through the full history in batches of 50. A history timestamp anchors pagination so newly arriving checks do not move earlier pages. Pending articles are a current view of discovered queue entries that have not had a full-content retrieval attempt.

- **Flagged for review:** an automatic category matched, or an existing finding changed and needs review. This is not confirmation. A flagged snippet can also show that the full article was inaccessible.
- **No finding detected:** the full extracted text was screened without a matching Batanes monitoring category. It is not proof that no incident occurred.
- **Limited content:** only a headline/snippet was available, so no neutral/full-report assessment is asserted.
- **Collection failed:** retrieval failed and available evidence did not produce a flag. This is a coverage gap, not a neutral report.
- **Source collected / Unchanged:** a source endpoint or conditional request succeeded. Reading a feed/listing does not mean every linked article was read. Individual report reviews appear separately.
- **Awaiting full report:** a discovered link is queued and has not had a full article attempt. It is not marked checked or neutral.
- **Outcome not recorded:** older article-check history did not retain a screening outcome or URL; it is shown without inventing a retrospective assessment.

Check time is shown in Philippine time, separately from publication time in row details. Details include content access, the reason for the label, meaningful-change state and retrieval limitations. Suspicious/unsupported search links are defanged. No new incidents or alerts are created merely to list an unflagged report.

The existing `source_checks` table stores bounded, validated version-1 JSON metadata in its text `detail` field and explicit report-result statuses in `status`. This requires no database migration and preserves older plaintext rows. Source-success rows keep `status='success'`, so scheduled-check verification remains compatible. The previous raw log preview in Sources now links to the complete log.

## Review workflow

1. Inspect evidence links and access limitation. Headline/snippet-only findings require reading the publisher through authorized normal access. Do not bypass access restrictions. Suspected phishing categories display defanged URLs; do not open those links, test accounts or obtain leaked data.
2. Edit the structured finding fields in incident detail. Enter source-supported municipality/barangay/voting center/precinct only with `location_evidence`; leave unknowns null and use `Batanes — specific location unverified`. Transport fields retain route, ports, affected island/municipality and departure date independently.
3. Set urgency, a short reason, confidence, assertion status, record type, operational impact, next verification step and supporting evidence. Supported legal context must cite a current official COMELEC issuance. Without that, keep `legal_status` explicitly unverified and `legal_url=null`. The software validates structure/domain, but a human must check applicability, currentness and ban periods. No statute lookup is treated as proof of guilt.
4. Supply a correction reason. The previous and new values are recorded. A subsequent source version preserves reviewed conclusions and marks the incident for re-review. Source retrieval verification time and manual finding verification time are distinct.
5. To corroborate reports, use “Link another report” with the exact source item UUID from another detail. Confirm that it is the same event with evidence; shared words/locations alone do not justify merging. A source-only old record is resolved as manually consolidated when its last source is moved; historical alerts/history are retained.
6. Use manual intake for reports received outside the registry. Provide publisher/received channel, publication time if known and necessary evidence. Links are validated syntactically and stored without requests. URL-less reports retain a synthetic internal source identifier plus publisher and versioned evidence. Do not enter passwords, OTPs, unnecessary personal names or leaked records.

The JSON editor exposes all required fields so reviewers can preserve unknowns precisely. Its two quick selectors help set urgency/category. Summary/evidence are required when manually submitting. The dashboard never seeds example incidents. Tests use an isolated temporary PostgreSQL directory and fixture domains only.

## Handover and final register

CSV export includes publisher publication times separately from incident time and guards spreadsheet formula injection. The server pages through records, with a 20,000-record cap that fails visibly rather than silently truncating. Supabase's default 1,000-row API limit may further limit individual dashboard sections; CSV/handover paginate.

Copy handover includes urgency totals, separate operational states, evidence, sources, next actions and coverage failures. The first authenticated scheduler call at or after the end saves an immutable `final_summaries` snapshot of incidents, source reports, operational statuses and source coverage; repeated calls do not duplicate it. The Controls tab then copies that final snapshot. Corrections after the snapshot are retained in the live register but do not rewrite the historical snapshot. If the scheduler was disabled before the end, resume its job for one authenticated post-window call or use the authorized endpoint to finalize; no collection occurs after the end.

## Troubleshooting

| Symptom | Check / remedy |
|---|---|
| Configuration screen | Supabase project URL or server secret key absent at build time; set and rebuild |
| Sign-in screen still appears | Verify the latest no-sign-in commit is deployed. If it is a Vercel-branded login, that is separate platform deployment protection |
| Unable to load incident register / schema error | Run `npm.cmd run diagnose`; it reports safe database error codes and checks the same queries as the dashboard. PostgreSQL 42703 means a requested column does not exist; deploy the latest app and verify migration compatibility |
| Writes return origin error | `APP_ORIGIN` must exactly match current production origin; preview deployments need their own correct environment |
| 401 scheduler response | Vault secret must exactly equal Vercel secret, at least 32 characters; inspect whether response is application JSON or platform protection HTML |
| Cron says succeeded, no run | Inspect `net._http_response`, not just SQL scheduling result; check endpoint URL, DNS, protection and Vercel logs |
| Overdue with alternating five-/ten-minute gaps | Apply migration 003. The original exact elapsed-time gate could skip Cron requests arriving a second earlier than the previous tick. The replacement claims UTC interval slots; manual checks no longer shift them. See `docs/SCHEDULER-TIMING.md`. The dashboard allows 90 seconds for dispatch/refresh and recognizes an active lease, while retaining genuinely overdue timestamps |
| `skip: paused`, `before start`, `not due`, `ended`, `locked` | Expected gate; inspect config/last run/lease rather than repeatedly calling |
| Stuck running | Lease auto-expires. Next eligible check reclaims it. Investigate duration/DB/network rather than manually stealing active locks |
| Source HTTP error, robots unavailable, no selector | Listed as a coverage gap. Test adapter, follow access policy, update narrow selector only after inspection; use manual intake meanwhile |
| PAGASA weekly HTML says extraction too short | The HTML forecast is empty while the official PDF has the bulletin. Deploy the PDF reader and change only `pagasa-weekly` to `https://pubfiles.pagasa.dost.gov.ph/tamss/weather/outlook.pdf` with allowed host `pubfiles.pagasa.dost.gov.ph`. The bundled worker reads PDF text or performs local OCR; no API key is needed. Missing dates, stale validity, low OCR quality, changed page count or an 18-second processing timeout remain coverage gaps |
| Listing works but no incidents | Many reports are unrelated. Review source register/queue and provisional relevance filter; no incident is fabricated to fill the register |
| Old or missed articles | Persistent queue revisits survive restarts; feeds/listings have limited windows. Add supported search/API or manual source evidence for reports outside them |
| No external alert | Channel must be configured; only HIGH/CRITICAL eligible. Inspect history, receiver acknowledgement and queued/uncertain/sending state |
| Article timeout/source retry | Six-second HTTP timeout, one retry; future checks retry via durable queue. 403/429 are not aggressively retried; next invocation waits normal interval |
| No final snapshot | Leave Cron installed until one post-window request completes. Endpoint still enforces end and will only finalize |

No article/feed content is executable instructions. HTML is parsed as text; no retrieved scripts run, and no AI tool is asked to follow source instructions. User-facing content uses React text escaping. Do not add broad arbitrary URL fetching to manual intake.

## Shutdown and retention

Pause in Controls, then apply `supabase/shutdown.sql` to unschedule `batanes-monitor`. Confirm `cron.job` no longer contains it. Revoke/rotate the dedicated secret in Vercel and Vault if retiring; remove the webhook/token. Do not delete the incident register to stop monitoring. Export the handover/final register and arrange retention/access with the team.

For longer operation, set a team-approved retention policy, archive necessary version/history records, monitor Supabase size/egress and Vercel runtime, and review enabled sources/credentials. No automatic deletion of evidence is implemented. There is no per-user access to revoke in this mode. Supabase team membership does not restrict the server routes. To restrict access later, implement authentication or an intentional deployment-level access policy.
