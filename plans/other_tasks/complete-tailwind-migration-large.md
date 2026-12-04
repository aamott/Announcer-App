# Tailwind migration — full UI cutover

Stable slug: `tailwind-migration`

## Goal

Complete the dashboard/admin styling cutover in one branch: no component-owned CSS
modules, no transitional migration language, and no parallel token systems. Preserve
customer/widget runtime custom CSS as product data, not app styling debt.

## End-state rules

- Tailwind utilities own local layout/spacing; semantic tokens own design decisions.
- `packages/ui` owns the shared CSS foundation, primitives, `cn`, and reusable `cva` variants.
- Enable Tailwind preflight and remove migration-era manual reset noise.
- Extract only meaningful repeated product concepts; do not create utility-only wrappers.
- Prefer state-driven variants over CSS selectors keyed off `data-*`/`aria-*` duplication.
- Rare custom `@utility` usage is allowed for browser pseudo-elements, keyframes, or
  third-party integration edges. No `@apply` for ordinary app UI.

## Acceptance

- [x] All `*.module.css` files/imports in dashboard and admin are removed.
- [x] Shared semantic tokens are consolidated; no undefined `--ai-*` references remain.
- [x] Tailwind preflight is enabled through the shared app CSS entry.
- [x] Repeated form, button/icon-button, badge/status, card, dialog/menu, and tab patterns
      are handled through meaningful primitives or variants where repetition justifies them.
- [x] No raw palette utilities, arbitrary values, important modifiers, inline `style` props,
      or ordinary `@apply` usage are introduced.
- [x] Static enforcement prevents new CSS-module imports.
- [x] `plans/features/ui-design-core.md`, relevant AGENTS files, and the `ui-development`
      skill describe the final state rather than migration transition state.
- [x] CSS-module ambient type declarations, app `vite-env.d.ts` CSS-module declarations,
      and legacy migration comments/tests are removed or updated.
- [x] Widget designer/runtime customer CSS remains intact and covered by behavior-level tests.
- [x] `npm run verify` passes, plus dashboard/admin production builds.
- [x] Manual visual smoke covers mobile/desktop, dark mode, focus/hover/disabled/pressed states,
      dialogs, designer, billing progress, and admin lookup.

## Notes

Use behavioral tests for UI structure and interaction. Do not add brittle exact-position or
pixel-style assertions; visual verification is manual unless an existing test already covers it.
