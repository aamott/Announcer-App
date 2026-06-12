# AGENTS.md

All core features are documented in the `plan docs` folder. Each document is self-contained and describes a specific aspect of the application. Agents should use the relevant phase and planning documents as the authoritative implementation reference for their task.

The current Phase is (Update as needed): Phase 1 - MVP (PHASE_1_MVP.md).

Note that sub-agents don't automatically get gitignored files, like .env. 

# Phase Strategy

Phase 1 is an internal MVP intended to validate architecture, extensibility, and shared systems for the full multi-widget platform.

Do not optimize Phase 1 for the fastest monetization path or treat it as the public launch.

Public deployment is planned for Phase 3 after the full widget system is implemented.

Each phase should extend the same core UI, API, routing, and data-model foundations with minimal rewrites.

Use plan docs/UI_DESIGN.md as the end-state UI architecture reference. Implement only the subset allowed by the active phase while preserving the information architecture, route structure, and extension points needed for later phases.

# TODO
- [x] PHASE_1_MVP.md
- [ ] After Phase 1, plan:
  - [ ] 03_WIDGETS.md
  - [ ] 05_ANALYTICS.md
  - [ ] 06_ADMIN_PANEL.md
  - [ ] PHASE_2_BLOG.md
  - [ ] PHASE_3_ADVANCED_WIDGETS.md

# Development Standards

All code must be:

* TypeScript
* Strict mode enabled
* Fully typed
* Modular
* Testable

---

# Frontend Rules

* No inline CSS
* Reusable components preferred
* Accessibility considered
* Mobile-first design

---

# Backend Rules

* Validate all inputs
* Never trust client permissions
* Enforce authorization server-side

---

# Architecture Rules

Do not create duplicate systems.

Search for existing implementations before adding new code.

Prefer extending existing functionality over replacing it.

---

# Testing Requirements

Every major feature requires tests.

Required:

* Unit tests
* Integration tests

Required for:

* Billing
* PAYG
* Permissions
* Quotas
* Ownership transfer

Also require:

* End-to-end tests

---

# Billing Rules

Stripe is the billing source of truth.

Do not calculate billable usage from dashboard statistics.

All billable events must originate from billing events.

---

# Documentation Rules

Update documentation when architecture changes.

Do not leave undocumented behavior.

---

# Scope Rules

Read current PHASE document before implementation.

Do not implement features outside current phase.

If a requested feature belongs to a future phase:

Stop and document the dependency.


