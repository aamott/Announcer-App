# Epic: Widget customizer

- **Target:** hosted development after the designer design revision
- **Depends on:** the approved direction in `plans/ui-overhaul/05-designer.md`

## Decisions

The designer opens on Theme and offers **Theme, Layout, Colors, Text, and Spacing** buttons beside the preview. Layout owns **include up to**, **visible at once**, and browsing behavior. Legacy `maxItems` remains a migration input, and backend validation and payload-size guardrails remain authoritative. Settings keeps a read-only count summary and deep link.

Stage 1 implements truthful inline placement only. Runtime-controlled top/bottom bars and floating corner shells remain separate work because ownership of snippet behavior, collisions, dismissal memory, and frequency rules are explicit open design questions. Ticker/marquee is excluded. Auto-rotate is advanced-only, off by default, never the only navigation, pauses on hover/focus, and respects reduced motion.

Mobile uses fixed visual-viewport regions rather than a scrolling page around scrolling regions. Keyboard-open Code mode is skinny header → live preview → 5px neutral divider → Monaco → keyboard. Mobile uses the compact current-mode pill; Save stays visible. Shared device and page background controls are in the `⋮` beside Save, along with secondary actions and mobile Discard. Design and Code use the same frame, which compresses when the keyboard opens.

## Stories

- `plan:placement-first-customizer` — active Stage 1 implementation
- `plan:widget-css-workbench` — completed applied CSS inspection and offline preview workflow
- `plan:design-code-workflow` — completed direct design controls and shared CSS editing workflow
- `plan:shared-designer-preview` — shared page and device preview controls
- `plan:site-adaptive-widget-presets` — inline presets, per-widget styles, and preview inspection
- `plan:runtime-shell-placement` — pending Stage 2 shell placement after open questions are ruled

## Acceptance

- [x] Stage 1 story closes with runtime, renderer, designer, Settings, tests, and living specs aligned.
- [ ] Shell-placement questions have owner rulings before Stage 2 starts.
