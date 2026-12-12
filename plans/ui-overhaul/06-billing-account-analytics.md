---
title: 'UI Overhaul 06 — Billing, Account, Analytics'
---

# UI Overhaul 06 — Billing, Account, Analytics

ASCII layout exploration only. No HTML, CSS, or JavaScript is proposed here. This document assumes the left-sidebar shell from `01-app-shell.md`; navigation itself is not redesigned.

**Viewport legend:** frames are drawn at 360px / 768px / 1280px / 1920px. Widths are schematic, not exact character-to-pixel conversions. `░` means outside whitespace or de-emphasized shell area; `[...]` is interactive; `█/░` is a meter or bar visualization.

---

## 1. Ground truth and constraints

### 1.1 Billing data the dashboard can actually fetch today

Source files: `apps/dashboard/src/pages/BillingPage.tsx`, `apps/dashboard/src/api/billing.ts`, `apps/api/src/billing.ts`, `packages/types/src/billing.ts`, `packages/types/src/tiers.ts`, `packages/billing/src/index.ts`, `packages/billing/src/stripe.ts`.

| Data / action | Available now? | Source | Design consequence |
| --- | --: | --- | --- |
| Tier (`free`, `standard`, `premium`) | yes | `/billing/status` | Current plan can be precise. |
| Subscription status (`active`, `past_due`, `canceled`, `incomplete`) | yes | `/billing/status` | Payment/setup failure states must be designed even though payment-method UI is absent. |
| PAYG enabled and whether tier supports PAYG | yes | `/billing/status` | PAYG controls can be real, but see launch-status caveat below. |
| Monthly spending cap | yes | `/billing/status` | Cap can be displayed and edited. |
| Included monthly views | yes | `/billing/status` | Usage allowance meter can be real. |
| Views this billing period | yes | `/billing/status` | Informational usage only; never client-computed billing truth. |
| Base subscription cost this period | yes | `/billing/status` | `$10` Standard / `$20` Premium launch prices. |
| Estimated PAYG charge this period | yes | `/billing/status` | Render as estimate, with Stripe-source-of-truth footnote. |
| Accrued cost (`base + PAYG`) | yes | `/billing/status` | Best primary money number. |
| Spending evaluation (`ok`, `warn_80`, `warn_90`, `capped`, fraction, blocked, threshold due) | yes | `/billing/status` | Drives warning hierarchy. |
| Current period end | yes | `/billing/status` | Renewal/reset date. |
| Change tier | yes | `POST /billing/subscription` | Needs a real confirmation dialog; current `window.confirm` should not survive the overhaul. |
| Enable/disable PAYG + set cap | yes | `POST /billing/payg` | Can be inline settings or dialog-driven. |
| Projected cost | **no** | not in `BillingStatus` | Show only as a secondary estimate if the API adds it. The browser must not invent billable projections. |
| Payment method brand/last4 | **no** | no endpoint | Target designs reserve a slot; v1 cannot truthfully render card details. |
| Invoice list / receipts | **no** | no endpoint | Target designs reserve a slot; v1 cannot truthfully render invoices. |
| Stripe Billing Portal / Checkout session | **no** | no endpoint | Needed for production-grade payment method and invoice management. |
| Per-widget restricted state | **no** | noted in widget-detail exploration | Account-level cap is available, but widget-level badging is a backend/API gap. |

Important billing concepts:

- Included monthly views: Free 1,000; Standard 25,000; Premium 100,000.
- Widget/collaborator limits: Free 1/1; Standard 5/5; Premium 10/unlimited.
- PAYG overage rate defaults to `0.05` cents per view (`$0.0005`) when `PAYG_CENTS_PER_VIEW` is absent.
- Spending cap includes subscription + PAYG charges.
- Warnings at 80% and 90%; at 100%, additional billable usage is blocked.
- Threshold billing attempts payment once unbilled PAYG reaches `$5.00`.
- Restricted enforcement is deliberately best-effort and fails open. Product copy must not promise a hard guarantee.

**Spec discrepancy to resolve before implementation:** `plans/features/billing-payg.md` says PAYG is postponed to release 1.1 and launch is flat tiers + hard monthly view caps, while the API/dashboard already expose PAYG controls. This document follows the user-supplied design context and treats PAYG as a target surface. If launch remains pre-1.1, hide the PAYG enable control but keep the same cap/usage hierarchy.

### 1.2 Billing fixture used in the ASCII frames

The fixture and frame amounts below preserve the original design exploration and are illustrative only; `plans/features/billing.md` is the current pricing/quota source.

```text
Account: Shoreline Bakery
Plan: Standard, active, $9.00/mo
Billing period: Dec 1-31; renewal/reset shown as Dec 31
Included views: 100,000
Views this period: 101,200
Overage views: 1,200
Estimated PAYG: $0.60 at $0.0005/view
Accrued this period: $9.60
Spending cap in warning frames: $12.00 (80% used)
Projected cost in target frames: $13.90 (illustrative API-supplied value, not computable today)
Spending cap in restricted frames: $9.60 or less / 100%+ used
Payment target data: Visa •••• 4242, expiring 08/2028 (API gap)
Invoice target data: Dec 1 $9.00 paid; Nov 1 $10.15 paid (API gap)
```

The exact projected number is intentionally not derived here. It represents a future server-computed informational estimate.

### 1.3 Account data available today

Source: `apps/dashboard/src/pages/AccountPage.tsx` and `auth/SessionContext.tsx`.

Available now:

- user display name (nullable)
- user email
- email verified boolean
- tier
- sign out
- links to Analytics and Billing

Not currently implemented:

- profile editing
- email change
- password change from within the signed-in account page
- linked auth providers
- active sessions / sign out everywhere
- account deletion or a real danger zone

The domain model has no account-deletion lifecycle. A danger zone should not be visually invented before the product and API semantics exist.

### 1.4 Analytics data available today

Source files: `apps/dashboard/src/analytics/*` and `packages/api-client/src/usage.ts`.

Current metrics:

- total views, all time
- monthly views, current UTC calendar month
- per-widget views, including zero-view widgets
- events are RLS-scoped to widgets the signed-in user can access

Current data shape:

- `widgetId`
- `occurredAt` ISO timestamp
- `views` count

Useful implications:

- Raw events already carry enough timestamps to bucket simple daily/weekly bar visualizations client-side at MVP volume.
- `listUsageViews` supports an optional `since` filter, but the current hook does not expose range selection.
- There is no server-side aggregation endpoint. Fetching all events will not scale indefinitely.
- There is no charting library in the repo.
- Analytics are informational only and are not the billing source of truth.
- Account analytics aggregate widgets the user can access, which may include shared widgets; billing usage is owner-scoped. The page must not imply the two ledgers reconcile exactly.

### 1.5 Shared visual and accessibility constraints

- Semantic tokens only: `surface`, `canvas`, `foreground`, `muted`, `primary`, `success`, `warning`, `danger`, `info`; no hard-coded palette utilities.
- Dark mode must be token-driven and must not require separate wireframes.
- Mobile-first layout; desktop enhancement only where the additional width is useful.
- Touch targets at least 44px high.
- Never communicate severity by color alone: icon/text label + tone + explicit title.
- Meters and charts require text equivalents. Visual bars are supplementary, never the only accessible representation.
- Existing `ConfirmDialog` should replace native `window.confirm` for billing mutations.
- Content measure should follow the shell baseline: generally max about 1080px; billing may use the full container but should not endlessly stretch at 1920px.

---

## 2. Cross-cutting spending/payment alert language

Budget warnings appear in Billing, Overview, widget detail, and potentially the widgets/content lists. They need one copy system, not four local inventions. This section is the proposed canonical treatment and should backfill the earlier exploration documents.

### 2.1 Terminology

| Term | Use | Do not use |
| --- | --- | --- |
| **spending cap** | The user-configured monthly money cap covering subscription + PAYG. | “hard cap”, “guaranteed cap”, “budget limit” |
| **restricted** | The widget/runtime state after billable usage is blocked at the cap. | a lifecycle status, “disabled widget”, “deleted”, “suspended account” |
| **billable usage paused** | What happens at the cap. | “your account is shut off”, “widgets are disabled” |
| **restricted state** | What visitors may see; blank by default or owner-configured `restrictedMessage`. | “billing error message” |
| **estimated/projected** | Informational dashboard amounts. | “bill”, “final charge”, “amount due” unless Stripe says so |

### 2.2 Severity and component mapping

| State | Severity | Badge | Banner title | Primary action | Secondary action |
| --- | --- | --- | --- | --- | --- |
| `ok` | none | none | none | — | — |
| `warn_80` | warning | `80% of cap` | `Approaching your monthly spending cap` | `Review spending` or `Adjust cap` depending surface | `View billing` |
| `warn_90` | warning | `90% of cap` | same as 80%; percentage/body disambiguates | `Adjust cap` | `View billing` |
| `capped` | danger | `Restricted` | `Monthly spending cap reached` | `Raise spending cap` | `Review usage` |
| `past_due` | danger | `Payment failed` | `Payment failed` | `Update payment method` | `View invoices` |
| `incomplete` | warning | `Payment setup incomplete` | `Finish setting up payment` | `Finish payment setup` | — |
| `canceled` | info/neutral | `Canceled` | `Subscription canceled` | `Choose a plan` | — |

Tone mapping should use semantic tokens: warning banner/badge for 80/90; danger banner for cap/payment failure. If a saturated danger badge feels too loud in dense widget tables, the badge may use warning tone, but the copy (`Restricted`) and icon must remain identical everywhere. The banner tone is the severity source of truth.

### 2.3 Canonical copy templates

**80%/90% warning, account-level**

> **Approaching your monthly spending cap**  
> You have used `$X` of your `$Y` cap (`Z%`). Widgets continue serving unless the cap is reached.

Actions: `Adjust cap` primary; `Review usage` secondary.

**Cap reached, account-level**

> **Monthly spending cap reached**  
> Additional billable widget usage is paused. Visitors see each widget’s restricted state (blank by default) until the next billing period or until the cap is increased. Enforcement is best-effort.

