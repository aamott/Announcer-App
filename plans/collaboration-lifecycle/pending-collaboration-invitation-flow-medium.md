# Story: Invite and onboard collaborators — decomposition umbrella

- **Epic:** `plan:collaboration-lifecycle`
- **Difficulty:** medium (original estimate; true size large — decomposed)
- **Status:** decomposed into five slices on 2026-12-09 after a two-architecture design review

## What happened here

The original story (email-keyed invitations, recipient-bound single-use tokens, decline/resend/revoke, `/invite/:token` review, invite-signup) was analyzed under two independent architecture lenses — efficiency-first (minimal server hits) vs simplicity-first (repo-conventional TypeScript). Both independently converged on the same schema fundamentals; the adopted synthesis is **simplicity-first architecture with selective efficiency wins**, because invitee-facing hot paths cost nearly the same in both designs while wholesale Postgres RPCs sacrifice the repo's test conventions for latency wins only on low-frequency owner operations.

Key settled decisions (full rationale in slice files):

- Separate `widget_invitations` table; membership insertion at acceptance; derived expiry, no cron
- Exactly one narrow Postgres RPC (acceptance); everything else TypeScript
- Plaintext token (not a credential — verified-email binding is the security boundary)
- Expired invitations do not consume seats — owner-approved 2026-12-09
- Token-only signed-out decline allowed — owner-approved 2026-12-09
- No widget site/domain field invented; widget name only in copy
- Turnstile decision required for the first public endpoint (`/invites/:token`)

## Slices (status in filenames)

1. `plan:invite-lifecycle-emails` — email/audit/notification foundations + role-changed/removed emails today (medium, standalone value)
2. `plan:invitation-backend` — dormant schema + token primitives + handlers + acceptance RPC (large, mechanical)
3. `plan:invite-review-surface` — `/invite/:token` page, all states (medium)
4. `plan:invitation-owner-activation` — owner UI activation + legacy cutover + N+1 elimination + resend throttling (large)
5. `plan:invite-signup-polish` — locked-email signup, token-through-auth, landing (medium)

This umbrella is complete when slice 5 finishes; delete this file after review. The original story's full text survives in git history and its acceptance criteria are distributed into the slices, with the final acceptance gate in slice 5.

## Known asymmetry (surfaced by adversarial review)

The public signup form already discloses account existence today — `auth.md` mandates existing-account signup errors render with a sign-in link. Invite-endpoint uniformity is still correct (structural soundness independent of other channels; targeted disclosure via pending-row visibility is closed only this way), but the signup channel is a residual enumeration oracle. Whether to harden signup itself is a separate product decision — do not silently expand these slices to cover it.

## Related

- `plan:email-enumeration` (hardening epic) is structurally closed by slice 4's uniform responses.
- `plan:collaboration-inbox` depends on this work.
- `plan:transfer-quota-enforcement` is a separate gap found during quota hardening.
