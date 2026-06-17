# PHASE_1_BUILD_PLAN.md

> **Status:** Authoritative implementation plan for Phase 1 (Internal MVP).
> **Audience:** Every coding agent working on Phase 1.
> **Read first:** `00_PROJECT_SUMMARY.MD`, `01_ARCHITECTURE.MD`, `PHASE_1_MVP.md`, `PHASE_1_UI_PLAN.md`, then this document, then the feature doc(s) for your work package.
> **Current implementation status:** See §8 before starting work. Completed WPs should not be reimplemented.

This document breaks Phase 1 into discrete, independently shippable **Work Packages (WPs)**. Each WP lists its scope, dependencies, the files/areas it owns, acceptance criteria, and the tests required before it can be called done. The final section, **Agent Hand-off**, says exactly when to hand a WP to a dedicated agent and the verbatim instruction to give that agent.

---

## 0. Guiding Constraints (do not violate)

- **Scope:** Implement only what `PHASE_1_MVP.md` allows. No Blog/Changelog/Status/Newsletter, no drafts, no scheduled publishing, no revision history, no realtime.
- **Extensibility:** Preserve the multi-widget information architecture from `UI_DESIGN.md` / `PHASE_1_UI_PLAN.md`. Generic route + tab + editor shells, not announcement-only ones.
- **Stripe is billing source of truth.** Never compute billable usage from dashboard analytics.
- **Server-side authorization.** Never trust client-provided roles/permissions. RLS + worker-side checks enforce everything.
- **TypeScript strict everywhere. Fully typed. Modular. Tested.**
- **Frontend:** no inline CSS, reusable components, accessible, mobile-first.

---

## 1. Target Repository Layout (monorepo)

```text
/
├─ package.json                 # npm workspaces root
├─ tsconfig.base.json           # shared strict TS config
├─ .eslintrc.cjs / eslint.config.js
├─ .prettierrc
├─ vitest.workspace.ts          # aggregates package/app test projects
├─ apps/
│  ├─ dashboard/                # React + Vite + TS  → dashboard.announceit.com
│  ├─ admin/                    # React + Vite + TS  → admin.announceit.com
│  └─ widget-runtime/           # Cloudflare Worker   → widgets.announceit.com
├─ packages/
│  ├─ types/                    # shared domain model + DTO types (no runtime deps)
│  ├─ permissions/              # pure role→capability logic (+ unit tests)
│  ├─ billing/                  # pure usage/spending-cap/threshold logic (+ unit tests)
│  ├─ api-client/               # Supabase client + typed data access for the dashboard
│  └─ ui/                       # shared React design-system components
├─ supabase/
│  ├─ migrations/               # SQL schema + RLS policies
│  └─ seed.sql
└─ plan docs/
```

**Why this shape:** the `packages/*` layer holds the architecture-defining, highly-testable logic (permissions, billing, types) that every app and the worker consume. Apps stay thin. This is what Phase 1 exists to validate.

---

## 2. Work Package Dependency Graph

```text
WP-00 Skeleton/Monorepo ─┬─> WP-01 Types ─┬─> WP-02 Permissions
                         │                ├─> WP-03 Billing logic
                         │                └─> WP-04 DB schema + RLS
                         │
                         └─> WP-05 Dashboard shell (nav/routes/auth-aware)
                                   │
   (WP-01..05 done) ──────────────┴──> the parallelizable feature WPs below:
        WP-06 Auth & onboarding
        WP-07 Widget management (CRUD/clone)
        WP-08 Announcement content (editor + Content hub)
        WP-09 Sharing & collaborators (roles, invites, ownership transfer)
        WP-10 Analytics UI
        WP-11 Billing UI + Stripe integration
        WP-12 Widget runtime worker (serve + usage tracking + caching)
        WP-13 Admin panel
        WP-14 Email/notifications (Resend)
        WP-15 Security (Turnstile, fraud guards)
   WP-16 Design/Customizer tab  ── see §5
   WP-17 E2E + billing harness  ── after the feature WPs it covers
```

**The serial spine (must be built first, mostly by the lead agent):** WP-00 → WP-01 → {WP-02, WP-03, WP-04} → WP-05.
**The parallel fan-out:** once the spine exists, WP-06 through WP-15 can each be handed to a separate agent. See §4 for ordering and §6 for hand-off instructions.

---

## 3. Work Packages (detailed)

