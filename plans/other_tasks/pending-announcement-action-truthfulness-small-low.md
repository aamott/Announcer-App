# Align announcement delete gating and save copy

- **Difficulty:** small
- **Urgency:** low
- **Source:** 2026-12-09 review triage

## Problem

The widget page gates destructive announcement actions with `announcement.edit` rather than the separate `announcement.delete` capability. The capabilities are currently paired, so this is latent rather than a live authorization bug, but the client contract diverges from the permission matrix. Success copy also says "published" and offers "View live" even for drafts or future-scheduled items.

The third part of the original finding — losing a past `startsAt` when editing unrelated fields — is already fixed and covered in the current editor tests.

## Scope

- Thread the separate delete capability through the widget announcement rows, kebab, and editor delete affordance.
- Derive success copy from the resulting publish/schedule state; only offer a live-view action when the saved item is actually live.
- Do not change server authorization or the permission matrix.

## Acceptance

- Delete controls disappear if a role has edit but not delete capability.
- Draft, scheduled, and live saves produce truthful success copy/actions.
- Focused component tests cover both behaviors.
- `npm run verify` passes.
