# Security & Fraud

## Principles

Protect against unauthorized access, artificial view inflation, excessive billing, spam.

## Turnstile / bot protection

Signup, login, and password reset run through Supabase Auth directly — bot protection for those flows is configured in **Supabase Auth captcha settings** (manual console step, required before launch; see `DEPLOYMENT.md`). Supabase remains the enforcement authority for whether a token is required.

Dashboard component: `TurnstileSlot`. It exposes `data-turnstile-state` as `loading`, `ready`, `solved`, `expired`, `error`, `bypass`, or `unconfigured`; loading/ready/expired/unconfigured without a token block submission, while solved tokens submit normally. Challenge load errors are explicit retryable alerts and remain submittable fail-open after the warning because the hosted challenge may be unreachable while Supabase can still enforce captcha policy server-side. Expired challenges require a visible retry. Auth forms clear stale tokens on error/expiry.

A missing site key is a visible development-only bypass that emits the documented sentinel token and is labeled as never production-safe. In production the same missing key is an unconfigured error, emits no token, and blocks submission. `apps/api/src/turnstile.ts` exists for future genuinely-public API endpoints but currently protects nothing.

## View fraud protection (worker)

Monitor: rapid repeated requests, abnormal spikes, known bot signatures. Implementation: `apps/widget-runtime/src/fraud.ts`.

The spending cap bounds recorded overage. Per-isolate fraud detection has limited visibility into distributed floods.

### Approved embed websites

Owners can store up to 20 exact domains per widget. The Worker uses the request's Origin, with Referer as a fallback when Origin is absent. A configured list blocks unmatched and missing websites before billing or loading announcement content. The visitor sees a warning to ask the owner for approval or remove the embed code. The response excludes widget content and the owner's website list. Widget editors can view the settings. Only owners can change them.

Widgets with no approved list can use the included allowance. Overage is available only on an approved website. Browser-provided headers stop copied embeds on other sites. Direct server requests can forge those headers, which is why charge limits and fraud checks still matter.

## Billing protection (priority order)

1. User spending caps (primary)
2. Stripe limits (secondary)
3. Supabase project spend caps (tertiary)

## Widget lifecycle trust boundary

Lifecycle columns are never browser-writable and browser hard-delete is retired. Customer lifecycle mutations go only through the authenticated API worker, which re-checks widget ownership before using the service role; collaborators below owner are denied. Delete is a hidden soft-delete tombstone, preserving usage/billing/audit history and preventing customer-side restoration.

Public lifecycle responses are deliberately generic: draft renders nothing, while archived/deleted widgets share one unavailable contract that does not disclose which internal state applies. Lifecycle-unavailable responses never record usage or first-served evidence and are served without meaningful caching.

First-served browser classification uses cross-site `Origin`/`Referer` plus consistent browser fetch metadata when present. Those headers are spoofable; the timestamp is onboarding evidence only and must never become an authorization, fraud, or billing boundary.

## Custom CSS trust boundary

Custom CSS is trusted-collaborator input, sanitized through the canonical effective-CSS pipeline rather than raw HTML/script injection. Host-affecting selectors/properties are a host-page integrity concern; the warn-versus-block policy is explicitly open and owned with the embed/CSS-workbench contract in `embed-ux.md`.

## Widget abuse detection

Flag: excessive traffic, automated traffic, invalid requests.

## Phase 3

Advanced fraud scoring, geographic anomaly detection, automated abuse response.

## Required tests

Turnstile integration tests; fraud guard unit tests; restricted state at cap.

## Invitation links

Invitation tokens contain 256 random bits and are stored in a service-only table so authorized owners can copy active links. Token possession reveals the limited review details and allows a separately confirmed decline. A forwarded link cannot grant access to a different account. Acceptance rechecks the verified Auth email and pending email-change state transactionally. The review endpoint is side-effect-free and sends `Cache-Control: no-store`. An expired resend rotates the token.

After acceptance, the verified recipient can reopen or retry the invitation while they still own the widget or have an accepted membership. Removing their access makes the old receipt unavailable.
