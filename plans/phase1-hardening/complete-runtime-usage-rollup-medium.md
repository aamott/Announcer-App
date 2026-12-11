# Story: Read serving usage from daily widget totals

- **Epic:** `plan:phase1-hardening`
- **Decision:** `plan:runtime-usage-metering-plan`

## Scope

- Add a service-role read function and private per-widget UTC daily totals. Backfill atomically with event maintenance so both old and new workers can keep writing the existing event rows.
- Use the same read function for widget-runtime cap decisions and API billing status. Keep the existing UTC month and Stripe billing-period selection in the billing package.
- Preserve raw events, current widget ownership semantics, exact inclusive lower bounds, and best-effort cap enforcement. Keep usage reporting and analytics on their existing event paths.
- Split schema and worker changes for deployment. Validate locally before release.

## Acceptance

- The runtime and billing status each make one usage lookup, with no event pages or separate ownership query.
- Tests verify the UTC boundary, arbitrary paid start, event edits and deletes, role boundary, transfer attribution, and runtime fail-open behavior.
- Compare plans against a representative fixture. A complete UTC day uses its total instead of rereading each event.
- `npm run verify` and local database/runtime verification pass. Update the billing and database specs.

## Local database evidence

Backfilled 18,000 events across two widgets over 30 UTC days into 60 rows. The RPC returned 18,000 at midnight and 17,700 when starting at noon the first day. In a warm local PostgreSQL 17 sample, the raw SQL sum hit 171 shared buffers and took 4.27 ms. The rollup call hit 7 buffers and took 0.37 ms at midnight, and hit 17 buffers and took 0.35 ms at noon. These are database observations from the disposable fixture, before any network round trips.
