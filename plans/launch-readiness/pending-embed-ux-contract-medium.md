# Story: Embed UX contract (end-user states)

- **Epic:** `plans/pending-launch-readiness-large.md`
- **Difficulty:** medium
- **Priority:** P1 — the embedded widget is the product surface end users see

## Problem

The embed loader silently no-ops on invalid data, missing mount, and fetch
errors. Restricted state is plain text. No spec'd loading state, empty-feed
state, error behavior, accessibility contract, or layout-shift guidance.
**Decided 2026-12-02:** restricted-state is owner-configurable, defaulting to
**disappear** (render nothing) — visitors never see billing problems; owners learn
via cap emails/dashboard. Owners may opt into a public message.

## Scope

- Spec + implement: loading, empty-feed, network-error, no-mount diagnostics,
  restricted-state presentation
- Accessibility contract: feed labeling, roles, contrast
- Layout-shift (CLS) guidance/reserved space
- Implement restricted-state configurability: default empty render, opt-in public message

## Acceptance

- Every embed failure mode has spec'd, implemented behavior — nothing silent
- Accessibility contract documented and tested
- Living spec created/updated in `plans/features/` (embed UX)
- `npm run typecheck && npm run lint && npm run test:run` green
