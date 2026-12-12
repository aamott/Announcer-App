# Auth & Permissions

## Authentication

Supported: email/password, Google SSO. Email verification is required for email/password accounts: unconfirmed signups land on `/verify-email`, while configurations that return a session immediately land in the app.

Provider: Supabase Auth. Turnstile on signup/login/reset (`features/security.md`).

The dashboard bootstraps from Supabase Auth's initial session event and gives precedence to newer sign-in, sign-out, and refresh results. The Auth trigger provisions profiles and free subscriptions. A verified dashboard session reads the account's profile and tier together in one RLS-scoped request. The browser attempts a conflict-safe profile repair only after a successful read confirms the profile is missing. A missing or unavailable tier defaults to Free in the dashboard.

Local Auth email is captured by the Supabase Mailpit inbox. Hosted development Auth needs custom SMTP configured in that Supabase project; the dashboard's Resend API transport does not configure Supabase Auth delivery. Hosted development Auth redirect rules cover the stable `develop` Pages aliases and Pages preview hostnames, while production redirect rules stay exact; see `DEPLOYMENT.md`.

## Auth form states

Sign-in, signup, password-reset request, password update, and verification forms validate locally before avoidable server calls. Inline field errors use human copy, `aria-invalid`, stable `aria-describedby` targets, and live regions without `role="alert"`; submitting invalid input focuses the first invalid field and preserves entered values. Email fields disable autocapitalization/spellcheck and use mobile `enterkeyhint` order; desktop-only autofocus never fires on coarse/mobile viewports.

Server failures are mapped to customer-safe copy inside the card and focused through one `role="alert"` region. Raw Supabase diagnostics never render. Known mappings include incorrect credentials, unverified email (with a verification link), existing-account signup (with a sign-in link), weak passwords, network/rate-limit failures, captcha verification failures, and expired/used recovery links (with a request-new-link action). Unknown failures use flow-specific retry copy.

Busy submissions disable their fieldset, expose `aria-busy`, preserve input values, and show a spinner. Successful reset requests always use the same non-enumerating copy whether or not the address exists. Recovery sessions that cannot update a password are treated as expired/used reset links only in that flow.

`/verify-email` says "Check your email", offers resend as a secondary action, and allows sign-out/start-over. It re-checks verification automatically when the window regains focus or becomes visible by calling a server-backed session refresh, while the manual "I've verified — continue" button remains the explicit fallback.

## Roles

**Viewer** — view widget data and analytics; cannot modify.

**Announcement Manager** — create/edit/delete announcements; cannot modify widget config.

**Editor** — modify widget config and announcements; cannot manage billing or transfer ownership.

**Owner** — all actions, billing, collaborators, ownership transfer, and lifecycle transitions (publish/unpublish/archive/restore/delete). Lifecycle writes are owner-only even though editors may change configuration and content.

## Ownership rules

Exactly one Owner per widget. Transfer requires explicit confirmation and an already-accepted collaborator recipient; the prior Owner becomes an active Editor. The service-role-only database transfer transaction validates the live widget, current owner, recipient, and recipient's own widget/collaborator quotas before mutation, reconciles membership and audit state atomically, and never drops collaborators to make an over-cap transfer fit. Future usage billing and serving-limit responsibility move to the new owner when the transfer commits.

## Collaboration limits

| Tier     | Collaborators (Owner excluded) |
| -------- | ------------------------------ |
| Free     | 1                              |
| Standard | 5                              |
| Premium  | Unlimited                      |

Pending invitations consume seats: every collaborator row counts regardless of acceptance. The caps are enforced authoritatively at the database layer (`features/database.md`); the API worker's application-level invite check is a friendly pre-check, and its seat limit always comes from the widget owner's tier, never the invitee's.

## Sharing

Permissions via invitation; accepted before active. Owner-facing people management lives in the widget Share dialog (toolbar or `/widgets/:id?share=1`) and uses only the API-worker operations: list collaborators, invite, change role, and remove. Non-owners never see those management controls; a valid sharing deep link instead shows their read-only access state or pending-invitation acceptance path.

Current invitation limitation: invitations are keyed to an existing `users` row, so the invite endpoint returns 404 for an email with no AnnounceIt account ("Ask them to sign up first"). The dashboard must surface that result rather than pretending token invitations exist. Resend, cancel/revoke, copy-link, expiry, and no-account email/token invitations are not available until `plan:collaboration-invitation-flow`. Pending rows can be re-roled or deleted through the existing collaborator endpoints, but the UI does not relabel deletion as a distinct cancel/revoke capability.

Soft-deleted widget tombstones are immutable to customer sharing/ownership operations: collaborator listing, invites, role changes, removals, invite acceptance, and ownership transfer all fail with 409 before mutation or notification. Dashboard role discovery suppresses stale collaborator roles for tombstoned widgets using the same bounded account-level collaborator query (no per-widget fanout) and continues to fail closed on errors.

## Audit log (immutable)

Record: collaborator added/removed, ownership transferred, role changed, widget shared, billing actions, widget changes (full list: `features/database.md`).

Implementation: `packages/permissions`, RLS policies, dashboard PermissionGate. Dashboard widget roles are server-derived per widget, loaded account-wide in bounded batched queries, shared across providers, cached/in-flight deduplicated, and invalidated after membership or widget collection changes. Widget-scoped authorization UI fails closed while loading, missing, errored, or outside a widget scope.

## Required tests

Unit tests for every role × action; ownership transfer; collaborator-limit edge cases.
