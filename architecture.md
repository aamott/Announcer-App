# Architecture

AnnounceIt is a TypeScript monorepo for embeddable content widgets. Phase 1 validates
the platform with the Announcement Widget.

> Update your website from your phone without touching your website.

## Applications

| App | Host | Stack | Role |
|-----|------|-------|------|
| Dashboard | dashboard.announceit.com | React + Vite | User-facing management UI |
| Admin | admin.announceit.com | React + Vite | Support lookup (read-mostly) |
| API | api.announceit.com | Cloudflare Worker | Billing, collaborators, email |
| Widget runtime | widgets.announceit.com | Cloudflare Worker | Edge serve, view tracking |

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

- **Database:** Supabase PostgreSQL — users, widgets, announcements, collaborators,
  subscriptions, usage_events, audit_logs, notifications
- **Ownership:** every widget is owned by an individual user (`owner_id`) —
  there are no organizations in Phase 1. Collaborators are per-widget grants
  of a role; ownership transfer moves `owner_id` between users.
- **Auth:** Supabase Auth (email/password, Google SSO; email verification intended, not yet enforced)
- **Authorization:** RLS policies + API/worker checks mirroring `packages/permissions`

## External services

| Service | Role |
|---------|------|
| Stripe | Subscriptions (**source of truth**); PAYG/usage billing deferred to release 1.1 |
| Resend | Transactional email |
| Sentry | Error monitoring |
| Cloudflare Turnstile | Bot protection on auth (configured in Supabase Auth captcha settings) |

## Core invariants

1. **No duplicate systems** — extend packages and shared shells; do not fork logic
2. **Server-side trust model** — never trust client roles or billing state
3. **Billing boundary** — `packages/billing` decides; Stripe records; dashboard
   analytics from `usage_events` is informational only
4. **Immutable audit trail** — collaboration events append to `audit_logs`
5. **Multi-widget IA** — routes, tabs, and types are widget-agnostic even when
   Phase 1 only ships Announcement

## Widget delivery

Embed once → runtime worker serves config + announcements. Billable views
recorded per `plans/features/billing-payg.md`. Restricted state enforced at
spending cap.

### Trust boundaries (widget runtime)

- **Billable view = a request that reaches the runtime and is served** (modulo
  fraud screening). Payload responses are `Cache-Control: private, max-age=<ttl>`:
  repeat loads in the same browser within the TTL never reach the worker, which
  is how the "not billable when cache-satisfied" spec is implemented. Shared/edge
  caching of payloads is deliberately OFF — a shared cache hit would serve
  content across visitors with no billing and could poison the restricted state
  across the cap transition. For the same reason there is no client cache-hit
  signalling: it would be a forgeable billing bypass.
- **Custom CSS is a trusted-collaborator feature.** Editors control widget
  content; CSS additionally lets them restyle/deface the host page visually.
  The runtime strips the highest-risk constructs server-side as defense-in-depth
  (`@import`, external `url()`, script-binding vectors, length cap — see
  `apps/widget-runtime/src/sanitize-css.ts`), but regex sanitization is not a
  security boundary: visual defacement by a malicious editor remains possible
  by design. Owners must treat editor access as delegating control over their
  site's appearance. Sandboxed (iframe) rendering is the only full fix —
  deferred as disproportionate for Phase 1.
- **Spending-cap enforcement fails open.** When billing data can't be loaded
  (Supabase outage, missing config), the runtime serves content rather than
  taking widgets offline (`billing-guard.ts`). This is a deliberate
  availability-over-enforcement tradeoff: the cap is the primary billing
  protection when healthy, but it is NOT a hard gate. Mitigations: the same
  infra outage usually prevents usage recording too; fraud guards still
  screen views; repeated fail-open evaluation must be alerted on (Sentry)
  so a silent cap bypass can't persist unnoticed.

## Frontend standards

React + TypeScript + Vite on Cloudflare Pages. No inline CSS. Reusable components.
Accessible. Mobile-first.

## Phase strategy

| Phase | Goal | Status |
|-------|------|--------|
| Phase 1 | MVP — architecture validation | Complete |
| — | Launch readiness + release 1.1 (PAYG) — see `plans/` epics | Planned |
| Phase 2 | Blog widget | Not started (gated by hardening epic) |
| Phase 3 | Advanced widgets | Not started |

Each phase extends the same UI shell, API patterns, and data model.

## Related docs

| Doc | Purpose |
|-----|---------|
| `OPEN_ITEMS.md` | Active work detail |
| `plans/` | Living specs (`features/`) + status-named work items |
| `DEPLOYMENT.md` | Production deploy runbook |
| `AGENTS.md` | Agent entry point |