Actions: `Raise spending cap` primary; `Review usage` secondary.

**Cap reached, widget-level**

> **This widget is restricted**  
> The monthly spending cap was reached, so additional billable views are paused. The widget will serve again when the cap resets or is increased.

Action: `Review billing`.

Notes:

- “Blank by default” is important because the owner can configure a public restricted message.
- “Best-effort” belongs in billing/help copy, not necessarily in the compact widget banner where space is scarce.
- Do not say “hidden from visitors” as universal truth; a custom restricted message may render instead.
- Do not say the cap is guaranteed. Architecture intentionally fails open.
- Payment failure copy must not promise a grace period unless Stripe/product rules define one.

### 2.4 Placement rules

1. Billing page: one account-level banner directly under the page heading, above all billing content.
2. Overview: the same state becomes an attention item with the same title, compressed body, and one action.
3. Widget detail: a persistent banner between widget header and tabs when that widget is restricted; badge in the header.
4. Widget/content lists: compact row marker only (`⚠ Restricted`) linking or routing to the relevant detail/billing surface; do not render full banners per row.
5. Never stack both 80% and 90% messages. Render only the highest current state.
6. Fail open visually as well as operationally: if billing data cannot load, do not fabricate a restricted warning.

---

# PART I — BILLING

## 3. Billing design questions answered

### 3.1 Information hierarchy

The billing page is not a pricing page. Once signed in, its dominant jobs are:

1. **Is anything wrong or about to go wrong?** cap warnings, payment failure, incomplete setup.
2. **What am I accruing this period?** accrued cost, base cost, PAYG estimate, period end.
3. **How close am I to my cap?** money meter with explicit remaining amount.
4. **How much usage drove that?** included views consumed and overage views.
5. **Can I control it?** adjust cap, toggle PAYG, change plan.
6. **What has Stripe actually collected?** payment method and invoice history.

Therefore cost/cap health should outrank plan comparison. Plan selection is important but is a lower-frequency decision.

### 3.2 Projected cost treatment

Projection is useful but dangerous if client-derived or overconfident.

- Never compute it in the dashboard.
- If added, it must come from `/billing/status` or another API field with a defined algorithm.
- Present it as a secondary line under accrued cost: `Projected $13.90 if recent usage continues`.
- Do not make it larger than the accrued amount visually.
- When a cap exists, clarify the interaction: `Projection is informational; reaching the cap pauses additional billable usage.`

For v1 without an API projection field, omit the row rather than fake it.

### 3.3 Spending-cap presentation and adjustment

The cap should be visible wherever accrued cost appears, not buried inside a PAYG form.

Recommended anatomy:

```text
$9.60 accrued this period
████████░░ 80% of $12.00 cap · $2.40 remaining
Base $9.00 + est. PAYG $0.60 · resets Dec 31
[Adjust spending cap]
```

Adjustment flow:

1. User selects `Adjust spending cap`.
2. Dialog explains what the cap covers: subscription + PAYG.
3. Input uses dollars, while the API continues to receive integer cents.
4. Inline validation: positive amount required when PAYG is enabled.
5. If the new cap is below current accrued spend, show a blocking-warning confirmation: `This cap is already exceeded. Saving it may restrict widgets immediately.`
6. If PAYG is disabled, a cap can still exist conceptually, but the copy must not imply it is a hard guarantee.
7. Save through `POST /billing/payg`; show returned status immediately.

The API currently permits any positive cap, including one below the base subscription. UX should warn about that state even if the backend does not add a minimum.

### 3.4 Warning-state surfacing

Warnings must be state-driven, not derived from the meter width in the browser. Use `spending.state` from the API. The meter is explanatory; the banner is authoritative.

### 3.5 Upgrade/downgrade flow

Plan cards should be compact decision rows or cards, not a marketing grid dominating the page.

Flow:

1. User selects a non-current plan.
2. `ConfirmDialog` summarizes:
   - current plan -> target plan
   - monthly price difference
   - included views and widget/collaborator limits
   - whether the change is an upgrade or downgrade
   - downgrade consequences: PAYG disabled on Free; widget/collaborator caps may be exceeded
   - Stripe proration/cancellation behavior in plain language
3. Confirm once. No native `window.confirm`.
4. Pending/incomplete payment states route the user toward payment setup rather than silently appearing successful.
5. On success, use the returned `/billing/status` payload rather than local optimistic tier mutation.

---

## 4. Billing Approach A — Cost-control console

### Concept

A billing-health dashboard. The first screen answers “am I safe, what have I accrued, and when does it reset?” Plan management, payment, and invoices remain available but secondary.

**Strengths:** best state hierarchy; excellent mobile fit; minimal visual noise; uses existing data honestly.  
**Weaknesses:** upgrade comparison is less prominent; payment/invoices may feel tucked away for finance-minded users.

### Responsive behavior

| Viewport | Layout |
| --- | --- |
| 360px | Single column. Alert, cap/cost hero, usage, controls, plan, payment/invoices. |
| 768px | Hero internally becomes two-column; main sections still mostly stack. |
| 1280px | Hero full width; below it a 2fr/1fr grid: usage + invoices left, plan + payment right. |
| 1920px | Same 1080px-ish measure centered; no additional density just because width exists. |

### A @ 360px — warning state (80%)

```text
┌──────────────────────────────┐
│ Billing                      │
│ Plan, usage, and spending.   │
│                              │
│ ┌──────────────────────────┐ │
│ │ ⚠ Approaching your       │ │
│ │ monthly spending cap     │ │
│ │ $9.60 of $12.00 used     │ │
│ │ (80%). Widgets continue  │ │
│ │ serving unless the cap   │ │
│ │ is reached.              │ │
│ │ [Adjust cap]             │ │
│ └──────────────────────────┘ │
│                              │
│ Current period               │
│ ┌──────────────────────────┐ │
│ │ Standard · Active        │ │
│ │                          │ │
│ │ $9.60 accrued            │ │
│ │ ████████░░ 80% of cap    │ │
│ │ $2.40 remaining          │ │
│ │                          │ │
│ │ Base subscription $9.00  │ │
│ │ Est. PAYG         $0.60  │ │
│ │ Projected*        $13.90 │ │
│ │ Resets Dec 31            │ │
│ │                          │ │
│ │ [Adjust spending cap]    │ │
│ └──────────────────────────┘ │
│ *informational estimate      │
│                              │
│ Usage this period            │
│ ┌──────────────────────────┐ │
│ │ 101,200 views            │ │
│ │ ██████████ 100% included │ │
│ │ 1,200 overage views      │ │
│ │ 100,000 included monthly │ │
│ │ [View analytics]         │ │
│ └──────────────────────────┘ │
│                              │
│ Overage controls             │
│ ┌──────────────────────────┐ │
│ │ Pay as you go      [on]  │ │
│ │ Overage rate $0.0005/view│ │
│ │ Spending cap      $12.00 │ │
│ │ [Edit controls]          │ │
│ └──────────────────────────┘ │
│                              │
│ Plan                         │
│ ┌──────────────────────────┐ │
│ │ Standard          $9/mo  │ │
│ │ 100k views · 5 widgets   │ │
│ │ [Current plan]           │ │
│ │ ──────────────────────── │ │
│ │ Premium           $29/mo │ │
│ │ 1m views · 10 widgets    │ │
│ │ [Upgrade]                │ │
│ │ ──────────────────────── │ │
│ │ Free                 $0  │ │
│ │ 10k views · 2 widgets    │ │
│ │ [Downgrade]              │ │
│ └──────────────────────────┘ │
│                              │
│ Payment & invoices           │
│ ┌──────────────────────────┐ │
│ │ Visa •••• 4242   [Manage]│ │
│ │ Dec 1   $9.00    Paid    │ │
│ │ Nov 1  $10.15    Paid    │ │
│ │ [View all invoices]      │ │
│ └──────────────────────────┘ │
│ Stripe is the source of      │
│ truth for final charges.     │
└──────────────────────────────┘
```

Payment and invoice rows are target slots only; they require API support. The projected row is also conditional on an API addition.

### A @ 768px — warning state (80%)

```text
┌────────────────────────────────────────────────────────────────────┐
│ Billing                                                            │
│ Plan, usage, and spending.                                         │
│                                                                    │
│ ┌────────────────────────────────────────────────────────────────┐ │
│ │ ⚠ Approaching your monthly spending cap                        │ │
│ │   $9.60 of $12.00 used (80%). Widgets continue serving unless  │ │
│ │   the cap is reached.                    [Adjust cap]          │ │
│ └────────────────────────────────────────────────────────────────┘ │
│                                                                    │
│ ┌────────────────────────────────────────────────────────────────┐ │
│ │ Current period                                                 │ │
│ │ ┌─────────────────────────────┐ ┌────────────────────────────┐ │ │
│ │ │ Standard · Active           │ │ Accrued                    │ │ │
│ │ │ Resets Dec 31               │ │ $9.60                      │ │ │
│ │ │ Base $9.00 + PAYG $0.60     │ │ ████████░░ 80% of $12 cap  │ │ │
│ │ │ Projected* $13.90           │ │ $2.40 remaining            │ │ │
│ │ └─────────────────────────────┘ └────────────────────────────┘ │ │
│ │                                             [Adjust cap]       │ │
│ └────────────────────────────────────────────────────────────────┘ │
│                                                                    │
│ ┌────────────────────────────────┐ ┌─────────────────────────────┐ │
│ │ Usage this period              │ │ Overage controls            │ │
│ │ 101,200 views                  │ │ PAYG                  [on]  │ │
│ │ ██████████ 100% included       │ │ Rate       $0.0005/view     │ │
│ │ 1,200 overage views            │ │ Cap                 $12.00  │ │
│ │ [View analytics]               │ │ [Edit controls]             │ │
│ └────────────────────────────────┘ └─────────────────────────────┘ │
│                                                                    │
│ Plan                                                               │
│ ┌────────────────────┐ ┌────────────────────┐ ┌──────────────────┐ │
│ │ Free          $0   │ │ Standard      $9   │ │ Premium      $29 │ │
│ │ 10k views          │ │ 100k views         │ │ 1m views         │ │
│ │ 2 widgets          │ │ 5 widgets          │ │ 10 widgets       │ │
│ │ [Downgrade]        │ │ [Current plan]     │ │ [Upgrade]        │ │
│ └────────────────────┘ └────────────────────┘ └──────────────────┘ │
│                                                                    │
│ Payment & invoices                                                 │
│ ┌────────────────────────────────────────────────────────────────┐ │
│ │ Visa •••• 4242  exp 08/28                         [Manage]     │ │
│ │ Dec 1   Subscription + usage   $9.00   Paid       [Receipt]    │ │
│ │ Nov 1   Subscription + usage  $10.15   Paid       [Receipt]    │ │
│ └────────────────────────────────────────────────────────────────┘ │
└────────────────────────────────────────────────────────────────────┘
```

