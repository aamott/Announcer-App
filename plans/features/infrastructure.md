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

Public widget payloads use private browser caching. Serving a public response from a shared cache would bypass the live billing check. The embed script can be cached publicly. After lifecycle, domain, and billing checks pass, the Worker can reuse an internal rendered content snapshot keyed by widget, content revision, and deployment. The unversioned and compact payloads share that snapshot. A snapshot hit still runs view metering and stops at the next content transition.

Normal active/restricted payload responses: `Cache-Control: private, max-age=30` — per-browser HTTP cache is the billing-correctness mechanism (a cached serve is not billable). No stale-while-revalidate: SWR would serve stale announcements and bypass billing. Lifecycle-unavailable responses are `Cache-Control: no-store` because they contain no reusable content value and lifecycle transitions must not become pinned.

LocalStorage provides instant first paint for normal content payloads until the Worker-issued cache deadline. Reusing an HTTP-cached response preserves that deadline. Lifecycle-unavailable and restricted responses evict the local entry. Billing deduplication comes from the browser HTTP cache. Premium may customize TTL later.

The runtime schedules first-serve evidence only for widgets without a recorded timestamp and schedules usage writes only for eligible views. Both writes run after the response path has loaded the data it needs.

## Monitoring

Sentry: dashboard errors, widget runtime errors, API failures.

The widget runtime emits structured `widget_billing` events to Workers Logs. Billing-read, announcement-read, and usage-write successes are sampled at 1%. Fail-open decisions and failed usage writes emit warnings with application sampling disabled. The records contain operation outcomes and durations. The billing-read event includes the resolved payload format for rollout monitoring. Configure and test the Cloudflare monitors using `DEPLOYMENT.md`.

## Phase 2

Cron triggers: scheduled announcements, blog posts, billing maintenance.

## Phase 3

Supabase Realtime: live dashboard updates, collaborative sessions.

## Worker responsibilities

Serve widget content, validate/normalize untrusted presentation config and payload bounds, billable usage tracking, permission/restricted-state validation, embed loader snippet.

The API Worker runs separate schedules for notification retries and PAYG settlement. The settlement invocation also prunes old raw widget events in a bounded batch. Hosted dev checks PAYG every five minutes. Production checks hourly. Invoice work is gated by its deployment flag, while retention runs independently.
