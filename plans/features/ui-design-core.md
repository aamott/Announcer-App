# UI Design — Core (End State)

End-state UI architecture for the full multi-widget platform. Active phases
implement only their subset while preserving these structures.

## Philosophy

AnnounceIt optimizes for **publishing content**, not configuring widgets. Content
is the product; widgets are publishing destinations. Users may have multiple
widgets, same-type widgets, and multiple widget types over time.

## Phase delivery

Phase 1 establishes shared nav, routes, shells, and data flows. Public launch at
Phase 3 when all widget types ship. Defer features by hiding them — don't rewrite IA.

## Navigation (end state)

**Desktop:** Overview, Widgets, Content, Analytics, Billing, Account

**Mobile:** Overview, Widgets, Content, Account (Analytics + Billing under Account)

User-facing label `Overview` (not Home) for account health, usage, recent widgets.

## Application shell

**Desktop:** left sidebar + top bar (title, primary action, search, account menu,
status) + content area. Sidebar collapsible; expanded default.

**Mobile:** top title/actions + content + bottom nav. Touch targets, cards, quick
publish actions. Avoid dense tables on mobile.

## Overview page (end state)

Account-level: billing usage, stats, 3–5 recent widgets, alerts, collaboration
events. Primary action `+ New Widget`. Single compact summary API — no N+1
widget fetches.

## Content page (end state)

Cross-widget content hub. Filters expand in later phases (draft, scheduled, type).
Phase 1: announcements only via same shell.

## Styling implementation

Styling uses controlled Tailwind utilities. `packages/ui` owns runtime design tokens,
the shared Tailwind entry with preflight, semantic theme bridge, reusable primitives,
`cn`, and variant patterns. Application UI does not use CSS modules or component-owned
handwritten CSS; the shared foundation in `packages/ui/src/styles/` is the only
ordinary stylesheet layer.

Default palette utilities are disabled in favor of semantic colors; arbitrary values
and important modifiers are lint errors. Rare custom utilities are centralized for
browser pseudo-elements, keyframes, or similarly exceptional styling edges.

Extract only meaningful repeated product concepts, not utility-only wrappers. Local
layout and spacing may stay as utilities in feature components. Design changes should
update tokens/variants and refactor affected patterns rather than adding parallel
local implementations.

## Permissions

UI gates mirror server rules. Client hints only; RLS + API authoritative.

## Related

Widget-specific patterns: `ui-design-widgets.md` (same folder).
