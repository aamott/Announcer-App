/**
 * Canonical billing copy + pure banner/plan-change derivations.
 *
 * Copy system source: plans/ui-overhaul/06-billing-account-analytics.md §2
 * (cross-cutting spending/payment alert language). Kept React-free and
 * clock-free so the exact wording is unit-testable without rendering.
 *
 * PAYG availability is supplied by `/billing/status` per account tier. Keep
 * tier availability and overage rates in the shared tier/status contracts.
 *
 * Honesty rules (non-negotiable):
 * - Stripe is the billing source of truth; usage/accrued figures are
 *   informational estimates.
 * - Cap enforcement is best-effort and fails open — copy never says the cap
 *   is guaranteed.
 * - Never invent payment-method, invoice, or projection data the API does
 *   not provide.
 */
import type { BillingStatus, Tier } from '@announceit/types';
import { DEFAULT_TIER_PRICE_CENTS, TIER_LIMITS } from '@announceit/types';
import { formatUsdCents } from '../format.js';

// ---------------------------------------------------------------------------
// Account-level banner (one banner, highest-precedence state only)
// ---------------------------------------------------------------------------

type BannerTone = 'info' | 'warning' | 'danger';

/**
 * Which primary control the banner should surface. `cap` opens the spending
 * cap controls and `portal` opens hosted billing management.
 */
type BannerAction = 'cap' | 'portal' | 'none';