At 768px the three plan cards are intentionally compact. If the shell leaves too little width for three comfortable columns, they may horizontally scroll as fixed-width cards rather than compressing below readable width.

### A @ 1280px — warning state (80%)

```text
┌──────────────────────────────────────────────────────────────────────────────────────────────┐
│ Billing                                                                                      │
│ Plan, usage, and spending.                                                                   │
│                                                                                              │
│ ┌──────────────────────────────────────────────────────────────────────────────────────────┐ │
│ │ ⚠ Approaching your monthly spending cap                                                  │ │
│ │   You have used $9.60 of your $12.00 cap (80%). Widgets continue serving unless the cap  │ │
│ │   is reached.                                                     [Adjust cap]           │ │
│ └──────────────────────────────────────────────────────────────────────────────────────────┘ │
│                                                                                              │
│ ┌──────────────────────────────────────────────────────────────────────────────────────────┐ │
│ │ Current period · Dec 1-31                                                                │ │
│ │ ┌────────────────────┐ ┌──────────────────────────┐ ┌──────────────────────────────────┐ │ │
│ │ │ Accrued            │ │ Spending cap             │ │ Plan                             │ │ │
│ │ │ $9.60              │ │ ████████░░ 80%           │ │ Standard · Active                │ │ │
│ │ │ base $9 + PAYG $.60│ │ $9.60 of $12.00          │ │ $9.00/mo · renews Dec 31         │ │ │
│ │ │ projected* $13.90  │ │ $2.40 remaining          │ │ [Adjust spending cap]            │ │ │
│ │ └────────────────────┘ └──────────────────────────┘ └──────────────────────────────────┘ │ │
│ └──────────────────────────────────────────────────────────────────────────────────────────┘ │
│                                                                                              │
│ ┌───────────────────────────────────────────────────────────────┐ ┌────────────────────────┐ │
│ │ Usage this period                                             │ │ Plan                   │ │
│ │ 101,200 views                     ██████████ 100% included    │ │ ┌────────────────────┐ │ │
│ │ 100,000 included · 1,200 overage                              │ │ │ Standard     $9/mo │ │ │
│ │ Est. PAYG $0.60 at $0.0005/view                               │ │ │ 100k · 5 widgets   │ │ │
│ │ [View analytics]                                              │ │ │ Current plan       │ │ │
│ │                                                               │ │ └────────────────────┘ │ │
│ │ Usage notes                                                   │ │ ┌────────────────────┐ │ │
│ │ • Included allowance resets Dec 31                            │ │ │ Premium     $29/mo │ │ │
│ │ • Analytics are informational, not the billing ledger         │ │ │ 1m · 10 widgets    │ │ │
│ │                                                               │ │ │ [Upgrade]          │ │ │
│ ├───────────────────────────────────────────────────────────────┤ │ └────────────────────┘ │ │
│ │ Invoices                                                      │ │ ┌────────────────────┐ │ │
│ │ Date      Description              Amount   Status   Receipt  │ │ │ Free           $0  │ │ │
│ │ Dec 1     Subscription + usage     $9.00    Paid     [View]   │ │ │ 10k · 2 widgets    │ │ │
│ │ Nov 1     Subscription + usage    $10.15    Paid     [View]   │ │ │ [Downgrade]        │ │ │
│ │ Nov 3     Threshold usage invoice  $5.00    Paid     [View]   │ │ └────────────────────┘ │ │
│ └───────────────────────────────────────────────────────────────┘ ├────────────────────────┤ │
│                                                                   │ Payment method         │ │
│ ┌───────────────────────────────────────────────────────────────┐ │ Visa •••• 4242         │ │
│ │ Overage controls                                              │ │ exp 08/2028            │ │
│ │ Pay as you go                                         [on]    │ │ [Manage payment]       │ │
│ │ Overage rate                             $0.0005 per view     │ │                        │ │
│ │ Monthly spending cap                                 $12.00   │ │ Stripe note            │ │
│ │ [Edit controls]                                               │ │ Final charges are      │ │
│ └───────────────────────────────────────────────────────────────┘ │ determined by Stripe.  │ │
│                                                                   └────────────────────────┘ │
└──────────────────────────────────────────────────────────────────────────────────────────────┘
```

### A @ 1920px — warning state (80%)

```text
░░░░░░░░░░░░░░░░░░░░┌────────────────────────────────────────────────────────────────────┐░░░░░░░░░░░░░░░░░░░░
░ shell / gutter ░░░│ Billing                                                            │░░░ flexible gutter ░
░░░░░░░░░░░░░░░░░░░░│ Plan, usage, and spending.                                         │░░░░░░░░░░░░░░░░░░░░
                    │                                                                    │
                    │ ┌────────────────────────────────────────────────────────────────┐ │
                    │ │ ⚠ Approaching your monthly spending cap     [Adjust cap]       │ │
                    │ │   $9.60 of $12.00 used (80%). Widgets keep serving unless      │ │
                    │ │   the cap is reached.                                          │ │
                    │ └────────────────────────────────────────────────────────────────┘ │
                    │                                                                    │
                    │ ┌────────────────────────────────────────────────────────────────┐ │
                    │ │ Accrued $9.60   │ Cap ████████░░ 80%   │ Standard · Active     │ │
                    │ │ projected* $13.90│ $2.40 remaining      │ renews Dec 31         │ │
                    │ └────────────────────────────────────────────────────────────────┘ │
                    │                                                                    │
                    │ ┌──────────────────────────────────────┐ ┌───────────────────────┐ │
                    │ │ Usage / invoices / controls          │ │ Plan / payment        │ │
                    │ │ (same 2fr column as 1280)            │ │ (same 1fr rail)       │ │
                    │ └──────────────────────────────────────┘ └───────────────────────┘ │
                    └────────────────────────────────────────────────────────────────────┘
```

At 1920px the page must not become a four-column finance cockpit. Billing is low-frequency; extra width should improve readability, not increase cognitive load.

### A — restricted/over-cap state @ 360px

```text
┌──────────────────────────────┐
│ Billing                      │
│                              │
│ ┌──────────────────────────┐ │
│ │ ! Monthly spending cap   │ │
│ │   reached                │ │
│ │ Additional billable      │ │
│ │ widget usage is paused.  │ │
│ │ Visitors see each        │ │
│ │ widget's restricted      │ │
│ │ state until reset or a   │ │
│ │ higher cap.              │ │
│ │ [Raise spending cap]     │ │
│ │ [Review usage]           │ │
│ └──────────────────────────┘ │
│                              │
│ ┌──────────────────────────┐ │
│ │ $9.60 accrued            │ │
│ │ ██████████ 100% of cap   │ │
│ │ Cap $9.60 · $0 remaining │ │
│ │ Standard · Active        │ │
│ │ Resets Dec 31            │ │
│ │                          │ │
│ │ ! Cap reached. Saving a  │ │
│ │   higher cap restores    │ │
│ │   billable serving.      │ │
│ │ [Raise spending cap]     │ │
│ └──────────────────────────┘ │
│                              │
│ ┌──────────────────────────┐ │
│ │ Usage this period        │ │
│ │ 101,200 views            │ │
│ │ 1,200 overage views      │ │
│ │ Usage after restriction  │ │
│ │ is not billable.         │ │
│ └──────────────────────────┘ │
└──────────────────────────────┘
```

`!` represents a danger-tone icon/indicator, distinct from the warning triangle. In implementation this should be an accessible icon plus visible text, not color alone.

### A — restricted/over-cap state @ 1280px

```text
┌──────────────────────────────────────────────────────────────────────────────────────────────┐
│ Billing                                                                                      │
│ ┌──────────────────────────────────────────────────────────────────────────────────────────┐ │
│ │ ! Monthly spending cap reached                                        [Raise cap]        │ │
│ │   Additional billable widget usage is paused. Visitors see each widget's restricted      │ │
│ │   state until the next billing period or until the cap is increased. [Review usage]      │ │
│ └──────────────────────────────────────────────────────────────────────────────────────────┘ │
│ ┌──────────────────────────────────────────────────────────────────────────────────────────┐ │
│ │ Accrued $9.60        │ Cap ██████████ 100%        │ Standard · Active                    │ │
│ │ base $9 + PAYG $.60  │ $0 remaining               │ resets Dec 31                        │ │
│ │                      │                            │ [Raise spending cap]                 │ │
│ └──────────────────────────────────────────────────────────────────────────────────────────┘ │
│ (remaining sections unchanged; usage/payment/plan management stay available)                 │
└──────────────────────────────────────────────────────────────────────────────────────────────┘
```

The user must still be able to inspect invoices, change plans, and manage settings while capped. Restriction affects public billable serving, not dashboard access.

### A — cap adjustment dialog

```text
┌──────────────────────────────────────────────┐
│ Adjust spending cap                        × │
├──────────────────────────────────────────────┤
│ Your cap includes the monthly subscription   │
│ and estimated pay-as-you-go charges. It is   │
│ best-effort protection, not a guarantee.     │
│                                              │
│ Current accrued this period        $9.60     │
│ Current cap                       $12.00     │
│                                              │
│ Monthly spending cap                         │
│ [$ 15.00___________________________]         │
│                                              │
│ Suggested: [$12] [$15] [$25] [Custom]        │
│                                              │
│ Pay as you go                      [on]      │
│ Required for usage beyond 100,000 included   │
│ monthly views.                               │
│                                              │
│              [Cancel] [Save cap]             │
└──────────────────────────────────────────────┘
```

