# Security & Fraud

## Principles

Protect against unauthorized access, artificial view inflation, excessive billing, spam.

## Turnstile / bot protection

Signup, login, and password reset run through Supabase Auth directly — bot
protection for those flows is configured in **Supabase Auth captcha settings**
(manual console step, required before launch; see `DEPLOYMENT.md`).

`apps/api/src/turnstile.ts` exists for future genuinely-public API endpoints but
currently protects nothing. Dashboard component: `TurnstileSlot`.

## View fraud protection (worker)

Monitor: rapid repeated requests, abnormal spikes, known bot signatures.
Implementation: `apps/widget-runtime/src/fraud.ts`.

Known limitations (in-memory, per-isolate): distributed floods never trip heuristics.
The **spending cap is the primary protection**; fraud heuristics are best-effort.
No embed domain allowlist exists yet — planned for release 1.1: `plans/release-1.1/pending-domain-allowlist-medium.md`.

## Billing protection (priority order)

1. User spending caps (primary)
2. Stripe limits (secondary)
3. Supabase project spend caps (tertiary)

## Widget abuse detection

Flag: excessive traffic, automated traffic, invalid requests.

## Phase 3

Advanced fraud scoring, geographic anomaly detection, automated abuse response.

## Required tests

Turnstile integration tests; fraud guard unit tests; restricted state at cap.
