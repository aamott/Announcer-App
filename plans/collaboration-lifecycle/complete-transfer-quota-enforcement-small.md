# Story: Enforce recipient tier quotas on ownership transfer

- **Epic:** `plan:collaboration-lifecycle`
- **Difficulty:** small
- **Depends on:** nothing blocking — `plan:tier-quota-enforcement` (complete) established the enforcement pattern this reuses

## Problem

`plan:tier-quota-enforcement` enforced widget/collaborator caps with BEFORE INSERT triggers, but ownership transfer is an UPDATE of `widgets.owner_id` plus collaborator row rewrites — no insert trigger fires. A recipient can therefore exceed both entitlements:

1. **Widget cap:** the recipient may already be at their tier's owned-widget limit; each transferred widget still lands under their ownership.
2. **Collaborator seats:** the transferred widget may carry more collaborator rows than the recipient's tier allows (e.g. standard owner transfers a widget with 5 collaborators to a free recipient whose seat cap is 1).

Evidence: `evaluateOwnershipTransfer` (packages/permissions) validates only actor role, self-transfer, and confirmation — no quota inputs. `transferOwnership` (`apps/api/src/collaborators.ts`) inherits that gap.

## Design considerations for planning (not yet decided)

- Transfer is a mutation that _moves_ consumption, so enforcement belongs in the API-worker transfer path (typed 409 pre-check) plus a database backstop. Candidate backstop: BEFORE UPDATE OF owner_id trigger on `widgets` reusing the per-owner advisory-lock + count pattern from migration `enforce_tier_quotas`. Decide whether one transfer is all-or-nothing (single widget per transfer today — verify in the worker) so backstop semantics stay simple.
- Open product question: when the recipient's tier can't seat the widget's existing collaborators, is transfer blocked outright, or are surplus seats grandfathered while new invites are blocked? Blocking is simpler and consistent with invite-time enforcement; grandfathering needs an explicit rule in `features/auth.md`. Lean block-outright unless product says otherwise.
- Recipient tier source: same fail-closed-to-free subscription lookup the quota triggers use.
- Concurrency: transfers are rare and owner-initiated; the per-owner advisory lock pattern is sufficient — no new mechanism should be needed.
- UX: the Share dialog transfer confirmation should surface the typed limit error like invite errors do today; check `plans/ui-overhaul/mockup/` transfer mockups before finalizing copy.

## Acceptance sketch (refine when planning)

- A transfer that would put the recipient over their widget cap or the widget over the recipient's collaborator seat cap is rejected with a typed 409 before any mutation; both parties receive no half-applied state.
- Database backstop covers races/out-of-band writes, mirroring `enforce_tier_quotas` style.
- Tests cover at-cap recipient, over-seat widget, boundary values, and concurrent transfer attempts.
- `plans/features/auth.md` documents the transfer-quota rule including the block-vs-grandfather decision.
