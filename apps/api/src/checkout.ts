import Stripe from 'stripe';
import type { BillingRedirect, ChangeSubscriptionRequest, PaidTier } from '@announceit/types';
import { mapStripeStatus } from '@announceit/billing';
import { createStripe, resolveTierPrices } from '@announceit/billing/stripe';
import type { HandlerError } from './billing.js';
import { dashboardUrl, type Env } from './env.js';
import { expandableObjectId, reconcileSubscription } from './stripeMirror.js';
import {
  ensureSubscription,
  getSubscription,
  updateSubscriptionForStripeSubscription,
  type CheckoutAttempt,
  type SubscriptionRow,
} from './supabase.js';

const CHECKOUT_LIFETIME_SECONDS = 45 * 60;
// Stripe requires at least 30 minutes between creation and the fixed expiry.
const MINIMUM_CREATION_WINDOW_SECONDS = 31 * 60;
const unavailable = { status: 503, message: 'Online billing is temporarily unavailable.' };
const subscriptionExists = {
  status: 409,
  message: 'A subscription already exists. Refresh billing to manage it.',
};
const checkoutBusy = { status: 409, message: 'Checkout is being prepared. Try again shortly.' };

function nowSeconds(): number {
  return Math.floor(Date.now() / 1000);
}

function billingUrl(env: Env): string {
  return `${dashboardUrl(env)}/billing`;
}

async function findSession(
  stripe: Stripe,
  customerId: string,
  attempt: CheckoutAttempt,
): Promise<Stripe.Checkout.Session | null> {
  if (attempt.sessionId) return stripe.checkout.sessions.retrieve(attempt.sessionId);

  // Recovery for an interrupted create after its idempotent retry window.
  const sessions = stripe.checkout.sessions.list({
    customer: customerId,
    created: { gte: attempt.expiresAt - CHECKOUT_LIFETIME_SECONDS - 60, lte: attempt.expiresAt },
    limit: 10,
  });
  for await (const session of sessions) {
    if (session.client_reference_id === attempt.id) return session;
  }
  return null;
}

async function createSession(
  env: Env,
  stripe: Stripe,
  row: SubscriptionRow,
  attempt: CheckoutAttempt,
): Promise<BillingRedirect | HandlerError> {
  let customerId = row.stripe_customer_id;
  if (!customerId) {
    const customer = await stripe.customers.create(
      { metadata: { announceit_user_id: row.user_id } },
      { idempotencyKey: `announceit-customer:${attempt.id}` },
    );
    const updated = await updateSubscriptionForStripeSubscription(
      env,
      row.user_id,
      null,
      { stripe_customer_id: customer.id },
      attempt.id,
    );
    if (!updated) return checkoutBusy;
    customerId = customer.id;
  }
  if (attempt.expiresAt - nowSeconds() < MINIMUM_CREATION_WINDOW_SECONDS) return checkoutBusy;

  const session = await stripe.checkout.sessions.create(
    {
      mode: 'subscription',
      customer: customerId,
      line_items: [{ price: attempt.priceId, quantity: 1 }],
      client_reference_id: attempt.id,
      subscription_data: {
        billing_mode: { type: 'classic' },
        metadata: { announceit_checkout_id: attempt.id },
      },
      expires_at: attempt.expiresAt,
      success_url: `${attempt.returnUrl}?checkout=success`,
      cancel_url: `${attempt.returnUrl}?checkout=cancel`,
      integration_identifier: 'announceit-hosted-billing-fndkqkfe',
    },
    { idempotencyKey: `announceit-checkout:${attempt.id}` },
  );
  const updated = await updateSubscriptionForStripeSubscription(
    env,
    row.user_id,
    null,
    { stripe_checkout_attempt: { ...attempt, sessionId: session.id } },
    attempt.id,
  );
  if (!updated || !session.url) return checkoutBusy;
  return { url: session.url };
}

