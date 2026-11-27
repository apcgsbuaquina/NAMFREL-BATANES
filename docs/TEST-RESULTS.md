# Verification results — 27 November 2026

**On-demand collection is working; automatic scheduling is not yet configured.** The monitor is enabled and a real manual collection completed on 28 November 2026. Supabase contains 10 configured source entries. No successful scheduled production invocation or external alert delivery has been verified. The latest successful actual source probe completed at **5:54 p.m. PHT on 27 November 2026** (exact UTC timestamps are in the JSON artifact). This is a source-adapter check, not a scheduled monitoring run.

## Actual live-source adapter tests

These requests used the application HTTP/collection code, including robots checks, public-DNS validation, pinned TLS connections, media-type limits, pacing and timeouts. No agent browsing integration is required by the deployed app. Outbound requests needed a sandbox network exception during development. Vercel egress must still be verified after deployment.

| Exact source | Actual outcome |
|---|---|
| https://www.pna.gov.ph/news/national | Success; 20 article links discovered; sampled underlying article extracted, 3,128 characters |
| https://www.pna.gov.ph/news/provincial | Success; 20 article links discovered; sampled underlying article extracted, 3,418 characters |
| https://www.pagasa.dost.gov.ph/weather | Success; dated daily advisory body extracted; navigation and temperature/image sections excluded |
| https://www.pagasa.dost.gov.ph/weather/weather-outlook-weekly | Success; dated weekly outlook body extracted |
| https://www.pagasa.dost.gov.ph/marine/gale-warning | Success; page's no-gale-warning text extracted. This particular statement is undated; no boat departure or safe-travel conclusion follows |
| https://www.philstar.com/rss/headlines | Success; 10 feed entries parsed; sampled underlying article extracted, 2,686 characters with corrected `.article__writeup` selector |
| Brave Web Search API | Not connected: API key absent; no authenticated API request was claimed |
| COMELEC official-issuance adapter | Not configured; disabled. COMELEC root was inaccessible through the separate research browser. No current legal issuance verified |
| PCG route notices / NAMFREL deployment channels | No verified adapters; disabled. No successful automatic connection claimed |
| Provincial/municipal/disaster offices, ports, operators | No verified adapters; manual coverage gaps |
| Facebook/private messages | No authorized integration; manual intake only |

The source probe is [`artifacts/source-probe.json`](../artifacts/source-probe.json), including exact sampled article URLs and UTC test timestamps. It stores request results only, not fabricated incidents. Initial failed candidate PNA paths/selectors were corrected and retested; the final registry contains the successful paths. Exact article samples were unrelated national/provincial stories and were used only to test extraction. They were not inserted as Batanes incidents.

## Automated behavior tests

`npm.cmd test`: **26 passed, 0 failed**, including no-sign-in, dashboard error, check-log and scheduling regressions. These are explicitly simulated fixtures except for the independently recorded live probes above. `npm.cmd run typecheck` and `npm.cmd run build` passed. The final production build generated all seven API routes plus the dashboard.

| Behavior | Evidence / scope |
|---|---|
| New and meaningfully changed items | PostgreSQL ingestion creates findings/versions and alerts; repeat fingerprints do not duplicate them |
| Noise and canonical URL matching | Whitespace, navigation, ads, scripts, fragments and tracking query parameters tested |
| Source success/304/failure/timeout | Injected transport tests verify conditional headers, 304 handling and failure/timeout propagation; actual adapters separately probed |
| Persistence across invocations | Embedded PostgreSQL database closed and reopened on disk; prior incidents survived |
| Duplicate scheduler/overlapping runs | Second SQL start rejected while the first lease is held; expired lease replaced; stale token cannot ingest or finish the replacement |
| Failure recovery | Expired run marked abandoned; queue/state remain in database; reviewed corrections preserved on later source changes |
| Manual intake | Repeat URL-less fixture report deduplicated; synthetic source reference persists; no URL request performed |
| Relevance removed by correction | Changed existing source still flags review and creates history/alert even if new content no longer matches relevance rules |
| Auth and RLS | Real PostgreSQL role evaluation with a simulated Supabase `auth.uid` context: anon cannot read; nonmember authenticated sees no incidents; allowlisted user can read; direct writes and privileged RPCs denied to authenticated users |
| Scheduled endpoint and dashboard access | Monitor rejects incorrect/missing scheduler secrets. Dashboard helper requires no account. Wrong/missing mutation Origin is rejected before database access |
| Dashboard without sign-in | Server-rendered dashboard has no login/password inputs. Simulated Supabase transport proves public dashboard GET succeeds without a bearer token and does not return the server key |
| Anonymous review | Simulated review RPC succeeds without login, records `anonymous-dashboard`, and rejects a cross-site mutation |
| End enforcement | Scheduled/manual start rejected after end even when paused; final snapshot generated once and contains register |
| SSRF protections | Protocol/credential/port/host restrictions and private/reserved IPv4/IPv6 checks tested |
| Classification limits | Unknown location/time/legal context, evidence requirements and separate urgency/confidence tested |
| CSV safety | Formula-prefixed cells neutralized and quotes escaped |
| Active-state claim | Dashboard cannot report enabled/live operation until a scheduled collection verification exists |

