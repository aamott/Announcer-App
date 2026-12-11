# Story: Bound usage-event write amplification

- **Epic:** `plan:release-1.1-payg`
- **Difficulty:** medium
- **Urgency:** medium — before PAYG reporting is activated

## Goal

Reduce the cost and abuse potential of recording one database row per billable view without changing billable-view totals or losing required auditability.

The daily rollup in `plan:runtime-usage-rollup` reduces read cost. It keeps each raw event and adds a transactional daily-total update, so raw write volume remains a separate decision.

## Scope

- Measure the current write path and define a realistic write-volume target.
- Decide whether aggregation, batching, retention, or another approach meets that target.
- Preserve per-widget/monthly usage accuracy and the billing source-of-truth boundary.
- Implement the selected approach; do not assume raw per-view rows can be discarded until audit and fraud requirements are checked.

## Acceptance

- Replayed, rejected, and valid views preserve current billing semantics and totals.
- Tests demonstrate accurate reporting and bounded writes under representative volume.
- Update `plans/features/database.md`, `plans/features/billing.md`, and `plans/features/billing-payg.md` for the chosen storage contract.
- Complete before `plan:payg-execution-loop` activates scheduled reporting.