### WP-00 — Monorepo skeleton & tooling  *(LEAD AGENT)*
**Scope:** npm workspaces root, `tsconfig.base.json` (strict), ESLint + Prettier, Vitest workspace, shared scripts. Empty-but-valid `apps/*` and `packages/*` with their own `package.json` + `tsconfig.json`.
**Owns:** root configs, all `package.json`/`tsconfig.json` files.
**Acceptance:** `npm install` succeeds; `npm run typecheck`, `npm run lint`, `npm run test` run across the workspace (even if mostly empty); each app boots.
**Tests:** smoke test in each package proving the test runner is wired.

### WP-01 — Shared domain types  *(LEAD AGENT)*
**Scope:** `packages/types`. Canonical TS types for: `Role` (`owner|editor|announcement_manager|viewer`), `Tier` (`free|standard|premium`), `User`, `Widget`, `WidgetConfig`, `Announcement`, `WidgetCollaborator`, `Subscription`, `UsageEvent`, `AuditLog`, `Notification`, and API DTOs. Tier limit constants (widget caps, collaborator caps, included views).
**Depends on:** WP-00.
**Owns:** `packages/types/**`.
**Acceptance:** types compile, exported via package entry; tier-limit table matches `04_BILLING_AND_PAYG.MD` and `02_AUTH_AND_PERMISSIONS.MD`.
**Tests:** type-level tests / constant assertions.

### WP-02 — Permissions engine  *(LEAD AGENT)*
**Scope:** `packages/permissions`. Pure functions: `can(role, action, context)` covering every capability in `02_AUTH_AND_PERMISSIONS.MD` and `PHASE_1_UI_PLAN.md` (view, manage announcements, modify config/design, manage billing, manage collaborators, transfer ownership). Ownership-transfer rule (exactly one owner; prior owner → editor; confirmation required). Collaborator-limit checks by tier (owner excluded from count).
**Depends on:** WP-01.
**Owns:** `packages/permissions/**`.
**Acceptance:** capability matrix matches docs exactly; used by both dashboard UI gating and (mirrored by) server/RLS.
**Tests (required by AGENTS.md):** unit tests for every role × action cell + ownership transfer + collaborator-limit edge cases.

### WP-03 — Billing & PAYG logic  *(LEAD AGENT)*
**Scope:** `packages/billing`. Pure functions: included-usage lookup per tier, overage computation, spending-cap evaluation (subscription + PAYG), 80/90/100% threshold state machine, restricted-widget state decision, $5.00 threshold-billing trigger. **No Stripe calls here** — pure decisions only; the Stripe side effects live in WP-11.
**Depends on:** WP-01.
**Owns:** `packages/billing/**`.
**Acceptance:** matches `04_BILLING_AND_PAYG.MD` precisely (caps include subscription + PAYG; 100% disables billable usage; threshold = $5.00).
**Tests (required):** unit tests for usage calc, spending caps, threshold transitions, restricted-state decision. Provide the **billing test harness** generating 10/100/1000/10000 simulated views without real traffic.

### WP-04 — Database schema + RLS  *(LEAD AGENT)*
**Scope:** `supabase/migrations`. Tables from `11_DATABASE_SCHEMA.md`: `users`, `widgets`, `widget_collaborators`, `announcements`, `subscriptions`, `usage_events`, `audit_logs`, `notifications`. Immutable `audit_logs` (no update/delete policy). RLS policies enforcing the permission model server-side. `seed.sql` for local dev. Reserve (commented) Phase 2/3 tables.
**Depends on:** WP-01 (shape parity).
**Owns:** `supabase/**`.
**Acceptance:** migrations apply cleanly; RLS denies cross-tenant access; audit logs cannot be mutated.
**Tests (integration, may land with WP-06/09):** RLS allow/deny tests per role.

### WP-05 — Dashboard app shell  *(LEAD AGENT)*
**Scope:** `apps/dashboard`. Vite+React+TS app. Router with the full Phase 1 route model (`/`, `/overview`, `/content`, `/widgets`, `/widgets/:id`, `/widgets/:id/{overview,content,design,analytics,sharing,settings}`, `/analytics`, `/billing`, `/account`; `/home` may redirect to `/overview`). Responsive nav (desktop: Overview/Widgets/Content/Analytics/Billing/Account; mobile: Overview/Widgets/Content/Account with Analytics+Billing nested under Account). Auth-aware layout (session context, protected routes), permission-gate component (consumes WP-02), shared feedback primitives (loading/error/success/permission-denied/destructive-confirm), and **defined empty states** for every surface. Pages are stubs that feature WPs fill in.
**Depends on:** WP-00, WP-01, WP-02, WP-05 uses `packages/ui`.
**Owns:** `apps/dashboard/**` shell + routing + layout; feature WPs own their page bodies.
**Acceptance:** every route renders a page shell; nav matches IA; switching role in a dev toggle hides/disables the right controls; mobile nav collapses correctly.
**Tests:** routing + permission-gate component tests.

