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
import type { SpendingEvaluation, SpendingState, Tier, UsageSnapshot } from '@announceit/types';
import {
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
  return Math.max(0, viewsThisPeriod - includedViews(tier));
}

/**
 * Computes the PAYG charge in cents for a number of overage views.
 *
 * @param overage - Overage views (see {@link overageViews}).
 * @param centsPerView - Configured PAYG rate in cents per view.
 * @returns Charge in whole cents, rounded to avoid float drift.
 */
export function paygChargeCents(overage: number, centsPerView: number): number {
  return Math.round(overage * centsPerView);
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

  if (spendingCapCents === null || spendingCapCents <= 0) {
    return {
      state: 'ok',
      capFraction: null,
      billableUsageBlocked: false,
      thresholdBillingDue,
    };
  }

  const capFraction = usage.accruedCents / spendingCapCents;
  const state: SpendingState =
    capFraction >= SPENDING_WARNING_THRESHOLDS.cap
      ? 'capped'
      : capFraction >= SPENDING_WARNING_THRESHOLDS.warn90
        ? 'warn_90'
        : capFraction >= SPENDING_WARNING_THRESHOLDS.warn80
          ? 'warn_80'
          : 'ok';

  return {
    state,
    capFraction,
    billableUsageBlocked: state === 'capped',
    thresholdBillingDue,
  };
}

/**
 * Whether the widget runtime should serve content for this account.
 *
 * @returns `false` when the account is at its spending cap (serve restricted state).
 */
export function canServeBillableContent(evaluation: SpendingEvaluation): boolean {
  return !evaluation.billableUsageBlocked;
}
