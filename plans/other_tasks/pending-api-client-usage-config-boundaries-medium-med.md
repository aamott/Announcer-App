# Bound usage reads and normalize widget config rows

- **Difficulty:** medium
- **Urgency:** med
- **Source:** 2026-12-09 review triage

## Problem

`listUsageViews` performs an unbounded ordered read with no pagination or database-side aggregation, so PostgREST row caps can silently truncate analytics as usage grows.

The original finding also noted config normalization and missing tombstone predicates. Tombstone predicates were fixed during triage. The config defaults were investigated: the migration backfills `maxItems`, the database default supplies the original required fields, and consumers handle an absent `restrictedMessage`. Mapping defaults into the returned document would break JSONB compare-and-swap against rows where that key is absent. Keep the exact persisted config as the compare token and preserve unknown keys.

## Scope

- Choose the analytics scaling boundary: paginate/aggregate raw events, or read the daily rollup through an intentional API/service path. Do not silently rely on PostgREST truncation.
- Keep billing semantics unchanged: usage data remains informational and Stripe remains the billing source of truth.

## Acceptance

- Analytics cannot silently truncate after the first PostgREST page of usage rows.
- Unit/integration tests cover large/paged usage behavior.
- Relevant specs are updated if the analytics read path changes.
- `npm run verify` passes.
