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

*(none — Phase 1 complete)*

---

## Backlog / triage

| ID | Summary | Plan / notes |
|----|---------|--------------|
| OPI-004 | Widget lifecycle status field (data model + header UI) | `plans/phase-1-hardening.md` |
| OPI-005 | Configurable max announcements per widget (`maxItems`) | `plans/phase-1-hardening.md` |
| OPI-001 follow-up | Pin test `VITE_*` vs loading root `.env` in Vitest | dev ergonomics |
| Stripe webhook | Signed webhook route + idempotent handlers (ops gate) | `plans/phase-1-hardening.md`, `DEPLOYMENT.md` |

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
