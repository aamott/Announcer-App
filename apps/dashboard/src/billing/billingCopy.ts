/**
 * Canonical billing copy + pure banner/plan-change derivations.
 *
 * Copy system source: plans/ui-overhaul/06-billing-account-analytics.md §2
 * (cross-cutting spending/payment alert language). Kept React-free and
 * clock-free so the exact wording is unit-testable without rendering.
 *
 * ============================================================================
 * DECISION 4 CONSTRAINT (OPEN — do not resolve here)
 * ----------------------------------------------------------------------------
 * `plans/ui-overhaul/00-direction.md` decision 4 is unresolved:
 * `plans/features/billing-payg.md` says PAYG is postponed to release 1.1 while
 * the API/dashboard already expose PAYG controls. Until the owner rules, all
 * PAYG-adjacent copy in this file (marked `DECISION 4`) is deliberately
 * FACTUAL ABOUT WHAT THE API DOES TODAY — it neither promises PAYG as a launch
 * feature nor describes the flat-cap launch model. Final copy passes should
 * edit THIS FILE ONLY; the Billing page layout must not need reworking.
 * ============================================================================
 *
 * Honesty rules (non-negotiable, independent of decision 4):
 * - Stripe is the billing source of truth; usage/accrued figures are
 *   informational estimates.
 * - Cap enforcement is best-effort and fails open — copy never says the cap
 *   is guaranteed.
 * - Never invent payment-method, invoice, or projection data the API does
 *   not provide.
 */
import type { BillingStatus, Tier } from '@announceit/types';
import { TIER_LIMITS } from '@announceit/types';
import { formatUsdCents } from '../format.js';

// ---------------------------------------------------------------------------
// Account-level banner (one banner, highest-precedence state only)
// ---------------------------------------------------------------------------

export type BannerTone = 'info' | 'warning' | 'danger';

/**
 * Which primary control the banner should surface. `cap` opens the spending
 * cap controls; `none` means no action renders — the payment-update endpoints
 * do not exist yet, so payment banners never get a dead button.
 */
export type BannerAction = 'cap' | 'none';

export interface BillingBannerModel {
  readonly tone: BannerTone;
  readonly title: string;
  readonly body: string;
  readonly action: BannerAction;
  /** Label for the cap action when present (state-dependent). */
  readonly actionLabel: string | null;
}

function warningBanner(status: BillingStatus): BillingBannerModel | null {
  const { state, capFraction } = status.spending;
  if (state !== 'warn_80' && state !== 'warn_90') return null;
  const capCents = status.spendingCapCents ?? 0;
  const percent = Math.round((capFraction ?? 0) * 100);
  return {
    tone: 'warning',
    title: 'Approaching your monthly spending cap',
    body: `You have used ${formatUsdCents(status.accruedCents)} of your ${formatUsdCents(capCents)} cap (${percent}%). Widgets continue serving unless the cap is reached.`,
    action: 'cap',
    actionLabel: 'Adjust cap',
  };
}

/**
 * Derives the single account-level billing banner for the page top.
 *
 * Precedence (spec §2/§6): payment failure is more fundamental than the cap
 * state, so `past_due`/`incomplete` win; then the highest spending state; the
 * canceled notice is lowest. The 80%/90% warnings never stack — the API's
 * `spending.state` is already the highest current state. Payment banners carry
 * no action button because no Stripe portal/update endpoint exists yet —
 * rendering one would be a dead control.
 *
 * @param status - Loaded billing status. NEVER call this for a fetch failure:
 *   a billing data gap must fail open with no banner at all.
 */
