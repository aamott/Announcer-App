# UI Package (`packages/ui`)

## Scope / Purpose

Shared React component library, runtime CSS design tokens, and the Tailwind theme bridge for AnnounceIt frontend applications (dashboard and admin).

## Commands

- `npm run test`: Run unit test suite (`vitest run`)

## File Map

- `src/index.ts` - Library entrypoint re-exporting primitive React components and shared variants
- `src/components/` - UI primitives (`Badge`, `Button`, `Dialog`, `EmptyState`, `Input`, `Select`, `Spinner`, `StatusMessage`, `Textarea`) implemented with Tailwind utilities and `cva` variants
- `src/variants/` - Shared variant-only styling contracts (`cardVariants`, `controlVariants`) where a wrapper component would be unnecessary indirection
- `src/utils/cn.ts` - Shared class composition helper (`clsx` + `tailwind-merge`)
- `src/styles/app.css` - Shared Tailwind entry composing preflight, theme, tokens, utilities, and shared-package source registration
- `src/styles/tokens.css` - Runtime CSS design tokens and minimal global base styles
- `src/styles/tailwind-theme.css` - Compile-time bridge exposing semantic `--ai-*` tokens as Tailwind utilities plus controlled custom utilities

## Styling rules

Use semantic Tailwind tokens and `cva` variants in primitives. Do not add raw palette classes, arbitrary values, important modifiers, utility-only wrappers, or new CSS modules for ordinary component styling. Preserve dark-mode and reduced-motion behavior through tokens/theme utilities.

Keep this AGENTS.md updated when adding or refactoring files in this directory.