---

### Parallelizable feature WPs (after the spine)

### WP-06 — Auth & onboarding
Supabase Auth: email/password + Google SSO + required email verification. Sign-up/sign-in/reset screens (Turnstile-protected, see WP-15). Session bootstrap into the shell. Profile row creation on first login. **Critical-path E2E:** signup → verify → first login.
**Depends on:** WP-04, WP-05, WP-15 (Turnstile).
**Feature doc:** `02_AUTH_AND_PERMISSIONS.MD`.

### WP-07 — Widget management
Widget CRUD + clone + the creation wizard (Step 1 type — Announcement is the only selectable option but the step exists; Step 2 name; Step 3 appearance/design entry point; Step 4 embed code). Widgets Home uses responsive widget cards by default; card body opens Widget Details; visible card actions are `Publish` and `Design`; secondary/destructive actions live in the kebab menu. Widget Details includes an Overview plus Content/Design/Analytics/Sharing/Settings sections. Enforce per-tier widget caps via WP-03/WP-02.
**Depends on:** WP-04, WP-05, WP-01.
**Feature doc:** `UI_DESIGN.md` (Widgets), `PHASE_1_UI_PLAN.md`.

### WP-08 — Announcement content
Announcement editor (Title, Content; optional publish/ordering controls — **no drafts/scheduling**). Content hub: list across widgets, filter by widget (+ published state/date if clean), create/edit/delete by role. Widget-detail Content tab reuses the same editor shell.
**Depends on:** WP-04, WP-05, WP-07.
**Feature doc:** `PHASE_1_UI_PLAN.md` (Content), `UI_DESIGN.md`.

### WP-09 — Sharing & collaborators
Invite flow (invite → accept-before-active), role assignment, collaborator-limit enforcement by tier, ownership transfer (confirmation; prior owner → editor), audit-log writes for all collaboration events. Sharing tab UI.
**Depends on:** WP-02, WP-04, WP-05, WP-14 (emails).
**Feature doc:** `02_AUTH_AND_PERMISSIONS.MD`.

### WP-10 — Analytics UI
Total views, monthly views, per-widget views. Top-level `/analytics` + widget-detail Analytics tab sharing the same components/data. Read-only; sourced from `usage_events` (informational) — **clearly not** the billing source of truth.
**Depends on:** WP-04, WP-05, WP-12 (produces usage_events).
**Feature doc:** `05_ANALYTICS.md` (to be authored post-Phase-1 per AGENTS.md TODO) — for Phase 1 use the metrics list in `PHASE_1_UI_PLAN.md`.

### WP-11 — Billing UI + Stripe
Subscription visibility/upgrade, PAYG enable flow (enable → set cap → confirm), spending-cap management, threshold-billing status, warning states (80/90/100%). Stripe webhooks → `subscriptions`/`usage_events` reconciliation. Consumes WP-03 for all decisions; Stripe remains source of truth.
**Depends on:** WP-03, WP-04, WP-05, WP-14.
**Feature doc:** `04_BILLING_AND_PAYG.MD`.

### WP-12 — Widget runtime worker
`apps/widget-runtime` Cloudflare Worker: serve widget config + announcements at the edge, stale-while-revalidate edge cache, 30s browser cache (LocalStorage) default, record **billable** views per `04_BILLING_AND_PAYG.MD` definition, enforce restricted state at/over cap, basic fraud guards (WP-15). Embed snippet/loader.
**Depends on:** WP-04, WP-03, WP-01.
**Feature doc:** `01_ARCHITECTURE.MD`, `08_INFRASTRUCTURE.MD`, `10_SECURITY_AND_FRAUD.MD`.

### WP-13 — Admin panel
`apps/admin`: user lookup, widget lookup, subscription lookup. Admin-only auth. Read-mostly.
**Depends on:** WP-04, WP-05 patterns, WP-01.
**Feature doc:** `06_ADMIN_PANEL.md` (post-Phase-1 TODO) — for Phase 1 use the lookups in `PHASE_1_MVP.md`.

