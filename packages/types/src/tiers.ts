/**
 * Subscription tiers and their Phase 1 limits.
 *
 * Source of truth: `plan docs/04_BILLING_AND_PAYG.MD` and
 * `plan docs/02_AUTH_AND_PERMISSIONS.MD`.
 *
 * NOTE: Stripe is the billing source of truth. These constants drive UI gating
 * and pure decision logic only; they never replace Stripe for billable usage.
 */
export const TIERS = ['free', 'standard', 'premium'] as const;

export type Tier = (typeof TIERS)[number];

/** `null` denotes "unlimited". */
export interface TierLimits {
  /** Maximum number of widgets the account may own. */
  readonly maxWidgets: number;
  /** Maximum collaborators per widget (owner is NOT counted). `null` = unlimited. */
  readonly maxCollaborators: number | null;
  /** Whether pay-as-you-go can be enabled for this tier. */
  readonly paygAvailable: boolean;
  /** Monthly included widget views before overage/PAYG applies. */
  readonly includedMonthlyViews: number;
}

/**
 * Phase 1 tier limit table. Keep in sync with `04_BILLING_AND_PAYG.MD`.
 * `includedMonthlyViews` values are placeholders ("View limits are configurable")
 * and should be sourced from billing config at runtime where available.
 */
export const TIER_LIMITS: Record<Tier, TierLimits> = {
  free: {
    maxWidgets: 2,
    maxCollaborators: 1,
    paygAvailable: false,
    includedMonthlyViews: 10_000,
  },
  standard: {
    maxWidgets: 5,
    maxCollaborators: 5,
    paygAvailable: true,
    includedMonthlyViews: 100_000,
  },
  premium: {
    maxWidgets: 10,
    maxCollaborators: null,
    paygAvailable: true,
    includedMonthlyViews: 1_000_000,
  },
};

/** $5.00 threshold-billing trigger, expressed in cents to avoid float drift. */
export const THRESHOLD_BILLING_CENTS = 500;

/**
 * Default monthly subscription amounts in cents (placeholders; tune for launch).
 * Free is implicitly 0. Used for UI display and accrued-spend estimates.
 */
export const DEFAULT_TIER_PRICE_CENTS = { standard: 900, premium: 2900 } as const;

/** Spending-cap warning thresholds as fractions of the configured cap. */
export const SPENDING_WARNING_THRESHOLDS = {
  warn80: 0.8,
  warn90: 0.9,
  cap: 1.0,
} as const;
