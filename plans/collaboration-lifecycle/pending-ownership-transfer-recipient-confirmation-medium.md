# Story: Recipient-confirmed ownership transfer

- **Epic:** `plan:collaboration-lifecycle`
- **Difficulty:** medium
- **Depends on:** `plan:collaboration-invitation-flow` for the shared recipient-review and lifecycle patterns

## Goal

Make ownership transfer a two-sided operation. Today an owner can transfer ownership to any already-active collaborator; the recipient never explicitly agrees to the new responsibilities. Every sharing mode should require receiver confirmation, and ownership needs the strongest confirmation because future usage billing and plan-limit consumption move to the recipient's account.

## Scope

- Add a pending ownership-transfer state: the current owner initiates transfer to an eligible active collaborator, but `widgets.owner_id` does not change yet.
- Notify the recipient and give them a review surface showing the widget, the responsibilities they gain, quota consequences, and the exact billing attribution boundary.
- Require an explicit unchecked-by-default confirmation checkbox in the recipient flow, with copy equivalent to: "I understand future usage billing for this widget moves to my account." The final confirm action stays disabled until checked.
- Let the recipient decline and the current owner cancel while pending; expire or invalidate stale requests when membership, ownership, widget lifecycle, or either account's eligibility changes.
- Execute the already-atomic ownership/quota reconciliation only after recipient confirmation; audit initiation, decline/cancel/expiry, and completion without allowing partial or dual-owner states.

## Acceptance

- An owner cannot complete a transfer unilaterally; the recipient must review and explicitly confirm.
- Checkbox copy truthfully states that future usage billing moves to the recipient account.
- Pending/declined/cancelled/expired states are truthful to both parties and never consume or reserve a collaborator seat beyond existing membership rules.
- Concurrent transfer attempts and eligibility changes cannot produce partial ownership or multiple owners.
- Unit, API integration, and browser coverage prove the review, required checkbox, completion, decline/cancel, and post-transfer access scopes.
- `plans/features/auth.md`, `plans/features/billing.md`, and relevant sharing UI specs document the recipient-confirmation and billing-attribution contract.
