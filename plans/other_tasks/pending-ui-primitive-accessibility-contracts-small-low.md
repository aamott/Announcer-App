# Handle CopyButton clipboard failures

- **Difficulty:** small
- **Urgency:** low
- **Source:** 2026-12-09 review triage

## Problem

`CopyButton` awaits clipboard writes without handling rejection. Browser permission or environment failures can leave the control appearing to do nothing while producing an unhandled rejection.

## Scope

- Choose a small failure contract, such as visible error feedback or a documented `onError` callback.
- Catch clipboard and custom `copyAction` failures without changing successful copy behavior.

## Acceptance

- Failed copy attempts produce honest feedback or call the documented error handler.
- No rejected copy promise is left unhandled.
- Tests cover clipboard and custom action failures.
- `npm run verify` passes.
