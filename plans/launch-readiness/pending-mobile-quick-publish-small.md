# Story: Mobile quick-publish safety

- **Epic:** `plans/pending-launch-readiness-large.md`
- **Difficulty:** small
- **Priority:** P1 — "update your site from your phone" is the product promise

## Problem

Clicking the editor dialog overlay immediately closes it and loses the draft
(title/content are local component state). No autosave, no draft recovery, no
unsaved-changes guard on the mobile bottom-sheet editor.

## Scope

- Unsaved-changes guard or local draft persistence for the announcement editor
- ~~Overlay click must not silently discard content~~ **done** — overlay no longer
  closes the dialog
- Success confirmation with live-view link

## Acceptance

- Accidental overlay tap/close never silently loses a draft
- Mobile publish flow: create → save → confirmation, resilient to poor network
- `npm run typecheck && npm run lint && npm run test:run` green
