# Plans

Authoritative requirements and scope. **Not** for live status — use `STATUS.md`.

**Current phase:** Phase 1 complete → planning Phase 2.

## Source of truth

Code + migrations > `features/*` > `phase-*` > `ui-design-*` > `archive/*`

Do not implement from `archive/` unless reconciling history. If plans conflict with
code, fix the plan or stop and report.

## Phase plans

| Document | Purpose |
|----------|---------|
| phase-1-mvp.md | Phase 1 scope and included features |
| phase-1-hardening.md | Post-MVP fixes gated before Phase 2 (OPI-004, OPI-005, webhook) |
| phase-1-build-spine.md | Serial spine WPs (WP-00–05), constraints |
| phase-1-build-features.md | Feature WPs (WP-06–17), hand-offs |
| phase-1-ui-nav.md | Routes, navigation, information architecture |
| phase-1-ui-pages.md | Overview, Content, Analytics, Billing screens |
| phase-1-ui-widgets.md | Widget list, detail tabs, designer |
| ui-design-core.md | End-state philosophy, shell, navigation |
| ui-design-widgets.md | End-state widget cards, detail model |

## Feature plans

| Document | Topics |
|----------|--------|
| features/auth.md | Auth, roles, collaborators, ownership |
| features/billing.md | Tiers, included usage, billable views |
| features/billing-payg.md | PAYG, caps, thresholds, Stripe events |
| features/database.md | Tables, RLS, migrations |
| features/email.md | Resend, notification types |
| features/security.md | Turnstile, fraud guards |
| features/infrastructure.md | Cloudflare, caching, deploy units |
| features/testing.md | Critical paths, harness |

## Suggestions (unphased)

| Document | Notes |
|----------|-------|
| suggestions/widget-designer.md | WP-16 implemented from this |
| suggestions/cool-switch.md | Future UX idea |

## Archive

Full legacy specs (pre-reorg) live in `archive/` for reference only.

## Agent workflow

1. Read architecture.md + STATUS.md
2. Open the phase plan for current work
3. Open only the feature plan(s) your task touches
4. If plans conflict, stop and report — do not pick silently

## Line limits

| Path | Max lines |
|------|-----------|
| plans/features/* | 100 |
| plans/phase-*, ui-design-* | 120 |
| plans/suggestions/* | 100 |

Split before adding content.
