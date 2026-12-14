/**
 * Subscription tiers and their Phase 1 limits.
 *
 * Source of truth: `plans/features/billing.md` and
 * `plans/features/auth.md`.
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
 * Phase 1 tier limit table. Keep in sync with `plans/features/billing.md`.
 * Standard costs $0.40 per 1,000 included views and Premium costs $0.20.
 * The overage rate for each paid tier is higher than its included rate.
 */
export const TIER_LIMITS: Record<Tier, TierLimits> = {
  free: {
    maxWidgets: 1,
    maxCollaborators: 1,
    paygAvailable: false,
    includedMonthlyViews: 1_000,
  },
  standard: {
    maxWidgets: 5,
    maxCollaborators: 5,
    paygAvailable: true,
    includedMonthlyViews: 25_000,
  },
  premium: {
    maxWidgets: 10,
    maxCollaborators: null,
    paygAvailable: true,
    includedMonthlyViews: 100_000,
  },
};

/** $5.00 threshold-billing trigger, expressed in cents to avoid float drift. */
export const THRESHOLD_BILLING_CENTS = 500;

/**
 * Default monthly subscription amounts in cents. Free is implicitly 0.
 * Used for UI display, Stripe provisioning, and accrued-spend estimates.
 */
export const DEFAULT_TIER_PRICE_CENTS = { standard: 1000, premium: 2000 } as const;

/** Whole cents per 1,000 overage views. The Free tier cannot opt in. */
export const PAYG_CENTS_PER_THOUSAND = { free: 0, standard: 75, premium: 50 } as const;

export function paygCentsPerView(tier: Tier): number {
  return PAYG_CENTS_PER_THOUSAND[tier] / 1_000;
}

/** Spending-cap warning thresholds as fractions of the configured cap. */
export const SPENDING_WARNING_THRESHOLDS = {
  warn80: 0.8,
  warn90: 0.9,
  cap: 1.0,
} as const;
