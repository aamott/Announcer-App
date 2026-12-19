/**
 * Billing endpoint handlers.
 *
 * Reads/writes the `subscriptions` mirror in Supabase and performs the real
 * Stripe side effects via `@announceit/billing/stripe`. All spending decisions
 * use the pure logic in `@announceit/billing`. Stripe remains the source of
 * truth (plans/features/billing.md); the dashboard never computes billable usage.
 */
import Stripe from 'stripe';
import type {
  BillingStatus,
  ChangeSubscriptionRequest,
  Tier,
  UpdatePaygRequest,
} from '@announceit/types';
import {
  DEFAULT_TIER_PRICE_CENTS,
  paygCentsPerView,
  PAYG_CENTS_PER_THOUSAND,
  TIER_LIMITS,
  TIERS,
} from '@announceit/types';
import {
  entitledTier,
  evaluateServing,
  isPaygActivated,
  resolveUsagePeriodStartIso,
} from '@announceit/billing';
import { getOwnerBillingUsage } from '@announceit/billing/usage';
import {
  changeSubscriptionTier,
  createStripe,
  resolveTierPrices,
} from '@announceit/billing/stripe';
import type { Env } from './env.js';
import { PostgrestError } from './postgrest.js';
import { reconcileSubscription } from './stripeMirror.js';
import {
  ensureSubscription,
  getSubscription,
  updateSubscription,
  updateSubscriptionForStripeSubscription,
  updatePaygForCurrentPeriod,
  type SubscriptionRow,
} from './supabase.js';

/** Builds the billing status for a user from the subscription mirror + usage. */
export async function buildStatus(env: Env, userId: string): Promise<BillingStatus> {
  return buildStatusForSubscription(env, userId, await getSubscription(env, userId));
}

