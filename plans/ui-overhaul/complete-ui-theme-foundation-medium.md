# Story: Semantic color and elevation theme foundation

- **Epic:** `plan:ui-overhaul`
- **Difficulty:** medium
- **Priority:** P1 — foundation; lands before `plan:ui-primitives`
- **Depends on:** none

## Goal

Extend the existing two-layer token system (`packages/ui/src/styles/tokens.css` runtime custom properties + `tailwind-theme.css` compile-time bridge) into a complete semantic color/elevation system, so every surface story stops improvising opacity hacks (`bg-primary/10`, `bg-success/20`) and one-off shades. Do NOT design a parallel system — the architecture stays.

## Design spec (binding)

Per semantic color `c` in {primary, danger, warning, success, info}, exactly five slots:

| Token | Utility use | Meaning |
| --- | --- | --- |
| `--ai-color-{c}` | `bg-{c}`, solid fills | Solid badge/button fill. Unchanged values. |
| `--ai-color-{c}-contrast` | `text-{c}-contrast` | Text/icons on the solid fill. Unchanged. |
| `--ai-color-{c}-subtle` | `bg-{c}-subtle` | Tinted background: badges, banners, avatar washes, active nav, row highlight |
| `--ai-color-{c}-text` | `text-{c}` | Readable shade for text/icons on canvas, surface, AND `{c}-subtle`. For most colors same as solid; for warning in light mode it must be darker (`#f08c00` fails AA on white) |
| `--ai-color-{c}-border` | `border-{c}` | Mid-strength border for tinted cards/banners/attention states |

Neutrals stay as-is plus `--ai-color-surface-hover` (table row/menu hover). Interactive: `--ai-color-primary-hover` and `--ai-color-primary-active` for the primary button. Elevation: keep `--ai-shadow-1`, add `--ai-shadow-2` (dialogs/menus/popovers) with dark-mode-appropriate values. Focus: `--ai-color-focus` ring token.

- Full dark-mode parity for every new token (`@media (prefers-color-scheme: dark)`); ALSO add a `.dark` class trigger alongside the media query so both modes can render side-by-side in the gallery and a future toggle is unblocked.
- Derivation guidance: subtle ≈ solid at 8–12% alpha over surface in light mode, 15–22% in dark; border ≈ solid at 30–40%. Tune by eye/contrast, hue-consistent, not mechanically.
- **WCAG AA validation is acceptance, not aspiration**: `{c}-text` on canvas/surface/`{c}-subtle` ≥ 4.5:1; `{c}-contrast` on `{c}` ≥ 4.5:1; muted on canvas/surface ≥ 4.5:1 — both modes, verified programmatically (write a small node script using the culori or color-contrast calculation of your choice, run it, keep it in `packages/ui/scripts/` or delete after — reporter's choice, but show the ratios in the PR/report). <!-- docs-links-ignore -->
- Compactness rule: no other tokens. If a one-off shade is needed later it earns a token then, not now.

## Scope

- Extend `tokens.css` + `tailwind-theme.css` only; plus the `.dark` trigger.
- Build `plans/ui-overhaul/mockup/theme.html`: a token gallery rendering every slot, correct pairing examples (solid+contrast, subtle+text, border usage), and do/don't examples, light and dark side by side (using the `.dark` class). Rebuild mockup CSS after. <!-- docs-links-ignore -->
- Sweep `packages/ui` + `apps/dashboard` for existing opacity hacks that the new tokens replace (`bg-primary/10`, `/15`, `/20`, `border-*/40` on semantic colors): replace ONLY where the meaning matches (subtle bg / border). Do not touch widget-runtime or customer CSS.
- Update the migration-era docs if they contradict: `plans/features/ui-design-core.md` token mentions stay accurate.

## Acceptance

- All contrast ratios pass AA in both modes (table in the report).
- No `bg-{c}/NN` opacity-hack utilities remain on semantic colors in dashboard/packages where a subtle/border token fits; zero raw palette or arbitrary hex introduced.
- `theme.html` renders both modes correctly at 360/1280; mockup CSS rebuilt.
- `npm run verify` passes; dashboard + admin production builds pass.
- Update `plans/features/ui-design-core.md` with the token system description.

## Mockups

`theme.html` (new) <!-- docs-links-ignore -->

## Out of scope

New font sizes, spacing scale changes, radius changes, dark-mode toggle UI (only the `.dark` class mechanism), migrating mockup HTML to the new tokens.
