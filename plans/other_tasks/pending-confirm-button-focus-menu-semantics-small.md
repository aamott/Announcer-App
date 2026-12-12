# Make inline confirmations focus- and menu-aware

- **Difficulty:** small
- **Status:** pending
- **Source:** UI overhaul follow-up consolidated with 2026-12-09 review triage

## Context

`ConfirmButton` unmounts the trigger when armed and then unmounts the focused Confirm/Cancel control when disarmed, so keyboard users can be dropped to `document.body` in either direction. Inside `DropdownMenu`, the same inline state change also fails menuitem keyboard/focus semantics.

## Acceptance

- Choose and implement one coherent approach: focus-safe inline confirmation semantics, or migrate menu confirmations to `ConfirmDialog` while preserving non-menu inline uses.
- Arming, canceling, confirming, and row removal each move focus to a deliberate stable target; Cancel remains available while the mutation can still be canceled.
- Add keyboard and focus tests covering inline and menu usages.
- Update `plans/features/ui-design-core.md` if the behavior contract changes.
