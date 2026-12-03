# OPEN_ITEMS

Granular detail for **active** work only. For high-level progress, see `STATUS.md`.

## Hygiene

| Section | Use |
|---------|-----|
| **Active** | In-flight work — full tasks, owner, blockers, acceptance |
| **Backlog** | Triaged ideas — one line + plan link; no checklists until promoted |
| **Resolved** | Do not store here — summarize in `STATUS.md` and delete |

Keep this file under ~150 lines. Promote backlog items to Active when work starts.

---

## Active

### Security hardening (branch `security-hardening`, parallel streams)

- **Widget runtime trust boundaries (implemented, review + test run pending):**
  custom CSS now sanitized server-side as defense-in-depth with documented
  trusted-collaborator residual model; widget payload cache headers corrected
  to `private` + no SWR so shared caches can't bypass billing; billing/cache
  semantics and fail-open cap behavior documented honestly in `architecture.md`.
- **RLS hardening** — in progress by another agent (supabase/); do not duplicate.
- **Stripe webhook** — signed route + idempotent handlers in progress by another
  agent (apps/api/); ops gate per `plans/phase-1-hardening.md`, `DEPLOYMENT.md`.

---

## Backlog / triage

| ID | Summary | Plan / notes |
|----|---------|--------------|
| OPI-004 | Widget lifecycle status field (data model + header UI) | `plans/phase-1-hardening.md` |
| OPI-001 follow-up | Pin test `VITE_*` vs loading root `.env` in Vitest | dev ergonomics |
| Sandboxed widget rendering | Iframe isolation would fully close the custom-CSS defacement vector; deferred (architecture change) | `architecture.md` trust boundaries |

**Phase 2 gate:** items above (except OPI-001 follow-up) are tracked in
`plans/phase-1-hardening.md` and must be resolved or waived before Phase 2 starts.

---

## Template (copy when promoting to Active)

### [Feature name]

- **Phase / WP:**
- **Owner:**
- **Blocked by:**
- **Tasks:**
  - [ ] ...
- **Acceptance:**
- **Plan ref:** `plans/...`
