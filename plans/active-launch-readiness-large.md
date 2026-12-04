# Epic: Launch readiness — user-facing gaps

User-facing gaps found in the 2026-12 plan review. These are not Phase 2 features — they are holes in the Phase 1 product a real user hits immediately. Prioritized P0 (activation/revenue-critical) then P1 (core product promise).

**Relationship to hardening gate:** the hardening epic (`plan:phase1-hardening`) gates Phase 2. This epic does not block Phase 2 planning, but P0 stories block _launching to real users_.

## Stories

See `plans/launch-readiness/` — status visible in filenames.

## Key user decisions needed

- ~~Cut PAYG for launch vs build the execution loop~~ **decided 2026-12-02:** PAYG postponed to release 1.1 (`plan:release-1.1-payg`)
- ~~`customHtml`~~ **decided 2026-12-02: dropped entirely** (implemented in this branch)

## Renderer-first implementation batch

This batch implements the recommended vertical slice without duplicating existing stories:

1. `plan:designer-runtime-parity` established the shared renderer contract.
2. `plan:embed-ux-contract` implemented user-visible embed states on that contract.
3. `plan:mobile-quick-publish`, `plan:real-content-preview`, `plan:widget-role-resolution`, and `plan:onboarding-embed-verification` are complete on the stabilized contract. Embed verification is precise browser-embed serve evidence, not installation/render proof.
4. `plan:widget-lifecycle-status` and `plan:widget-lifecycle-deletion` are complete; lifecycle writes are owner-only API-worker mutations and deletion is a history-preserving tombstone.
5. Shared UI primitives are extracted only where these stories create repeated product concepts.

Do not start `plan:billing-self-service` or `plan:account-lifecycle` in this batch; they require separate product/payment decisions.
