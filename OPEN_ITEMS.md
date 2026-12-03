# OPEN_ITEMS

Granular detail for **active** work only. Portfolio status lives in `plans/` filenames.

## Hygiene

| Section      | Use                                                                |
| ------------ | ------------------------------------------------------------------ |
| **Active**   | In-flight work — full tasks, owner, blockers, acceptance           |
| **Backlog**  | Triaged ideas — one line + plan link; no checklists until promoted |
| **Resolved** | Do not store here — delete; the spec layer is the record           |

Keep this file under ~150 lines. Promote backlog items to Active when work starts.

---

## Active

\*(none — security hardening streams merged upstream: RLS migration `0007`,
runtime trust boundaries, Stripe webhook implementation)

---

## Backlog / triage

| ID                                   | Summary                                                                                                                                               | Plan / notes                        |
| ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- |
| Sandboxed widget rendering           | Iframe isolation would fully close the custom-CSS defacement vector; deferred (architecture change)                                                   | `architecture.md` trust boundaries  |
| Email verification enforcement       | Intended but never enforced server-side; enforcement point unspecified                                                                                | `plans/features/auth.md`            |
| Email enumeration oracle             | Invite endpoint confirms account existence for arbitrary emails                                                                                       | `apps/api/src/collaborators.ts`     |
| Usage-event write amplification      | One row per billable view; traffic spike = write-cost DoS. No aggregation spec'd                                                                      | `apps/widget-runtime/src/data.ts`   |
| Invite-by-email onboarding           | Inviting requires invitee to already have an account; no token flow                                                                                   | P2                                  |
| Collaboration inbox                  | No central pending-invite list, decline, or leave-widget flow                                                                                         | P2                                  |
| Role-consequence warnings            | Editor/custom-CSS risk not explained at invite time — no informed consent                                                                             | `architecture.md` trust boundaries  |
| Ownership transfer billing clarity   | Recipient acceptance, usage-attribution timing, tier-limit consequences undefined                                                                     | `plans/features/auth.md`            |
| Tier quota server enforcement        | Client-side caps now consistent (clone fixed); still no server-side enforcement — needs API-worker write path                                         | P2                                  |
| Notification center                  | 80/90% budget + payment emails templated but nothing invokes them; no inbox                                                                           | overlaps billing self-service story |
| Real-content preview                 | Designer preview uses static sample content only                                                                                                      | P2                                  |
| Overview/cards vs end-state spec     | Overview has TODOs for alerts/activity; cards lack embed status/published count/views                                                                 | `plans/features/ui-design-core.md`  |
| Tailwind migration beyond primitives | Shared UI primitives are migrated; remaining CSS-module surfaces are transitional. Migrate surface-by-surface, then audit enabling Tailwind preflight | `plans/features/ui-design-core.md`  |

**Phase 2 gate:** hardening stories in `plans/phase1-hardening/` must be
resolved or waived before Phase 2 starts (epic: `plan:phase1-hardening`).

---

## Template (copy when promoting to Active)

### [Feature name]

- **Phase / WP:**
- **Owner:**
- **Blocked by:**
- **Tasks:**
  - [ ] ...
- **Acceptance:**
- **Plan ref:** (link to plan file)
