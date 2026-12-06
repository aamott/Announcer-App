# Story: Share dialog

- **Epic:** `plan:ui-overhaul`
- **Difficulty:** medium
- **Priority:** P1
- **Depends on:** `plan:widget-page`

## Goal

Move owner-facing people management into the widget toolbar Share dialog, using the collaborator endpoints that exist today without pretending token invitations already exist.

## Scope

- Replace the owner-management portion of `apps/dashboard/src/sharing/Sharing.tsx` and the retired `SharingTab.tsx` with a dialog opened from the widget toolbar and from `/widgets/:id?share=1` (including the permanent old sharing-route redirect).
- Build on `apps/dashboard/src/sharing/sharingApi.ts` and the existing API-worker operations: list collaborators, invite, change role, and remove. Do not add a parallel browser write path.
- People list: owner row first, then active members and pending invitations together, each with name/email, plain-language access label, pending/accepted state, and invited date where available.
- Invite form: email plus a plain-language role picker with capability and exclusion copy; "Can manage announcements" is the default, never Editor/Viewer enum copy.
- Show the honest seat line from `collaboratorCount`/`collaboratorLimit` before sending and keep server quota errors visible.
- Because the current invite endpoint requires an existing account, surface that server result honestly. Do not fake resend, cancel/revoke, copy-link, expiry countdowns, or invites to people without accounts; those are deferred to `plan:collaboration-invitation-flow`.
- Keep ownership transfer out of the dialog; its home is Settings → Lifecycle & danger.

## Acceptance

- Dialog keyboard/focus behavior is correct, mobile layout is thumb-friendly, and the `share=1` param opens it once without looping or breaking browser back behavior.
- Owners can list, invite existing-account collaborators, change roles, and remove members through the existing endpoints; non-owners never see owner management controls.
- Role choices everywhere use the decided labels and descriptions, with "Can manage announcements" preselected.
- There is no visible or hidden resend/cancel/copy-link/expiry control until the backend exists.
- Update `apps/dashboard/src/sharing/Sharing.test.tsx` or replacement dialog tests plus `e2e/collaborator-invitation.spec.ts` as applicable; `npm run verify` passes.
- Update `plans/features/ui-design-widgets.md` and `plans/features/auth.md` for the implemented owner surface and current invitation limitation.

## Mockups

`widget-share.html`, `sharing-invite-dialog.html`, `sharing-remove-confirm.html`
