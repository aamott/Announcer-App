# Phase 1 Hardening

Post-MVP fixes gated before Phase 2 (Blog) starts. These are not new features —
they close gaps left intentionally deferred during Phase 1.

## Gate intent

Phase 2 must not start until the items below are resolved or explicitly waived.
Each item is promoted to `OPEN_ITEMS.md` Active (with checklist) when work begins.

## Items

### OPI-005 — Configurable `maxItems` per widget

Cap the number of announcements rendered in a widget feed.

- **Spans:** `packages/types` (config shape) → `apps/widget-runtime` (enforce cap)
  → `apps/dashboard` widget designer (input)
- **Why gate:** Blog widget (Phase 2) will reuse the same cap pattern; settling it
  here avoids rework.
- **Acceptance:** cap configurable per widget, runtime honors it, designer exposes
  it, unit + runtime tests cover overflow behavior.

### OPI-004 — Widget lifecycle status field

Distinguish active/draft/archived widgets beyond the current data model.

- **Spans:** DB migration + RLS → dashboard header UI
- **Why gate:** UI polish, but the data model change is cheaper to land before
  Phase 2 introduces new widget types.
- **Acceptance:** status field with allowed values, RLS respects status, dashboard
  reflects status in widget card/header.

### Stripe webhook — signed route + idempotent handlers

Production billing reliability gate. Not a phase feature — an ops requirement.

- **Spans:** `apps/api` webhook route → idempotent handler table → `DEPLOYMENT.md`
- **Why gate:** Without signed webhooks, Stripe events can be missed or spoofed in
  production. Required before any real billing traffic.
- **Acceptance:** signed webhook route verifies Stripe signature; handlers are
  idempotent; `DEPLOYMENT.md` documents endpoint + secret provisioning;
  `verify:billing-api` covers the path.

## Out of scope

- Blog widget, scheduled publishing, drafts, revision history (Phase 2+)
- New widget types (Phase 3)

## Related plans

- Billing context: `features/billing-payg.md`, `features/billing.md`
- Widget model: `features/database.md`, `ui-design-widgets.md`
- Deploy: `DEPLOYMENT.md`
