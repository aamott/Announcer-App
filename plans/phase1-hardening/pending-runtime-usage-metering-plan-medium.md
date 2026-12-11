# Story: Plan bounded runtime usage metering

- **Epic:** `plan:phase1-hardening`
- **Difficulty:** medium
- **Urgency:** high — before scaling customer widget traffic

## Goal

Choose a measured, bounded-cost approach for checking account usage on each widget request. This story is planning only; implementation must wait for its design decision and a separate implementation story.

## Context

`apps/widget-runtime/src/billing-guard.ts` currently pages through and sums the account's current-period `usage_events` on each active widget request. Since billable views are stored individually, repeated checks reread older rows. Restricted requests now skip content reads/rendering and the widget-owner lookup is reused, so treat those serving-order savings as the baseline rather than open design options. The related `plan:usage-event-write-amplification` considers event-write volume; coordinate with it so the two efforts don't prescribe overlapping storage changes.

## Scope

- Map reads, writes, rows returned, and serving order for allowed, restricted, and unavailable requests.
- Estimate workload for 100–200 accounts, 100–300 site visits/day, and 1–2 widgets per site. Separate request counts from database row work, egress, stored events, and Cloudflare invocations.
- Compare candidate approaches without choosing one in advance: an atomic monthly account counter, bounded daily/monthly rollups, event-triggered aggregates, and cached or batched totals. Explain why a plain `SUM` over the event history may still grow with traffic.
- Assess whether prebuilt content snapshots materially change the result beyond the already-implemented restricted-content skip and owner lookup reuse; keep these separate from the usage-counting decision.
- Preserve the reviewed contracts unless a proposed change is explicitly called out: Stripe is billing source of truth, `usage_events` supports reporting/auditing, owner usage spans widgets, restricted and fraud-filtered responses aren't billable, browser-cache hits don't reach the runtime, and cap enforcement currently fails open when billing data is unavailable.

## Planning requirements

Before implementation, document the chosen design and its tradeoffs, including allowance boundaries and billing-period rollover, concurrent requests, retries/idempotency, ownership transfer, event retention/backfill, analytics compatibility, RLS/service-role boundaries, migration/deploy order, and behavior when the aggregate cannot be read or updated. Identify what is exact versus best-effort and estimate expected database work at the target traffic.

## Acceptance

- A concise design decision compares at least two viable approaches against measured or explicitly estimated baseline work.
- The decision explains accuracy, consistency, failure behavior, operational cost, and migration/rollback needs; no implementation approach is mandated by this story.
- A separate implementation story is created or `plan:usage-event-write-amplification` is updated to cover the selected work without duplication. Implementation does not begin until that plan is reviewed.
- No schema, runtime, or billing behavior changes are made in this planning story.
