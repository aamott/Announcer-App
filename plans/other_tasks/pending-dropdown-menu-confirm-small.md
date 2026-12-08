# Task: Make menu confirmations menuitem-aware or migrate to ConfirmDialog

- **Difficulty:** small
- **Status:** pending

## Context

Follow-up noted during UI overhaul primitives acceptance (pre-existing behavior): `ConfirmButton` inside `DropdownMenu` is not menuitem-aware. When a confirm button rendered as a menu item switches into its confirming state, it does not follow menu keyboard and focus semantics.

## Acceptance

- Choose and implement one approach: menu-aware confirm semantics for `ConfirmButton` inside `DropdownMenu`, or migrate menu confirmations to `ConfirmDialog`.
- Add keyboard and focus tests covering the chosen behavior.
- Update `plans/features/ui-design-core.md` if the behavior contract changes.
