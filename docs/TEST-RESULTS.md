# Verification results — 28 November 2026

## Submission release — 4 December 2026

Dashboard analytics redesign: 39 automated tests pass, including separate article/team totals, full-text versus snippet coverage, source-type filtering, retained excerpt selection and unavailable-data handling. Production-build browser checks verify the saved totals (53 articles, 52 full texts, one snippet), Batanes-linked/all-collected filters and progressive article display, plus the prior report/evidence/mobile/read-only checks. No sentiment metrics or unsupported map locations are generated.

The new presentation uses three Supabase team rows, one embedded BATANES-001 gale update, and a versioned release manifest. Both archived bulletin references were checked against live saved evidence. The original four automated records, end timestamp, last collection and final snapshot were preserved. The Viber correction, unknown logging times and report-specific qualifications are included in the dashboard and printable materials. All 37 automated tests pass; desktop/mobile Chromium checks passed against the local production build. PDF pages were rendered for visual inspection. See `docs/SUBMISSION.md` for the precise access-control testing scope and release/deployment checks.

The same Chromium checks subsequently passed against Vercel production deployment `c1384c1`, including PDF downloads and real saved evidence pages. The public team endpoint reported Supabase storage and rejected POST with 405. A separate live read confirmed that monitoring remained ended and that the original four-record archive and final snapshot were preserved.

**Production dashboard and real scheduled monitoring are verified.** The repaired production collector completed at **2:41 a.m. PHT on 28 November 2026**, collecting all six enabled sources with zero failures. This repair acceptance check was manual. The latest independently verified scheduled run completed at **2:30 a.m. PHT**, before the PDF repair, collecting five sources with one weekly-outlook extraction failure. The current actual source-probe artifact was generated around **2:32 a.m. PHT on 28 November**. External alert delivery remains unconfigured and unverified.

## Actual live-source adapter tests

These requests used the application HTTP/collection code, including robots checks, public-DNS validation, pinned TLS connections, media-type limits, pacing and timeouts. No agent browsing integration is required by the deployed app. Outbound requests needed a sandbox network exception during development. Vercel egress must still be verified after deployment.

| Exact source | Actual outcome |
|---|---|
| https://www.pna.gov.ph/news/national | Success; 20 article links discovered; sampled underlying article extracted, 2,342 characters |
| https://www.pna.gov.ph/news/provincial | Success; 20 article links discovered; sampled underlying article extracted, 2,557 characters |
| https://www.pagasa.dost.gov.ph/weather | Success; dated daily advisory body extracted; navigation and temperature/image sections excluded |
| https://www.pagasa.dost.gov.ph/weather/weather-outlook-weekly | Failure reproduced: empty forecast container and placeholder issue/validity fields; this is not a no-finding result |
| https://pubfiles.pagasa.dost.gov.ph/tamss/weather/outlook.pdf | Replacement succeeded: actual one-page PDF rendered and OCR transcribed with quality score 94/100; explicit issue time parsed as 27 November 12:00 p.m. PHT; second conditional request returned HTTP 304 and skipped parsing/OCR |
| https://www.pagasa.dost.gov.ph/marine/gale-warning | Success; page's no-gale-warning text extracted. This particular statement is undated; no boat departure or safe-travel conclusion follows |
| https://www.philstar.com/rss/headlines | Success; 10 feed entries parsed; sampled underlying article extracted, 1,612 characters with corrected `.article__writeup` selector |
| Brave Web Search API | Not connected: API key absent; no authenticated API request was claimed |
| COMELEC official-issuance adapter | Not configured; disabled. COMELEC root was inaccessible through the separate research browser. No current legal issuance verified |
| PCG route notices / NAMFREL deployment channels | No verified adapters; disabled. No successful automatic connection claimed |
| Provincial/municipal/disaster offices, ports, operators | No verified adapters; manual coverage gaps |
| Facebook/private messages | No authorized integration; manual intake only |

The source probe is [`artifacts/source-probe.json`](../artifacts/source-probe.json), including exact sampled article URLs and UTC test timestamps. It stores request results only, not fabricated incidents. Initial failed candidate PNA paths/selectors were corrected and retested; the final registry contains the successful paths. Exact article samples were unrelated national/provincial stories and were used only to test extraction. They were not inserted as Batanes incidents.

## Automated behavior tests

`npm.cmd test`: **33 passed, 0 failed**, including no-sign-in, dashboard error, check-log, scheduling, classification and PDF regressions. These are explicitly simulated fixtures except for the independently recorded live probes above. `npm.cmd run typecheck` and `npm.cmd run build` passed. The production build generated all seven API routes plus the dashboard.

## Routine voting instructions false positive

