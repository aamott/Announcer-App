# STATUS

Last updated: 2026-12-02

## Current phase

| Phase | Status | Plan |
|-------|--------|------|
| Phase 1 — MVP | **Complete** | `plans/archive/phase-1-execution/phase-1-mvp.md` |
| Phase 2 — Blog | Not started | (to be authored) |
| Phase 3 — Advanced widgets | Not started | (to be authored) |

## Phase 1 work packages (complete)

All verified. WP definitions (historical): `plans/archive/phase-1-execution/`.

| WP | Summary | Verify |
|----|---------|--------|
| WP-00 | Monorepo skeleton | lint, typecheck, test:run |
| WP-01 | Shared types | packages/types tests |
| WP-02 | Permissions engine | packages/permissions tests |
| WP-03 | Billing logic | verify:payg |
| WP-04 | DB schema + RLS | db:migrate, verify:auth |
| WP-05 | Dashboard shell | dashboard routing tests |
| WP-06 | Auth & onboarding | verify:auth |
| WP-07 | Widget management | widget tests, verify:auth |
| WP-08 | Announcement content | verify:content |
| WP-09 | Sharing & collaborators | verify:email |
| WP-10 | Analytics UI | analytics tests |
| WP-11 | Billing UI + Stripe | verify:billing-api |
| WP-12 | Widget runtime | verify:worker |
| WP-13 | Admin panel | admin + API tests |
| WP-14 | Email & notifications | verify:email |
| WP-15 | Security & fraud | Turnstile + fraud tests |
| WP-16 | Widget designer | designer tests |
| WP-17 | E2E + billing harness | test:e2e, verify:billing-e2e |

**Suite:** 371 unit tests; 6 Playwright specs; all `verify:*` scripts green.

## Phase 1 hardening (in progress)

Epic: `plans/pending-phase1-hardening-medium.md` — stories in `plans/phase1-hardening/`,
status visible in filenames. Gates Phase 2.

- OPI-005 — Configurable `maxItems` per widget: **complete** (migration `0006`,
  runtime cap, designer input, 23 tests).
- OPI-004 — Widget lifecycle status field: pending.
- Security hardening (RLS migration `0007`, runtime trust boundaries): **complete upstream**.
- Stripe webhook — signed route implemented upstream (state-reconciliation design);
  remaining: `verify:billing-api` coverage. Story: `plans/phase1-hardening/pending-stripe-webhook-medium.md`.

## Launch readiness (planned, not started)

Epic: `plans/pending-launch-readiness-large.md` — 8 user-facing gap stories (P0/P1)
from the 2026-12 plan review. P0s block launching to real users: onboarding/embed
verification, billing self-service, widget role resolution, lifecycle deletion.

## Release 1.1 — PAYG (decided, not started)

Epic: `plans/pending-release-1.1-payg-medium.md` — PAYG postponed from launch
(decision 2026-12-02); launch is flat tiers + hard caps. Metering already records,
so 1.1 is a small delta: cron reporting loop, cap notifications, PAYG UI.

## Phase 2 planning (not started)

Epic stub: `plans/pending-phase2-blog-large.md` — blocked by hardening gate.

## Resolved follow-ups

- OPI-001 — Test env `.env` leakage → mitigated in test setup (root cause in OPEN_ITEMS backlog)
- OPI-002 — Stale deferred-design comments → resolved (doc reorg)
- OPI-003 — Widget card name link → resolved (detail index redirects to overview)

## Document maintenance

| File | Max lines | Update when |
|------|-----------|-------------|
| architecture.md | 200 | Architecture changes |
| STATUS.md | 300 | WP/phase status changes |
| OPEN_ITEMS.md | ~150 | Active work only |
| plans/features/* | 100 | Living specs |
| plans work items | 120 | Status-named epics/stories/tasks |
