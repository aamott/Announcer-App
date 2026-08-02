/**
 * Billing decision shapes shared between the pure logic in `@announceit/billing`,
 * the billing UI, and the widget runtime. These are decisions DERIVED from usage;
 * Stripe remains the billing source of truth (see `plans/features/billing.md`).
 */
import type { Tier } from './tiers.js';
import type { SubscriptionStatus } from './models.js';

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

/**
 * Billing status returned by the API `/billing/status` endpoint and rendered by
 * the dashboard Billing UI. Monetary fields are in whole cents.
 */
export interface BillingStatus {
  readonly tier: Tier;
  readonly status: SubscriptionStatus;
  readonly paygEnabled: boolean;
  /** Whether the current tier permits PAYG at all. */
  readonly paygAvailable: boolean;
  readonly spendingCapCents: number | null;
  readonly includedViews: number;
  readonly viewsThisPeriod: number;
  /** Subscription base cost this period. */
  readonly baseCents: number;
  /** Estimated PAYG charge this period (informational; Stripe is source of truth). */
  readonly paygCents: number;
  /** baseCents + paygCents. */
  readonly accruedCents: number;
  readonly spending: SpendingEvaluation;
  readonly currentPeriodEnd: string;
}

/** Request body for enabling/disabling PAYG and setting a spending cap. */
export interface UpdatePaygRequest {
  readonly enabled: boolean;
  readonly spendingCapCents: number | null;
}

/** Request body for changing the subscription tier. */
export interface ChangeSubscriptionRequest {
  readonly tier: Tier;
}