export interface BillingBannerModel {
  readonly tone: BannerTone;
  readonly title: string;
  readonly body: string;
  readonly action: BannerAction;
  /** Label for the action when present (state-dependent). */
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
 * `spending.state` is already the highest current state. Payment banners
 * provide a recovery action through hosted billing.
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
      action: 'portal',
      actionLabel: 'Update payment method',
    };
  }
  if (status.status === 'incomplete') {
    return {
      tone: 'info',
      title: 'Payment needed',
      body: 'Stripe needs a successful payment before your paid plan can be active. Complete payment to restore paid access.',
      action: 'portal',
      actionLabel: 'Complete payment',
    };
  }
  if (status.servingRestriction.allowanceRestricted) {
    const bothBoundaries = status.servingRestriction.spendingCapBlocked;
    const included = status.includedViews.toLocaleString('en-US');
    return {
      tone: 'danger',
      title: bothBoundaries
        ? 'Monthly view allowance and spending cap reached'
        : 'Monthly view allowance reached',
      body: bothBoundaries
        ? `Additional billable widget usage is paused because you have used all ${included} included monthly views and reached your monthly spending cap. Visitors see each widget's restricted state (blank by default) until the next billing period or until a plan/control change allows serving again. Enforcement is best-effort.`
        : `Additional billable widget usage is paused because you have used all ${included} included monthly views. Visitors see each widget's restricted state (blank by default) until the next billing period or until a plan with more included views is active. Enforcement is best-effort.`,
      // Raising the money cap cannot resume serving while the allowance
      // restriction is active, so the banner must not imply that it can.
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
// Spending controls — copy
// ---------------------------------------------------------------------------

/**
 * Copy for the spending-controls section and the cap sheet. The layout
 * consumes this object wholesale.
 *
 * PAYG UI is shown only when the API confirms the account's tier permits it.
 */
export const SPENDING_CONTROLS_COPY = {
  sectionTitle: 'Spending controls',
  capRowLabel: 'Monthly spending cap',
  capUnset: 'Not set',
  editControls: 'Edit controls',
  /** Free tier has no monthly charges, so there is nothing to cap. */
  capUnavailable: (tier: Tier) =>
    `The ${TIER_DISPLAY_NAMES[tier]} plan has no monthly charges, so there is nothing to cap.`,
  dialogTitle: 'Adjust spending cap',
  dialogExplainer: (paygAvailable: boolean) =>
    paygAvailable
      ? 'Your cap includes the monthly plan fee and overage charges. It is best-effort protection, not a guarantee.'
      : 'Your cap limits monthly spend. It is best-effort protection, not a guarantee.',
  dialogAccruedLabel: 'Current accrued this period',
  dialogCurrentCapLabel: 'Current cap',
  dialogCapInputLabel: 'Monthly spending cap',
  dialogCapInputHelp: 'Covers your monthly plan fee. Leave blank for no cap.',
  dialogPaygCapHelp:
    'Covers your plan fee and overage charges. A cap above the plan fee is required to enable pay as you go.',
  dialogExceededWarning:
    'This cap is already exceeded. Saving it may restrict widgets immediately.',
  saveCap: 'Save cap',
  saveAnyway: 'Save anyway',
  cancel: 'Cancel',
  paygRowLabel: 'Pay as you go',
  paygOn: 'On',
  paygOff: 'Off',
  dialogPaygLabel: 'Pay as you go',
  dialogPaygHelp: (includedViews: number, rate: string) =>
    `After ${includedViews.toLocaleString('en-US')} included views, overage is ${rate} per 1,000 views. It accrues toward renewal and may be billed earlier when it reaches $5.`,
  dialogCapInvalid: (base: string) =>
    `Enter a monthly cap greater than your ${base} plan fee to enable pay as you go.`,
  dialogPaygTerms: (rate: string) =>
    `I agree to pay ${rate} per 1,000 overage views. Each widget needs an approved website to accrue overage. Overage accrues toward renewal and may be billed earlier at $5. My spending cap includes the plan fee and overage, but enforcement is best-effort.`,
} as const;

// ---------------------------------------------------------------------------
// Plan selection + change confirmation
// ---------------------------------------------------------------------------

/** Compact per-plan facts for the comparison rows. */
export interface PlanRowModel {
  readonly tier: Tier;
  readonly name: string;
  /** e.g. "$10/mo" or "$0". */
  readonly priceLabel: string;
  /** e.g. "25k views · 5 widgets · 5 collaborators". */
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

function widgetCountLabel(count: number): string {
  return `${count} widget${count === 1 ? '' : 's'}`;
}

function collaboratorsLabel(count: number | null): string {
  if (count === null) return 'unlimited collaborators';
  const plural = count === 1 ? '' : 's';
  return `${count} collaborator${plural}`;
}

/** Display names — tier ids are lowercase in the API, labels are capitalized. */
export const TIER_DISPLAY_NAMES: Record<Tier, string> = {
  free: 'Free',
  standard: 'Standard',
  premium: 'Premium',
};

/** Monthly base prices in cents; Free has no Stripe price object. */
const TIER_PRICE_CENTS: Record<Tier, number> = { free: 0, ...DEFAULT_TIER_PRICE_CENTS };

/**
 * Builds the compact plan comparison rows in display order: current plan first
 * is NOT forced — rows follow tier ascending order (Free, Standard, Premium)
 * so the comparison scans like a price ladder.
 */
export function planRows(): readonly PlanRowModel[] {
  return (['free', 'standard', 'premium'] as const).map((tier) => {
    const limits = TIER_LIMITS[tier];
    const collaborators = collaboratorsLabel(limits.maxCollaborators);
    return {
      tier,
      name: TIER_DISPLAY_NAMES[tier],
      priceLabel: priceLabelFor(tier, TIER_PRICE_CENTS[tier]),
      limitsLabel: `${compactViews(limits.includedMonthlyViews)} · ${widgetCountLabel(limits.maxWidgets)} · ${collaborators}`,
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
 * copy must not claim otherwise. The PAYG bullet only exists while PAYG is a
 * only exists for tiers where PAYG is available.
 */
export function planChangeCopy(current: Tier, target: Tier): PlanChangeCopy {
  const downgrade = TIER_ORDER[target] < TIER_ORDER[current];
  const targetName = TIER_DISPLAY_NAMES[target];
  const currentLimits = TIER_LIMITS[current];
  const targetLimits = TIER_LIMITS[target];

  const bullets: string[] = [
    `${targetLimits.includedMonthlyViews.toLocaleString('en-US')} included monthly views (currently ${currentLimits.includedMonthlyViews.toLocaleString('en-US')})`,
    `${widgetCountLabel(targetLimits.maxWidgets)} (currently ${widgetCountLabel(currentLimits.maxWidgets)})`,
    `${collaboratorsLabel(targetLimits.maxCollaborators)} per widget (currently ${collaboratorsLabel(currentLimits.maxCollaborators)})`,
  ];
  if (downgrade && target === 'free') {
    if (TIER_LIMITS[current].paygAvailable) bullets.unshift('Pay as you go turns off.');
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

/** Short "Standard $10/mo → Premium $20/mo" transition line for the dialog. */
export function planChangeTransition(current: Tier, target: Tier): string {
  return `${TIER_DISPLAY_NAMES[current]} ${priceLabelFor(current, TIER_PRICE_CENTS[current])} → ${TIER_DISPLAY_NAMES[target]} ${priceLabelFor(target, TIER_PRICE_CENTS[target])}`;
}
