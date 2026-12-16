# Story: Placement-first customizer Stage 1

- **Epic:** `plan:designer-customizer`
- **Difficulty:** large

## Scope

Implement the approved inline-placement customizer direction:

- type-aware layout presets and manual-first browsing in the canonical renderer and public embed;
- Designer-owned `includeUpTo`/`visibleAtOnce` with legacy `maxItems` migration semantics and runtime validation/clamping;
- placement-first Designer organization (`where → shape → browsing → style`) with shell placements honestly marked future work;
- Settings read-only item-count summary/deep link;
- compact mobile mode pill, fixed mobile layout regions, and keyboard-responsive Code mode;
- Code-mode selector reference/insertion, compiled-CSS view, `--aw-*` autocomplete, invalid-CSS status, host-affecting CSS warning, and preview-without-custom-CSS bisect;
- regression coverage for count migration/clamping, payload behavior, keyboard browsing, disclosure behavior, reduced-motion/auto-rotate defaults, and visual-viewport state preservation.

## Non-goals

- Runtime-controlled top/bottom bars or floating corner shells (`plan:runtime-shell-placement`).
- Ticker/marquee.
- A warn-versus-block decision for host-affecting CSS; this implementation warns only without silently settling the open policy.
- Rich text, uploads, standalone Blog URLs, or extra payload requests while browsing.

## Acceptance

- [x] Legacy valid `maxItems` serves as include-up-to when no new count exists; invalid presentation values are ignored; include-up-to remains capped at 25.
- [x] Visible-at-once never changes runtime query eligibility, fetched row count, network requests, or billable views.
- [x] Announcement one-at-a-time uses keyboard-operable arrows/dots; card rows use native horizontal scroll/swipe with button affordances; Blog/FAQ use keyboard-operable disclosure, including single-open FAQ behavior when selected.
- [x] Auto-rotate is off by default and, when enabled, pauses on hover/focus and respects reduced motion.
- [x] Mobile keyboard-open Code mode preserves focus/selection/dirty/preview state and uses the approved fixed composition.
- [x] Settings no longer edits item count and links to the Designer.
- [x] Living specs reflect the shipped reality, and `npm run verify` is completely green.
