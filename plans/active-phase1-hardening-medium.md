# Epic: Phase 1 Hardening

Post-MVP fixes gated before Phase 2 (Blog) starts. Not new features — they close gaps intentionally deferred during Phase 1.

## Gate intent

Phase 2 must not start until all stories in `phase1-hardening/` are complete or explicitly waived. Promote a story to `active-` when work begins (rename the file).

## Stories

See `plans/phase1-hardening/` — status is visible in filenames. The proposed gate also includes `plan:email-enumeration`, `plan:tier-quota-enforcement`, and `plan:revoke-users-delete-privilege`.

## Out of scope

- Blog widget, scheduled publishing, drafts, revision history (Phase 2+)
- New widget types (Phase 3)

## Related specs

- `plans/features/billing-payg.md`, `plans/features/billing.md`
- `plans/features/database.md`, `plans/features/ui-design-widgets.md`
- `DEPLOYMENT.md`

## Lifecycle slice

`plan:widget-lifecycle-status` is complete: lifecycle state affects runtime serving, dashboard badges, billing eligibility, and deletion semantics. The remaining hardening stories stay pending and retain their existing dependencies.

## Runtime usage

`plan:runtime-usage-metering-plan` selected exact per-widget daily totals. `plan:runtime-usage-rollup` implemented and locally verified the read optimization. Deploy the schema before its worker callers. Event-write volume remains a separate story.