If input is `$9.00` while accrued is `$9.60`:

```text
│ ! This cap is already exceeded. Saving it    │
│   may restrict widgets immediately.          │
│              [Cancel] [Save anyway]          │
```

`Save anyway` is danger-emphasized but not destructive red unless the tone system supports a warning/danger button distinction. At minimum the copy is explicit.

### A — plan-change confirmation dialog

Upgrade example:

```text
┌──────────────────────────────────────────────┐
│ Upgrade to Premium?                        × │
├──────────────────────────────────────────────┤
│ Standard $9/mo  →  Premium $29/mo            │
│                                              │
│ You get:                                     │
│ • 1,000,000 included monthly views           │
│   (currently 100,000)                        │
│ • 10 widgets (currently 5)                   │
│ • unlimited collaborators (currently 5)      │
│                                              │
│ Stripe calculates any proration for this     │
│ billing period. Your displayed usage and cap │
│ are informational until Stripe confirms the  │
│ change.                                      │
│                                              │
│              [Cancel] [Confirm upgrade]      │
└──────────────────────────────────────────────┘
```

Downgrade example:

```text
┌──────────────────────────────────────────────┐
│ Downgrade to Free?                         × │
├──────────────────────────────────────────────┤
│ Standard $9/mo  →  Free $0                   │
│                                              │
│ Important:                                   │
│ • PAYG turns off.                            │
│ • Included views drop from 100,000 to        │
│   10,000 per month.                          │
│ • Free includes 2 widgets and 1 collaborator │
│   per widget. Existing over-limit resources  │
│   are not deleted by this dialog.            │
│                                              │
│ Stripe handles cancellation/proration.       │
│                                              │
│              [Cancel] [Confirm downgrade]    │
└──────────────────────────────────────────────┘
```

The downgrade copy needs product/API confirmation about what happens to over-limit widgets and collaborators. Do not claim automatic deletion or archival unless the backend actually implements it.

---

## 5. Billing Approach B — Plan-and-ledger business center

### Concept

A more conventional SaaS billing page: current plan and plan comparison are the hero; money/usage appears as a finance ledger beneath. Payment methods and invoices are more prominent than in Approach A.

The frames below intentionally use the **restricted/over-cap** fixture so every viewport shows that state. In a healthy state, the danger banner disappears and the same layout remains.

**Strengths:** excellent for upgrade evaluation and finance/invoice retrieval; familiar SaaS pattern.  
**Weaknesses:** plan cards dominate even when the urgent task is raising a cap; more visually noisy; can feel like sales UI inside a customer account.

### B @ 360px — restricted state

```text
┌──────────────────────────────┐
│ Billing                      │
│                              │
│ ┌──────────────────────────┐ │
│ │ ! Monthly spending cap   │ │
│ │   reached                │ │
│ │ Billable usage is paused │ │
│ │ until reset or a higher  │ │
│ │ cap.                     │ │
│ │ [Raise spending cap]     │ │
│ └──────────────────────────┘ │
│                              │
│ Your plan                    │
│ ┌──────────────────────────┐ │
│ │ Standard · Active        │ │
│ │ $9.00/mo                 │ │
│ │ Renews Dec 31            │ │
│ │ Visa •••• 4242           │ │
│ └──────────────────────────┘ │
│                              │
│ ┌──────────────────────────┐ │
│ │ Free                 $0  │ │
│ │ 10k views · 2 widgets    │ │
│ │ [Downgrade]              │ │
│ └──────────────────────────┘ │
│ ┌──────────────────────────┐ │
│ │ Standard            $9   │ │
│ │ 100k views · 5 widgets   │ │
│ │ [Current plan]           │ │
│ └──────────────────────────┘ │
│ ┌──────────────────────────┐ │
│ │ Premium             $29  │ │
│ │ 1m views · 10 widgets    │ │
│ │ [Upgrade]                │ │
│ └──────────────────────────┘ │
│                              │
│ This period                  │
│ ┌────────────┐ ┌───────────┐ │
│ │ Accrued    │ │ Cap used  │ │
│ │ $9.60      │ │ 100%      │ │
│ └────────────┘ └───────────┘ │
│ ┌────────────┐ ┌───────────┐ │
│ │ Views      │ │ Reset     │ │
│ │ 101,200    │ │ Dec 31    │ │
│ └────────────┘ └───────────┘ │
│                              │
│ Spending controls            │
│ ┌──────────────────────────┐ │
│ │ Cap               $9.60  │ │
│ │ PAYG                 on  │ │
│ │ [Raise spending cap]     │ │
│ └──────────────────────────┘ │
│                              │
│ Invoices                     │
│ ┌──────────────────────────┐ │
│ │ Dec 1  $9.00   Paid      │ │
│ │ Nov 1 $10.15   Paid      │ │
│ │ [View all]               │ │
│ └──────────────────────────┘ │
└──────────────────────────────┘
```

### B @ 768px — restricted state

```text
┌────────────────────────────────────────────────────────────────────┐
│ Billing                                                            │
│ ┌────────────────────────────────────────────────────────────────┐ │
│ │ ! Monthly spending cap reached                                 │ │
│ │   Additional billable usage is paused until reset or a higher  │ │
│ │   cap.                              [Raise spending cap]       │ │
│ └────────────────────────────────────────────────────────────────┘ │
│                                                                    │
│ ┌────────────────────────────────────────────────────────────────┐ │
│ │ Your plan: Standard · Active       $9.00/mo · renews Dec 31    │ │
│ │ Payment: Visa •••• 4242                              [Manage]  │ │
│ └────────────────────────────────────────────────────────────────┘ │
│                                                                    │
│ Choose a plan                                                      │
│ ┌───────────────────┐ ┌───────────────────┐ ┌───────────────────┐  │
│ │ Free          $0  │ │ Standard      $9  │ │ Premium      $29  │  │
│ │ 10k views         │ │ 100k views        │ │ 1m views          │  │
│ │ 2 widgets         │ │ 5 widgets         │ │ 10 widgets        │  │
│ │ [Downgrade]       │ │ [Current plan]    │ │ [Upgrade]         │  │
│ └───────────────────┘ └───────────────────┘ └───────────────────┘  │
│                                                                    │
│ ┌───────────────┐ ┌───────────────┐ ┌───────────────┐ ┌─────────┐  │
│ │ Accrued       │ │ Cap used      │ │ Views         │ │ Reset   │  │
│ │ $9.60         │ │ 100%          │ │ 101,200       │ │ Dec 31  │  │
│ └───────────────┘ └───────────────┘ └───────────────┘ └─────────┘  │
│                                                                    │
│ ┌────────────────────────────────┐ ┌─────────────────────────────┐ │
│ │ Spending controls              │ │ Invoices                    │ │
│ │ ██████████ 100% of $9.60 cap   │ │ Dec 1  $9.00   Paid [View]  │ │
│ │ PAYG                     [on]  │ │ Nov 1 $10.15   Paid [View]  │ │
│ │ [Raise spending cap]           │ │ [View all invoices]         │ │
│ └────────────────────────────────┘ └─────────────────────────────┘ │
└────────────────────────────────────────────────────────────────────┘
```

### B @ 1280px — restricted state

```text
┌──────────────────────────────────────────────────────────────────────────────────────────────┐
│ Billing                                                                                      │
│ ┌──────────────────────────────────────────────────────────────────────────────────────────┐ │
│ │ ! Monthly spending cap reached                                      [Raise spending cap] │ │
│ │   Additional billable widget usage is paused. Visitors see each widget's restricted      │ │
│ │   state until the next billing period or until the cap is increased.                     │ │
│ └──────────────────────────────────────────────────────────────────────────────────────────┘ │
│                                                                                              │
│ ┌──────────────────────────────────────────────────────────────────────────────────────────┐ │
│ │ Current plan                                                                             │ │
│ │ Standard · Active             $9.00/mo             Renews Dec 31       Visa •••• 4242    │ │
│ │ 100,000 included views        5 widgets            5 collaborators     [Manage payment]  │ │
│ └──────────────────────────────────────────────────────────────────────────────────────────┘ │
│                                                                                              │
│ Compare plans                                                                                │
│ ┌──────────────────────────┐ ┌──────────────────────────┐ ┌──────────────────────────┐       │
│ │ Free                     │ │ Standard                 │ │ Premium                  │       │
│ │ $0/mo                    │ │ $9/mo                    │ │ $29/mo                   │       │
│ │ 10k included views       │ │ 100k included views      │ │ 1m included views        │       │
│ │ 2 widgets · 1 collab     │ │ 5 widgets · 5 collabs    │ │ 10 widgets · unlimited   │       │
│ │ No PAYG                  │ │ PAYG available           │ │ PAYG available           │       │
│ │ [Downgrade]              │ │ [Current plan]           │ │ [Upgrade]                │       │
│ └──────────────────────────┘ └──────────────────────────┘ └──────────────────────────┘       │
│                                                                                              │
│ ┌────────────────┐ ┌────────────────┐ ┌────────────────┐ ┌────────────────┐ ┌─────────────┐  │
│ │ Accrued        │ │ Cap used       │ │ Projected*     │ │ Views          │ │ Reset       │  │
│ │ $9.60          │ │ 100%           │ │ $13.90         │ │ 101,200        │ │ Dec 31      │  │
│ └────────────────┘ └────────────────┘ └────────────────┘ └────────────────┘ └─────────────┘  │
│                                                                                              │
│ ┌───────────────────────────────────────────────────────────┐ ┌────────────────────────────┐ │
│ │ Usage & spending controls                                 │ │ Invoices                   │ │
│ │ Included use  ██████████ 100%                             │ │ Date   Amount Status       │ │
│ │ 101,200 views · 1,200 overage                             │ │ Dec 1  $9.00  Paid [View]  │ │
│ │ Cap           ██████████ 100% of $9.60                    │ │ Nov 1 $10.15  Paid [View]  │ │
│ │ PAYG                                           [on]       │ │ Nov 3  $5.00  Paid [View]  │ │
│ │ Overage rate                      $0.0005/view            │ │                            │ │
│ │ [Raise spending cap]  [Edit PAYG controls]                │ │ [Open invoice history]     │ │
│ └───────────────────────────────────────────────────────────┘ └────────────────────────────┘ │
└──────────────────────────────────────────────────────────────────────────────────────────────┘
```

