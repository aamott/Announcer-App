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
 * Idempotency: handlers reconcile fresh Stripe state against the subscription
 * identity observed in the mirror. Stripe can retry failed reads and replay
 * deliveries without a processed-event-id table.
 */
import Stripe from 'stripe';
import type { Tier } from '@announceit/types';
import { mapStripeStatus } from '@announceit/billing';
import { createStripe } from '@announceit/billing/stripe';
import type { Env } from './env.js';
import {
  getSubscriptionByStripeCustomer,
  getSubscriptionByStripeSubscription,
  updateSubscriptionForStripeSubscription,
  type SubscriptionRow,
} from './supabase.js';

export interface WebhookResult {
  readonly status: number;
  readonly body: Record<string, unknown>;
}

export { mapStripeStatus };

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
async function reconcileSubscription(
  env: Env,
  row: SubscriptionRow,
  sub: Stripe.Subscription,
): Promise<boolean> {
  const customerId = typeof sub.customer === 'string' ? sub.customer : sub.customer.id;
  const status = mapStripeStatus(sub.status);
  // A terminal subscription cannot attach to an empty mirror.
  if (row.stripe_subscription_id === null && status === 'canceled') return false;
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

  // Stripe's current API puts the billing-period timestamps on the items.
  const subscriptionItem = sub.items.data[0];
  const periodStart = unixToIso(subscriptionItem?.current_period_start);
  const periodEnd = unixToIso(subscriptionItem?.current_period_end);
  if (periodStart) patch.current_period_start = periodStart;
  if (periodEnd) patch.current_period_end = periodEnd;

  const updated = await updateSubscriptionForStripeSubscription(
    env,
    row.user_id,
    row.stripe_subscription_id,
    patch,
  );
  return updated !== null;
}

/** Reads the id from a Stripe expandable reference represented as a string or object. */
function expandableObjectId(value: unknown): string | null {
  if (typeof value === 'string') return value || null;
  if (typeof value !== 'object' || value === null || !('id' in value)) return null;
  return typeof value.id === 'string' && value.id ? value.id : null;
}

/** Extracts the subscription id referenced by an invoice, if any. */
function invoiceSubscriptionId(invoice: Stripe.Invoice): string | null {
  if (invoice.parent?.type === 'subscription_details') {
    const modernId = expandableObjectId(invoice.parent.subscription_details?.subscription);
    if (modernId) return modernId;
  }
  // Pre-Basil webhook endpoints embed `invoice.subscription` instead of parent
  // details. The modern type omits the legacy field, so detect it dynamically.
  if ('subscription' in invoice) return expandableObjectId(invoice.subscription);
  return null;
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
    let subscriptionId: string;
    let row: SubscriptionRow | null;
    switch (event.type) {
      case 'customer.subscription.created':
      case 'customer.subscription.updated':
      case 'customer.subscription.deleted': {
        const payloadSub = event.data.object;
        subscriptionId = payloadSub.id;
        const customerId = expandableObjectId(payloadSub.customer);
        row =
          (customerId && (await getSubscriptionByStripeCustomer(env, customerId))) ||
          (await getSubscriptionByStripeSubscription(env, subscriptionId));
        break;
      }
      case 'invoice.payment_failed':
      case 'invoice.paid': {
        const id = invoiceSubscriptionId(event.data.object);
        if (!id) return { status: 200, body: { received: true, patched: false } };
        subscriptionId = id;
        // Invoices can reconcile a tracked subscription. Subscription events
        // and the checkout flow establish a new subscription identity.
        row = await getSubscriptionByStripeSubscription(env, id);
        break;
      }
      default:
        // Unhandled event types are acknowledged so Stripe stops retrying them.
        return { status: 200, body: { received: true, ignored: event.type } };
    }
    // Read the mirror first so the conditional write can detect changes that
    // happen during the Stripe request. A customer may have a replacement ID.
    if (
      !row ||
      (row.stripe_subscription_id !== null && row.stripe_subscription_id !== subscriptionId)
    ) {
      return { status: 200, body: { received: true, patched: false } };
    }
    const sub = await stripe.subscriptions.retrieve(subscriptionId);
    const patched = await reconcileSubscription(env, row, sub);
    return { status: 200, body: { received: true, userId: row.user_id, patched } };
  } catch (err) {
    // Log internals only; never leak them to the caller.
    console.error('Stripe webhook processing failed', err);
    return { status: 500, body: { error: 'webhook_processing_failed' } };
  }
}
