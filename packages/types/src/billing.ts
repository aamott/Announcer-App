/**
 * Billing decision shapes shared between the pure logic in `@announceit/billing`,
 * the billing UI, and the widget runtime. These are decisions DERIVED from usage;
 * Stripe remains the billing source of truth (see `04_BILLING_AND_PAYG.MD`).
 */

/** Where an account sits relative to its spending cap. */
export type SpendingState = 'ok' | 'warn_80' | 'warn_90' | 'capped';

export interface UsageSnapshot {
  /** Views consumed in the current billing period. */
  readonly viewsThisPeriod: number;
  /** Accrued spend in cents this period (subscription + PAYG estimate). */
  readonly accruedCents: number;
}

export interface SpendingEvaluation {
  readonly state: SpendingState;
  /** Fraction of the cap consumed (0..1+), or `null` when no cap is set. */
  readonly capFraction: number | null;
  /** Whether the runtime should stop serving additional billable content. */
  readonly billableUsageBlocked: boolean;
  /** Whether accrued unbilled spend has crossed the $5.00 threshold. */
  readonly thresholdBillingDue: boolean;
}
