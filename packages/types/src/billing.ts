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
  /** Fraction of the money cap consumed (0..1+), or `null` when no cap is set. */
  readonly capFraction: number | null;
  /** Whether the owner-set money spending cap blocks additional billable usage. */
  readonly billableUsageBlocked: boolean;
  /** Whether accrued unbilled spend has crossed the $5.00 threshold. */
  readonly thresholdBillingDue: boolean;
}

/**
 * Composite serving restriction derived from the included-view allowance and
 * the independent owner-set money spending cap. Either boundary can block;
 * the composite boolean is the runtime/dashboard serving verdict.
 */
export interface ServingRestrictionStatus {
  /** Whether usage has reached the tier's included monthly view allowance. */
  readonly allowanceExhausted: boolean;
  /** Whether allowance exhaustion blocks serving because PAYG is not active. */
  readonly allowanceRestricted: boolean;
  /** Whether the owner-set money spending cap blocks serving. */
  readonly spendingCapBlocked: boolean;
  /** Whether either independent boundary blocks additional billable serving. */
  readonly billableUsageBlocked: boolean;
}

/**
 * Billing status returned by the API `/billing/status` endpoint and rendered by
 * the dashboard Billing UI. Monetary fields are in whole cents.
 */
export interface BillingStatus {
  readonly tier: Tier;
  readonly status: SubscriptionStatus;
  readonly checkoutAvailable?: boolean;
  readonly hasBillingAccount?: boolean;
  readonly checkoutPendingTier?: PaidTier | null;
  readonly paygEnabled: boolean;
  /** Whether the current tier permits PAYG at all. */
  readonly paygAvailable: boolean;
  readonly paygCentsPerThousand?: number;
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
  /** Composite serving verdict for the allowance and money-cap boundaries. */
  readonly servingRestriction: ServingRestrictionStatus;
  readonly currentPeriodEnd: string;
}

/** Request body for enabling/disabling PAYG and setting a spending cap. */
export interface UpdatePaygRequest {
  readonly enabled: boolean;
  readonly acceptTerms?: boolean;
  readonly spendingCapCents: number | null;
}

/** Request body for changing the subscription tier. */
export interface ChangeSubscriptionRequest {
  readonly tier: Tier;
}

export type PaidTier = Exclude<Tier, 'free'>;

export interface BillingRedirect {
  readonly url: string;
}
