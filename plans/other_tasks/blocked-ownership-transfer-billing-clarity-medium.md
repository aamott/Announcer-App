# Task: Define ownership-transfer billing semantics

- **Difficulty:** medium
- **Status:** blocked on product policy

## Problem

The auth spec defines owner confirmation and the former-owner role change, but not recipient
acceptance, usage attribution, or billing consequences.

## Decisions needed

- Must the recipient accept before ownership changes?
- At what event does usage attribution change?
- What happens to the Stripe subscription, tier entitlements, and collaborator/widget limits
  when the two users have different plans?

## Acceptance

- Record the decisions in `plans/features/auth.md` and `plans/features/billing.md`.
- Implement and test the transfer flow, attribution boundary, and audit event against those
  decisions.
