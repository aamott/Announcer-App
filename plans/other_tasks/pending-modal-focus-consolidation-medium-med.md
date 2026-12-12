# Consolidate modal focus behavior

- **Difficulty:** medium
- **Urgency:** med
- **Source:** 2026-12-09 review triage

## Problem

`CreateWidgetWizard` uses the low-level `Dialog` chrome with `aria-modal="true"` but implements none of the required behavior: initial focus is unreliable, Tab can escape to background controls, Escape does not close, and closing does not restore focus to the trigger. Step transitions can also strand focus when footer controls change.

## Scope

- Extract or reuse one shared modal-focus implementation rather than duplicating ConfirmDialog/Sheet logic in the wizard.
- Define the behavioral boundary for base `Dialog`: either make it behavioral by default or provide a clear behavioral wrapper while preserving any presentational opt-outs.
- Handle initial focus, trap, Escape dismissal, focus restoration, and wizard step transitions.
- Keep visual layout and create-widget behavior unchanged.

## Acceptance

- Keyboard users cannot tab behind the open wizard and can close it with Escape.
- Focus enters a sensible control on open/step change and returns to the invoking control on close.
- Tests cover open, step transitions, Escape, and close paths.
- `plans/features/ui-design-core.md` matches the implemented contract.
- `npm run verify` passes.
