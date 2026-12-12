# Story: Reduce duplicated dashboard server-state handling

- **Epic:** `plan:library-opportunities`
- **Difficulty:** medium

## Goal

Decide whether a query/cache library can replace repeated loading, error, reload, and stale-response handling in dashboard data hooks with less code and fewer race conditions.

## Scope

- Review list/detail hooks such as `useWidgets`, `useAnnouncements`, and usage/role loaders.
- Cover the confirmed ordering failures in `useWidgets`, `useAnnouncements`, `useBillingStatus`, and `useCollaborators`: a late list reload can restore stale membership after create/clone/archive/delete, a read can replace another widget's list, and an older read can overwrite a newer mutation response.
- Explicitly assess the widget-detail `useWidget` silent-refresh path and `usePassiveEmbedVerification` triggers (poll, focus, visibility change). Decide whether they belong in the chosen server-state pattern or should remain separate, preserving setup's degraded behavior and preventing older refreshes from undoing newer verified or mutation state.
- Compare a focused query/cache library with the existing hooks before migrating; account for auth changes, account-scoped cache keys, list and detail route keys, silent refreshes, and deliberate fail-closed/degraded states.
- If the comparison supports adoption, migrate one representative read path first and document the cache invalidation pattern before expanding.
- Preserve existing API contracts and user-visible loading/error behavior.

## Acceptance

- The review identifies duplicated state that the library removes and behavior that should remain custom.
- The review explicitly documents coverage or deferral for `useWidgets` reload ordering and widget-detail silent refresh/passive verification; deferrals name the behavior and reason.
- Any adopted path cannot display results from a prior user/session or prior route after its query key changes.
- Mutations invalidate or update every affected cached view, and transient failures preserve the intended degraded UI.
- Tests cover route changes during an in-flight request, account/session changes, overlapping list reloads, silent refresh/passive verification ordering if adopted, and mutation invalidation.
- The dashboard architecture/spec documentation reflects the chosen data-fetching pattern.
