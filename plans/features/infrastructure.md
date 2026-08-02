# Infrastructure

## MVP deploy units

| Unit | Host | Technology |
|------|------|------------|
| Dashboard | Cloudflare Pages | React + Vite static build |
| Admin | Cloudflare Pages | React + Vite static build |
| API | Cloudflare Worker | Billing, collaborators, email |
| Widget runtime | Cloudflare Worker | Public widget delivery |

See `DEPLOYMENT.md` for production runbook.

## Edge caching (widget runtime)

Cache widget configuration and announcement data. Strategy: stale-while-revalidate.

## Browser caching

Default 30 seconds via LocalStorage. Premium may customize later. Future: Cache API.

## Monitoring

Sentry: dashboard errors, widget runtime errors, API failures.

## Phase 2

Cron triggers: scheduled announcements, blog posts, billing maintenance.

## Phase 3

Supabase Realtime: live dashboard updates, collaborative sessions.

## Worker responsibilities

Serve widget content, edge caching, billable usage tracking, permission/restricted-state
validation, embed loader snippet.
