# Phase 1 Build — Spine (WP-00–05)

Authoritative serial spine. Feature WPs: `phase-1-build-features.md`.

## Guiding constraints

- Scope: only `phase-1-mvp.md`. No drafts, scheduling, realtime, or future widgets.
- Extensibility: generic route/tab/editor shells per `ui-design-core.md`.
- Stripe is billing source of truth. Server-side authorization always.
- TypeScript strict. No inline CSS. Accessible. Mobile-first. Tested.

## Dependency graph

```text
WP-00 Monorepo ─┬─> WP-01 Types ─┬─> WP-02 Permissions
                │                ├─> WP-03 Billing logic
                │                └─> WP-04 DB schema + RLS
                └─> WP-05 Dashboard shell
                          │
        (spine done) ─────┴──> WP-06..17 (parallel) — see features doc
```

## WP-00 — Monorepo skeleton

Root workspaces, strict TS, ESLint/Prettier, Vitest workspace, empty apps/packages.
**Verify:** `npm install`, lint, typecheck, test.

## WP-01 — Shared domain types

`packages/types`: Role, Tier, User, Widget, WidgetConfig, Announcement,
WidgetCollaborator, Subscription, UsageEvent, AuditLog, Notification, DTOs.
Tier limits match `features/billing.md` and `features/auth.md`.

## WP-02 — Permissions engine

`packages/permissions`: `can(role, action, context)` for every capability in
`features/auth.md` and `phase-1-ui-nav.md`. Ownership transfer + collaborator limits.

## WP-03 — Billing logic

`packages/billing`: included usage, overage, spending-cap evaluation, 80/90/100%
thresholds, restricted state, $5 threshold trigger. Pure decisions — no Stripe calls.

## WP-04 — Database schema + RLS

`supabase/migrations`: all tables from `features/database.md`. Immutable audit_logs.
RLS enforces permission model. Commented Phase 2/3 tables reserved.

## WP-05 — Dashboard shell

`apps/dashboard`: full route model, responsive nav, auth-aware layout, PermissionGate,
loading/error/empty states. Page bodies are stubs for feature WPs.

## Definition of done (every WP)

1. Matches `plans/` specs; no out-of-phase features
2. Strict-typed, modular, accessible, mobile-first
3. Server-side authorization enforced
4. Required tests green
5. `npm run typecheck && npm run lint && npm run test:run` clean
6. Update STATUS.md when complete