### B @ 1920px — restricted state

```text
░░░░░░░░░░░░░░░░░┌──────────────────────────────────────────────────────────────────────────┐░░░░░░░░░░░░░░░░░
░ shell/gutter ░░│ Billing                                                                  │░░ wide gutter ░░
░░░░░░░░░░░░░░░░░│ ┌──────────────────────────────────────────────────────────────────────┐ │░░░░░░░░░░░░░░░░░
                 │ │ ! Monthly spending cap reached                [Raise spending cap]   │ │
                 │ └──────────────────────────────────────────────────────────────────────┘ │
                 │ │ Current plan summary                                                   │ │
                 │ └──────────────────────────────────────────────────────────────────────┘ │
                 │ ┌───────────────┐ ┌───────────────┐ ┌───────────────┐                    │
                 │ │ Free          │ │ Standard      │ │ Premium       │                    │
                 │ │ (cards remain │ │ (max-width    │ │ (unchanged)   │                    │
                 │ │  unchanged)   │ │  centered)    │ │               │                    │
                 │ └───────────────┘ └───────────────┘ └───────────────┘                    │
                 │ ┌────────────────────────────────────┐ ┌───────────────────────────────┐ │
                 │ │ Usage & spending controls          │ │ Invoices                      │ │
                 │ └────────────────────────────────────┘ └───────────────────────────────┘ │
                 └──────────────────────────────────────────────────────────────────────────┘
```

### B critique

Approach B makes plan comparison and invoices easy to find, but the plan cards occupy the most emotionally valuable space even when the account is restricted. During a service-affecting billing event, the primary task is restoring service or controlling spend, not evaluating Premium. It is useful as a comparison point because it represents the conventional pattern; it is not the best product fit.

---

## 6. Billing supporting states and flows

### 6.1 Ninety-percent warning

The 90% state uses the same title and layout as the 80% warning; only the amounts, percentage, and urgency change. Do not introduce a second visual language.

```text
┌──────────────────────────────────────────────────────────────┐
│ ⚠ Approaching your monthly spending cap      [Adjust cap]    │
│   You have used $10.80 of your $12.00 cap (90%). Widgets     │
│   continue serving unless the cap is reached.                │
└──────────────────────────────────────────────────────────────┘
```

At 90%, the cap meter should already look urgent through warning tokens, but the text remains the accessible source of truth.

### 6.2 Payment failure (`past_due`)

```text
┌──────────────────────────────────────────────────────────────┐
│ ! Payment failed                              [Update card]  │
│   Stripe could not collect the latest payment. Update your   │
│   payment method to keep the paid plan active.               │
└──────────────────────────────────────────────────────────────┘
```

- This is separate from the spending cap and can coexist with it. If both are present, payment failure is more fundamental and should render first, followed by cap state only if it adds distinct information.
- `Update card` requires a Stripe portal/Checkout endpoint; do not show a dead button before that exists.
- Do not promise retry timing or grace periods until product rules define them.

### 6.3 Incomplete payment setup

```text
┌──────────────────────────────────────────────────────────────┐
│ ⚠ Finish setting up payment            [Finish setup]        │
│   Your plan change is not active yet because payment setup   │
│   is incomplete.                                             │
└──────────────────────────────────────────────────────────────┘
```

### 6.4 Free plan / PAYG unavailable

```text
┌──────────────────────────────┐
│ Overage controls             │
│ ┌──────────────────────────┐ │
│ │ Pay as you go is not     │ │
│ │ available on Free.       │ │
│ │ Upgrade to Standard to   │ │
│ │ continue serving beyond  │ │
│ │ included monthly views.  │ │
│ │ [Compare plans]          │ │
│ └──────────────────────────┘ │
└──────────────────────────────┘
```

For the launch model described in `billing-payg.md`, replace this with flat-cap copy rather than upselling PAYG.

### 6.5 Loading, error, and empty states

Loading should use fixed-geometry skeletons matching the final hierarchy: one alert-height placeholder only when a prior cached state indicates an alert; otherwise hero skeleton, two section skeletons, then rail skeletons. Do not flash a warning-shaped skeleton for normal users.

Error:

```text
┌──────────────────────────────────────────────────────────────┐
│ ! Billing information is unavailable          [Try again]    │
│   We could not load your subscription and usage status. No   │
│   billing changes were made.                                 │
└──────────────────────────────────────────────────────────────┘
```

A billing fetch error must never render a restricted warning. This mirrors the fail-open architecture.

---

## 7. Billing comparison and recommendation

| Criterion | A: Cost-control console | B: Plan-and-ledger center |
| --- | --- | --- |
| Answers “am I at risk?” immediately | Excellent | Good, but competes with plan cards |
| Cap adjustment discoverability | Excellent | Good |
| Upgrade/downgrade evaluation | Adequate | Excellent |
| Payment/invoice retrieval | Adequate | Excellent |
| Mobile clarity | Excellent | Busy; many stacked cards |
| Implementation complexity | Low-medium | Medium-high |
| Fit with thin current API | Strong | Requires more finance data to justify emphasis |
| Risk of feeling like in-app sales UI | Low | High |

**Recommendation: Approach A.** Billing is primarily a risk-and-control surface. Put cap/cost health first, keep plan selection compact, and let invoices/payment grow into the reserved slots when real API support exists. Borrow Approach B's readable invoice table and concise plan comparison rows, but not its plan-first hierarchy.

Implementation implications:

1. Build the page around the existing `/billing/status` payload.
2. Omit projected cost, payment method details, and invoice rows until real API fields/endpoints exist.
3. Replace `window.confirm` with `ConfirmDialog` before visual polish is considered complete.
4. Reserve visual slots rather than shipping dead `Manage`/`Receipt` buttons.
5. Resolve the PAYG launch-vs-1.1 spec discrepancy before final copy approval.

---

# PART II — ACCOUNT

## 8. Does Account deserve its own page?

**Position: yes, keep Account as a dedicated page.** Do not fold it into only a user-menu modal.

Rationale:

- Account/security settings are deep-linkable tasks, not transient commands.
- Mobile information architecture already uses Account as the low-frequency workspace destination.
- Email verification, password/authentication management, and future sessions need room for explanation and recovery states.
- A modal is poor for long forms, URL restoration, browser back behavior, and support links.
- The user menu should contain quick links and Sign out; it should not become the only home of account management.

However, the page should remain small and honest. Do not inflate it with placeholder cards, fake danger-zone actions, or navigation links that duplicate the shell.

## 9. Account Approach A — Dedicated settings page

### Concept

A narrow, single-column settings page with three real sections: Profile, Sign-in/security, and Workspace. Future sections can join without changing the route or mental model.

### A @ 360px

```text
┌──────────────────────────────┐
│ Account                      │
│ Profile and sign-in settings │
│                              │
│ Profile                      │
│ ┌──────────────────────────┐ │
│ │ [MC] Maya Chen           │ │
│ │ maya@shorelinebakery.com │ │
│ │ Standard plan            │ │
│ │                          │ │
│ │ Display name             │ │
│ │ [Maya Chen_____________] │ │
│ │ [Save profile]           │ │
│ └──────────────────────────┘ │
│                              │
│ ┌──────────────────────────┐ │
│ │ ✓ Email verified         │ │
│ │ maya@shorelinebakery.com │ │
│ │ [Change email]           │ │
│ └──────────────────────────┘ │
│                              │
│ Sign-in & security           │
│ ┌──────────────────────────┐ │
│ │ Password                 │ │
│ │ Last updated unknown     │ │
│ │ [Change password]        │ │
│ │ ──────────────────────── │ │
│ │ Current session          │ │
│ │ This browser             │ │
│ │ [Sign out]               │ │
│ └──────────────────────────┘ │
│                              │
│ Workspace                    │
│ ┌──────────────────────────┐ │
│ │ Plan            Standard │ │
│ │ [Open billing]           │ │
│ │ Account analytics        │ │
│ │ [Open analytics]         │ │
│ └──────────────────────────┘ │
└──────────────────────────────┘
```

Notes:

- `Change email` and `Change password` are target slots. If not implemented, do not render dead controls.
- Workspace links are most valuable on mobile if the shell keeps Analytics/Billing out of bottom navigation. On desktop they may be omitted or demoted depending on final shell IA.
- Sign out is normal emphasis, not danger.

Unverified email variant:

```text
┌──────────────────────────┐
│ ⚠ Email not verified     │
│ maya@shorelinebakery.com │
│ Verify your email to     │
│ secure account recovery. │
│ [Resend verification]    │
└──────────────────────────┘
```

### A @ 768px

```text
┌────────────────────────────────────────────────────────────────────┐
│ Account                                                            │
│ Profile and sign-in settings.                                      │
│                                                                    │
│ ┌────────────────────────────────────────────────────────────────┐ │
│ │ Profile                                                        │ │
│ │ ┌────────────────────────────────────────────────────────────┐ │ │
│ │ │ [MC] Maya Chen                                             │ │ │
│ │ │      maya@shorelinebakery.com · Standard plan              │ │ │
│ │ └────────────────────────────────────────────────────────────┘ │ │
│ │ Display name                                                   │ │
│ │ [Maya Chen_________________________________________________]   │ │
│ │ [Save profile]                                                 │ │
│ └────────────────────────────────────────────────────────────────┘ │
│                                                                    │
│ ┌───────────────────────────────────┐ ┌──────────────────────────┐ │
│ │ Email                             │ │ Sign-in & security       │ │
│ │ ✓ Verified                        │ │ Password                 │ │
│ │ maya@shorelinebakery.com          │ │ [Change password]        │ │
│ │ [Change email]                    │ │ ──────────────────────── │ │
│ │                                   │ │ Current session          │ │
│ │                                   │ │ [Sign out]               │ │
│ └───────────────────────────────────┘ └──────────────────────────┘ │
│                                                                    │
│ ┌────────────────────────────────────────────────────────────────┐ │
│ │ Workspace                                                      │ │
│ │ Plan: Standard        [Open billing]      [Open analytics]     │ │
│ └────────────────────────────────────────────────────────────────┘ │
└────────────────────────────────────────────────────────────────────┘
```

