# Phase 1 UI — Account Pages

Routes and nav: `phase-1-ui-nav.md`.

## Overview page

Account-level landing: billing usage summary, overview stats, 3–5 recently updated
widgets, action-needed alerts, collaboration events if in summary payload.

**Primary action:** `+ New Widget`. Recent cards may expose `Publish` and `Design`.

**Low-API:** single compact payload (`accountSummary`, `billingSummary`,
`widgetSummaries[]`, `alerts[]`). No per-widget requests. Frontend may compute
display-only totals; never infer billing usage or permissions from analytics.

## Content page

Central announcement workspace across all widgets. Filter by widget; optional
published state/date if clean. Create, edit, delete by role. Navigate to owning
widget when needed.

**Excluded filters:** draft, scheduled, archived, multi-widget-type.

## Content creation flow

1. Select announcement widget → 2. Open editor → 3. Preview (if supported) →
4. Publish. No drafts or scheduling.

## Announcement editor

**Required:** Title, Content. **Optional:** publish toggle, ordering, preview.
**Excluded:** drafts, scheduling, revision history.

## Analytics page

Total views, monthly views, per-widget views. Read-only from `usage_events`.
Informational only — not billing source of truth (see `features/billing.md`).

## Billing page

Subscription visibility, PAYG enable (enable → set cap → confirm), spending-cap
management, 80/90/100% warning states. All decisions via `packages/billing`;
Stripe reconciles.

## Account page

Profile, session, sign-out. Mobile nest Analytics + Billing here.

## Shared UI states

Every surface needs defined loading, error, success, permission-denied, and empty
states. Destructive actions require confirmation.