### WP-14 — Email & notifications (Resend)
Verification, password reset, billing 80/90/payment-failure, collaboration (invite sent/accepted, ownership transferred). All emails retryable, logged, auditable. `notifications` table integration.
**Depends on:** WP-04.
**Feature doc:** `09_EMAIL_AND_NOTIFICATIONS.MD`.

### WP-15 — Security & fraud
Turnstile on signup/login/reset/public endpoints. View-fraud guards in the worker (rapid repeats, spikes, bot signatures). Spending-cap as primary billing protection (ties to WP-03/WP-11).
**Depends on:** WP-05 (forms), WP-12 (worker).
**Feature doc:** `10_SECURITY_AND_FRAUD.MD`.

### WP-16 — Design / Widget Customizer tab  *(see §5)*

### WP-17 — E2E + billing harness
Playwright E2E for the 10 critical paths in `07_TESTING.MD`. Wires WP-03's billing harness into integration/E2E.
**Depends on:** the feature WPs each path covers.
**Feature doc:** `07_TESTING.MD`, `04_BILLING_AND_PAYG.MD`.

---

## 4. Build Order & Parallelization Timeline

**Stage A — Serial spine (lead agent, do not parallelize):**
WP-00 → WP-01 → WP-02 + WP-03 + WP-04 (these three can overlap once types land) → WP-05.

**Stage B — Fan-out (one agent per WP, mostly parallel) — START SPLITTING HERE:**
- First wave (no cross-deps beyond the spine): **WP-06 (Auth)**, **WP-12 (Worker)**, **WP-14 (Email)**, **WP-15 (Security)**.
- Second wave (depend on first wave): **WP-07 (Widgets)** → then **WP-08 (Content)**, **WP-09 (Sharing)**, **WP-10 (Analytics)**, **WP-11 (Billing)**.

**Stage C — Integration:** WP-17 E2E once its covered paths exist. WP-16 should be implemented from the Widget Designer specification in §5 and `plan docs/suggestions/Widget Designer.md`.

**Practical note on conflicts:** the spine establishes shared files (router table, nav config, types). Feature agents own their WP's feature files, but they must read related plan docs for cross-cutting compatibility before implementation. They should *add* route bodies and feature folders, not edit the shared shell. Keep one owner for shared files (the lead) to avoid merge churn, and report plan conflicts instead of silently choosing one source.

---

## 5. Widget Customizer (WP-16)

The **Design tab / Widget Customizer** is owned by WP-16 and should be implemented from `plan docs/suggestions/Widget Designer.md` while preserving compatibility with `UI_DESIGN.md`, `PHASE_1_UI_PLAN.md`, WP-07 widget management, WP-12 runtime rendering, and WP-02 permissions.

Required compatibility:

- WP-07 owns widget CRUD, Widgets Home, Widget Details, and entry points into `Design`.
- WP-16 owns the designer/customizer experience opened from those entry points.
- WP-12 must render saved `WidgetConfig` consistently with what the designer edits.
- WP-02 permissions must gate who can modify design/config.

The designer should be mobile-first, full-screen when open, and generic across future widget types. Editing should use local draft state and client-side preview updates; server calls occur only on explicit Save. Discard/close must protect unsaved changes. The first/basic editing surface must include the widget name so long names can be handled and renamed without leaving the designer.

---

## 6. Agent Hand-off Instructions

Give each agent the block below verbatim (fill the WP id). All agents inherit the global constraints in §0 and must follow `AGENTS.md` testing rules. A WP-specific feature file defines primary ownership, not isolation: agents must read every related plan file needed for routing, UI, permissions, data model, billing, runtime, or testing compatibility.