Database test limitations: PGlite runs PostgreSQL in WebAssembly; Supabase Auth identity is simulated, and the already built-in UUID function is used without installing pgcrypto. This validates actual migrations/functions/RLS semantics locally, not Supabase hosting, PostgREST behavior, real concurrent remote HTTP requests or real login sessions.

## Local production HTTP smoke test

Before the no-sign-in update, the built application ran at localhost:3000. `/` returned 200 with the configuration-required screen and “Monitoring is not active.” `/api/monitor` POST returned 401 without secret; dashboard, CSV and handover APIs returned 401 without login; mutation API returned 403 without a matching Origin. No keys were configured for those original smoke tests and no production data was written. The dashboard/CSV/handover login requirement in that original version has now been removed; the new server-rendering and simulated route tests above cover the current access behavior.

Visual browser QA could not be completed for the NAMFREL theme update: the browser connection was unavailable and native Chrome capture failed because the selected window was minimized. The updated navigation, title and no-sign-in rendering passed automated checks, and the production build passed. Desktop/mobile visual checks remain a deployment acceptance check.

## Dashboard connection failure investigation

The screenshot's generic failure was reproduced against the configured Supabase database. All ten required tables were accessible with the configured server key. The operational-status query alone failed with PostgreSQL code `42703`: `column operational_status.id does not exist`. The table's key is `kind`; the dashboard's generic fallback sort incorrectly chose `id`, and one rejected query caused the entire parallel data load to fail.

The corrected handler sorts operational status by `kind`. A real call of that handler against the configured project returned HTTP 200, the initialized monitoring settings and four operational cards. Monitoring was confirmed disabled. Source configuration was then seeded; no incidents were fabricated and monitoring was not enabled.

A PostgreSQL integration check now executes every dashboard table/sort combination against the actual migration schema. Additional tests cover missing settings, sanitized schema-error responses, and the error panel leaving the connecting state with a retry action. API errors now retain safe error codes and static operation names for diagnosis without logging credentials or rows. A read-only `npm.cmd run diagnose` command checks the same queries and supports both `.env` and `.env.local`.

## Check-log verification

The Check log adds no schema migration. Its queries were run read-only against the configured Supabase project: all-history, report/no-finding, pending-full-article, and source-filtered queries returned HTTP 200. There were no recorded checks or queued articles at that point; no simulated entries were inserted into the live project.

New automated tests verify that limited/failed retrieval never becomes a neutral result, legacy logs retain unknown outcomes, structured metadata round-trips, unflagged evidence renders, suspected links are defanged, filter/pagination inputs are bounded, and pagination reaches later stored records. An isolated monitoring invocation with simulated collector/database transport verifies that an unflagged full-text report produces a persisted check-log entry with no incident classification. The PostgreSQL integration test confirms that an unflagged report does not add an incident/alert and that the structured log record persists in the existing table.

## First real collection and missing scheduler

After the user enabled collection, the live database still had zero runs, source checks or last-start timestamps. The user confirmed they had only clicked Resume and had not created the Supabase Cron job. Resume is only an application gate; no background invocation existed to perform collection.

A real manual request through the deployed Check now action completed with five successful sources and one failure. The run ID is `b5d1a991-7ca6-48cf-83c7-0e01640c1beb`. It populated 13 check-log entries and two provisional findings. PNA national, PNA provincial, Philstar RSS, PAGASA daily weather and PAGASA gale collection succeeded from Vercel. PAGASA weekly extraction failed with `Advisory extraction too short` and remains a visible coverage gap. Source-success timestamps were around 12:57 a.m. PHT on 28 November. This manual run does not mark scheduling verified.

The invented next-check estimate was removed for unverified scheduling. Controls now includes Vault names, endpoint instructions and a copyable Cron SQL installer. Display data refreshes every 30 seconds while visible; these reads never trigger collection and do not replace Supabase Cron. Pagination of older log history remains anchored.

New tests prove that an unverified scheduler never acquires a fabricated countdown, overdue times stay in the past, and the protected GET credential check does not start collection. A PostgreSQL test with clearly simulated Cron/Vault/HTTP extensions verifies installer preflight, same-name job updates, bounded HTTP configuration and post-window suppression. It does not prove actual Supabase Cron execution. Actual unattended execution still requires the user to install the job using their project SQL access.

## Remaining acceptance tests

1. Apply migrations/registry to the isolated Supabase project, configure Vercel, and verify the dashboard opens without sign-in; test intake, review, export, status cards and correct mutation Origin handling in a browser.
2. Enable the Vault-backed Cron job and monitoring window; observe a 2xx HTTP response, completed scheduled run, successful source checks and corresponding source data in the dashboard. Run `npm.cmd run verify:deployment` and compare its run ID with the dashboard. **Not yet tested.**
3. If an internal notification channel is configured, send a clearly labeled test in a separate test project, confirm recipient content and idempotency, then inspect delivery history. **No channel configured; not tested.**
4. Reprobe from Vercel; local adapter success does not establish production source access or complete news coverage.
