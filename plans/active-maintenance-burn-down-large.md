# Epic: Maintenance burn-down

Prioritize dependency health, backend safety, focused refactors, and code quality before starting more feature implementation. This epic is the immediate status and ordered queue; `plans/REFACTOR-BACKLOG.md` remains the longer, unordered inventory.

## Work order

1. `plan:dependency-refresh` — update the known outdated packages in deliberate compatibility batches.
2. `plan:backend-deep-review` — review API, widget runtime, billing, permissions, and Supabase boundaries; convert findings into actionable stories.
3. `plan:code-compaction-pass` — compact selected high-value areas without behavior changes.
4. `plan:refactor-backlog-pass` — choose and complete a small, independently reviewable item from `plans/REFACTOR-BACKLOG.md`.
5. `plan:library-opportunities` — review the existing library-opportunities epic with the user, then pursue only accepted candidates.

New feature implementation stays queued until this maintenance pass is reviewed with the user. Existing security-hardening work remains governed by `plan:phase1-hardening`.

The current delivery follow-up is `plan:compact-widget-delivery`.

## Completion

- The selected dependency updates are complete and repository verification is green.
- The backend review's actionable findings have been fixed or recorded as pending stories with owner-reviewed priority.
- The agreed code-compaction/refactor slices are complete and their backlog entries are removed or updated.
- The library-opportunity candidates have been accepted, deferred, or dropped with the user's input.
- The user agrees maintenance is sufficiently burned down to resume feature work.

## Related records

- `plans/REFACTOR-BACKLOG.md`
- `plan:library-opportunities`
- `plan:launch-readiness` (pending until maintenance is reviewed)
