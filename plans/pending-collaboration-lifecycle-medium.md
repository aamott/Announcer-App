# Epic: Collaboration lifecycle

- **Difficulty:** medium
- **Priority:** P2 — post-launch collaboration improvements

## Goal

Complete the widget invitation lifecycle for existing and new users, then provide a simple place to manage incoming invitations and leave shared widgets.

## Sequence

1. `plan:collaboration-invitation-flow` establishes invitation and acceptance semantics.
2. `plan:collaboration-inbox` surfaces and acts on that state.

The invitation story depends on `plan:email-enumeration` and `plan:tier-quota-enforcement`; the inbox does not implement ownership transfer.

## Stories

See `plans/collaboration-lifecycle/` — status is visible in filenames.

## Out of scope

Organizations, general-purpose notification infrastructure, and ownership-transfer billing policy.
