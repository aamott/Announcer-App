# Security & Fraud

## Principles

Protect against unauthorized access, artificial view inflation, excessive billing, spam.

## Turnstile (required)

Signup, login, password reset, public endpoints.

Dashboard: `TurnstileSlot`. API: `apps/api/src/turnstile.ts`.

## View fraud protection (worker)

Monitor: rapid repeated requests, abnormal spikes, known bot signatures.
Implementation: `apps/widget-runtime/src/fraud.ts`.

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