### A @ 1280px

```text
┌──────────────────────────────────────────────────────────────────────────────────────────────┐
│ Account                                                                                      │
│ Profile and sign-in settings.                                                                │
│                                                                                              │
│        ┌──────────────────────────────────────────────────────────────────────────┐          │
│        │ Profile                                                                  │          │
│        │ [MC] Maya Chen                                                           │          │
│        │      maya@shorelinebakery.com · Standard plan                            │          │
│        │                                                                          │          │
│        │ Display name                                                             │          │
│        │ [Maya Chen__________________________________________________________]    │          │
│        │ [Save profile]                                                           │          │
│        └──────────────────────────────────────────────────────────────────────────┘          │
│                                                                                              │
│        ┌───────────────────────────────────────┐ ┌────────────────────────────────────┐      │
│        │ Email                                 │ │ Sign-in & security                 │      │
│        │ ✓ Verified                            │ │ Password                           │      │
│        │ maya@shorelinebakery.com              │ │ [Change password]                  │      │
│        │ [Change email]                        │ │ ────────────────────────────────── │      │
│        │                                       │ │ Current session                    │      │
│        │                                       │ │ This browser                       │      │
│        │                                       │ │ [Sign out]                         │      │
│        └───────────────────────────────────────┘ └────────────────────────────────────┘      │
│                                                                                              │
│        ┌──────────────────────────────────────────────────────────────────────────┐          │
│        │ Workspace                                                                │          │
│        │ Plan: Standard              [Open billing]           [Open analytics]    │          │
│        └──────────────────────────────────────────────────────────────────────────┘          │
└──────────────────────────────────────────────────────────────────────────────────────────────┘
```

### A @ 1920px

```text
░░░░░░░░░░░░░░░░░░░░┌────────────────────────────────────────────────────────────────────┐░░░░░░░░░░░░░░░░░░░░
░ shell / gutter ░░░│ Account                                                            │░░░ flexible gutter ░
░░░░░░░░░░░░░░░░░░░░│ Profile and sign-in settings.                                      │░░░░░░░░░░░░░░░░░░░░
                    │                                                                    │
                    │        ┌────────────────────────────────────────────────────┐        │
                    │        │ Profile / email / security / workspace             │        │
                    │        │ (same max-width centered column as 1280; no extra  │        │
                    │        │  columns are added at wide widths)                 │        │
                    │        └────────────────────────────────────────────────────┘        │
                    └────────────────────────────────────────────────────────────────────┘
```

### A — danger-zone position

Do not ship a visual danger zone yet. If account deletion is later specified, it belongs here after lifecycle, billing, ownership-transfer, and audit semantics are defined. A plausible future block is shown only as an IA reservation:

```text
┌──────────────────────────────┐
│ Danger zone                  │
│ Delete account               │
│ Permanently delete profile   │
│ and owned workspace data.    │
│ [Delete account]             │
└──────────────────────────────┘
```

This must not be implemented as a dead or partially destructive button in the UI overhaul.

## 10. Account Approach B — User-menu settings modal

### Concept

Remove `/account` as a full page. The shell user menu opens a compact account sheet/modal containing identity, email verification, password link, billing shortcut, and sign out.

**Strengths:** fewer routes; quick access; appropriate for the current tiny amount of account data.  
**Weaknesses:** poor deep-linking; no browser history; awkward long forms; mobile sheet becomes crowded; harder to expand into security/sessions; hides email verification problems behind a menu.

### B @ 360px — bottom sheet

```text
┌──────────────────────────────┐
│ (dimmed dashboard behind)    │
│                              │
│                              │
│ ┌──────────────────────────┐ │
│ │ Account                × │ │
│ │ [MC] Maya Chen           │ │
│ │ maya@shorelinebakery.com │ │
│ │ Standard plan            │ │
│ │ ──────────────────────── │ │
│ │ ✓ Email verified         │ │
│ │ [Change password]        │ │
│ │ [Billing]    [Analytics] │ │
│ │ ──────────────────────── │ │
│ │ [Sign out]               │ │
│ └──────────────────────────┘ │
└──────────────────────────────┘
```

### B @ 768px — centered dialog

```text
┌────────────────────────────────────────────────────────────────────┐
│ (dimmed dashboard behind)                                          │
│                                                                    │
│              ┌──────────────────────────────────────────┐          │
│              │ Account                                × │          │
│              │ [MC] Maya Chen                           │          │
│              │ maya@shorelinebakery.com · Standard      │          │
│              │ ──────────────────────────────────────── │          │
│              │ ✓ Email verified                         │          │
│              │ [Change password]                        │          │
│              │ [Billing]               [Analytics]      │          │
│              │ ──────────────────────────────────────── │          │
│              │ [Sign out]                               │          │
│              └──────────────────────────────────────────┘          │
└────────────────────────────────────────────────────────────────────┘
```

### B @ 1280px

```text
┌──────────────────────────────────────────────────────────────────────────────────────────────┐
│ (dimmed dashboard behind)                                                                    │
│                                                                                              │
│                         ┌────────────────────────────────────────────┐                       │
│                         │ Account                                  × │                       │
│                         │ [MC] Maya Chen                             │                       │
│                         │ maya@shorelinebakery.com · Standard        │                       │
│                         │ ────────────────────────────────────────── │                       │
│                         │ ✓ Email verified                           │                       │
│                         │ [Change password]                          │                       │
│                         │ [Billing]                     [Analytics]  │                       │
│                         │ ────────────────────────────────────────── │                       │
│                         │ [Sign out]                                 │                       │
│                         └────────────────────────────────────────────┘                       │
└──────────────────────────────────────────────────────────────────────────────────────────────┘
```

### B @ 1920px

```text
░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░
░                                (dimmed dashboard behind)                                  ░
░                                                                                           ░
░                         ┌────────────────────────────────────────────┐                    ░
░                         │ Account                                  × │                    ░
░                         │ same fixed-size dialog as 1280; wide       │                    ░
░                         │ viewport only increases the dimmed area    │                    ░
░                         └────────────────────────────────────────────┘                    ░
░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░
```

### Account comparison and recommendation

| Criterion | A: dedicated page | B: user-menu modal |
| --- | --- | --- |
| Deep-linking/support | Excellent | Poor |
| Mobile fit | Good | Good initially, poor as sections grow |
| Email verification visibility | Strong | Weak |
| Future password/session/provider management | Strong | Poor |
| Route simplicity | One more route | Fewer routes |
| Implementation cost | Low | Medium because focus/modal behavior becomes load-bearing |

**Recommendation: Approach A.** Keep `/account` as a narrow dedicated settings page. The shell user menu should link to it and expose Sign out, but not replace it. Do not add a danger zone until account deletion is a real product/API feature.

---

# PART III — ANALYTICS

## 11. Analytics design questions answered

### 11.1 Account-level vs per-widget rollup

Both are necessary, but they answer different questions:

- Account-level: total usage across widgets the viewer can access.
- Per-widget: where that usage came from and which widget deserves investigation.

The account-level summary should not imply ownership or billing reconciliation. Use copy such as `Across widgets you can access` where precision matters.

### 11.2 Time ranges

Useful fixed ranges:

- `7D` — recent operational change
- `30D` — default trend window
- `Month` — current UTC calendar month, matching existing monthly metric semantics
- `All` — lifetime totals

A custom calendar date-range picker is not justified for Phase 1 metrics. A segmented fixed-range control is enough. If custom ranges are later needed, build them as an enhancement to the same range state model.

Backend reality: current aggregation is client-side over raw events. That is acceptable at MVP volume but should be replaced by database/server aggregation when volume grows. Do not pretend the current implementation is a durable analytics architecture.

### 11.3 Chart vs table

A trend chart answers “when did usage change?”; a per-widget comparison table answers “where did usage happen?”. Both matter, but the table is more actionable today because metrics are thin.

### 11.4 Charting library decision

**Do not add a charting library for v1.**

Rationale:

- The repo currently needs only simple single-series bars and share meters.
- Recharts/Chart.js-class dependencies add significant bundle weight, versioning surface, theming work, and often SVG/canvas accessibility work for very little visual gain.
- Semantic token styling and dark mode are easier with token-driven CSS/divs than adapting a third-party chart theme.
- The required visualization is categorical bar/meter display, not zooming, multi-series lines, brushing, or complex tooltips.

Recommended v1 visualization: a dependency-free `CssBarChart` primitive composed from ordinary elements with token-driven bar heights/widths, plus an accessible data table or visually hidden table. Reassess a library only when multi-series, tooltips, zoom, or dense time axes become real requirements. If that day comes, prefer a modular/tree-shakeable approach and evaluate bundle cost explicitly.

### 11.5 Mobile chart behavior

No horizontal-scroll chart for v1. Instead:

- Use responsive binning. Example: 30 days render as 30 daily bars at desktop, 15 two-day bars at tablet, and 10 three-day bars at phone.
- Labels show endpoints and perhaps the peak; never every tick.
- The visual chart is static and non-focusable. Keyboard/screen-reader users receive the same data through a native table inside a disclosure (`View data table`).
- Bars must have minimum visible separation and use `primary`/`info` tokens. Empty days still render as zero-height slots so time position is meaningful.
- `prefers-reduced-motion` disables grow/shimmer animations.

### 11.6 Analytics fixture used in frames

