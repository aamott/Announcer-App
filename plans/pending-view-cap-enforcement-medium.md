# Story: Enforce launch view caps at the tier allowance boundary

- **Difficulty:** medium
- **Priority:** P0 — launch-blocking
- **Found during:** the UI overhaul billing/analytics/account refresh story (PR #8)

## Problem

The launch billing model (`plans/features/billing-payg.md`, decision 4 ruled in `plans/ui-overhaul/00-direction.md`) is flat tiers + hard monthly view caps: at the included view allowance, the widget enters the restricted state. But the enforcement path (`decideServing`/`evaluateSpending` in the widget runtime/API) only ever restricts at the **money spending cap**. With PAYG hidden at launch, accrued spend equals the flat subscription price — so a customer who never sets a money cap below their subscription price can exceed their tier's included view allowance indefinitely without restriction. The hard view cap the launch model promises is not enforced at the allowance boundary.

## Scope

- Enforce the tier's included monthly view allowance as a hard serving cap at launch: when usage in the current billing period reaches the tier allowance, serving enters the restricted state (subject to the documented best-effort, fails-open semantics in `plans/features/billing.md`).
- Preserve the owner-set money cap as an independent, additional restriction — whichever boundary is reached first governs.
- Keep the seam honest for 1.1: when PAYG activates (`plan:release-1.1-payg`, `plan:payg-execution-loop`), views beyond the allowance convert to overage instead of restricting — structure the decision so this flip is small.
- Dashboard copy must never claim stronger enforcement than exists; check the billing/analytics surfaces for copy that assumes allowance enforcement once implemented, and align `plans/features/billing.md`/`billing-payg.md` with the implemented truth.

## UI references

`plans/ui-overhaul/mockup/billing-capped.html` and `plans/ui-overhaul/mockup/widget-restricted.html` show the billing and public-widget cap states. They currently frame the cap around spending; this story must align the implemented copy with the included-view allowance and the documented best-effort behavior.

## Acceptance

- Runtime tests prove restriction at the allowance boundary for a widget at its tier limit with no money cap set, non-restriction below it, and fails-open behavior when billing data cannot be loaded.
- Money-cap restriction still works and the two caps compose correctly.
- `npm run verify` passes completely green with zero suppressions.
- Relevant billing copy/specs updated to match implemented enforcement.
