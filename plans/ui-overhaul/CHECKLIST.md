# UI Overhaul — Surface & Component Checklist

Scratch design workspace for the dashboard UI overhaul. **Direction is locked** (owner-approved — see `00-direction.md`); implementation stories live in the epic.

## Routes (target end state)

Current routes live in `apps/dashboard/src/routing/routes.tsx`. End-state widget routes:

- `/signin`, `/signup`, `/reset-password`, `/update-password`, `/verify-email` — auth
- `/` → overview/home (`overview`)
- `widgets` — widget list (hybrid table/row-cards)
- `widgets/:widgetId` — the widget page (Layout 2, no tabs); routes into setup when unverified
- `widgets/:widgetId/setup` — guided setup focus mode
- `widgets/:widgetId/design` — full-screen designer route
- `widgets/:widgetId/settings` — settings page (General / Install / Lifecycle-Danger)
- `/invite/:token` — invitation review page (Accept/Decline)
- `content` — cross-widget content management
- `analytics` — account-level analytics
- `billing` — plan, usage, payment
- `account` — profile/session + Sharing section
- `*` — not found

Permanent redirects from the old tab URLs: `overview|content|analytics` → `/widgets/:id`; `design` → `/widgets/:id/design`; `sharing` → `/widgets/:id?share=1` (opens the Share dialog); `settings` → `/widgets/:id/settings`.

## Surfaces to design

| # | Surface | Current implementation | Priority |
| --- | --- | --- | --- |
| 1 | App shell + navigation | `components/AppShell.tsx` (top-oriented) | P0 — user wants left bar |
| 2 | Widgets page | `pages/WidgetsPage.tsx` + `widgets/WidgetCard.tsx` (cards) | P0 — user wants table + search/filters |
| 3 | Overview/home | `pages/OverviewPage.tsx` | P1 |
| 4 | Content page | `pages/ContentPage.tsx` + `content/*` | P1 |
| 5 | Widget detail layout + tabs | `pages/widget/WidgetDetailLayout.tsx` + 6 tabs | P1 |
| 6 | Widget designer | `widgets/designer/*` (monaco editor + preview) | P2 — complex, own pass |
| 7 | Sharing/collaborators | `sharing/Sharing.tsx` | P2 |
| 8 | Billing | `pages/BillingPage.tsx` | P2 |
| 9 | Account | `pages/AccountPage.tsx` | P3 |
| 10 | Analytics | `pages/AnalyticsPage.tsx` + `analytics/*` | P2 |
| 11 | Auth pages | `pages/auth/*` | P3 — already simple centered cards |
| 12 | Onboarding (wizard, checklist, embed verification) | `widgets/CreateWidgetWizard.tsx`, `OnboardingChecklist.tsx`, `EmbedInstallGuide.tsx`, `EmbedVerificationStatus.tsx` | P2 |

## Shared primitives inventory (packages/ui/src/components)

Existing: AlertBanner, Badge, Button, Checklist, ConfirmDialog, CopyButton, Dialog, EmptyState, FormField, Input, Select, Skeleton, Spinner, StatusMessage, Switch, Tabs, Textarea

Missing / needed for overhaul:

- **Table** (sortable columns, row actions, responsive degradation) — no primitive exists
- **SearchInput** (debounced, with clear button) — or variant of Input
- **FilterBar / FilterSelect** composition pattern
- **Sidebar/NavItem** primitives for the shell
- **UserMenu / Avatar** dropdown
- **StatCard** (exists as analytics/MetricCard in app — candidate to promote)
- **Pagination** (if tables paginate)
- **DropdownMenu** (KebabMenu exists in app — candidate to promote/replace)
- **Breadcrumbs** (if detail navigation needs them)
- **Tooltip** (probably needed for icon buttons/truncated cells)

## Design constraints (from ui-development skill)

- Tailwind semantic tokens only (`surface`, `foreground`, `muted`, `primary`, `danger`…); default palette disabled
- No CSS modules; variants via cva; `cn` for composition
- Mobile-first: design smallest screen first, add breakpoints only for needed changes
- Dark mode tokens exist and must keep working
- Keyboard/focus/reduced-motion behavior is part of acceptance
- Viewports to consider: ~360px mobile, ~768px tablet, ~1280px desktop, ~1920px wide

## Process

1. ~~ASCII layout exploration — multiple approaches per surface, all viewports~~ — done
2. ~~Review + pick direction per surface~~ — done (owner-approved, `00-direction.md`)
3. ~~HTML mockups of the chosen direction~~ — done/in progress in `mockup/`
4. Epic + stories in plans/ per plan-management, then implementation