async function buildStatusForSubscription(
  env: Env,
  userId: string,
  sub: SubscriptionRow | null,
): Promise<BillingStatus> {
  const tier: Tier = sub?.tier ?? 'free';
  // The mirrored tier says which price Stripe last confirmed, but entitlement
  // depends on subscription status. Every allowance, PAYG, and accrued-cost
  // figure below uses the effective tier so the API agrees with the edge.
  const effectiveTier = entitledTier(tier, sub?.status);
  const periodStart = resolveUsagePeriodStartIso({
    effectiveTier,
    currentPeriodStart: sub?.current_period_start ?? null,
  });

  const paygActivated = isPaygActivated(env.PAYG_ACTIVATED);
  const usage = await getOwnerBillingUsage(
    env.SUPABASE_URL,
    env.SUPABASE_SERVICE_ROLE_KEY,
    userId,
    periodStart,
    sub?.payg_consented_at && sub.stripe_subscription_id,
  );
  const viewsThisPeriod = usage.views;
  const paygEnabled = paygActivated && Boolean(sub?.payg_enabled);
  const spendingCapCents = sub?.spending_cap_cents ?? null;
  const { baseCents, paygCents, accruedCents, spending, restriction } = evaluateServing({
    tier: effectiveTier,
    viewsThisPeriod,
    paygEnabled: paygEnabled && usage.acceptingViews,
    meteredPaygCents: usage.cents,
    paygCentsPerView: paygCentsPerView(effectiveTier),
    spendingCapCents,
  });

  return {
    tier,
    status: sub?.status ?? 'active',
    checkoutAvailable: env.HOSTED_BILLING_ENABLED === 'true',
    hasBillingAccount: Boolean(sub?.stripe_customer_id),
    checkoutPendingTier:
      sub?.stripe_checkout_attempt && sub.stripe_checkout_attempt.expiresAt > Date.now() / 1000
        ? sub.stripe_checkout_attempt.tier
        : null,
    paygEnabled,
    paygAvailable:
      paygActivated &&
      TIER_LIMITS[effectiveTier].paygAvailable &&
      sub?.status === 'active' &&
      Boolean(sub.stripe_subscription_id),
    paygCentsPerThousand: PAYG_CENTS_PER_THOUSAND[effectiveTier],
    spendingCapCents,
    includedViews: TIER_LIMITS[effectiveTier].includedMonthlyViews,
    viewsThisPeriod,
    baseCents,
    paygCents,
    accruedCents,
    spending,
    servingRestriction: restriction,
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
  if (body.enabled && !isPaygActivated(env.PAYG_ACTIVATED)) {
    return { status: 403, message: 'Pay as you go is not currently available.' };
  }

  const sub = await ensureSubscription(env, userId);
  const tier: Tier = entitledTier(sub.tier, sub.status);

  if (body.enabled && !TIER_LIMITS[tier].paygAvailable) {
    return badRequest(`PAYG is not available on the ${tier} tier.`);
  }
  if (body.spendingCapCents !== null) {
    if (
      !Number.isInteger(body.spendingCapCents) ||
      body.spendingCapCents <= 0 ||
      body.spendingCapCents > 2_147_483_647
    ) {
      return badRequest('spendingCapCents must be a positive integer or null.');
    }
  }
  if (body.enabled && body.spendingCapCents === null) {
    return badRequest('A spending cap is required to enable PAYG.');
  }

  if (body.enabled) {
    if (
      tier === 'free' ||
      sub.status !== 'active' ||
      !sub.stripe_subscription_id ||
      !sub.stripe_customer_id
    ) {
      return badRequest('PAYG requires an active paid subscription.');
    }
    if (body.spendingCapCents === null || body.spendingCapCents <= DEFAULT_TIER_PRICE_CENTS[tier]) {
      return badRequest('The spending cap must exceed the monthly plan price.');
    }
    if ((!sub.payg_enabled || !sub.payg_consented_at) && body.acceptTerms !== true) {
      return badRequest('Confirm the PAYG rate and spending cap to continue.');
    }
  }

  const patch = {
    payg_enabled: body.enabled,
    spending_cap_cents: body.spendingCapCents,
    ...(body.enabled && !sub.payg_enabled ? { payg_consented_at: new Date().toISOString() } : {}),
  };
  try {
    const updated = body.enabled
      ? await updatePaygForCurrentPeriod(env, sub, patch)
      : await updateSubscription(env, userId, patch);
    if (!updated) return { status: 409, message: 'Subscription changed. Refresh and try again.' };
    return await buildStatusForSubscription(env, userId, updated);
  } catch (error) {
    if (error instanceof PostgrestError && error.body.includes('payg_cap_below_accrued')) {
      return badRequest('The spending cap must cover the total already accrued this period.');
    }
    if (error instanceof PostgrestError && error.body.includes('payg_cycle_terms_changed')) {
      return { status: 409, message: 'You can re-enable PAYG at the new plan rate after renewal.' };
    }
    throw error;
  }
}

/** Changes an existing Stripe subscription. Initial purchases use hosted Checkout. */
export async function changeSubscription(
  env: Env,
  userId: string,
  body: ChangeSubscriptionRequest,
): Promise<BillingStatus | HandlerError> {
  if (!body || !TIERS.includes(body.tier)) return badRequest('Unknown tier.');

  const sub = await ensureSubscription(env, userId);
  const stripe = createStripe(env.STRIPE_SECRET_KEY);

  // Downgrade to free: cancel any active Stripe subscription, keep the customer.
  if (body.tier === 'free') {
    if (sub.stripe_subscription_id) {
      try {
        await stripe.subscriptions.cancel(sub.stripe_subscription_id);
      } catch (error) {
        // Stripe returns this exact error when cancellation already happened.
        if (
          !(error instanceof Stripe.errors.StripeInvalidRequestError) ||
          error.statusCode !== 404 ||
          error.code !== 'resource_missing'
        ) {
          throw error;
        }
      }
    }
    const updated = await updateSubscriptionForStripeSubscription(
      env,
      userId,
      sub.stripe_subscription_id,
      { tier: 'free', status: 'active', stripe_subscription_id: null, payg_enabled: false },
    );
    if (updated) return buildStatusForSubscription(env, userId, updated);

    // A cancellation webhook may have already applied the same downgrade.
    // Never overwrite a replacement subscription created in the meantime.
    const current = await getSubscription(env, userId);
    if (
      !current ||
      current.stripe_subscription_id !== null ||
      current.tier !== 'free' ||
      current.payg_enabled
    ) {
      return { status: 409, message: 'Subscription changed. Refresh and try again.' };
    }
    return buildStatusForSubscription(env, userId, current);
  }

  if (!sub.stripe_subscription_id) {
    return { status: 409, message: 'Start Checkout to purchase a paid plan.' };
  }
  if (sub.status !== 'active') {
    return { status: 409, message: 'Resolve your payment before changing plans.' };
  }
  if (sub.tier === body.tier) return buildStatusForSubscription(env, userId, sub);
  if (sub.payg_enabled) {
    return { status: 409, message: 'Turn off PAYG before changing your paid plan.' };
  }
  const priceId = (await resolveTierPrices(stripe))[body.tier];
  const stripeSub = await changeSubscriptionTier(stripe, sub.stripe_subscription_id, priceId);
  const { updated } = await reconcileSubscription(env, stripe, sub, stripeSub);
  if (!updated) return { status: 409, message: 'Subscription changed. Refresh and try again.' };
  return buildStatusForSubscription(env, userId, updated);
}