export function billingBanner(status: BillingStatus): BillingBannerModel | null {
  if (status.status === 'past_due') {
    return {
      tone: 'danger',
      title: 'Payment failed',
      body: 'Stripe could not collect the latest payment. Update your payment method to keep the paid plan active.',
      action: 'none',
      actionLabel: null,
    };
  }
  if (status.status === 'incomplete') {
    return {
      tone: 'warning',
      title: 'Finish setting up payment',
      body: 'Your plan change is not active yet because payment setup is incomplete.',
      action: 'none',
      actionLabel: null,
    };
  }
  if (status.spending.state === 'capped') {
    return {
      tone: 'danger',
      title: 'Monthly spending cap reached',
      body: "Additional billable widget usage is paused. Visitors see each widget's restricted state (blank by default) until the next billing period or until the cap is increased. Enforcement is best-effort.",
      action: 'cap',
      actionLabel: 'Raise spending cap',
    };
  }
  const warning = warningBanner(status);
  if (warning) return warning;
  if (status.status === 'canceled') {
    return {
      tone: 'info',
      title: 'Subscription canceled',
      body: 'Your paid subscription is canceled. You can choose a plan below at any time.',
      action: 'none',
      actionLabel: null,
    };
  }
  return null;
}

// ---------------------------------------------------------------------------
// Spending cap / overage controls — DECISION 4 ZONE
// ---------------------------------------------------------------------------

/**
 * DECISION 4: every string here is factual about the API as it exists today
 * (`/billing/status` exposes PAYG state + a money cap; `/billing/payg` mutates
 * both). Nothing here asserts whether these controls ship at launch. Finalize
 * copy in this object when the owner rules — the layout consumes it wholesale.
 */
export const OVERAGE_CONTROLS_COPY = {
  sectionTitle: 'Overage controls',
  paygRowLabel: 'Pay as you go',
  paygOn: 'On',
  paygOff: 'Off',
  capRowLabel: 'Monthly spending cap',
  capUnset: 'Not set',
  editControls: 'Edit controls',
  /** Free tier: PAYG unavailable. Factual about tier capability only —
      deliberately neither a PAYG upsell nor flat-cap launch copy. */
  paygUnavailable: (tier: Tier) => `Pay as you go is not available on the ${tier} plan.`,
  dialogTitle: 'Adjust spending cap',
  dialogExplainer:
    'Your cap includes the monthly subscription and estimated pay-as-you-go charges. It is best-effort protection, not a guarantee.',
  dialogAccruedLabel: 'Current accrued this period',
  dialogCurrentCapLabel: 'Current cap',
  dialogCapInputLabel: 'Monthly spending cap',
  dialogCapInputHelp: 'Covers subscription + pay as you go. Required to enable pay as you go.',
  dialogPaygLabel: 'Pay as you go',
  dialogPaygHelp: (includedViews: number) =>
    `Required for usage beyond ${includedViews.toLocaleString('en-US')} included monthly views.`,
  dialogExceededWarning:
    'This cap is already exceeded. Saving it may restrict widgets immediately.',
  dialogCapInvalid: 'Enter a positive dollar amount to enable pay as you go.',
  saveCap: 'Save cap',
  saveAnyway: 'Save anyway',
  cancel: 'Cancel',
} as const;

// ---------------------------------------------------------------------------
// Plan selection + change confirmation
// ---------------------------------------------------------------------------

/** Compact per-plan facts for the comparison rows. */
export interface PlanRowModel {
  readonly tier: Tier;
  readonly name: string;
  /** e.g. "$9/mo" or "$0". */
  readonly priceLabel: string;
  /** e.g. "100k views · 5 widgets · 5 collaborators". */
  readonly limitsLabel: string;
}

function compactViews(views: number): string {
  if (views >= 1_000_000) return `${views / 1_000_000}m views`;
  if (views >= 1_000) return `${views / 1_000}k views`;
  return `${views} views`;
}

function priceLabelFor(tier: Tier, baseCents: number): string {
  if (tier === 'free') return '$0';
  return `${formatUsdCents(baseCents)}/mo`;
}

/** Display names — tier ids are lowercase in the API, labels are capitalized. */
export const TIER_DISPLAY_NAMES: Record<Tier, string> = {
  free: 'Free',
  standard: 'Standard',
  premium: 'Premium',
};

