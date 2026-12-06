# Story: Build the overhaul UI primitives

- **Epic:** `plan:ui-overhaul`
- **Difficulty:** large
- **Priority:** P1 — first implementation slice
- **Depends on:** `plan:ui-theme-foundation`

## Goal

Create the shared primitive layer every overhaul surface consumes, using semantic tokens and accessible interaction patterns instead of page-local copies.

## Scope

- Add `Table` with semantic table markup, sortable header buttons, `aria-sort`, numeric alignment support, empty/loading composition, and row-action slots.
- Add `SearchInput` (debounced, clear button, Escape-to-clear), `FilterChips`/segmented control, and `RelativeTime`.
- Promote `the dashboard's former KebabMenu` into a `DropdownMenu` component under `packages/ui/src/components/` with roving or equivalent menu keyboard behavior; replace dashboard imports rather than keeping a fork.
- Add `UsageMeter` for included-use/cap displays, `AvatarStack` for visible sharing faces, and `Sheet` (bottom sheet on phones, centered dialog behavior on desktop) with focus trap, Escape dismissal, and focus return.
- Export everything from `packages/ui/src/index.ts`; document variants co-located in component docstrings and cover behavior in `packages/ui/src/primitives.test.tsx` or focused component tests.
- Do **not** build `LinkTabs`: the widget page no longer uses route tabs and no other target surface needs route-driven tabs. The existing state-based `Tabs` primitive remains untouched.

## Acceptance

- Every new primitive is typed without `any`, uses semantic tokens, and renders correctly in light and dark mode at 360px and desktop widths.
- Keyboard acceptance passes: sortable tables use buttons/`aria-sort`; menus support open/close/arrow/Escape/Home/End as appropriate; sheets trap and return focus; segmented controls use correct keyboard semantics.
- Focus is always visible; non-color active meaning is present; animations are removed or reduced under `prefers-reduced-motion`.
- Existing dashboard tests pass after the KebabMenu promotion, with no duplicate menu implementation left in `apps/dashboard/src/components/`.
- `npm run verify` passes. No e2e change is required because this story does not change routed product behavior.
- Update `plans/features/ui-design-core.md` with the final primitive inventory and any styling-contract changes.

## Mockups

`widgets-desktop.html`, `widgets-mobile-filtersheet.html`, `widget-share.html`, `billing-healthy.html`

# Follow-up noted during acceptance: ConfirmButton inside DropdownMenu is not menuitem-aware (pre-existing; recommend menu-aware confirm or ConfirmDialog migration in a future story).
