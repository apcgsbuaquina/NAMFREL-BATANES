# Final class submission — 4 December 2026

Current illustrated poster (v3): `/dashboard/poster` keeps the normal NAMFREL header/navigation and displays `public/submission/poster-v3.png` as its only main content. It restores the original spacious three-report layout, removes the logging and lessons panels, and retains the supported Viber document-image wording and physical-original delivery requirement. The compact sources strip distinguishes automated PNA, Philstar and PAGASA collection from the team-reviewed SunStar source. The six enabled source adapters all have saved successful checks through 28 November 2026; SunStar is a curated evidence reference, not an automated integration. No direct COMELEC, Coast Guard, NAMFREL, Facebook or search-API coverage is claimed. Three reports and one attached gale update remain separate counts.

The original `public/submission/poster.png` and the denser v2 edition remain as earlier assets. The active v3 artwork was edited with built-in image generation using the original as the layout reference; the exact prompt is in `docs/POSTER-V3-PROMPT.txt`. The website, standalone HTML and one-page PDF use v3. It retains the original laptop/website footer and has no QR code. To rebuild current downloads: `npm run submission:build`, then `node scripts/render-submission.mjs --poster-only`. The older `scripts/build-poster-art.mjs` rebuilds only v2 and is not part of the current poster pipeline. Rebuilding does not modify the team dataset or restart monitoring.

The previous v2 release passed 39 tests, a production webpack build, desktop/mobile checks and its QR scan. Its CSV build fix remains in `src/lib/csv.ts`. The current browser check verifies the active v3 image, normal website header, report counts, saved evidence and mobile overflow. Historical deployment verification below describes earlier releases.

## Entry points and deliverables

- `/dashboard`: consolidated team findings, three reports and one attached update.
- `/dashboard/reports/BATANES-001` through `BATANES-003`: qualifications, reporter/AI attribution, distinct dates, evidence and corrections.
- `/dashboard/report` and `/submission/final-report.pdf`: final report (also standalone HTML).
- `/dashboard/poster` and `/submission/poster.pdf`: illustrated poster with a source-coverage strip (also standalone HTML and `/submission/poster-v3.png`). The PDF is content-sized; select the required paper size when printing. No class poster dimensions were supplied or assumed.
- `/`: existing automated monitoring archive; its four records are separate from team totals.

## Approved data and persistence

The dashboard overview now uses two summary cards (news articles and team reports) and one chart row (team urgency and news collection channels). Screening coverage stays in the news card as 52 full texts and one snippet-only item, with an explicit qualification that screening does not establish confirmed incidents. Categories remain in the individual report labels instead of a separate donut. The three-report table precedes the searchable archived article list; search operates on saved titles, publishers and excerpts within the selected collection view. The three-report dataset, single attached update, evidence, poster assets and ended monitoring window are unchanged.

The dashboard overview also shows the archived news collection in a separate analytics layout: 53 news items, 52 full texts and one snippet-only item, excluding the three PAGASA advisory source items and excluding curated team-source citations. These are collection/rule-screening counts, not 53 Batanes incidents or independent verifications. The recent-news view defaults to the one article linked to a retained Batanes monitoring record, with an All collected view and progressive loading. Category/urgency charts use only the three team reports. No sentiment data or average sentiment is manufactured. Unsupported municipality-level incident mapping is replaced by an explicit location-coverage note. The archive remains ended.

`submissions/team-reports.json` is the version-controlled release manifest, currently `2026-12-04.1`. `src/lib/team-reports.ts` validates exactly three distinct report codes, one MEDIUM/two LOW, one update attached only to BATANES-001, valid references and unknown logging times for 002/003.

One Supabase table, `team_reports`, stores the validated payloads and separate encoding timestamps. Publication, original team logging and incident occurrence are distinct. No fabricated midnight times are used. The user applied `supabase/submission-setup.sql`, and the administrative import was then repeated successfully to verify idempotence and both archived bulletin references. Runtime loading was verified as `storage: supabase`.

