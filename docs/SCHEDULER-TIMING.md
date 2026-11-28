# Scheduled timing repair

The production history on 28 November showed completed scheduled checks at 1:30 and 1:40 p.m. PHT, with the 1:35 check missing. The original database gate compared the exact elapsed time since `last_started_at` with five minutes. A request accepted at 1:30:02 requires the next request to arrive at or after 1:35:02; Cron's 1:35 request can arrive a second earlier and be rejected as `not due`. Manual checks also advanced that timestamp. This caused real skipped collections, rather than a source retrieval failure.

Migration `003_scheduler_slots.sql` adds a separate scheduled-start timestamp, initialized from actual scheduled run history. Scheduled requests claim fixed UTC slots using the configured interval, under the same database row lock. A repeated request within a claimed slot is rejected, while the next slot is eligible regardless of small arrival differences. Manual checks preserve the scheduled cadence. Lease fencing, pause/start/end gates, privileges and final snapshots are preserved.

## Apply to the existing project

1. Copy the repair SQL supplied in chat, or open `supabase/migrations/003_scheduler_slots.sql`.
2. In the monitor project's Supabase SQL Editor, create a new query, paste the complete SQL and click **Run**. It is repeatable and does not recreate or disable Cron, change the window, or remove records.
3. Refresh the dashboard. The repair is an administrator setup step; no SQL notice or copy button appears in the dashboard.
4. Observe actual scheduled runs at two consecutive five-minute ticks. Do not use Check now as proof of unattended scheduling. The Check log and Controls run history retain prior skipped periods accurately.

The deployment's server API key cannot perform database schema/function changes. An authorized SQL-editor session or direct PostgreSQL connection is required for this one-time step. No database-admin connection was available while preparing the repair; deployment of dashboard code alone does not apply the migration.

The dashboard derives the next due time from the scheduled UTC slot. It shows **Awaiting scheduled check** during a 90-second dispatch/startup/refresh allowance and **Check in progress** for an active lease. A genuinely missed check keeps its original due timestamp and shows **Overdue**; overall state then becomes **Degraded**. It does not invent a later due time to hide a missed collection.

Tests use isolated PostgreSQL fixtures for jitter, sequential duplicate requests, manual-check independence and configurable 1/5/7/60-minute intervals. Production now exposes the new scheduled-start column, with a scheduled start at 1:50 p.m. PHT on 28 November. The SQL has been applied; sustained consecutive-tick verification remains an operational check. The temporary dashboard repair notice and public SQL download were removed at the user's request.
