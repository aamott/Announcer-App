# Epic: Launch readiness — user-facing gaps

User-facing gaps found in the 2026-12 plan review. These are not Phase 2 features —
they are holes in the Phase 1 product a real user hits immediately. Prioritized
P0 (activation/revenue-critical) then P1 (core product promise).

**Relationship to hardening gate:** the hardening epic
(`plans/pending-phase1-hardening-medium.md`) gates Phase 2. This epic does not
block Phase 2 planning, but P0 stories block *launching to real users*.

## Stories

See `plans/launch-readiness/` — status visible in filenames.

## Key user decisions needed

- ~~Cut PAYG for launch vs build the execution loop~~ **decided 2026-12-02:**
  PAYG postponed to release 1.1 (`plans/pending-release-1.1-payg-medium.md`)
- ~~`customHtml`~~ **decided 2026-12-02: dropped entirely** (implemented in this branch)
