# Capture guided-setup entry state safely

- **Difficulty:** small
- **Urgency:** low
- **Source:** 2026-12-09 review triage

## Problem

`WidgetSetupBody` captures whether it entered verified or unverified by mutating `enteredUnverified.current` during render. Abandoned or restarted concurrent renders can leak the wrong branch decision into the committed UI and mis-handle direct links or in-place verification.

## Scope

- Move the entry-state decision into a committed state machine/effect or encode it in navigation state.
- Preserve an explicit loading/unknown branch so verified direct links cannot flash the wrong content.
- Coordinate with `plan:guided-setup-reinstall-contract` if both are worked together; this task only covers the render-purity/routing state bug.

## Acceptance

- No routing decision is captured by writing a ref during render.
- Direct verified links and first-time unverified setup both resolve to the correct branch after loading.
- Tests cover the initial-entry states.
- `npm run verify` passes.
