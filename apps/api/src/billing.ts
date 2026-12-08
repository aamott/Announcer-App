/**
 * Billing endpoint handlers.
 *
 * Reads/writes the `subscriptions` mirror in Supabase and performs the real
 * Stripe side effects via `@announceit/billing/stripe`. All spending decisions
 * use the pure logic in `@announceit/billing`. Stripe remains the source of
 * truth (plans/features/billing.md); the dashboard never computes billable usage.
 */
import type {
  BillingStatus,
  ChangeSubscriptionRequest,
  Tier,
  UpdatePaygRequest,
} from '@announceit/types';
import { DEFAULT_TIER_PRICE_CENTS, TIER_LIMITS, TIERS } from '@announceit/types';
import {
  entitledPaygEnabled,
  entitledTier,
  evaluateServing,
  evaluateSpending,
  overageViews,
  paygActiveForTier,
  paygChargeCents,
} from '@announceit/billing';
import {
  attachTestCard,
  changeSubscriptionTier,
  createStripe,
  createSubscription,
  ensureCustomer,
  ensureTierPrices,
} from '@announceit/billing/stripe';
import type { Env } from './env.js';
import { paygCentsPerView } from './env.js';
import {
  ensureSubscription,
  getOwnedWidgetIds,
  getSubscription,
  sumViewsSince,
  updateSubscription,
  type SubscriptionRow,
} from './supabase.js';

/** Base subscription cost for a tier (free = 0). */
function baseCentsForTier(tier: Tier): number {
  if (tier === 'standard') return DEFAULT_TIER_PRICE_CENTS.standard;
  if (tier === 'premium') return DEFAULT_TIER_PRICE_CENTS.premium;
  return 0;
}

/** Builds the billing status for a user from the subscription mirror + usage. */
export async function buildStatus(env: Env, userId: string): Promise<BillingStatus> {
  const sub = await getSubscription(env, userId);
  const tier: Tier = sub?.tier ?? 'free';
  const periodStart = sub?.current_period_start ?? new Date(0).toISOString();

  const widgetIds = await getOwnedWidgetIds(env, userId);
  const viewsThisPeriod = await sumViewsSince(env, widgetIds, periodStart);

  const overage = overageViews(tier, viewsThisPeriod);
  const paygEnabled = sub?.payg_enabled ?? false;
  const rateCentsPerView = paygCentsPerView(env);
  const paygCents = paygActiveForTier(tier, paygEnabled)
    ? paygChargeCents(overage, rateCentsPerView)
    : 0;
  const baseCents = baseCentsForTier(tier);
  const accruedCents = baseCents + paygCents;

  const spending = evaluateSpending(
    { viewsThisPeriod, accruedCents },
    sub?.spending_cap_cents ?? null,
    paygCents,
  );
  // Display figures mirror the subscription row, but the serving verdict must
  // match the edge: re-apply subscription-status entitlement before composing
  // the allowance and money-cap boundaries.
  const servingRestriction = evaluateServing({
    tier: entitledTier(tier, sub?.status),
    viewsThisPeriod,
    paygEnabled: entitledPaygEnabled(paygEnabled, sub?.status),
    paygCentsPerView: rateCentsPerView,
    spendingCapCents: sub?.spending_cap_cents ?? null,
  }).restriction;

  return {
    tier,
    status: sub?.status ?? 'active',
    paygEnabled,
    paygAvailable: TIER_LIMITS[tier].paygAvailable,
    spendingCapCents: sub?.spending_cap_cents ?? null,
    includedViews: TIER_LIMITS[tier].includedMonthlyViews,
    viewsThisPeriod,
    baseCents,
    paygCents,
    accruedCents,
    spending,
    servingRestriction,
    currentPeriodEnd: sub?.current_period_end ?? new Date().toISOString(),
  };
}

export interface HandlerError {
  readonly status: number;
  readonly message: string;
}

function badRequest(message: string): HandlerError {
  return { status: 400, message };
}

/** Validates and applies a PAYG enable/disable + spending-cap change. */
export async function updatePayg(
  env: Env,
  userId: string,
  body: UpdatePaygRequest,
): Promise<BillingStatus | HandlerError> {
  const sub = await ensureSubscription(env, userId);
  const tier: Tier = sub.tier;

  if (body.enabled && !TIER_LIMITS[tier].paygAvailable) {
    return badRequest(`PAYG is not available on the ${tier} tier.`);
  }
  if (body.spendingCapCents !== null) {
    if (!Number.isInteger(body.spendingCapCents) || body.spendingCapCents <= 0) {
      return badRequest('spendingCapCents must be a positive integer or null.');
    }
  }
  if (body.enabled && body.spendingCapCents === null) {
    return badRequest('A spending cap is required to enable PAYG.');
  }

  await updateSubscription(env, userId, {
    payg_enabled: body.enabled,
    spending_cap_cents: body.spendingCapCents,
  });
  return buildStatus(env, userId);
}

/** Creates or changes the Stripe subscription for a tier and mirrors it. */
export async function changeSubscription(
  env: Env,
  userId: string,
  userEmail: string | null,
  body: ChangeSubscriptionRequest,
): Promise<BillingStatus | HandlerError> {
  if (!TIERS.includes(body.tier)) return badRequest('Unknown tier.');

  const sub = await ensureSubscription(env, userId);
  const stripe = createStripe(env.STRIPE_SECRET_KEY);
  const isTestMode = env.STRIPE_SECRET_KEY.includes('test');

  // Downgrade to free: cancel any active Stripe subscription, keep the customer.
  if (body.tier === 'free') {
    if (sub.stripe_subscription_id) {
      await stripe.subscriptions.cancel(sub.stripe_subscription_id);
    }
    await updateSubscription(env, userId, {
      tier: 'free',
      status: 'active',
      stripe_subscription_id: null,
      payg_enabled: false,
    });
    return buildStatus(env, userId);
  }

  const customer = await ensureCustomer(stripe, {
    customerId: sub.stripe_customer_id,
    email: userEmail,
  });
  // TEST MODE: attach a card so the subscription activates immediately. In
  // production this is replaced by a Stripe Checkout/Elements confirmation flow.
  if (isTestMode) await attachTestCard(stripe, customer.id);

  const prices = await ensureTierPrices(stripe);
  const priceId = body.tier === 'standard' ? prices.standard : prices.premium;

  // SECURITY: mirror the tier ONLY when Stripe confirms the subscription is
  // active (payment collected / payment method on file). With no card attached,
  // Stripe creates the subscription as `incomplete`; mirroring the paid tier at
  // that point would grant the tier before payment. When payment later completes,
  // the Stripe webhook (POST /billing/webhook) reconciles the tier. Test mode
  // attaches a test card above, so test subscriptions activate immediately.
  const patch: Partial<Omit<SubscriptionRow, 'user_id'>> = {
    stripe_customer_id: customer.id,
  };

  const stripeActive = (status: string) => status === 'active' || status === 'trialing';

  if (sub.stripe_subscription_id) {
    const updated = await changeSubscriptionTier(stripe, sub.stripe_subscription_id, priceId);
    patch.status = stripeActive(updated.status) ? 'active' : 'incomplete';
    if (stripeActive(updated.status)) patch.tier = body.tier;
  } else {
    const created = await createSubscription(stripe, customer.id, priceId);
    patch.stripe_subscription_id = created.id;
    patch.status = stripeActive(created.status) ? 'active' : 'incomplete';
    if (stripeActive(created.status)) patch.tier = body.tier;
  }

  await updateSubscription(env, userId, patch);
  return buildStatus(env, userId);
}
