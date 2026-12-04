# Infrastructure

## MVP deploy units

| Unit           | Host              | Technology                    |
| -------------- | ----------------- | ----------------------------- |
| Dashboard      | Cloudflare Pages  | React + Vite static build     |
| Admin          | Cloudflare Pages  | React + Vite static build     |
| API            | Cloudflare Worker | Billing, collaborators, email |
| Widget runtime | Cloudflare Worker | Public widget delivery        |

See `DEPLOYMENT.md` for production runbook.

## Caching (widget runtime)

**Shared/edge caching of widget payloads is deliberately OFF** — a shared cache hit
would serve content with no billable view recorded and could poison the restricted
state across the cap transition. Only the embed script itself is edge-cached.

Payload responses: `Cache-Control: private, max-age=30` — per-browser HTTP cache is
the billing-correctness mechanism (a cached serve is not billable). No
stale-while-revalidate: SWR would serve stale announcements and bypass billing.

LocalStorage (default 30s) provides instant first paint only; correctness + billing
dedup come from the browser HTTP cache. Premium may customize TTL later.

## Monitoring

Sentry: dashboard errors, widget runtime errors, API failures.

## Phase 2

Cron triggers: scheduled announcements, blog posts, billing maintenance.

## Phase 3

Supabase Realtime: live dashboard updates, collaborative sessions.

## Worker responsibilities

Serve widget content, billable usage tracking, permission/restricted-state
validation, embed loader snippet.