> **Standard preamble for every feature agent:**
> "You are implementing **<WP-id> <name>** for the AnnounceIt Phase 1 MVP. Before writing code, read `plan docs/00_PROJECT_SUMMARY.MD`, `plan docs/01_ARCHITECTURE.MD`, `plan docs/PHASE_1_MVP.md`, `plan docs/PHASE_1_UI_PLAN.md`, `plan docs/PHASE_1_BUILD_PLAN.md` (this WP's section), and your feature doc(s) listed in the WP. Also read any related feature docs needed for cross-cutting compatibility; for example, auth work that changes screens must read the UI plan, and widget work that changes design/config must read the runtime, permissions, and UI plans. Reuse `packages/types`, `packages/permissions`, `packages/billing`, `packages/ui`, and the dashboard shell in `apps/dashboard` — do not create parallel/duplicate systems. Only add code inside the files your WP owns; do not modify shared shell files (router table, nav config, base layout) — if you need a change there, list it for the lead agent. Strict TS, fully typed, no inline CSS, accessible, mobile-first. Write unit + integration tests as required by `AGENTS.md`; run `npm run typecheck && npm run lint && npm run test -- --run` and ensure clean before declaring done. Stop and report if a requirement implies out-of-Phase-1 scope or if plan documents conflict."

Per-WP task line to append:
- **WP-06 Auth:** "Implement Supabase email/password + Google SSO + required email verification, the auth screens (Turnstile-protected), session bootstrap, and profile creation. Cover the signup→verify→login critical path with an integration/E2E test."
- **WP-07 Widgets:** "Implement widget CRUD, clone, and the 4-step creation wizard (Announcement is the only selectable type; Step 3 appearance/design entry point), Widgets Home responsive cards, and the widget-detail Overview + tab shell. Enforce per-tier widget caps via `packages/billing`/`packages/permissions`."
- **WP-08 Content:** "Implement the announcement editor (Title + Content, optional ordering/publish toggle, NO drafts/scheduling) and the Content hub (cross-widget list, filter by widget, role-gated create/edit/delete). Reuse a shared editor shell."
- **WP-09 Sharing:** "Implement collaborator invites (accept-before-active), role assignment, tier collaborator limits (owner excluded), and ownership transfer (confirmation; prior owner→editor). Write immutable audit-log entries and trigger WP-14 emails."
- **WP-10 Analytics:** "Implement total/monthly/per-widget views UI at `/analytics` and the widget Analytics tab from `usage_events`. Make clear in code/comments this is informational, not the billing source of truth."
- **WP-11 Billing:** "Implement subscription view/upgrade, PAYG enable flow, spending-cap management, threshold + warning states (80/90/100%), and Stripe webhook reconciliation. Use `packages/billing` for all decisions; Stripe is the source of truth. Include the integration tests for Stripe reporting + threshold billing."
- **WP-12 Worker:** "Implement the Cloudflare Worker that serves widget config + announcements with stale-while-revalidate edge cache and 30s LocalStorage browser cache, records billable views per the billing doc's definition, enforces restricted state at cap, applies `WidgetConfig.theme`+`customCss`, and ships the embed loader. Add fraud guards from WP-15."
- **WP-13 Admin:** "Implement the admin app with user/widget/subscription lookup and admin-only auth, reusing dashboard UI patterns."
- **WP-14 Email:** "Implement Resend-backed verification, password reset, billing (80/90/payment-failure), and collaboration emails. All retryable, logged, auditable via the `notifications` table."
- **WP-15 Security:** "Add Turnstile to signup/login/reset/public endpoints and worker-side view-fraud guards (rapid repeats, spikes, bot signatures)."
- **WP-17 E2E:** "Implement Playwright E2E for the 10 critical paths in `07_TESTING.MD` and wire the `packages/billing` harness into integration/E2E."

---

## 7. Definition of Done (every WP)

1. Matches the relevant plan doc; no out-of-phase features.
2. Strict-typed, modular, no inline CSS, accessible, mobile-first.
3. Server-side authorization enforced (RLS / worker), not client-trusted.
4. Required tests written and **green**: unit + integration (+ E2E where listed).
5. `npm run typecheck && npm run lint && npm run test -- --run` clean.
6. Docs updated when architecture changes (per AGENTS.md).

---

## 8. Phase 1 Implementation Status Ledger

Update this ledger whenever a WP lands, is verified, or is intentionally deferred. It is the hand-off source of truth for avoiding duplicate Phase 1 work.

