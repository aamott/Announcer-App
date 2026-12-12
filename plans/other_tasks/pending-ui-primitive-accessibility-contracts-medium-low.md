# Complete shared UI primitive accessibility contracts

- **Difficulty:** medium
- **Urgency:** low
- **Source:** 2026-12-09 review triage

## Problem

Several shared primitives have edge-contract gaps: clipboard failures in `CopyButton` become unhandled rejections with no user feedback; `EmptyState` hardcodes heading level and live-region semantics; and `Tabs` gives every tab a tab stop when no value is selected, with a related keyboard dead end when the selected tab is disabled.

The UsageMeter ARIA min/max part of the original finding was fixed during triage.

## Scope

- Decide and implement the CopyButton failure contract (visible error state and/or documented error callback) without unhandled rejections.
- Make EmptyState heading level and live-region behavior appropriate for static and dynamic consumers.
- Restore exactly one tab stop when no tab is selected or the selected tab is disabled, coordinating fallback behavior between TabList and children.
- Keep visual styling and current valid consumer behavior stable.

## Acceptance

- Clipboard denial/failure produces honest feedback rather than an unhandled rejection or dead button.
- Empty states can preserve correct document outline and do not announce static content unnecessarily.
- Keyboard users always have exactly one enabled entry point to a tablist in no-selection/stale-selection cases.
- Tests cover the primitive contracts.
- `npm run verify` passes.
