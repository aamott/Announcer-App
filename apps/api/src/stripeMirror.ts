import type Stripe from 'stripe';
import { mapStripeStatus } from '@announceit/billing';
import type { Tier } from '@announceit/types';
import type { Env } from './env.js';
import { updateSubscriptionForStripeSubscription, type SubscriptionRow } from './supabase.js';

interface SubscriptionTierSource {
  readonly items?: {
    readonly data?: ReadonlyArray<{
      readonly price?: {
        readonly lookup_key?: string | null;
        readonly metadata?: Record<string, string>;
      } | null;
    }>;
  };
}

/** Derives the tier from a subscription's price lookup key / metadata. */
export function tierFromSubscription(sub: SubscriptionTierSource): Tier | null {
  const price = sub.items?.data?.[0]?.price;
  if (!price) return null;
  const lookupKey = price.lookup_key ?? '';
  const metaTier = price.metadata?.announceit_tier;
  if (lookupKey.includes('premium') || metaTier === 'premium') return 'premium';
  if (lookupKey.includes('standard') || metaTier === 'standard') return 'standard';
  return null;
}

function unixToIso(seconds: number | null | undefined): string | undefined {
  if (!seconds) return undefined;
  return new Date(seconds * 1000).toISOString();
}

/**
 * Mirrors the current Stripe subscription state into the local `subscriptions`
 * table. Naturally idempotent: the same input always produces the same write.
 *
 * Tier mirroring rule (security-hardening): the paid tier is only written when
 * Stripe reports the subscription as active/trialing — i.e. payment actually
 * confirmed. A canceled subscription mirrors down to the free tier. Other
 * non-active states (incomplete, past_due) update the status but keep the
 * previously mirrored tier; entitlement enforcement on non-active statuses is
 * downstream (widget-runtime) — see plans/features/billing.md.
 */
export async function reconcileSubscription(
  env: Env,
  row: SubscriptionRow,
  sub: Stripe.Subscription,
  paidCheckoutId?: string,
): Promise<SubscriptionRow | null> {
  const customerId = expandableObjectId(sub.customer);
  if (row.stripe_customer_id && row.stripe_customer_id !== customerId) return null;
  const attemptId = row.stripe_checkout_attempt?.id ?? null;
  const checkoutId = sub.metadata?.announceit_checkout_id ?? null;
  const status = mapStripeStatus(sub.status);
  // A terminal subscription cannot attach to an empty mirror.
  if (row.stripe_subscription_id === null) {
    if (status === 'canceled' || attemptId !== checkoutId) return null;
    // Some delayed payment methods can activate Stripe's subscription before
    // the initial payment settles. Only a paid Checkout can grant access.
    if (checkoutId && paidCheckoutId !== checkoutId) return null;
  } else if (row.stripe_subscription_id !== sub.id) {
    return null;
  }
  const priceTier = tierFromSubscription(sub);
  if (row.stripe_checkout_attempt && priceTier !== row.stripe_checkout_attempt.tier) return null;

  const patch: Partial<Omit<SubscriptionRow, 'user_id'>> = {
    status,
    stripe_customer_id: customerId,
    ...(attemptId ? { stripe_checkout_attempt: null } : {}),
    stripe_subscription_id: status === 'canceled' ? null : sub.id,
  };
  if (status === 'active' && priceTier) {
    patch.tier = priceTier;
    if (priceTier !== row.tier) patch.payg_enabled = false;
  } else if (status === 'canceled') {
    patch.tier = 'free';
    patch.payg_enabled = false;
  }

  // Stripe's current API puts the billing-period timestamps on the items.
  const subscriptionItem = sub.items.data[0];
  const periodStart = unixToIso(subscriptionItem?.current_period_start);
  const periodEnd = unixToIso(subscriptionItem?.current_period_end);
  if (periodStart) patch.current_period_start = periodStart;
  if (periodEnd) patch.current_period_end = periodEnd;

  return updateSubscriptionForStripeSubscription(
    env,
    row.user_id,
    row.stripe_subscription_id,
    patch,
    row.stripe_subscription_id === null && row.stripe_checkout_attempt !== undefined
      ? attemptId
      : undefined,
  );
}

/** Reads the id from a Stripe expandable reference represented as a string or object. */
export function expandableObjectId(value: unknown): string | null {
  if (typeof value === 'string') return value || null;
  if (typeof value !== 'object' || value === null || !('id' in value)) return null;
  return typeof value.id === 'string' && value.id ? value.id : null;
}
