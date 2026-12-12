# Resolve the guided-setup reinstall contract

- **Difficulty:** medium
- **Urgency:** med
- **Source:** 2026-12-09 review triage

## Problem

Settings labels `/widgets/:id/setup` as “Restart guided setup”, but a verified widget is immediately redirected away from that route. The people most likely to use the link — reinstalling, moving platforms, or troubleshooting an existing install — cannot re-enter the tailored instructions. The feature spec currently encodes both contradictory behaviors.

## Scope

- Choose the product contract: a review/reinstall mode that does not reset first-serve evidence, or replacement reinstall guidance outside guided setup.
- Implement the chosen state honestly without erasing `firstServedAt` or implying a fresh verification is required.
- Align copy, routing, tests, and the feature spec with the decision.
- Keep first-time setup behavior unchanged.

## Acceptance

- A verified owner has a truthful way to revisit platform-specific install instructions, or the dead-end link is removed and the alternative is clear.
- Direct setup links for verified widgets behave exactly as the spec now states.
- `plans/features/ui-design-widgets.md` no longer contains contradictory requirements.
- `npm run verify` passes.
