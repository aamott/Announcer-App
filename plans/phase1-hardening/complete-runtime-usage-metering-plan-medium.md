# Story: Plan bounded runtime usage metering

- **Epic:** `plan:phase1-hardening`
- **Decision:** maintain per-widget UTC daily totals from the raw event table.
- **Implementation:** `plan:runtime-usage-rollup`. Keep event retention and write-volume work in `plan:usage-event-write-amplification`.

## Baseline

An active allowed request reads the widget, the subscription, the owner's widget IDs, every event page since the period start, and eligible announcements. It renders the payload and writes one raw event asynchronously if fraud checks pass. Restricted requests stop before content and usage writes. Lifecycle-unavailable requests stop after the widget read. Browser-cache hits make none of these calls.

At 100–200 accounts, 100–300 visits/day and 1–2 widgets per visit, the upper-load model before browser caching and fraud filtering is 10,000–120,000 worker requests and raw writes/day. Per account that is 3,000–18,000 rows in a 30-day period. The end-of-period lookup currently takes 4–19 serial event-page requests, in addition to the subscription and ownership reads, and returns up to the whole period over the network on every check. Repeated reads grow faster than the number of recorded events.

## Options

| Approach | Read cost | Tradeoff |
| --- | --- | --- |
| Raw SQL sum over indexed events | One scalar response, scans all matching event rows | Simple rollout and exact timestamps. Database work still grows with period traffic. |
| Atomic account-period counter | One counter read | Ownership transfer and arbitrary Stripe period starts cannot reuse a single counter. Supporting them requires rebuilds or additional attribution state. |
| Per-widget UTC daily totals | One scalar response, one row per widget per complete day, plus at most the first partial UTC day's raw events | One transactional upsert per recorded view. Preserves existing ownership and exact timestamp behavior. |
| Cached or batched totals | Fewer repeated reads or writes | Adds stale cap decisions or a new delivery/reconciliation path. Revisit with real traffic and explicit lag requirements. |

## Decision

Maintain daily totals in the same transaction as raw event changes. Sum complete UTC days and use the existing event index to sum the first partial day from the exact paid-period start. Free accounts start on UTC midnight and read only totals. Resolve current ownership in the query, retaining the existing inclusion of owned widget history and avoiding transfers or rewrites of stored totals.

Keep the current billing decision logic and async recording. Counts are exact for committed events in the read snapshot. Concurrent serves can still pass the best-effort cap before their events commit. The raw event remains the audit and analytics record, and Stripe remains authoritative for billing. Apply the additive migration before switching readers. Deploy the old readers to roll back the switch if needed. A traffic estimate for 18,000 events over 30 days and two widgets is up to 60 daily totals plus the first day's qualifying events instead of 18,000 raw rows per request.

## Content follow-up

Reduce billing work independently from content. Next, measure one schedule-aware read projection to cut content round trips. Consider prebuilt, versioned rendering only if reads or rendering remain expensive. Content edits and schedule boundaries must both refresh it, and each network serve still evaluates lifecycle, request origin, billing and fraud.
