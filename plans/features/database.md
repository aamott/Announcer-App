# Database Schema

Technology: Supabase PostgreSQL. Migrations: `supabase/migrations/`.

## Migration workflow

Migrations use Supabase CLI timestamp filenames and `supabase_migrations.schema_migrations` history. The former `0001`–`0010` files were renamed without SQL changes; historical numeric references below identify those original migrations. Existing databases must reconcile their legacy `public.schema_migrations` history before CLI/GitHub deployment is enabled. See [deployment setup and version mapping](../../DEPLOYMENT.md#database-migrations).

The GitHub integration maps `develop` to a separate dev project and `main` to production. Hosted `develop` Pages previews and the `dev` Cloudflare Worker environments use that same dev project end-to-end; production Pages/Workers use the production project. Local CLI migration commands authenticate separately from the `DATABASE_URL` used by schema diagnostics. Migration-only deployment must succeed before dependent Cloudflare application code ships; automatic deployment does not guarantee cross-platform ordering.

## Core tables

users, widgets, widget_collaborators, announcements, subscriptions, usage_events, audit_logs, notifications

The service-role email RPC reserves one notification per transition key within a rolling hour. A second RPC claims due rows and advances their retry schedule before the worker contacts Resend. Existing notification rows have no automatic retry schedule.

## Widgets

Each widget: one Owner, many collaborators, many announcements. The optional `config.allowedDomains` list stores up to 20 exact hostnames. A trigger protects allowed-domain updates from widget editors while preserving their access to the other configuration fields.

### Lifecycle and serving facts

`widgets.status` is `active` (default/backfill), `draft`, or `archived`. Deletion is separate: `deleted_at` is a soft-delete tombstone written together with `archived`. The row is never hard-deleted in the customer flow, so announcements, usage, billing reporting, and audit history survive deletion. Tombstones disappear from customer widget lists/details and widget-derived access because `private.widget_role_of` returns null; existing self visibility clauses may still expose a user's own collaborator/audit rows without restoring widget access. The service role retains access so operator support can inspect or restore out of band.

`first_served_at` is set once by the widget runtime when a real active payload (including a restricted active payload) is first served to a request that appears browser/embed-originated (cross-site `Origin`/`Referer`, with consistent fetch metadata when present). `NULL` means no verified browser-embed serve. The signal is spoofable and therefore factual onboarding evidence only, not proof that a particular host page installed or rendered the embed and not a security boundary.

Presentation config is browser-writable but untrusted: runtime/API validation normalizes type-aware placement, layout, browsing, and count values, ignores invalid values, and enforces payload guardrails rather than trusting dashboard input. Legacy valid `maxItems` maps to include-up-to; visible-at-once initializes from the type/layout default and is clamped so it does not exceed include-up-to.

Designer and Settings save configuration through `public.update_widget_config`. Both JSON documents travel in the request body. The function writes only when the saved JSONB still equals the caller's copy and the caller's existing widget permissions allow the update. Reviewed imports reject conflicts while ordinary patch saves retry against the latest document.

Callout copy lives at `widgets.config.callout`. The API uses a service-role RPC to check accepted edit access and patch only that JSON field in one update. The existing configuration revision trigger invalidates cached content. Callouts use the same allowance, usage, and lifecycle paths as other widgets, with no announcement or schedule reads.

## Announcements

The `announcements` table also stores Blog posts and FAQ entries. The parent widget determines how the row renders and which labels the editor shows. Callouts cannot receive feed entries. Blog and FAQ reject writes if the combined JSON-encoded title and body exceed 8,064 bytes, so their expandable bodies always fit the public payload. Announcements still preserve saved text and clip only the public projection.

`published` is the draft-vs-live intent flag, not the serving state. Effective serving is derived: published AND now within the half-open scheduling window [`starts_at`, `ends_at`), where NULL start = started and NULL end = no automatic end (migration `0010`). Rows with NULL windows (all pre-scheduling rows) serve exactly as before. When both bounds are set, `ends_at` must be strictly after `starts_at` — enforced by the `announcements_window_check` constraint, which is the authoritative enforcement because announcement CRUD is a deliberate direct browser write path; the API worker mirrors the same rule for API-mediated mutations (`apps/api/src/schedulingWindow.ts`). The window columns are content fields and ride the existing announcement CRUD write surface. The runtime excludes out-of-window rows before applying the validated include-up-to limit (legacy `maxItems` during migration), plus a pure in-worker re-filter. Visible-at-once is presentation-only and never changes query eligibility or fetched row count. Display grouping (Live now / Scheduled / Drafts / Ended) is derived in `apps/dashboard/src/content/announcementGroups.ts`; unpublished-after-live is indistinguishable from never-published in the model and groups as Draft until the end window passes.

Dashboard saves and publication actions compare the entry revision observed by the editor. PostgreSQL generates the revision on insert and advances it on update. Legacy rows receive a revision on their next write. A stale save leaves the stored entry intact and preserves the account's local draft for review.

## Collaborators

Roles: owner, editor, announcement_manager, viewer. Customer collaboration and ownership endpoints reject soft-deleted widgets with 409 before listing, inviting, role changes, removals, invite acceptance, or ownership transfer can mutate or notify. Dashboard account role resolution filters stale collaborator roles for tombstoned widgets in the same bounded collaborator query (embedded widget tombstone filter), avoiding per-widget fanout while preserving fail-closed behavior.

## Usage events

Each event records its widget, timestamp, view count and billing owner at serve time. Historical usage stays with that owner after a transfer. Draft, restricted, and fraud-filtered responses produce no events. Stripe remains the source of truth for payments and subscriptions.

`private.widget_usage_daily` holds UTC-day totals by widget and billing owner. A trigger maintains it as raw events commit. The service-role usage RPC sums complete days with raw events for the partial opening day of the current period. A scheduled job removes raw events older than 45 days in batches of 5,000 and keeps the daily totals. The PAYG ledger stores eligible overage separately so invoice recovery has no raw-event dependency.

Dashboard analytics reads the same daily totals through the authenticated `list_widget_usage_days` RPC. It pages by widget ID and UTC day, with at most 500 buckets per response. The private table grants read access under the same membership and operator rules as raw usage. Analytics combines owner buckets into widget/day totals and omits zero counts.

## Browser write surface (invariant)

Direct browser/PostgREST writes stay narrow: widget creation (`INSERT` owner/type/name/config), announcement CRUD for members with content roles, `users.display_name`, and `widgets.{name, config, updated_at}`. Browser announcement inserts are column-scoped to existing entry fields. Agent attribution and version columns are service-managed. Announcement `UPDATE` is limited to `{title, content, published, starts_at, ends_at, sort_order, updated_at}`; `id`, `widget_id`, and `created_at` remain immutable through this browser path. Browser widget hard-delete is retired. **Privileged mutations — including `status`, `deleted_at`, `first_served_at`, collaborators, billing, and audit writes — go through trusted workers with the service role.** Customer lifecycle transitions use the API worker, which re-checks ownership in application code. Enforced by column-level grants/privileges plus RLS — see migrations `0007` and `0009`, plus `revoke_unintended_mutation_grants` which removes the platform-default table-level mutation grants (anon mutations everywhere, notifications/usage_events CRUD, users DELETE, and all TRUNCATE/TRIGGER) so the privilege layer matches this invariant; `npm run db:verify` asserts the matrix and announcement update columns. Any new table/column must decide its write surface explicitly; default to service-role-only.

The `anon` role has no effective SELECT grant on profiles, collaborators, subscriptions, usage, audit, or notifications. Signed-in reads remain governed by their table grants and RLS. `npm run db:verify` compares effective table and column privileges against the browser write surface and checks anonymous access to private tables.

The service-role-only `public.set_widget_lifecycle` RPC commits the lifecycle change and its immutable audit entry together. It checks that the row is still live and its owner and status match what the handler read. A conflicting transition returns 409 and produces no audit entry.

Tier caps are enforced by BEFORE INSERT triggers (migration `enforce_tier_quotas`). Both triggers take a transaction-scoped advisory lock (per owner / per widget) so the count-then-insert cannot race, count live rows per the accounting rules in `features/billing.md`/`features/auth.md`, and use the free tier when no subscription row exists. Invite rejections raise `tier_limit_exceeded` (SQLSTATE P0001) with the tier checked under lock. The API maps that tier to the 409 limit response without loading a separate seat snapshot.

The service-role-only `public.mutate_widget_collaboration` RPC commits legacy collaboration writes, immutable audit entries, and required notification reservations together. It locks the live widget and verifies the owner and membership snapshot before acting. Role changes and removals of pending memberships still audit without sending an email. The same RPC wraps ownership transfer so both email reservations commit together.

Ownership transfer calls the service-role-only `public.transfer_widget_ownership` RPC inside that transaction. The function is public solely because PostgREST cannot call unexposed schemas; EXECUTE is revoked from browser roles. It is the transaction boundary for validation, widget/advisory locking, ownership and collaborator reconciliation, recipient-tier quota enforcement, and the immutable audit write, so failures roll back together. RLS helper functions (`widget_role_of`, `has_widget_capability`, `is_admin`) live in the unexposed `private` schema; their execute grants exist only so policies can evaluate as browser roles, and they remain bound to `auth.uid()` as defense in depth.

## Audit logs

Immutable. No update/delete RLS policy; inserts service-role only (clients must not be able to forge entries). Track: collaborator added/removed, invitation lifecycle (invited/resent/revoked/declined), role changes, ownership transfers, widget shared, billing actions, widget changes. `actor_user_id` is nullable: token-only invitation transitions (e.g. decline) have no authenticated actor, so `metadata` carries the honest recipient-email context instead.

## Notifications

`user_id` is nullable and `recipient_email` always carries the delivery address (migration `invitation_lifecycle_foundations`): invitation lifecycle emails must be logged for recipients without accounts. `user_id` stays populated whenever the recipient account is known.

## Phase 3 (reserved)

realtime_presence, collaborative_sessions

## Types parity

Domain types in `packages/types` must match schema. See migrations as source of truth.

## Required tests

RLS allow/deny per role (integration).

## Sharing and ownership requests

`widget_invitations` holds email-keyed role grants awaiting consent. `widget_ownership_transfers` holds one request per widget and identifies the specific accepted membership. Both tables use RLS with service-role-only access. Invite expiry is derived from the stored deadline, so no cleanup process is needed for releasing seats. The shared widget seat check includes the collaborator table and unexpired invitations. Acceptance converts the reserved seat, commits the audit and delivery reservation, and verifies the recipient in Supabase Auth. Ownership confirmation calls the existing atomic quota-aware transfer after validating the request and the recipient's consent.
