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

## Permissions

UI gates mirror server rules. Client hints only; RLS + API authoritative.

## Related

Widget-specific patterns: `ui-design-widgets.md`. Phase 1 subset: `phase-1-ui-*.md`
