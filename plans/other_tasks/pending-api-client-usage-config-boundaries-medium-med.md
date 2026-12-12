# Bound usage reads and normalize widget config rows

- **Difficulty:** medium
- **Urgency:** med
- **Source:** 2026-12-09 review triage

## Problem

`listUsageViews` performs an unbounded ordered read with no pagination or database-side aggregation, so PostgREST row caps can silently truncate analytics as usage grows. `mapWidget` also passes JSONB config through without normalizing legacy rows that predate fields such as `maxItems` or `restrictedMessage`.

The third part of the original finding — missing tombstone predicates on widget writes — was fixed during triage.

## Scope

- Choose the analytics scaling boundary: paginate/aggregate raw events, or read the daily rollup through an intentional API/service path. Do not silently rely on PostgREST truncation.
- Normalize missing/partial legacy config fields at the mapping boundary while preserving unknown forward-compatible config keys used by the CAS merge flow.
- Keep billing semantics unchanged: usage data remains informational and Stripe remains the billing source of truth.

## Acceptance

- Analytics cannot silently truncate after the first PostgREST page of usage rows.
- Legacy config rows receive the same effective defaults as newly created widgets without dropping unknown keys.
- Unit/integration tests cover large/paged usage behavior and partial config rows.
- Relevant specs are updated if the analytics read path changes.
- `npm run verify` passes.
