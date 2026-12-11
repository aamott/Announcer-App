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
import { TIER_LIMITS, TIERS } from '@announceit/types';
import {
  baseSubscriptionCents,
  entitledPaygEnabled,
  entitledTier,
  evaluateServing,
  evaluateSpending,
  mapStripeStatus,
  overageViews,
  paygActiveForTier,
  paygChargeCents,
  resolveUsagePeriodStartIso,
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

/** Builds the billing status for a user from the subscription mirror + usage. */
export async function buildStatus(env: Env, userId: string): Promise<BillingStatus> {
  const sub = await getSubscription(env, userId);
  const tier: Tier = sub?.tier ?? 'free';
  // The mirrored tier says which price Stripe last confirmed, but entitlement
  // depends on subscription status. Every allowance, PAYG, and accrued-cost
  // figure below uses the effective tier so the API agrees with the edge.
  const effectiveTier = entitledTier(tier, sub?.status);
  const periodStart = resolveUsagePeriodStartIso({
    effectiveTier,
    currentPeriodStart: sub?.current_period_start ?? null,
  });

  const widgetIds = await getOwnedWidgetIds(env, userId);
  const viewsThisPeriod = await sumViewsSince(env, widgetIds, periodStart);

  const overage = overageViews(effectiveTier, viewsThisPeriod);
  const paygEnabled = sub?.payg_enabled ?? false;
  const effectivePaygEnabled = entitledPaygEnabled(paygEnabled, sub?.status);
  const rateCentsPerView = paygCentsPerView(env);
  const paygCents = paygActiveForTier(effectiveTier, effectivePaygEnabled)
    ? paygChargeCents(overage, rateCentsPerView)
    : 0;
  const baseCents = baseSubscriptionCents(effectiveTier);
  const accruedCents = baseCents + paygCents;

  const spending = evaluateSpending(
    { viewsThisPeriod, accruedCents },
    sub?.spending_cap_cents ?? null,
    paygCents,
  );
  // Compose the serving verdict from exactly the same effective entitlement
  // inputs used for the display/accrued figures above.
  const servingRestriction = evaluateServing({
    tier: effectiveTier,
    viewsThisPeriod,
    paygEnabled: effectivePaygEnabled,
    paygCentsPerView: rateCentsPerView,
    spendingCapCents: sub?.spending_cap_cents ?? null,
  }).restriction;

  return {
    tier,
    status: sub?.status ?? 'active',
    paygEnabled,
    paygAvailable: TIER_LIMITS[effectiveTier].paygAvailable,
    spendingCapCents: sub?.spending_cap_cents ?? null,
    includedViews: TIER_LIMITS[effectiveTier].includedMonthlyViews,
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
  if (!body || typeof body.enabled !== 'boolean') {
    return badRequest('enabled must be a boolean.');
  }

  const sub = await ensureSubscription(env, userId);
  const tier: Tier = entitledTier(sub.tier, sub.status);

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
  if (!body || !TIERS.includes(body.tier)) return badRequest('Unknown tier.');

  const sub = await ensureSubscription(env, userId);
  const stripe = createStripe(env.STRIPE_SECRET_KEY);
  const isTestMode =
    env.STRIPE_SECRET_KEY.startsWith('sk_test_') || env.STRIPE_SECRET_KEY.startsWith('rk_test_');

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
  const stripeSub = sub.stripe_subscription_id
    ? await changeSubscriptionTier(stripe, sub.stripe_subscription_id, priceId)
    : await createSubscription(stripe, customer.id, priceId);
  const mirroredStatus = mapStripeStatus(stripeSub.status);
  const active = mirroredStatus === 'active';

  const patch: Partial<Omit<SubscriptionRow, 'user_id'>> = {
    stripe_customer_id: customer.id,
    ...(sub.stripe_subscription_id ? {} : { stripe_subscription_id: stripeSub.id }),
    status: mirroredStatus,
    ...(active ? { tier: body.tier } : {}),
  };

  await updateSubscription(env, userId, patch);
  return buildStatus(env, userId);
}
