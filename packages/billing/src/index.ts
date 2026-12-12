/**
 * Pure billing decision logic for AnnounceIt.
 *
 * Source of truth: `plans/features/billing.md`, `plans/features/billing-payg.md`.
 *
 * IMPORTANT: Stripe is the billing source of truth. This module contains ONLY
 * pure decisions derived from usage and configuration — no Stripe calls, no I/O.
 * The Stripe side effects (reporting usage, finalizing invoices) live in the
 * billing feature work package (WP-11). Never compute billable usage from
 * dashboard analytics; usage events originate from the widget runtime.
 */
import type {
  ServingRestrictionStatus,
  SpendingEvaluation,
  SpendingState,
  SubscriptionStatus,
  Tier,
  UsageSnapshot,
} from '@announceit/types';
import {
  DEFAULT_TIER_PRICE_CENTS,
  SPENDING_WARNING_THRESHOLDS,
  THRESHOLD_BILLING_CENTS,
  TIER_LIMITS,
} from '@announceit/types';

/** Returns the monthly included-view allowance for a tier. */
export function includedViews(tier: Tier): number {
  return TIER_LIMITS[tier].includedMonthlyViews;
}

/**
 * Computes billable overage views beyond the included allowance.
 *
 * @param tier - Subscription tier.
 * @param viewsThisPeriod - Total views recorded this billing period.
 * @returns Number of views that exceed the included allowance (never negative).
 */
export function overageViews(tier: Tier, viewsThisPeriod: number): number {
  // Malformed inputs (NaN/negative/non-finite) carry no billable overage.
  if (!Number.isFinite(viewsThisPeriod) || viewsThisPeriod < 0) return 0;
  return Math.max(0, viewsThisPeriod - includedViews(tier));
}

/**
 * Whether recorded usage has reached the tier's included monthly allowance.
 * The boundary is inclusive: usage already AT the allowance means the next
 * billable payload is beyond the included entitlement.
 */
export function includedAllowanceExhausted(tier: Tier, viewsThisPeriod: number): boolean {
  // Malformed inputs (NaN/negative/non-finite) never exhaust the allowance.
  if (!Number.isFinite(viewsThisPeriod) || viewsThisPeriod < 0) return false;
  return viewsThisPeriod >= includedViews(tier);
}

/**
 * Whether stored PAYG state is validly active for the tier. Tier availability
 * is rechecked here so a malformed Free-tier row cannot activate an
 * entitlement the tier does not carry.
 */
export function paygActiveForTier(tier: Tier, paygEnabled: boolean): boolean {
  return paygEnabled && TIER_LIMITS[tier].paygAvailable;
}

/** Deployment switch. Each account must still opt in and carry entitlement. */
export function isPaygActivated(flag: string | undefined): boolean {
  return flag === 'true';
}

/**
 * Subscription statuses that carry tier entitlements at serve time.
 *
 * `past_due` receives the Stripe dunning window as a grace period; `canceled`
 * and `incomplete` subscriptions do not retain paid-tier entitlement. A missing
 * status fails open because the mirror may predate status tracking.
 */
const ENTITLED_STATUSES: ReadonlySet<SubscriptionStatus> = new Set(['active', 'past_due']);

/** Effective tier for serving decisions after subscription-status enforcement. */
export function entitledTier(tier: Tier, status: SubscriptionStatus | null | undefined): Tier {
  if (status === null || status === undefined) return tier;
  return ENTITLED_STATUSES.has(status) ? tier : 'free';
}

/** Inputs for choosing the usage window used by allowances and accrued spend. */
export interface UsagePeriodInputs {
  /** Entitlement-adjusted tier; paid Stripe periods apply only while paid entitlement exists. */
  readonly effectiveTier: Tier;
  /** Mirrored Stripe billing-period start, when one exists. */
  readonly currentPeriodStart: string | null | undefined;
}

/** Start of the current UTC calendar month as an ISO timestamp. */
function utcMonthStartIso(now: Date = new Date()): string {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString();
}

/**
 * Resolves the usage-window start shared by the API and widget runtime.
 *
 * Entitled paid subscriptions use Stripe's mirrored billing period. Free-effective
 * accounts have no renewing Stripe period — including accounts with no mirror row
 * and canceled/incomplete paid mirrors — so their monthly allowance resets at the
 * current UTC calendar-month boundary. Never fall back to the Unix epoch: that
 * would silently turn a monthly allowance into an all-time allowance.
 */
