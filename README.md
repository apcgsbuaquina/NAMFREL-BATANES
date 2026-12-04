# Batanes Election Incident Monitor

Final class presentation (4 December 2026): **https://namfrel-batanes.vercel.app/dashboard**. Three curated team reports and one attached update are separate from the automated archive. Report and poster PDFs/HTML are linked from the presentation. See [submission data, evidence and validation](docs/SUBMISSION.md).

NAMFREL Incident Report Intake Team application with no sign-in: Next.js App Router + TypeScript, Supabase PostgreSQL, Vercel serverless collection, and Supabase Cron HTTP checks. All displayed times use Asia/Manila (UTC+8); stored times are UTC `timestamptz`.

**Production dashboard and real scheduled collection have been verified at https://namfrel-batanes.vercel.app/.** Source coverage can be degraded independently of scheduler health. There are no fabricated live incidents. See [actual test results](docs/TEST-RESULTS.md) and [configuration/deployment instructions](docs/DEPLOYMENT.md).

## Run locally

Requires Node.js 24 (tested with Node 24.12). From this directory:

```powershell
npm.cmd ci
Copy-Item .env.example .env.local
# Fill .env.local locally; never commit or paste its secrets into chat.
# Apply migrations 001, 002 and 003 in order to a separate Supabase project first.
npm.cmd run seed
npm.cmd run dev
```

Open http://localhost:3000. Without Supabase variables the app shows a configuration-required screen. With the project URL and server key configured, it opens directly with no account, password or sign-in. Anyone who can reach the site can view reports and use its controls. All database calls go through server routes; direct anonymous Supabase access remains denied by RLS. Local development does not install a scheduler; Supabase cannot call localhost. Production monitoring runs entirely on hosted services after deployment.

```powershell
npm.cmd run typecheck
npm.cmd test
npm.cmd run build
npm.cmd run probe
npm.cmd run diagnose
```

The seed, diagnosis and deployment-verification commands load `.env` if present and then `.env.local` if present; `.env.local` takes precedence. `diagnose` checks the configured database tables and sort columns without printing keys or incident data.

`probe` makes actual read-only source requests and writes metadata, without storing articles or incidents, to `artifacts/source-probe.json`. Tests marked SIMULATED use isolated fixtures and an embedded PostgreSQL engine; they never seed the live dashboard.

## What is included

- Configurable RSS/Atom, advisory-page, listing-page and optional Brave Search API adapters; conditional requests, robots checks, paced requests, timeouts and bounded retries.
- PAGASA weekly outlook uses its official PDF, with bundled local English OCR when PDF text is unavailable. An isolated worker has an 18-second deadline; dates and recognition quality are checked. Evidence identifies OCR and remains subject to manual review. No AI API key or external OCR service is used.
- Persistent discovery queue, separate source reports and content versions, canonical-URL matching, content fingerprints, correction history, manually linked corroborating reports and deduplicated alerts.
- PostgreSQL lease and fencing; configurable window and interval; shutdown gate; final register snapshot on the first post-window call.
- Scheduled collection claims fixed UTC interval slots, independent of manual checks and request-arrival jitter. Existing installations need migration 003, applied through Supabase SQL Editor. See [timing repair](docs/SCHEDULER-TIMING.md).
- Responsive dashboard without sign-in: urgency counts, source health, filtered register, advisory watchlist, evidence/history, manual intake/review/linking, check now, pause/resume, CSV and handover summary. A separate Check log lists source requests and report reviews, including unflagged results, limited content, failed requests, unchanged sources and pending full articles.
- Dedicated scheduler secret, server-only database credentials and RLS; safe outbound HTTP with public DNS validation, pinned connections and redirect revalidation. Manually submitted links are stored and never fetched.
- Optional internal HTTPS notification webhook with idempotency keys and durable delivery history. No email/social publishing or background browser notification integration is claimed. Dashboard reports are readable by anyone who can reach the deployment URL.

## Deliberate verification limits

AI is disabled in this version. Rules make provisional classifications only when Batanes or one of its municipalities is mentioned. Locations, incident times, transport routes and legal conclusions remain unknown until a reviewer supplies evidence. Source publication time is never used as incident time. No automatic legal ban dates or official postponement conclusions are generated. Reviewed classifications are preserved when a source changes and are flagged for another review.

No official COMELEC issuance, deployment confirmation, actual boat departure or route restriction has been verified by this application. Status cards begin **Unverified**, are updated separately by team review, and expire. A weather forecast never updates the election schedule card.

Discovery is bounded: current listing/feed windows, a persistent queue, and revisits. Delayed publications are not discarded by publication-time filters. There is no guarantee of discovering material that leaves a listing while the service is offline, full archive pagination, private channels, image-only advisories, or every report lacking Batanes location words. Those are explicit coverage gaps. Four full articles are processed per invocation, with Batanes-related headlines prioritized; relevant headline/feed evidence is saved before full retrieval.

See [operations and security](docs/OPERATIONS.md), [source registry](sources/registry.json), [database migrations](supabase/migrations), [Cron installation](supabase/schedule.sql), and [shutdown](supabase/shutdown.sql).
