# Story: Designer/runtime rendering parity

- **Epic:** `plans/pending-launch-readiness-large.md`
- **Difficulty:** medium
- **Priority:** P1 — what users design is not what ships

## Problem

The designer preview builds effective CSS from theme defaults + token overrides +
base layout. The live runtime injects only `customCss` and emits unstyled markup —
theme defaults and tokens never apply live. Additionally `customHtml` was editable
and previewed but never rendered by the runtime — **decided 2026-12-02: dropped
entirely** (editor tab, preview rendering, schema default removed; migration `0008`).

## Scope

- Shared stylesheet/renderer contract: live output uses the same effective CSS
  as the preview (theme defaults + tokens + base layout + custom CSS)
- ~~Resolve `customHtml`~~ **done** — dropped entirely per 2026-12-02 decision
- Contract or visual regression tests for parity

## Acceptance

- Live widget visually matches designer preview for the same config
- ~~`customHtml`~~ removed (done)
- Living specs updated: `plans/features/ui-design-widgets.md`,
  `plans/features/security.md` (if customHtml kept)
- `npm run typecheck && npm run lint && npm run test:run` green