export function resolveUsagePeriodStartIso(
  inputs: UsagePeriodInputs,
  now: Date = new Date(),
): string {
  if (inputs.effectiveTier !== 'free' && inputs.currentPeriodStart) {
    return inputs.currentPeriodStart;
  }
  return utcMonthStartIso(now);
}

/** PAYG is honored only for subscriptions whose status carries entitlement. */
export function entitledPaygEnabled(
  paygEnabled: boolean,
  status: SubscriptionStatus | null | undefined,
): boolean {
  if (status === null || status === undefined) return paygEnabled;
  return ENTITLED_STATUSES.has(status) ? paygEnabled : false;
}

/** Maps a Stripe subscription status onto the local mirror's status enum. */
export function mapStripeStatus(stripeStatus: string): SubscriptionStatus {
  switch (stripeStatus) {
    case 'active':
    case 'trialing':
      return 'active';
    case 'past_due':
    case 'unpaid':
      return 'past_due';
    case 'canceled':
    case 'incomplete_expired':
      // incomplete_expired means the subscription died without ever being paid;
      // locally that is equivalent to canceled (frees the dead subscription id
      // so the user can start a fresh checkout).
      return 'canceled';
    default:
      // incomplete, paused, or anything new.
      return 'incomplete';
  }
}

/** Monthly subscription cost used by serving enforcement (free = 0). */
export function baseSubscriptionCents(tier: Tier): number {
  if (tier === 'standard') return DEFAULT_TIER_PRICE_CENTS.standard;
  if (tier === 'premium') return DEFAULT_TIER_PRICE_CENTS.premium;
  return 0;
}

/**
 * Whether the included-allowance boundary restricts serving for this account.
 *
 * Launch seam (plans/features/billing-payg.md): with PAYG disabled, allowance
 * exhaustion restricts serving. Once PAYG is validly enabled for the account
 * and tier, overage views may serve and accrue subject to the money spending
 * cap.
 */
export function allowanceRestrictsServing(
  tier: Tier,
  viewsThisPeriod: number,
  paygEnabled: boolean,
): boolean {
  return includedAllowanceExhausted(tier, viewsThisPeriod) && !paygActiveForTier(tier, paygEnabled);
}

/** Inputs for composing the two independent serving boundaries. */
export interface ServingRestrictionInputs {
  readonly tier: Tier;
  readonly viewsThisPeriod: number;
  readonly paygEnabled: boolean;
  /** Money-cap verdict already derived by {@link evaluateSpending}. */
  readonly spendingCapBlocked: boolean;
}

/**
 * Composes the included-allowance boundary with the owner-set money cap.
 * The boundaries are independent: either one blocks billable serving, and
 * enabled PAYG only lifts the allowance boundary — never the money cap.
 */
export function evaluateServingRestriction(
  inputs: ServingRestrictionInputs,
): ServingRestrictionStatus {
  const allowanceExhausted = includedAllowanceExhausted(inputs.tier, inputs.viewsThisPeriod);
  const allowanceRestricted = allowanceRestrictsServing(
    inputs.tier,
    inputs.viewsThisPeriod,
    inputs.paygEnabled,
  );
  return {
    allowanceExhausted,
    allowanceRestricted,
    spendingCapBlocked: inputs.spendingCapBlocked,
    billableUsageBlocked: allowanceRestricted || inputs.spendingCapBlocked,
  };
}

/** Inputs for the complete serving decision shared by the API and runtime. */
export interface ServingEvaluationInputs {
  readonly tier: Tier;
  readonly viewsThisPeriod: number;
  readonly paygEnabled: boolean;
  readonly paygCentsPerView: number;
  readonly spendingCapCents: number | null;
}

/** Accrued costs and the corresponding money-cap and serving decisions. */
export interface ServingEvaluation {
  readonly baseCents: number;
  readonly paygCents: number;
  readonly accruedCents: number;
  readonly spending: SpendingEvaluation;
  readonly restriction: ServingRestrictionStatus;
  readonly canServe: boolean;
}

/**
 * Derives accrued spend and composes both serving boundaries in one place.
 * Callers must pass the already entitlement-adjusted tier and PAYG state;
 * this function additionally prevents invalid Free-tier PAYG from accruing.
 */
