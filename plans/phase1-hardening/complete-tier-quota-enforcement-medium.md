# Story: Enforce tier quotas on server mutations

- **Epic:** `plan:phase1-hardening`
- **Difficulty:** medium
- **Urgency:** high — authorization and billing integrity

## Goal

Enforce widget and collaborator tier limits at the trusted API boundary, not only in the client UI.

## Scope

- Cover every mutation that consumes widget or collaborator entitlements, including create, clone, invite, and invite acceptance where applicable.
- Use the current authoritative subscription tier and shared tier limits.
- Prevent concurrent requests from exceeding a limit; do not prescribe a database mechanism before reviewing the current write paths.
- Return a typed limit result without weakening existing authorization checks.

## UI reference

`plans/ui-overhaul/mockup/sharing-invite-dialog.html` shows the collaborator-seat count and that pending invitations consume seats. Keep that disclosure aligned with the server-side invite and acceptance limits in this story.

## Acceptance

- Direct API calls and concurrent requests cannot exceed configured tier quotas.
- Tests cover each mutation path, boundary values, and unauthorized callers.
- Update `plans/features/auth.md`, `plans/features/billing.md`, and `plans/features/database.md` if behavior or write boundaries change.
