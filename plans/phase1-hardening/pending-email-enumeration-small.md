# Story: Prevent collaborator invitation account enumeration

- **Epic:** `plan:phase1-hardening`
- **Difficulty:** small
- **Urgency:** high — security/privacy

## Goal

Prevent the collaborator invitation endpoint from revealing whether an arbitrary email
address has an AnnounceIt account.

## Scope

- Keep authorization checks and invitation side effects unchanged.
- Make externally observable outcomes equivalent for existing and unknown accounts.
- Keep account-existence details in internal logs only.

## Acceptance

- Existing-account and unknown-account requests expose no account-existence difference in
  response status, body, or dashboard messaging.
- Unauthorized callers cannot use the endpoint to enumerate accounts.
- Add regression tests and update `plans/features/auth.md` if the invitation contract changes.
