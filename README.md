# AnnounceIt

> Update your website from your phone without touching your website.

AnnounceIt is a platform for **embeddable content widgets** that add dynamic content to static
websites. The flagship Phase 1 product is the **Announcement Widget**: embed once, then publish
announcements from a dashboard — no redeploys.

This repository is a **TypeScript monorepo** (npm workspaces). Phase 1 is an internal MVP that
validates the architecture for the full multi-widget platform. See `plan docs/` for the authoritative
specs and `plan docs/PHASE_1_BUILD_PLAN.md` for the broken-out implementation plan and agent hand-offs.

## Layout

```text
apps/
  dashboard/        React + Vite app  (dashboard.announceit.com)
  admin/            React + Vite app  (admin.announceit.com)
  widget-runtime/   Cloudflare Worker (widgets.announceit.com)
packages/
  types/            Shared domain types (no runtime deps)
  permissions/      Pure role → capability logic (tested)
  billing/          Pure usage / spending-cap / threshold logic (tested)
  api-client/       Supabase client + typed data access
  ui/               Shared React design-system components
supabase/
  migrations/       SQL schema + RLS
  seed.sql
plan docs/          Product + architecture specifications
```

## Tech stack

React · TypeScript · Vite · Cloudflare Pages/Workers · Supabase (Auth + Postgres) · Stripe ·
Resend · Sentry · Cloudflare Turnstile.

## Getting started

```bash
npm install
cp .env.example .env        # fill in values

npm run dev:dashboard       # dashboard app
npm run dev:worker          # widget runtime worker

npm run typecheck
npm run lint
npm run test:run
```

## Working as multiple agents

Read `plan docs/PHASE_1_BUILD_PLAN.md`. The **serial spine** (monorepo, shared types, permissions,
billing, DB schema, dashboard shell) is built first by the lead agent. After that, the feature work
packages (auth, widgets, content, sharing, analytics, billing UI, worker, admin, email, security)
fan out to parallel agents. The build plan contains verbatim hand-off instructions per package.

The **Widget Customizer / Design tab is deferred** pending a detailed design spec (themes, custom
HTML/CSS). The `Design` tab and a typed `WidgetConfig` contract exist as placeholders so it can be
added later without rework.
