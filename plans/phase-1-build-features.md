# Phase 1 Build — Features (WP-06–17)

Requires spine complete (`phase-1-build-spine.md`). Status: see `STATUS.md`.

## Parallel feature WPs

| WP | Scope | Feature doc(s) |
|----|-------|----------------|
| WP-06 Auth | Email/password, Google SSO, verification, Turnstile, profile row | features/auth.md, features/security.md |
| WP-07 Widgets | CRUD, clone, 4-step wizard, Widgets Home cards, detail tab shell | phase-1-ui-widgets.md |
| WP-08 Content | Announcement editor (Title+Content), Content hub, no drafts | phase-1-ui-pages.md |
| WP-09 Sharing | Invites (accept-before-active), roles, ownership transfer, audit | features/auth.md |
| WP-10 Analytics | Total/monthly/per-widget views from usage_events | phase-1-ui-pages.md |
| WP-11 Billing | Subscription, PAYG, caps, thresholds, Stripe integration | features/billing-payg.md |
| WP-12 Worker | Edge serve, cache, billable views, restricted state, embed | features/infrastructure.md |
| WP-13 Admin | User/widget/subscription lookup, admin-only auth | phase-1-mvp.md |
| WP-14 Email | Resend: verification, reset, billing, collaboration | features/email.md |
| WP-15 Security | Turnstile on auth forms; worker fraud guards | features/security.md |
| WP-16 Designer | Design tab / Widget Customizer from suggestions/widget-designer.md | phase-1-ui-widgets.md |
| WP-17 E2E | Playwright critical paths 1–6; billing harness paths 7–10 | features/testing.md |

## Build order

**Wave 1 (parallel):** WP-06, WP-12, WP-14, WP-15
**Wave 2:** WP-07 → WP-08, WP-09, WP-10, WP-11
**Integration:** WP-17 after covered paths exist; WP-16 after WP-07 shell

## Agent hand-off preamble

Before coding a WP, read: architecture.md, STATUS.md, phase-1-mvp.md,
phase-1-ui-nav.md, this file (your WP section), and listed feature doc(s).

Reuse `packages/types`, `packages/permissions`, `packages/billing`, `packages/ui`,
and the dashboard shell. Do not create parallel systems. Only modify files your WP
owns; report shell changes to the lead agent.

Run `npm run typecheck && npm run lint && npm run test:run` before declaring done.
Stop if requirements imply out-of-phase scope or plan conflicts.

## WP-16 designer compatibility

- WP-07 owns CRUD and Design entry points
- WP-16 owns designer UX (local draft, save-on-explicit, unsaved-changes guard)
- WP-12 renders saved WidgetConfig consistently
- WP-02 gates who can modify design

## WP-17 critical paths

1. Signup  2. Widget creation  3. Announcement publish  4. Widget render
5. Collaborator invite  6. Ownership transfer  7. Subscription upgrade
8. PAYG activation  9. Spending cap  10. Threshold billing