The saved PNA report “Batanes special congressional poll set Nov. 28” described deployed materials and ordinary ballot-marking/counting procedures. The former bare `ballot`/`election material` match incorrectly classified it as a MEDIUM materials lead. Materials classification now requires a nearby explicit problem such as missing, damaged, delayed or tampered materials, with common direct negations excluded. Routine schedule/instruction background is a LOW operational advisory; reported schedule changes remain MEDIUM. A schedule mention no longer turns a genuine materials or phishing lead into an advisory.

The specific live record `3330117e-3901-4076-8b8f-720566fc16be` was corrected through the audited review endpoint at the user's request. It now has category `Official schedule or instructions`, record type `Operational advisory or forecast`, urgency `LOW`, and status `Updated`. Evidence, linked source, prior Supporting Context review, unknown location/time fields and provisional confidence were retained. It belongs in the watchlist rather than the incident-register view. Source collection continues to preserve reviewed corrections.

## Scheduler timing investigation, 28 November afternoon

Read-only production inspection at 1:41 p.m. PHT found a real scheduled run completed at **1:40:36 p.m.**, with six collections and zero failures. The preceding scheduled start was **1:30:02 p.m.**, followed by **1:40:00 p.m.**; numerous earlier five-minute slots were also missing. The exact elapsed-time database gate explains these omissions: a small decrease in HTTP arrival delay makes the next five-minute tick `not due`. Manual starts also advanced the same timer.

Migration 003 and the dashboard repair are tested. Isolated PostgreSQL tests reproduce the late-previous-slot case, admit the new slot, reject sequential duplicate requests after completion, preserve manual/scheduled separation, and test 1/5/7/60-minute intervals. Existing RLS, lease fencing and end enforcement tests run with all three migrations. Dashboard tests cover clock-aligned due times, the 90-second grace, active leases, real overdue degradation, manual checks and legacy run-history fallback. Production now exposes migration 003's scheduled-start column, with a real scheduled start at 1:50 p.m. PHT on 28 November. The database update is applied; sustained consecutive-tick verification remains an operational check. The temporary dashboard repair notice and public SQL download were removed at the user's request; the timing fix remains in place.

The PDF tests cover OCR evidence labeling, Philippine publication-time parsing, missing/expired validity rejection, conditional requests skipping OCR, failed retrieval/OCR remaining failures, non-PDF input rejection, worker timeout termination and blocking the document exception for any other URL. Build tracing was checked for the worker script, PDF library, OCR worker/core and bundled English model. The fixed official URL remains subject to robots, public DNS pinning, HTTPS, a 2 MB download cap and network timeouts. Parsing/rendering/OCR occurs in a disposable memory-limited worker with an 18-second deadline; only one page is accepted.

## Deployed weekly PDF repair

Run `3b58e2a3-829c-4c21-9353-6d6d5a0622b6` completed from Vercel at `2026-11-27T18:41:26.433707Z` (28 November 2:41 a.m. PHT), with `collected=6`, `failures=0`, and status `completed`. The weekly source's error is cleared by successful collection. Its source and report check entries are visible through the production Check log API, with the official PDF evidence URL and publication time `2026-11-27T04:00:00Z` (27 November noon PHT). The dashboard status calculation returns `Enabled`. An unauthenticated POST to the scheduled endpoint still returns 401.

The first deployed PDF attempts failed because the reader received an empty byte payload despite successful download. A named base64 worker-data field preserves the bytes in the instrumented hosting runtime; the next actual deployed check passed. These failed attempts remain in history. Only the existing weekly source configuration and its old HTTP validators were updated; other sources, monitoring settings and prior records were preserved. No new keys, migrations or external AI/OCR service are required. OCR adds ordinary hosting CPU/memory usage on changed bulletins; HTTP 304 skips it.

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

New tests prove that an unverified scheduler never acquires a fabricated countdown, overdue times stay in the past, and the protected GET credential check does not start collection. A PostgreSQL test with clearly simulated Cron/Vault/HTTP extensions verifies installer preflight, same-name job updates, bounded HTTP configuration and post-window suppression. The user subsequently installed the real Cron/Vault setup; the production database now records completed scheduled runs independently of dashboard activity.

## Remaining acceptance tests

1. Production migrations, registry, Vercel deployment, no-sign-in dashboard API and real collection are verified. Full desktop/mobile browser interaction checks for intake, review, export and status cards remain acceptance work.
2. Real scheduled runs and persisted results are verified, including the 2:30 a.m. PHT completion above. Continue checking source health independently of scheduler health.
3. If an internal notification channel is configured, send a clearly labeled test in a separate test project, confirm recipient content and idempotency, then inspect delivery history. **No channel configured; not tested.**
4. Reprobe from Vercel; local adapter success does not establish production source access or complete news coverage.