| WP | Status | Evidence / owner areas | Verification |
| --- | --- | --- | --- |
| WP-00 Monorepo skeleton & tooling | Complete | Root workspaces/configs, `apps/*`, `packages/*` | `npm run lint`, `npm run typecheck`, `npm run test:run` |
| WP-01 Shared domain types | Complete | `packages/types/**` | `packages/types` unit tests; workspace typecheck |
| WP-02 Permissions engine | Complete | `packages/permissions/**`, dashboard `PermissionGate` usage | `packages/permissions` unit tests |
| WP-03 Billing & PAYG logic | Complete | `packages/billing/**`, billing harness | `packages/billing` unit tests; `npm run verify:payg` |
| WP-04 Database schema + RLS | Complete | `supabase/migrations/**`, `supabase/seed.sql`; latest owner-select fix in `0005_widget_select_owner_policy.sql` | `npm run db:migrate`; `npm run verify:auth` |
| WP-05 Dashboard app shell | Complete | `apps/dashboard` routing/layout/nav/auth shell/shared UI states | Routing and shell tests in dashboard suite |
| WP-06 Auth & onboarding | Complete | `apps/dashboard/src/auth/**`, auth pages, profile/subscription provisioning trigger | `npm run verify:auth` |
| WP-07 Widget management | Complete | `apps/dashboard/src/widgets/**`, `packages/api-client/src/widgets.ts`, widget detail tabs | Widget unit tests; widget CRUD integration in `npm run verify:auth` |
| WP-08 Announcement content | Complete | `apps/dashboard/src/content/**`, `ContentPage`, widget `ContentTab`, `packages/api-client/src/announcements.ts` | Content unit tests; announcement CRUD integration via `npm run verify:auth` / `npm run verify:content` |
| WP-09 Sharing & collaborators | Complete | `apps/dashboard/src/sharing/**`, widget `SharingTab`, API collaborator routes, email integration | Sharing/API tests; `npm run verify:email`; included in core test suite |
| WP-10 Analytics UI | Complete | `apps/dashboard/src/analytics/**`, `AnalyticsPage`, widget `AnalyticsTab`, `packages/api-client/src/usage.ts` | Analytics unit tests; core test suite |
| WP-11 Billing UI + Stripe integration | Complete | `apps/dashboard/src/pages/BillingPage.tsx`, `apps/api` billing routes, Stripe adapter usage | `npm run verify:billing-api`; `npm run verify:payg` |
| WP-12 Widget runtime worker | Complete | `apps/widget-runtime/**`, embed loader, runtime payload, cache headers, usage tracking | Worker unit tests; `npm run verify:worker` |
| WP-13 Admin panel | Complete | `packages/types/src/admin.ts` (shared DTOs), `apps/api/src/admin.ts` (server-side handler + `requireAdmin`), `apps/api/src/router.ts` (`admin_lookup` route), `apps/api/src/index.ts` (dispatch), `apps/admin/src/auth/` (Supabase client + session context + login form), `apps/admin/src/api/adminLookup.ts`, `apps/admin/src/lookup/LookupPanel.tsx` (search + result cards) | `apps/api/src/admin.test.ts` (6 tests), `apps/api/src/router.test.ts` (admin route tests), `apps/admin/src/App.test.tsx` (2 tests); core test suite (284 tests all green) |
| WP-14 Email & notifications | Complete | `packages/email/**`, `apps/api/src/email.ts`, notification store/templates/transports | Email unit tests; `npm run verify:email` |
| WP-15 Security & fraud | Complete | Turnstile auth wrappers/components; `apps/widget-runtime/src/fraud.ts`; spending-cap restricted state | Turnstile/fraud/runtime tests; core test suite |
| WP-16 Design / Widget Customizer tab | Complete | `apps/dashboard/src/widgets/designer/**`, widget `DesignTab`, Monaco editor dependency | Designer unit tests; core test suite |
| WP-17 E2E + billing harness | Complete | `playwright.config.ts`, `e2e/` (6 browser specs for critical paths 1–6), `e2e/fixtures/auth.fixture.ts`, `e2e/helpers/utils.ts`, `apps/api/src/billing-e2e.integration.test.ts` (critical paths 7–10 wiring billing harness) | `npm run test:e2e` (Playwright, requires Supabase); `npm run verify:billing-e2e`; core test suite (284 tests green) |

**Phase 1 is COMPLETE. All 17 WPs (WP-00 through WP-17) are implemented and verified.**

Current validated suite after WP-17 merge:

- `npm run lint`
- `npm run typecheck`
- `npm run test:run` (284 tests, 46 files)
- `npm run test:e2e` (Playwright — 6 browser specs, requires Supabase + dev servers)
- `npm run verify:payg`
- `npm run verify:worker`
- `npm run verify:billing-api`
- `npm run verify:billing-e2e`
- `npm run verify:email`
- `npm run verify:auth`
