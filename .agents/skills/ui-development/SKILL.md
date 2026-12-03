---
name: ui-development
description: Build and refactor this project's React and Tailwind interface with maintainable component boundaries, tokens, variants, responsive behavior, and accessible states. Use for UI components, layouts, pages, visual refinements, or frontend styling work in apps/dashboard, apps/admin, or packages/ui.
---

# UI Development

Implement UI with controlled Tailwind utilities while extracting only meaningful,
reusable product concepts. The goal is utility-first speed without unbounded utility
sprawl.

## Current architecture

- `apps/dashboard/src/index.css` and `apps/admin/src/index.css` are the app entries.
  They intentionally omit Tailwind preflight during migration and import
  `@announceit/ui/app.css`, which composes the shared theme, tokens, utilities, and
  shared-package source registration. Do not enable preflight until legacy CSS-module
  surfaces have been audited; that is a separate migration step.
- `packages/ui/src/styles/tokens.css` owns runtime `--ai-*` tokens, dark-mode values,
  and minimal global base styles.
- `packages/ui/src/styles/tailwind-theme.css` bridges those runtime tokens into
  semantic utilities and controlled custom utilities. The default Tailwind color
  palette is disabled there; use semantic colors such as `surface`, `foreground`,
  `muted`, `primary`, and `danger`.
- `packages/ui/src/utils/cn.ts` composes conditional classes with `clsx` +
  `tailwind-merge`. Use `cva` for stable component variants.

## Complexity filter

Apply this filter before adding styling:

1. **Existing pattern** — reuse the existing component, token, or variant if one fits.
2. **Semantic token or variant** — promote repeated or design-significant values to
   `tailwind-theme.css` / `tokens.css`, or to a `cva` variant.
3. **Local utilities** — use utilities directly for local layout and spacing that are
   not a repeated product concept.
4. **Exceptional CSS** — use CSS only for global base rules, third-party markup,
   keyframes/selectors utilities cannot express clearly, or another documented edge
   case. Do not use `@apply` for ordinary app UI.

Arbitrary values/variants and important modifiers are statically restricted. Do not
use eslint disables as a convenience; if a genuine one-off deserves an exception,
document why in the adjacent code and get explicit approval in review.

## Extraction and refactoring standard

- Extract a component only when markup, behavior, and styling recur as a meaningful UI
  concept. Do not extract utility-only wrappers.
- Treat long, repeated, responsive-heavy, or state-heavy class clusters as refactor
  candidates. Prefer a semantic variant or a real product component over copying them.
- Use `cn` for conditional composition. Avoid passing conflicting overrides through
  component APIs; expose explicit variants instead.
- Design changes should consolidate affected patterns in the same branch. Do not layer
  a new approximation over older local implementations and leave both in use.
- Legacy CSS modules are transitional. Migrate the component you touch when practical,
  but do not convert unrelated surfaces in a focused bug fix.

## Quality bar

- Preserve keyboard, focus, disabled, loading, error, responsive, dark-theme, and
  reduced-motion behavior.
- Test the smallest screen first, then add breakpoints only for needed changes.
- Keep accessibility semantics visible in markup; styling must not replace correct
  roles, labels, or focus behavior.
- For UI changes, run `npm run typecheck`, `npm run lint`, relevant tests, and the
  build for the affected app (`npm run build --workspace @announceit/dashboard` or
  `@announceit/admin`).