```text
Range selected in Approach A: Last 30 days
Total last 30 days: 18,432
Average/day: 614
Peak day: 1,082 on Dec 12
Current month to date: 11,286
All time: 57,437

Per widget, last 30 days:
  Homepage Banner    12,480 (68%)   41,387 all time
  Checkout Notices    4,208 (23%)   12,760 all time
  Wholesale Portal    1,744 ( 9%)    3,290 all time

Per widget, current month:
  Homepage Banner     7,820
  Checkout Notices    2,380
  Wholesale Portal    1,086
```

---

## 12. Analytics Approach A — Trend-first usage report

### Concept

A compact analytics report led by a fixed-range selector and a dependency-free bar visualization. Per-widget contribution is directly beneath, with rows linking to each widget's analytics tab.

**Strengths:** feels like real analytics; exposes change over time; scalable visual model.  
**Weaknesses:** requires new aggregation/binning logic; chart can overstate the sophistication of the data; range semantics need care.

### A @ 360px

```text
┌──────────────────────────────┐
│ Analytics                    │
│ Views across widgets you can │
│ access.                      │
│                              │
│ [7D] [30D*] [Month] [All]    │
│                              │
│ ┌────────────┐ ┌───────────┐ │
│ │ Views      │ │ Avg/day   │ │
│ │ 18,432     │ │ 614       │ │
│ │ last 30d   │ │ peak 1,082│ │
│ └────────────┘ └───────────┘ │
│                              │
│ Views · last 30 days         │
│ ┌──────────────────────────┐ │
│ │                    ▂     │ │
│ │        ▂   █  ▂    █     │ │
│ │  ▂ ▅ ▃ █  █  █ ▅  █  ▃  │ │
│ │ └──────────────────────┘ │ │
│ │ Nov 18            Dec 17 │ │
│ │ 10 grouped bars on phone │ │
│ │                          │ │
│ │ [View data table]        │ │
│ └──────────────────────────┘ │
│                              │
│ Views by widget              │
│ ┌──────────────────────────┐ │
│ │ Homepage Banner          │ │
│ │ 12,480        ███████ 68%│ │
│ │ [Open widget analytics]  │ │
│ │ ──────────────────────── │ │
│ │ Checkout Notices         │ │
│ │ 4,208         ██       23│ │
│ │ ──────────────────────── │ │
│ │ Wholesale Portal         │ │
│ │ 1,744         █         9│ │
│ └──────────────────────────┘ │
│                              │
│ All time: 57,437 views.      │
│ Informational only; Stripe   │
│ is the billing source.       │
└──────────────────────────────┘
```

`*` denotes the selected segment visually; implementation also requires `aria-pressed` or radio semantics, not color alone.

### A @ 768px

```text
┌────────────────────────────────────────────────────────────────────┐
│ Analytics                                                          │
│ Views across widgets you can access.                               │
│                                                                    │
│ Range: [7D] [30D*] [Month] [All]                                   │
│                                                                    │
│ ┌──────────────────┐ ┌──────────────────┐ ┌──────────────────┐     │
│ │ Views            │ │ Average/day      │ │ Peak day         │     │
│ │ 18,432           │ │ 614              │ │ 1,082 · Dec 12   │     │
│ │ last 30 days     │ │                  │ │                  │     │
│ └──────────────────┘ └──────────────────┘ └──────────────────┘     │
│                                                                    │
│ ┌────────────────────────────────────────────────────────────────┐ │
│ │ Views · last 30 days                                           │ │
│ │             ▂       █              ▂                           │ │
│ │   ▂  ▅  ▃  █  ▂    █     ▅   ▃  █  ▂     ▃                     │ │
│ │ └──────────────────────────────────────────────────────────┘   │ │
│ │ Nov 18                                      Dec 17             │ │
│ │ 15 grouped bars at tablet                       [View table]   │ │
│ └────────────────────────────────────────────────────────────────┘ │
│                                                                    │
│ Views by widget                                                    │
│ ┌────────────────────────────────────────────────────────────────┐ │
│ │ Widget                         Views      Share                │ │
│ │ Homepage Banner                12,480     ████████ 68%         │ │
│ │ Checkout Notices                4,208     ██ 23%               │ │
│ │ Wholesale Portal                1,744     █ 9%                 │ │
│ └────────────────────────────────────────────────────────────────┘ │
│ All time 57,437 · Informational only; Stripe owns billing truth.   │
└────────────────────────────────────────────────────────────────────┘
```

### A @ 1280px

```text
┌──────────────────────────────────────────────────────────────────────────────────────────────┐
│ Analytics                                                                                    │
│ Views across widgets you can access.                                                         │
│                                                                                              │
│ Range: [7D] [30D*] [Month] [All]                                          [Refresh]          │
│                                                                                              │
│ ┌───────────────────────────────────────────────────────────────┐ ┌────────────────────────┐ │
│ │ Views · last 30 days                                          │ │ Summary                │ │
│ │                                                               │ │ Views          18,432  │ │
│ │           ▂       █             ▂        ▃                    │ │ Average/day       614  │ │
│ │  ▂  ▅  ▃  █  ▂   █    ▅   ▃   █  ▂   ▃  █                     │ │ Peak       1,082 Dec12 │ │
│ │ └───────────────────────────────────────────────────────────┘ │ │ Widgets             3  │ │
│ │ Nov 18                                      Dec 17            │ │ All time       57,437  │ │
│ │ 30 daily bars                                 [View table]    │ │                        │ │
│ └───────────────────────────────────────────────────────────────┘ │ Note                   │ │
│                                                                   │ Informational only.    │ │
│                                                                   │ Stripe is the billing  │ │
│                                                                   │ source of truth.       │ │
│                                                                   └────────────────────────┘ │
│                                                                                              │
│ Views by widget                                                                              │
│ ┌──────────────────────────────────────────────────────────────────────────────────────────┐ │
│ │ Widget                       Last 30d       Share                    All time            │ │
│ │ Homepage Banner              12,480         ███████████████ 68%      41,387              │ │
│ │ Checkout Notices              4,208         █████ 23%                12,760              │ │
│ │ Wholesale Portal              1,744         ██ 9%                     3,290              │ │
│ └──────────────────────────────────────────────────────────────────────────────────────────┘ │
└──────────────────────────────────────────────────────────────────────────────────────────────┘
```

### A @ 1920px

```text
░░░░░░░░░░░░░░░░░░┌────────────────────────────────────────────────────────────────────────┐░░░░░░░░░░░░░░░░░
░ shell / gutter ░│ Analytics                                                              │░░ flexible gut. ░
░░░░░░░░░░░░░░░░░░│ Views across widgets you can access.                                   │░░░░░░░░░░░░░░░░░
                  │                                                                        │
                  │ Range: [7D] [30D*] [Month] [All]                                       │
                  │ ┌────────────────────────────────────────────┐ ┌─────────────────────┐ │
                  │ │ Views · last 30 days                       │ │ Summary             │ │
                  │ │ (same max-width chart as 1280; bars do not │ │ 18,432 views        │ │
                  │ │  stretch into the wide gutter)             │ │ 614 avg/day         │ │
                  │ └────────────────────────────────────────────┘ └─────────────────────┘ │
                  │ ┌────────────────────────────────────────────────────────────────────┐ │
                  │ │ Views by widget table (same measure as 1280)                       │ │
                  │ └────────────────────────────────────────────────────────────────────┘ │
                  └────────────────────────────────────────────────────────────────────────┘
```

### A — expanded data table disclosure

```text
┌──────────────────────────────────────────────────────────────┐
│ Daily views · last 30 days                              [×]  │
│ Date        Views                                            │
│ Dec 17        642                                            │
│ Dec 16        488                                            │
│ Dec 15        731                                            │
│ ...                                                          │
│ Peak: Dec 12 — 1,082                                         │
└──────────────────────────────────────────────────────────────┘
```

This is the keyboard and screen-reader equivalent of the visual chart. It can be a disclosure rather than a modal; if modal, use normal focus trapping and return focus to the trigger.

---

## 13. Analytics Approach B — Widget comparison report

### Concept

A refined version of what the data model already supports: headline totals plus a strong per-widget comparison table. No time-series chart. This is the most honest low-cost option.

**Strengths:** low implementation cost; truthful to existing metrics; excellent scanning; works well on mobile cards.  
**Weaknesses:** little temporal insight; feels like a slightly better version of the current page; may not satisfy users expecting analytics trends.

### B @ 360px

```text
┌──────────────────────────────┐
│ Analytics                    │
│ Views across widgets you can │
│ access.                      │
│                              │
│ ┌────────────┐ ┌───────────┐ │
│ │ This month │ │ All time  │ │
│ │ 11,286     │ │ 57,437    │ │
│ └────────────┘ └───────────┘ │
│                              │
│ Views by widget              │
│ Sort: [This month ▾]         │
│ ┌──────────────────────────┐ │
│ │ Homepage Banner          │ │
│ │ 7,820 this month         │ │
│ │ ████████ 69% of monthly  │ │
│ │ 41,387 all time          │ │
│ │ [Open widget analytics]  │ │
│ │ ──────────────────────── │ │
│ │ Checkout Notices         │ │
│ │ 2,380 this month         │ │
│ │ ██ 21% of monthly        │ │
│ │ 12,760 all time          │ │
│ │ ──────────────────────── │ │
│ │ Wholesale Portal         │ │
│ │ 1,086 this month         │ │
│ │ █ 10% of monthly         │ │
│ │ 3,290 all time           │ │
│ └──────────────────────────┘ │
│                              │
│ Informational only; Stripe   │
│ is the billing source.       │
└──────────────────────────────┘
```

### B @ 768px

