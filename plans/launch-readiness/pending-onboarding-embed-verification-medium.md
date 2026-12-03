# Story: First-run onboarding + embed verification

- **Epic:** `plans/pending-launch-readiness-large.md`
- **Difficulty:** medium
- **Priority:** P0 — the core activation journey is incomplete

## Problem

Signup → embedded widget is not a complete journey. No onboarding checklist, no
platform-specific install guidance, no way to verify the embed works. Overview's
primary action is `+ Create Content` (spec says `+ New Widget`); wizard ends by
only showing the snippet; widget Overview always says "ready to embed" regardless
of truth.

## Scope

- First-run checklist: create widget → first announcement → copy embed → install
  → confirmed first render
- Platform guidance: WordPress, Webflow, Squarespace, plain HTML
- Embed verification state (has the runtime ever served this widget?)
- ~~Fix broken entry point: `/content?create=1`~~ **done** — ContentPage now honors
  the param (opens create dialog once, consumes it). Remaining: first-run CTA
  should go to widget creation when no widget exists

## Acceptance

- New user can follow checklist to a verified live embed without external help
- Embed status reflects reality (never-served vs serving)
- `/content?create=1` opens the editor (done); first-run CTA fixed
- Living specs updated: `plans/features/ui-design-core.md` (Overview),
  `plans/features/ui-design-widgets.md` (embed status)
- `npm run typecheck && npm run lint && npm run test:run` green
