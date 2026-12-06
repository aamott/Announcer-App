# Story: Announcement scheduling windows

- **Epic:** `plan:ui-overhaul`
- **Difficulty:** medium
- **Priority:** P1 — the approved widget-page direction depends on it
- **Depends on:** `plan:ui-primitives`; must land before `plan:widget-page` ships its Scheduled/Ended groups

## Goal

Give announcements start/end scheduling windows so the approved editor (Live now / Schedule / Draft, manual or automatic end) and the list groups Live now / Scheduled / Drafts / Ended are backed by real data instead of the current `published` boolean alone.

## Scope

- Schema migration: add nullable `startsAt`/`endsAt` timestamptz columns to the announcements table (check `supabase/migrations/` conventions and `plans/features/database.md`; load the supabase-postgres-best-practices skill before writing SQL). Keep `published` as the draft-vs-live intent flag; derive the effective serving state from `published` + window columns.
- `packages/types` model extension + `apps/api` mutation validation: `endsAt` must be after `startsAt` when both present; either may be null (start now / no automatic end).
- Widget-runtime serving (`apps/widget-runtime`): an announcement is served only when published AND now within [startsAt, endsAt). Enforcement is a pure time comparison — no new failure modes, fail-open billing rules unchanged.
- Dashboard content logic (`apps/dashboard/src/content/`): extend mutations and the useAnnouncements mapping to carry the window fields; derive row membership for the four groups (Live now / Scheduled / Drafts / Ended) in one shared, tested helper the widget page and Content hub both consume. Time-zone display uses the viewer's locale with absolute `title`/`datetime` per `RelativeTime` conventions.
- Editor wiring belongs to `plan:widget-page`; this story owns data, validation, serving, and grouping logic only — do not rebuild the editor UI here beyond what tests need.

## Acceptance

- Migration applies cleanly forward; local seed (`supabase/seed.sql`) gains representative scheduled/ended rows.
- Unit tests cover the grouping derivation across boundary instants (exactly at start, exactly at end, null combinations) and the API validation rejects inverted windows.
- Runtime serving tests prove out-of-window announcements are excluded while `published` alone behaves as before for null windows (backward compatible — existing rows all keep working).
- `npm run verify` plus `npm run verify:worker` pass; `verify:content` passes or its prerequisites are honestly reported.
- Update `plans/features/database.md` and the content model section of `packages/types` docs/comments to match reality.

## Out of scope

- Editor Sheet UI, list groups rendering, timezone picker UX, recurrence, and notifications — no recurrence ever without a new owner decision.

## Mockups

`widget.html` (Scheduled/Ended groups), `editor-b-sheet.html` (the consuming editor)