```text
┌────────────────────────────────────────────────────────────────────┐
│ Analytics                                                          │
│ Views across widgets you can access.                               │
│                                                                    │
│ ┌───────────────────┐ ┌───────────────────┐ ┌───────────────────┐  │
│ │ This month        │ │ All time          │ │ Widgets           │  │
│ │ 11,286            │ │ 57,437            │ │ 3                 │  │
│ └───────────────────┘ └───────────────────┘ └───────────────────┘  │
│                                                                    │
│ Views by widget                         Sort: [This month ▾]       │
│ ┌────────────────────────────────────────────────────────────────┐ │
│ │ Widget              This month       Share           All time  │ │
│ │ Homepage Banner          7,820       ████████ 69%      41,387  │ │
│ │ Checkout Notices         2,380       ██ 21%            12,760  │ │
│ │ Wholesale Portal         1,086       █ 10%              3,290  │ │
│ └────────────────────────────────────────────────────────────────┘ │
│                                                                    │
│ Informational only; Stripe is the billing source of truth.         │
└────────────────────────────────────────────────────────────────────┘
```

### B @ 1280px

```text
┌──────────────────────────────────────────────────────────────────────────────────────────────┐
│ Analytics                                                                                    │
│ Views across widgets you can access.                                                         │
│                                                                                              │
│ ┌────────────────────┐ ┌────────────────────┐ ┌────────────────────┐ ┌────────────────────┐  │
│ │ This month         │ │ All time           │ │ Active widgets     │ │ Top widget         │  │
│ │ 11,286             │ │ 57,437             │ │ 3                  │ │ Homepage Banner    │  │
│ │ UTC calendar month │ │                    │ │ with any views     │ │ 69% of monthly     │  │
│ └────────────────────┘ └────────────────────┘ └────────────────────┘ └────────────────────┘  │
│                                                                                              │
│ Views by widget                                                          Sort: [Month ▾]     │
│ ┌──────────────────────────────────────────────────────────────────────────────────────────┐ │
│ │ Widget                     This month       Share of monthly             All time        │ │
│ │ Homepage Banner                 7,820       ███████████████ 69%             41,387       │ │
│ │ Checkout Notices                2,380       ████ 21%                        12,760       │ │
│ │ Wholesale Portal                1,086       ██ 10%                           3,290       │ │
│ └──────────────────────────────────────────────────────────────────────────────────────────┘ │
│                                                                                              │
│ Informational analytics only. Billable usage is determined by Stripe-verified billing events,│
│ not by these dashboard figures.                                                              │
└──────────────────────────────────────────────────────────────────────────────────────────────┘
```

### B @ 1920px

```text
░░░░░░░░░░░░░░░░░░┌────────────────────────────────────────────────────────────────────────┐░░░░░░░░░░░░░░░░░
░ shell / gutter ░│ Analytics                                                              │░░ flexible gut. ░
░░░░░░░░░░░░░░░░░░│ Views across widgets you can access.                                   │░░░░░░░░░░░░░░░░░
                  │ ┌──────────────┐ ┌──────────────┐ ┌──────────────┐ ┌─────────────────┐ │
                  │ │ This month   │ │ All time     │ │ Widgets      │ │ Top widget      │ │
                  │ │ 11,286       │ │ 57,437       │ │ 3            │ │ Homepage Banner │ │
                  │ └──────────────┘ └──────────────┘ └──────────────┘ └─────────────────┘ │
                  │ ┌────────────────────────────────────────────────────────────────────┐ │
                  │ │ Views by widget table (centered at same readable measure as 1280)  │ │
                  │ └────────────────────────────────────────────────────────────────────┘ │
                  └────────────────────────────────────────────────────────────────────────┘
```

### B — empty state

```text
┌──────────────────────────────┐
│ No analytics yet             │
│                              │
│ Once your widgets receive    │
│ traffic, view metrics will   │
│ appear here.                 │
│                              │
│ [Open widgets]               │
└──────────────────────────────┘
```

If widgets exist but have zero views, still list them with zero counts. The existing aggregation intentionally includes zero-view widgets; that is useful activation feedback.

---

## 14. Analytics comparison and recommendation

| Criterion | A: trend-first report | B: widget comparison report |
| --- | --- | --- |
| Matches user expectation of “analytics” | Strong | Moderate |
| Uses current thin data honestly | Moderate | Strong |
| Temporal insight | Strong | Weak |
| Per-widget diagnosis | Good | Excellent |
| Mobile behavior | Good if responsive binning is built | Excellent |
| Implementation cost | Medium | Low |
| Scalability concern | Requires bounded/aggregated queries eventually | Lower immediate complexity |
| Chart dependency need | None if CSS bars | None |

**Recommendation: Approach A, with Approach B's comparison table as the lower half.** Analytics without any time shape is too close to the current page to feel like an overhaul. However, do not overinvest in a charting library or custom date picker. Build fixed ranges, responsive CSS bars, and a strong per-widget table.

Recommended v1 scope:

1. Segmented fixed ranges: `7D`, `30D`, `Month`, `All`; default `30D`.
2. Dependency-free bar visualization with responsive binning and data-table disclosure.
3. Per-widget table with range views, share, all-time total, and links.
4. Keep the informational/billing footnote visible but quiet.
5. Replace client-side all-event fetching with server aggregation when volume or performance demands it; design the range state so that migration does not change the UI.

---

# PART IV — SHARED PRIMITIVES AND IMPLEMENTATION IMPLICATIONS

## 15. Shared primitives needed

| Primitive | Priority | Needed by | Notes |
| --- | --: | --- | --- |
| **StatCard** | P0 | Billing, Analytics, Overview | Promote `analytics/MetricCard.tsx`; add optional meter/progress/footer slots. |
| **UsageMeter / CapMeter** | P0 | Billing, Overview | Text-first accessible meter. Must support normal/warning/danger state, explicit current/max/remaining text, and threshold semantics. Do not rely on width/color alone. |
| **AlertBanner with actions** | P0 | All three + widget surfaces | Existing component needs a standard action slot or composition pattern. Canonical copy from §2. |
| **SegmentedControl / FixedRangePicker** | P1 | Analytics | Native same-name radio inputs with styled labels (the FilterChips construction — the browser owns keyboard behavior; never scripted roving tabindex), token-driven selected state. Not a calendar picker. |
| **CssBarChart / ChartFrame** | P1 | Analytics, possibly Overview later | Dependency-free responsive bars, no animation under reduced motion, paired data-table disclosure. |
| **DataTable** | P1 | Analytics invoices/widgets; already needed elsewhere | Should be coordinated with widgets/content table work rather than duplicated. |
| **DescriptionList / KeyValue** | P1 | Billing, Account | Reliable label/value rows that wrap cleanly on mobile. |
| **ConfirmDialog flow pattern** | P0 | Billing plan/cap mutations | Existing primitive exists; replace all native confirms. |
| **Badge tones/status mapping** | P0 | Billing/widget states | One mapping for `Active`, `Draft`, `Restricted`, `Payment failed`, etc. |
| **SearchInput / FilterChips** | existing overhaul need | Not central here | Do not build local variants on these pages. |
| **UserMenu / Avatar** | shell dependency | Account shortcut/sign out | Owned by shell work, not this surface. |
| **InvoiceTable** | P2/API-dependent | Billing | Can be a feature component using DataTable once invoice API exists. |
| **PlanCard / PlanComparison** | P2 | Billing | Feature-level composition, not a generic UI primitive. |
| **DateRangePicker (custom calendar)** | defer | Analytics | Not justified for current metrics. Fixed ranges first. |

## 16. Cross-surface consistency requirements

1. Use the canonical spending language in §2 across Billing, Overview, widget detail, widgets table, and content rows.
2. `Restricted` is never a lifecycle badge replacement. It is a separate billing overlay.
3. Analytics and Billing both show views, but with different framing:
   - Billing: period usage tied to allowance and cost estimate.
   - Analytics: product usage trends/comparison across accessible widgets.
   - Both include the Stripe-source-of-truth caveat in appropriate weight.
4. Money formatting and view-count formatting should be shared utilities. Use locale grouping for views and cents-aware currency formatting for money.
5. Warning/danger states must remain legible in dark mode and must not depend on saturated full-card backgrounds.
6. All dialogs that mutate billing state need explicit consequences and keyboard-safe cancel paths.
7. Fixed range state should be URL-synced (`/analytics?range=30d`) so support and users can share views. Billing does not need URL state except perhaps section anchors.

## 17. Backend gaps to schedule alongside the redesign

These are not reasons to block visual direction, but they determine what can ship truthfully:

1. **Billing projection:** add a server-computed informational projection field, or omit projection.
2. **Payment method/invoices:** add Stripe portal/session support and/or a read-only invoice summary endpoint. Without this, payment/invoices should be a simple explanatory card, not fake data.
3. **Payment failure details:** subscription status exists, but retry/update paths require Stripe integration.
4. **Per-widget restricted state:** needed for consistent widget-detail/list surfacing.
5. **Analytics aggregation:** move range aggregation database/server-side when raw event fetching becomes a scaling problem.
6. **Cap validation semantics:** decide whether caps may be below base subscription or current accrued spend; at minimum the UI must warn before immediate restriction.
7. **PAYG release status:** reconcile `billing-payg.md` release-1.1 language with the already-implemented PAYG UI/API.

## 18. Final per-surface recommendations

### Billing — choose Approach A: cost-control console

- Lead with alerts, accrued cost, cap meter, remaining amount, and reset date.
- Keep plan selection compact and action-oriented.
- Put PAYG/cap controls together because they form one mental model.
- Reserve payment/invoice slots but do not fake data.
- Use real confirmation dialogs and server-returned billing status.
- Projection is secondary and API-only.

### Account — choose Approach A: dedicated narrow settings page

- Keep `/account`; do not collapse it into only a user-menu modal.
- Keep the page focused: profile, email verification, sign-in/security, workspace links.
- Sign out is not danger-styled.
- Do not invent a danger zone before account deletion exists.

### Analytics — choose Approach A structure with B's strong table

- Add fixed time ranges and a dependency-free responsive bar visualization.
- Keep per-widget comparison prominent and link into widget analytics.
- No charting library for v1.
- No custom calendar range picker for v1.
- Treat server-side aggregation as a scalability follow-up, not a redesign blocker.

These choices produce a coherent secondary-surface system: Billing is for financial risk/control, Account is for identity/security, and Analytics is for understanding usage without becoming the billing ledger.
