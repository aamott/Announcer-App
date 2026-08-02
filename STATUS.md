# STATUS

Last updated: 2026-08-02

## Current phase

| Phase | Status | Plan |
|-------|--------|------|
| Phase 1 — MVP | **Complete** | `plans/phase-1-mvp.md` |
| Phase 2 — Blog | Not started | (to be authored) |
| Phase 3 — Advanced widgets | Not started | (to be authored) |

## Phase 1 work packages (complete)

All verified. WP definitions: `plans/phase-1-build-spine.md`, `plans/phase-1-build-features.md`.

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

**Suite:** 325 unit tests; 6 Playwright specs; all `verify:*` scripts green.

## Phase 1 hardening (in progress)

| Item | Status | Plan |
|------|--------|------|
| OPI-005 — Configurable `maxItems` per widget | **Complete** | `plans/other_tasks/complete-opi-005-maxitems-small.md` |
| OPI-004 — Widget lifecycle status field | Pending | `plans/phase-1-hardening.md` |
| Stripe webhook — signed route + idempotent handlers | Pending | `plans/phase-1-hardening.md` |

OPI-005 added `maxItems: number | null` to `WidgetConfig` (null = unbounded),
enforced in the widget runtime via PostgREST query limit + `capAnnouncements`
defensive slice, exposed in the designer Basics tab. Migration `0006` backfills
existing rows to `null`. 23 new tests cover cap/normalize/floor/clamp edge cases.

## Phase 2 planning (not started)

- [ ] Author `plans/phase-2-blog.md`
- [ ] Author `plans/features/widgets-blog.md`
- [ ] Update `architecture.md` for blog content model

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
| plans/features/* | 100 | Feature requirements |
| plans/phase-* | 120 | Phase scope and WPs |