If the table is unavailable or its contents differ from the approved release, presentation pages use the same real versioned submission manifest. This is availability fallback, not demo data or a claim of database success. `/api/team-reports` identifies `supabase` versus `versioned-release` storage. Presentation pages expose no editing forms, and no team-report mutation route exists.

To revise: edit the manifest, increment its version, run `npm run submission:build`, review the generated artifacts and setup SQL, and run `npm run submission:import` with local server credentials after the table exists. Commit the approved manifest and rebuilt materials together. `node scripts/render-submission.mjs` renders the report and poster PDFs using the installed Playwright Chromium runtime.

## Evidence and correction

BATANES-001 references the existing weather source item/version `0865928d-bac7-467e-b603-06f3bb75af40` / `8af26522-61d3-456b-ad4f-774609fab271` (27 November 4:00 p.m.) and gale source item/version `cc64a359-19e2-430a-876f-a8f663efcfa2` / `a093e83e-40ef-49a0-a91b-e52872e3930a` (28 November 11:00 a.m.). Evidence is reused, not copied into new automatic incident records. Only those allowlisted version references have presentation evidence pages. Live publisher URLs may now show different bulletins.

The stored gale capture timestamp precedes its stated issue time. The evidence page explicitly flags that metadata discrepancy and retains both values, rather than substituting a capture timestamp for the team's 1:26 p.m. logging time.

BATANES-002 preserves the SunStar-reported COMELEC denial and limitations regarding original-post review, reach and circulation. The Facebook page name is omitted from the team payload and materials. The linked publisher's page may identify it; no anonymity claim is made about that external source.

BATANES-003 consistently describes PNA-supported document-image transmission through Viber and continued physical delivery of originals. Its correction note records the superseded SMS description. The unsupported SMS narrative and unsupplied Philstar corroboration are excluded from the findings. The official full text of Resolution 11301 was not independently reviewed; its reference is attributed to PNA.

## Access and archive boundaries

The presentation HTML has no editing interface. Local production browser tests verified that POST `/api/team-reports` returns 405. An isolated PostgreSQL test verifies that the actual new table setup denies anonymous reads/writes and is repeatable. This is distinct from a live anonymous SQL-write test; none was performed against the legacy archive during this work.

The existing `/api/actions` behavior was preserved: code checks mutation Origin but does not require user login. Visible buttons alone do not prove runtime write access, and this release does not claim the whole pre-existing application is read-only. New team rows are imported administratively, with no new public write endpoint; RLS denies direct anonymous access under the supplied table setup.

No monitoring window was extended or resumed. The original end gate remains 29 November 2026 12:00 a.m. PHT (exclusive), the last successful collection remains 28 November 11:55 p.m. PHT, and the original final snapshot is retained. Legacy automated statistics never determine the three-report total.

## Validation

37 automated tests pass, including three-report totals, attached-update counting, exact supplied dates, unknown times, Viber wording/correction, withheld-name omission, repeatable SQL import, archive preservation in isolated SQL, and storage-mode reporting. Existing lease, deduplication, classification and end-window tests continue to pass. A historical-window initialization issue in migration 001 was fixed for fresh archive installations after the election date; existing production settings were not modified.

Production deployment `c1384c1` was verified on Vercel. The full Chromium check passed at `https://namfrel-batanes.vercel.app`: three report detail pages, both saved bulletin versions, PDF downloads, QR image, mobile layout and POST 405. Runtime reported `storage: supabase`, three reports and one update. A separate read-only check confirmed `Ended`, four original automated findings, unchanged snapshot `c0894f7a-ec39-490b-bca3-7e32752813e1`, and unchanged last collection at `2026-11-28T15:55:34.528131Z`. No further configuration was required after the user applied the single-table setup.

`node scripts/check-submission.mjs` checks the production build in Chromium: overview counts, all three detail links, both real archived bulletin pages, no presentation edit forms, unknown-time labels, correction text, rendered QR, read-only team endpoint and mobile document overflow. Set `SUBMISSION_TEST_ORIGIN` to test a deployed URL. Screenshots are stored under ignored `tmp/submission-qa/`. PDF pages were rendered and visually inspected; poster paper dimensions remain adaptable.