export function evaluateServing(inputs: ServingEvaluationInputs): ServingEvaluation {
  const overage = overageViews(inputs.tier, inputs.viewsThisPeriod);
  const paygCents = paygActiveForTier(inputs.tier, inputs.paygEnabled)
    ? paygChargeCents(overage, inputs.paygCentsPerView)
    : 0;
  const baseCents = baseSubscriptionCents(inputs.tier);
  const accruedCents = baseCents + paygCents;
  const spending = evaluateSpending(
    { viewsThisPeriod: inputs.viewsThisPeriod, accruedCents },
    inputs.spendingCapCents,
    paygCents,
  );
  const restriction = evaluateServingRestriction({
    tier: inputs.tier,
    viewsThisPeriod: inputs.viewsThisPeriod,
    paygEnabled: inputs.paygEnabled,
    spendingCapBlocked: spending.billableUsageBlocked,
  });
  return {
    baseCents,
    paygCents,
    accruedCents,
    spending,
    restriction,
    canServe: !restriction.billableUsageBlocked,
  };
}

/**
 * Computes the PAYG charge in cents for a number of overage views.
 *
 * @param overage - Overage views (see {@link overageViews}).
 * @param centsPerView - Configured PAYG rate in cents per view.
 * @returns Charge in whole cents, rounded to avoid float drift.
 */
export function paygChargeCents(overage: number, centsPerView: number): number {
  // Malformed inputs (NaN/negative/non-finite) accrue no charge.
  if (!Number.isFinite(overage) || overage < 0) return 0;
  if (!Number.isFinite(centsPerView) || centsPerView < 0) return 0;
  return Math.round(overage * centsPerView);
}

/**
 * Parses a raw `PAYG_CENTS_PER_VIEW` env var value into the effective rate.
 *
 * Pure parser shared by the API worker and the widget-runtime worker so both
 * enforce the identical rate. Behavior contract: `parseFloat` of the raw
 * string (or empty string when unset); if the result is finite and >= 0 it is
 * used as-is, otherwise the safe default of 0.05 cents applies.
 *
 * @param value - Raw env var value, or `undefined` when unset.
 * @returns Effective PAYG rate in cents per view.
 */
export function parsePaygCentsPerView(value: string | undefined): number {
  const n = Number.parseFloat(value ?? '');
  return Number.isFinite(n) && n >= 0 ? n : 0.05;
}

/**
 * Evaluates an account's spending state against its cap.
 *
 * Spending cap covers subscription fees + PAYG charges. At 80%/90% the account
 * is warned; at 100% additional billable usage is blocked and the runtime
 * serves the restricted state.
 *
 * @param usage - Current period usage snapshot (views + accrued cents).
 * @param spendingCapCents - User-defined cap in cents, or `null` if unset.
 * @param unbilledCents - Accrued spend not yet reported/invoiced to Stripe.
 */
export function evaluateSpending(
  usage: UsageSnapshot,
  spendingCapCents: number | null,
  unbilledCents: number,
): SpendingEvaluation {
  const thresholdBillingDue = unbilledCents >= THRESHOLD_BILLING_CENTS;

  if (spendingCapCents === null || !Number.isFinite(spendingCapCents) || spendingCapCents <= 0) {
    return {
      state: 'ok',
      capFraction: null,
      billableUsageBlocked: false,
      thresholdBillingDue,
    };
  }

  const capFraction = usage.accruedCents / spendingCapCents;
  let state: SpendingState = 'ok';
  if (capFraction >= SPENDING_WARNING_THRESHOLDS.cap) {
    state = 'capped';
  } else if (capFraction >= SPENDING_WARNING_THRESHOLDS.warn90) {
    state = 'warn_90';
  } else if (capFraction >= SPENDING_WARNING_THRESHOLDS.warn80) {
    state = 'warn_80';
  }

  return {
    state,
    capFraction,
    billableUsageBlocked: state === 'capped',
    thresholdBillingDue,
  };
}

/**
 * Whether a money-cap evaluation alone permits billable content. Launch serving
 * decisions must compose this with {@link evaluateServingRestriction}; this
 * helper deliberately knows nothing about the included-view allowance.
 *
 * @returns `false` when the account is at its spending cap (serve restricted state).
 */
export function canServeBillableContent(evaluation: SpendingEvaluation): boolean {
  return !evaluation.billableUsageBlocked;
}