/** Monthly base prices in cents, mirroring `DEFAULT_TIER_PRICE_CENTS`. */
const TIER_PRICE_CENTS: Record<Tier, number> = { free: 0, standard: 900, premium: 2900 };

/**
 * Builds the compact plan comparison rows in display order: current plan first
 * is NOT forced — rows follow tier ascending order (Free, Standard, Premium)
 * so the comparison scans like a price ladder.
 */
export function planRows(): readonly PlanRowModel[] {
  return (['free', 'standard', 'premium'] as const).map((tier) => {
    const limits = TIER_LIMITS[tier];
    const collaborators =
      limits.maxCollaborators === null
        ? 'unlimited collaborators'
        : `${limits.maxCollaborators} collaborator${limits.maxCollaborators === 1 ? '' : 's'}`;
    return {
      tier,
      name: TIER_DISPLAY_NAMES[tier],
      priceLabel: priceLabelFor(tier, TIER_PRICE_CENTS[tier]),
      limitsLabel: `${compactViews(limits.includedMonthlyViews)} · ${limits.maxWidgets} widgets · ${collaborators}`,
    };
  });
}

export interface PlanChangeCopy {
  readonly title: string;
  /** Whether the target tier is a downgrade from the current one. */
  readonly downgrade: boolean;
  /** Bullet lines describing consequences honestly. */
  readonly bullets: readonly string[];
  /** Closing line about Stripe's role. */
  readonly stripeNote: string;
  readonly confirmLabel: string;
}

const TIER_ORDER: Record<Tier, number> = { free: 0, standard: 1, premium: 2 };

/**
 * Builds the plan-change confirmation copy (spec §3.5).
 *
 * Downgrade honesty: the API turns PAYG off when moving to Free; nothing in
 * the backend deletes or archives over-limit widgets/collaborators, and the
 * copy must not claim otherwise.
 */
export function planChangeCopy(current: Tier, target: Tier): PlanChangeCopy {
  const downgrade = TIER_ORDER[target] < TIER_ORDER[current];
  const targetName = TIER_DISPLAY_NAMES[target];
  const currentLimits = TIER_LIMITS[current];
  const targetLimits = TIER_LIMITS[target];

  const collaboratorLabel = (count: number | null) =>
    count === null ? 'unlimited collaborators' : `${count} collaborator${count === 1 ? '' : 's'}`;

  const bullets: string[] = [
    `${targetLimits.includedMonthlyViews.toLocaleString('en-US')} included monthly views (currently ${currentLimits.includedMonthlyViews.toLocaleString('en-US')})`,
    `${targetLimits.maxWidgets} widgets (currently ${currentLimits.maxWidgets})`,
    `${collaboratorLabel(targetLimits.maxCollaborators)} per widget (currently ${collaboratorLabel(currentLimits.maxCollaborators)})`,
  ];
  if (downgrade && target === 'free') {
    bullets.unshift('Pay as you go turns off.');
    bullets.push(
      'Existing widgets and collaborators over the new limits are not deleted by this change.',
    );
  }

  return {
    title: `${downgrade ? 'Downgrade' : 'Upgrade'} to ${targetName}?`,
    downgrade,
    bullets,
    stripeNote: downgrade
      ? 'Stripe handles cancellation and any proration. Your displayed usage and cap are informational until Stripe confirms the change.'
      : 'Stripe calculates any proration for this billing period. Your displayed usage and cap are informational until Stripe confirms the change.',
    confirmLabel: `Confirm ${downgrade ? 'downgrade' : 'upgrade'}`,
  };
}

/** Short "Standard $9/mo → Premium $29/mo" transition line for the dialog. */
export function planChangeTransition(current: Tier, target: Tier): string {
  return `${TIER_DISPLAY_NAMES[current]} ${priceLabelFor(current, TIER_PRICE_CENTS[current])} → ${TIER_DISPLAY_NAMES[target]} ${priceLabelFor(target, TIER_PRICE_CENTS[target])}`;
}
