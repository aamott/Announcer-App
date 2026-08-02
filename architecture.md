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
| Widget runtime | widgets.announceit.com | Cloudflare Worker | Edge serve, cache, view tracking |

## Repository layout

```text
apps/dashboard/       Dashboard SPA
apps/admin/           Admin SPA
apps/api/             Authenticated billing & server mutations
apps/widget-runtime/  Public widget delivery
packages/types/       Domain types + tier constants
packages/permissions/ Pure role → capability logic
packages/billing/     Pure usage / cap / threshold logic (no Stripe)
packages/api-client/  Typed Supabase access
packages/ui/          Shared React components
packages/email/       Resend templates + transport
supabase/migrations/  Schema + RLS
e2e/                  Playwright critical-path specs
```

## Data & auth

- **Database:** Supabase PostgreSQL — users, widgets, announcements, collaborators,
  subscriptions, usage_events, audit_logs, notifications
- **Auth:** Supabase Auth (email/password, Google SSO, email verification)
- **Authorization:** RLS policies + API/worker checks mirroring `packages/permissions`

## External services

| Service | Role |
|---------|------|
| Stripe | Subscriptions, PAYG, threshold billing (**source of truth**) |
| Resend | Transactional email |
| Sentry | Error monitoring |
| Cloudflare Turnstile | Bot protection on auth and public endpoints |

## Core invariants

1. **No duplicate systems** — extend packages and shared shells; do not fork logic
2. **Server-side trust model** — never trust client roles or billing state
3. **Billing boundary** — `packages/billing` decides; Stripe records; dashboard
   analytics from `usage_events` is informational only
4. **Immutable audit trail** — collaboration events append to `audit_logs`
5. **Multi-widget IA** — routes, tabs, and types are widget-agnostic even when
   Phase 1 only ships Announcement

## Widget delivery

Embed once → runtime worker serves config + announcements with edge cache
(stale-while-revalidate) and short browser cache (LocalStorage, 30s default).
Billable views recorded per `plans/features/billing-payg.md`. Restricted state
enforced at spending cap.

## Frontend standards

React + TypeScript + Vite on Cloudflare Pages. No inline CSS. Reusable components.
Accessible. Mobile-first.

## Phase strategy

| Phase | Goal | Status |
|-------|------|--------|
| Phase 1 | Internal MVP — architecture validation | Complete |
| Phase 2 | Blog widget | Not started |
| Phase 3 | Advanced widgets + public launch | Not started |

Each phase extends the same UI shell, API patterns, and data model.

## Related docs

| Doc | Purpose |
|-----|---------|
| `STATUS.md` | Implementation progress |
| `OPEN_ITEMS.md` | Active work detail |
| `plans/` | Phase and feature requirements |
| `DEPLOYMENT.md` | Production deploy runbook |
| `AGENTS.md` | Agent entry point |
