# Refresh widget schedule state at time boundaries

- **Difficulty:** medium
- **Urgency:** low
- **Source:** 2026-12-09 review triage

## Problem

Live/scheduled/ended grouping and the “On your site now” preview capture time during render/memoization but nothing schedules another render when the next `startsAt` or `endsAt` boundary passes. An open dashboard can indefinitely contradict the runtime serving state until reload or an unrelated mutation.

## Scope

- Derive the nearest future schedule boundary across visible announcements and arm a shared timer/clock invalidation at that instant.
- Avoid per-second polling and duplicate independent timers in the header, list, and preview.
- Keep pure grouping helpers clock-injectable/testable.

## Acceptance

- An open widget page advances scheduled/live/ended counts and preview content at the correct boundary without reload.
- No unnecessary periodic rendering occurs when there is no future boundary.
- Tests inject a clock and prove boundary invalidation.
- `npm run verify` passes.
