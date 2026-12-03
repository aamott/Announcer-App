/**
 * Stripe webhook handler (POST /billing/webhook).
 *
 * Stripe is the billing source of truth (plans/features/billing.md). This endpoint
 * reconciles the local `subscriptions` mirror with Stripe state: payment failures,
 * cancellations, and completed payments all flow through here.
 *
 * Security: the route is UNAUTHENTICATED (no Supabase JWT — Stripe is the caller)
 * but every payload is verified against the Stripe webhook signature using
 * HMAC-SHA256 via Web Crypto (`constructEventAsync` + SubtleCrypto provider),
 * which is compatible with the Workers edge runtime. Events failing verification
 * are rejected with 400.
 *
 * Idempotency: handlers perform STATE RECONCILIATION, not event effects. Each event
 * triggers a fresh retrieval of the subscription from Stripe and the mirror is
 * overwritten with Stripe's current state. Replaying the same event (Stripe retries)
 * produces the same writes, so no processed-event-id table is required. Re-retrieving
 * fresh state also makes the handler resilient to out-of-order event delivery.
 * If the fresh retrieval fails, the event payload itself is used as a fallback
 * (still full-state reconciliation, never incremental mutation).
 */
import Stripe from 'stripe';
import type { SubscriptionStatus, Tier } from '@announceit/types';
import { createStripe } from '@announceit/billing/stripe';
import type { Env } from './env.js';
import {
  getSubscriptionByStripeCustomer,
  getSubscriptionByStripeSubscription,
  updateSubscription,
  type SubscriptionRow,
} from './supabase.js';

export interface WebhookResult {
  readonly status: number;
  readonly body: Record<string, unknown>;
}

/** Maps a Stripe subscription status onto the local mirror's status enum. */
export function mapStripeStatus(stripeStatus: string): SubscriptionStatus {
  switch (stripeStatus) {
    case 'active':
    case 'trialing':
      return 'active';
    case 'past_due':
    case 'unpaid':
      return 'past_due';
    case 'canceled':
    case 'incomplete_expired':
      // incomplete_expired means the subscription died without ever being paid;
      // locally that is equivalent to canceled (frees the dead subscription id
      // so the user can start a fresh checkout).
      return 'canceled';
    default:
      // incomplete, paused, or anything new.
      return 'incomplete';
  }
}

/** Derives the tier from a subscription's price lookup key / metadata. */
export function tierFromSubscription(sub: Stripe.Subscription): Tier | null {
  const price = sub.items?.data?.[0]?.price;
  if (!price) return null;
  const lookupKey = price.lookup_key ?? '';
  const metaTier = (price.metadata as Record<string, string> | undefined)?.announceit_tier;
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
  sub: Stripe.Subscription,
): Promise<{ userId: string; patched: boolean }> {
  const customerId = typeof sub.customer === 'string' ? sub.customer : sub.customer.id;
  let row = await getSubscriptionByStripeCustomer(env, customerId);
  row ??= await getSubscriptionByStripeSubscription(env, sub.id);
  if (!row) {
    // No local user for this customer yet (e.g. subscription created out-of-band
    // before the user ever touched billing). Nothing to mirror into; acknowledge
    // so Stripe does not retry forever.
    return { userId: '', patched: false };
  }

  const status = mapStripeStatus(sub.status);
  const priceTier = tierFromSubscription(sub);

  const patch: Partial<Omit<SubscriptionRow, 'user_id'>> = {
    status,
    stripe_customer_id: customerId,
    stripe_subscription_id: status === 'canceled' ? null : sub.id,
  };
  if (status === 'active' && priceTier) {
    patch.tier = priceTier;
  } else if (status === 'canceled') {
    patch.tier = 'free';
    patch.payg_enabled = false;
  }

  const periodStart = unixToIso(sub.current_period_start);
  const periodEnd = unixToIso(sub.current_period_end);
  if (periodStart) patch.current_period_start = periodStart;
  if (periodEnd) patch.current_period_end = periodEnd;

  await updateSubscription(env, row.user_id, patch);
  return { userId: row.user_id, patched: true };
}

/** Extracts the subscription id referenced by an invoice, if any. */
function invoiceSubscriptionId(invoice: Stripe.Invoice): string | null {
  const ref = invoice.subscription;
  if (!ref) return null;
  return typeof ref === 'string' ? ref : ref.id;
}

/**
 * Verifies the Stripe signature and reconciles the mirror for the event.
 * Never throws for unsigned/invalid payloads — returns a 4xx result instead.
 */
export async function handleStripeWebhook(request: Request, env: Env): Promise<WebhookResult> {
  const secret = env.STRIPE_WEBHOOK_SECRET;
  if (!secret) {
    // Fail closed: without a signing secret we cannot distinguish genuine Stripe
    // events from forgery, so refuse to process anything.
    console.error('STRIPE_WEBHOOK_SECRET is not configured; refusing webhook');
    return { status: 500, body: { error: 'webhook_not_configured' } };
  }

  const signature = request.headers.get('stripe-signature');
  if (!signature) return { status: 400, body: { error: 'missing_signature' } };

  const payload = await request.text();
  const stripe = createStripe(env.STRIPE_SECRET_KEY);

  let event: Stripe.Event;
  try {
    event = await stripe.webhooks.constructEventAsync(
      payload,
      signature,
      secret,
      undefined,
      Stripe.createSubtleCryptoProvider(),
    );
  } catch (err) {
    console.error('Stripe webhook signature verification failed', err);
    return { status: 400, body: { error: 'invalid_signature' } };
  }

  try {
    switch (event.type) {
      case 'customer.subscription.created':
      case 'customer.subscription.updated':
      case 'customer.subscription.deleted': {
        const payloadSub = event.data.object as Stripe.Subscription;
        // Re-retrieve fresh state so out-of-order events cannot regress the mirror.
        let sub = payloadSub;
        try {
          sub = await stripe.subscriptions.retrieve(payloadSub.id);
        } catch {
          // Fallback to the event payload — still full-state reconciliation.
        }
        const result = await reconcileSubscription(env, sub);
        return { status: 200, body: { received: true, ...result } };
      }
      case 'invoice.payment_failed':
      case 'invoice.paid': {
        const invoice = event.data.object as Stripe.Invoice;
        const subscriptionId = invoiceSubscriptionId(invoice);
        if (!subscriptionId) return { status: 200, body: { received: true, patched: false } };
        let sub: Stripe.Subscription;
        try {
          sub = await stripe.subscriptions.retrieve(subscriptionId);
        } catch {
          // Subscription gone (e.g. canceled after the fact) — nothing to do.
          return { status: 200, body: { received: true, patched: false } };
        }
        const result = await reconcileSubscription(env, sub);
        return { status: 200, body: { received: true, ...result } };
      }
      default:
        // Unhandled event types are acknowledged so Stripe stops retrying them.
        return { status: 200, body: { received: true, ignored: event.type } };
    }
  } catch (err) {
    // Log internals only; never leak them to the caller.
    console.error('Stripe webhook processing failed', err);
    return { status: 500, body: { error: 'webhook_processing_failed' } };
  }
}