async function resumeCheckout(
  env: Env,
  stripe: Stripe,
  row: SubscriptionRow,
  attempt: CheckoutAttempt,
  tier: PaidTier,
): Promise<BillingRedirect | HandlerError | null> {
  const remaining = attempt.expiresAt - nowSeconds();
  if (!attempt.sessionId && remaining >= MINIMUM_CREATION_WINDOW_SECONDS) {
    return attempt.tier === tier ? createSession(env, stripe, row, attempt) : checkoutBusy;
  }

  const session = row.stripe_customer_id
    ? await findSession(stripe, row.stripe_customer_id, attempt)
    : null;
  if (session?.status === 'open') {
    return session.url && attempt.tier === tier ? { url: session.url } : checkoutBusy;
  }
  if (session?.status === 'complete') {
    const subscriptionId = expandableObjectId(session.subscription);
    if (!subscriptionId) return checkoutBusy;
    const sub = await stripe.subscriptions.retrieve(subscriptionId);
    if (mapStripeStatus(sub.status) !== 'canceled') {
      if (session.payment_status !== 'paid') {
        return {
          status: 409,
          message: 'Stripe is still confirming this payment. Check Billing for updates.',
        };
      }
      const { updated } = await reconcileSubscription(env, stripe, row, sub, attempt.id);
      if (!updated) {
        console.warn('Stripe Checkout awaiting mirror reconciliation', { id: attempt.id });
      }
      return subscriptionExists;
    }
  }
  if (session?.status === 'expired') return null;
  // The fixed Stripe expiry prevents an interrupted create from opening a
  // payable session after this point, even after Stripe forgets its key.
  return remaining > 0 ? checkoutBusy : null;
}

/** Reserves a single hosted Checkout per account without holding a DB transaction over Stripe. */
export async function startCheckout(
  env: Env,
  userId: string,
  body: ChangeSubscriptionRequest,
): Promise<BillingRedirect | HandlerError> {
  const tier = body.tier;
  if (tier !== 'standard' && tier !== 'premium')
    return { status: 400, message: 'Unknown paid tier.' };
  if (env.HOSTED_BILLING_ENABLED !== 'true') return unavailable;

  const stripe = createStripe(env.STRIPE_SECRET_KEY);
  const row = await ensureSubscription(env, userId);
  if (row.stripe_subscription_id) return subscriptionExists;
  try {
    const previous = row.stripe_checkout_attempt;
    if (previous) {
      const resumed = await resumeCheckout(env, stripe, row, previous, tier);
      if (resumed) return resumed;
    }
    if (row.stripe_customer_id) {
      const subs = stripe.subscriptions.list({
        customer: row.stripe_customer_id,
        status: 'all',
        limit: 10,
      });
      for await (const subscription of subs) {
        if (mapStripeStatus(subscription.status) === 'canceled') continue;
        const { updated } = await reconcileSubscription(env, stripe, row, subscription);
        if (!updated) {
          console.error('Stripe customer has an untracked subscription', {
            subscriptionId: subscription.id,
            customerId: row.stripe_customer_id,
          });
        }
        return subscriptionExists;
      }
    }

    const attempt: CheckoutAttempt = {
      id: crypto.randomUUID(),
      tier,
      priceId: (await resolveTierPrices(stripe))[tier],
      expiresAt: nowSeconds() + CHECKOUT_LIFETIME_SECONDS,
      returnUrl: billingUrl(env),
    };
    const claimed = await updateSubscriptionForStripeSubscription(
      env,
      userId,
      null,
      { stripe_checkout_attempt: attempt },
      previous?.id ?? null,
    );
    return claimed ? await createSession(env, stripe, claimed, attempt) : checkoutBusy;
  } catch (error) {
    if (error instanceof Stripe.errors.StripeError && error.statusCode === 409) return checkoutBusy;
    throw error;
  }
}

export async function openBillingPortal(
  env: Env,
  userId: string,
): Promise<BillingRedirect | HandlerError> {
  if (env.HOSTED_BILLING_ENABLED !== 'true') return unavailable;
  const row = await getSubscription(env, userId);
  if (!row?.stripe_customer_id)
    return { status: 409, message: 'No billing account is available yet.' };
  const session = await createStripe(env.STRIPE_SECRET_KEY).billingPortal.sessions.create({
    customer: row.stripe_customer_id,
    return_url: billingUrl(env),
  });
  return { url: session.url };
}
