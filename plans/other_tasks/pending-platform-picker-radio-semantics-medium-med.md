# Restore platform picker single-select semantics

- **Difficulty:** medium
- **Urgency:** med
- **Source:** 2026-12-09 review triage

## Problem

The guided-setup platform picker represents a mutually exclusive choice as independent `<button aria-pressed>` controls. That bypasses the repository rule for native same-name radio inputs and gives keyboard/screen-reader users the wrong selection model. Selection also scrolls the viewport without moving focus or otherwise announcing the newly revealed steps.

## Scope

- Redesign the control around one native same-name radio group, preserving the visual card treatment.
- Resolve the interaction contract deliberately: instant apply plus careful live-region/focus behavior, or an explicit continue/commit action.
- Do not make arrow-key exploration worse by combining native radios with disruptive scrolling.
- Update tests that currently query platform choices as buttons.

## Acceptance

- Keyboard users can explore choices with standard radio-group semantics.
- Selecting/committing a platform reveals the tailored steps with a screen-reader-observable, non-disorienting transition.
- Visual appearance remains consistent with the current design language.
- `npm run verify` passes.
