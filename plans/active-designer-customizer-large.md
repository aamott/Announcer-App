# Epic: Placement-first widget customizer

- **Target:** hosted development after the designer design revision
- **Depends on:** the approved direction in `plans/ui-overhaul/05-designer.md`

## Decisions

The designer is organized **where → shape → browsing → style**. It owns layout-facing item count through **include up to** and **visible at once**; legacy `maxItems` remains a migration input, while backend validation and payload-size guardrails remain authoritative. Settings keeps only a read-only count summary/deep link.

Stage 1 implements truthful inline placement only. Runtime-controlled top/bottom bars and floating corner shells remain separate work because ownership of snippet behavior, collisions, dismissal memory, and frequency rules are explicit open design questions. Ticker/marquee is excluded. Auto-rotate is advanced-only, off by default, never the only navigation, pauses on hover/focus, and respects reduced motion.

Mobile uses fixed visual-viewport regions rather than a scrolling page around scrolling regions. Keyboard-open Code mode is skinny header → live preview → 5px neutral divider → Monaco → keyboard. Mobile uses the compact current-mode pill; Save stays visible and Discard/secondary actions live in `⋮` when width is constrained.

## Stories

- `plan:placement-first-customizer` — active Stage 1 implementation
- `plan:widget-css-workbench` — completed applied CSS inspection and offline preview workflow
- `plan:runtime-shell-placement` — pending Stage 2 shell placement after open questions are ruled

## Acceptance

- [x] Stage 1 story closes with runtime, renderer, designer, Settings, tests, and living specs aligned.
- [ ] Shell-placement questions have owner rulings before Stage 2 starts.
