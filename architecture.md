# Architecture

AnnounceIt is a TypeScript monorepo for embeddable content widgets. Phase 1 validates the platform with the Announcement Widget.

> Update your website from your phone without touching your website.

**This document describes the end-goal architecture, not just the launch state.** Activation is staged — launch, release 1.1 (PAYG, ~weeks after launch), Phase 2 (Blog) — but the architecture is built once, end-state-first: staged features are designed in and dormant, never retrofitted. Where a subsystem is not yet active that is a deliberate activation state, not a speculative maybe.

## Applications

| App            | Host                     | Stack             | Role                          |
| -------------- | ------------------------ | ----------------- | ----------------------------- |
| Dashboard      | dashboard.announceit.com | React + Vite      | User-facing management UI     |
| Admin          | admin.announceit.com     | React + Vite      | Support lookup (read-mostly)  |
| API            | api.announceit.com       | Cloudflare Worker | Billing, collaborators, email |
| Widget runtime | widgets.announceit.com   | Cloudflare Worker | Edge serve, view tracking     |

## Repository layout

```text
apps/dashboard/       Dashboard SPA
apps/admin/           Admin SPA
apps/api/             Authenticated billing & server mutations
apps/widget-runtime/  Public widget delivery
packages/types/       Domain types + tier constants
packages/permissions/ Pure role → capability logic
packages/billing/     Usage/cap/threshold decisions + Stripe SDK wrapper (stripe.ts)
packages/api-client/  Typed Supabase access
packages/ui/          Shared React components
packages/email/       Resend templates + transport
supabase/migrations/  Schema + RLS
e2e/                  Playwright critical-path specs
```

## Data & auth

- **Database:** Supabase PostgreSQL — users, widgets, announcements, collaborators, subscriptions, usage_events, audit_logs, notifications
- **Ownership:** every widget is owned by an individual user (`owner_id`) — there are no organizations in Phase 1. Collaborators are per-widget grants of a role; ownership transfer moves `owner_id` between users.
- **Auth:** Supabase Auth (email/password, Google SSO; email verification intended, not yet enforced)
- **Authorization:** RLS policies + API/worker checks mirroring `packages/permissions`

## External services

| Service | Role |
| --- | --- |
| Stripe | Subscriptions + PAYG usage billing (**source of truth**). PAYG activates in release 1.1 — metering, threshold logic, and cap enforcement are already built; 1.1 adds only the scheduled reporting loop and UI un-hiding |
| Resend | Transactional email |
| Sentry | Error monitoring |
| Cloudflare Turnstile | Bot protection on auth (configured in Supabase Auth captcha settings) |

## Core invariants

1. **No duplicate systems** — extend packages and shared shells; do not fork logic
2. **Server-side trust model** — never trust client roles or billing state
3. **Billing boundary** — `packages/billing` decides; Stripe records; dashboard analytics from `usage_events` is informational only
4. **Immutable audit trail** — collaboration events append to `audit_logs`
5. **Multi-widget IA** — routes, tabs, and types are widget-agnostic even when Phase 1 only ships Announcement. This is load-bearing end-goal architecture (Blog is committed, not speculative), distinct from speculative generality in _new_ work: build new features for the consumer at hand, generalize when a second real consumer exists — but do not tear out the widget-agnostic shell that already exists

## Widget delivery

Embed once → runtime worker serves rendered widget content. Announcement widgets load a bounded feed. Callouts keep one content block in their widget configuration, so they skip feed and schedule reads. Usage metering (`usage_events`) is always on — it feeds analytics at launch and becomes the PAYG input at release 1.1. Billable views recorded per `plans/features/billing-payg.md`. Restricted state is enforced at the included-view allowance while PAYG is inactive, and independently at the owner-set spending cap. The upgrade path to 1.1 is activation (cron trigger + UI), not rework.

The runtime reads widget metadata and its owner's subscription together. If the join fails, separate reads preserve best-effort serving. The runtime and Billing status read usage through one lookup over per-widget daily totals and, for a mid-day start, the opening partial day's raw events. The raw event transaction maintains the totals. Entitlement and period selection stay in the shared billing package.

### Trust boundaries (widget runtime)

- **Billable view = a request that reaches the runtime and is served** (modulo fraud screening). Payload responses are `Cache-Control: private, max-age=<ttl>`: repeat loads in the same browser within the TTL never reach the worker, which is how the "not billable when cache-satisfied" spec is implemented. Shared/edge caching of payloads is deliberately OFF — a shared cache hit would serve content across visitors with no billing and could poison the restricted state across the cap transition. For the same reason there is no client cache-hit signalling: it would be a forgeable billing bypass.
- **Custom CSS is a trusted-collaborator feature.** Editors control widget content. Generated styles scope to one widget instance. Authored CSS can still restyle the host page. The canonical renderer strips the highest-risk constructs before serving or previewing CSS as defense-in-depth (`@import`, external `url()`, script-binding vectors, length cap — see `packages/widget-renderer/src/sanitize-css.ts`), but regex sanitization is not a security boundary: visual defacement by a malicious editor remains possible by design. Owners must treat editor access as delegating control over their site's appearance. Sandboxed (iframe) rendering is the only full fix — deferred as disproportionate for Phase 1.
- **Serving-cap enforcement fails open.** When billing data can't be loaded (Supabase outage, missing config), the runtime serves content to keep widgets online (`billing-guard.ts`). The included-view allowance and spending cap provide best-effort protection. The same outage usually prevents usage recording too, and fraud guards still screen views. Workers Logs records fail-open and metering-write warnings for the operator monitors described in `DEPLOYMENT.md`.

## Frontend standards

React + TypeScript + Vite on Cloudflare Pages. Styling uses controlled Tailwind utilities with semantic tokens and reusable variants; no inline styles. Accessible. Mobile-first. Legacy CSS modules are transitional until migrated.

## Phase strategy

| Phase | Goal | Status |
| --- | --- | --- |
| Phase 1 | MVP — architecture validation | Complete |
| 1.1 | PAYG activation + domain allowlist — weeks after launch, not a phase | Planned |
| Phase 2 | Blog and FAQ widgets | Hosted development pilot |
| Phase 3 | Advanced widgets | Not started |

Each phase extends the same UI shell, API patterns, and data model.

## Related docs

| Doc             | Purpose                                              |
| --------------- | ---------------------------------------------------- |
| `plans/`        | Living specs (`features/`) + status-named work items |
| `DEPLOYMENT.md` | Production deploy runbook                            |
| `AGENTS.md`     | Agent entry point                                    |
