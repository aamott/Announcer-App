# Epic: Release 1.1 — post-launch hardening + PAYG

**Decision (2026-12-02):** PAYG is postponed — launch is flat tiers + hard monthly view caps (restricted state already exists and is tested). PAYG returns as the first post-launch release ("1.1"). The metering chain (usage_events recording, threshold logic in `packages/billing`) stays in place so implementation is a small delta, not a rebuild.

## What launch ships without

- Usage reporting to Stripe / threshold invoicing (nothing executes the loop)
- PAYG enablement UI (hidden at launch — see launch-readiness billing story)

## What is already in place for 1.1

- `usage_events` metering per billable view (data accumulates from day one)
- `packages/billing` threshold/cap math + `src/stripe.ts` reporting implementation
- Cache/billing coupling design (private cache, no SWR) already correct for metering
- Spending-cap model + restricted state

## Stories

See `plans/release-1.1-payg/` — status visible in filenames. Includes the PAYG execution loop and the domain allowlist (anti-griefing control deferred from launch, decided 2026-12-02).

## Sequencing

After launch, before or alongside Phase 2 planning. Not part of the Phase 2 gate. Complete `plan:usage-event-write-amplification` before activating the PAYG reporting loop.
