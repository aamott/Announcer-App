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
import { createStripe } from '@announceit/billing/stripe';
import { PayloadTooLargeError, readBoundedText } from './body.js';
import type { Env } from './env.js';
import { notifyPaymentFailure } from './email.js';
import { settlePaygRenewal } from './payg.js';
import { expandableObjectId, reconcileSubscription } from './stripeMirror.js';
import {
  getSubscriptionByStripeCustomer,
  getSubscriptionByStripeSubscription,
  type SubscriptionRow,
} from './supabase.js';

export interface WebhookResult {
  readonly status: number;
  readonly body: Record<string, unknown>;
}

/** Signature verification happens over the raw body, so cap it before any parse. */
const MAX_WEBHOOK_BODY_BYTES = 256 * 1024;

export { mapStripeStatus } from '@announceit/billing';
export { tierFromSubscription } from './stripeMirror.js';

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

  let payload: string;
  try {
    payload = await readBoundedText(request, MAX_WEBHOOK_BODY_BYTES);
  } catch (err) {
    if (err instanceof PayloadTooLargeError) {
      return { status: 413, body: { error: 'payload_too_large' } };
    }
    throw err;
  }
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
  } catch {
    console.error('Stripe webhook signature verification failed');
    return { status: 400, body: { error: 'invalid_signature' } };
  }

  try {
    let subscriptionId: string;
    let row: SubscriptionRow | null;
    let paidCheckoutId: string | undefined;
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
        if (row?.stripe_checkout_attempt && payloadSub.metadata?.announceit_checkout_id) {
          return { status: 200, body: { received: true, patched: false } };
        }
        break;
      }
      case 'checkout.session.completed':
      case 'checkout.session.async_payment_succeeded':
      case 'checkout.session.async_payment_failed': {
        const session = event.data.object;
        const id = expandableObjectId(session.subscription);
        const customerId = expandableObjectId(session.customer);
        if (!id || !customerId || session.mode !== 'subscription') {
          return { status: 200, body: { received: true, patched: false } };
        }
        subscriptionId = id;
        row = await getSubscriptionByStripeCustomer(env, customerId);
        if (
          row?.stripe_subscription_id === null &&
          row.stripe_checkout_attempt?.id !== session.client_reference_id
        ) {
          row = null;
        }
        if (session.payment_status === 'paid') {
          paidCheckoutId = session.client_reference_id ?? undefined;
        } else if (
          row?.stripe_checkout_attempt &&
          event.type === 'checkout.session.async_payment_failed'
        ) {
          const invoiceId = expandableObjectId(session.invoice);
          if (invoiceId) {
            await notifyPaymentFailure(env, row.user_id, {
              id: invoiceId,
              amount_due: session.amount_total ?? 0,
            });
          }
          return { status: 200, body: { received: true, patched: false } };
        }
        break;
      }
      case 'invoice.created': {
        const invoice = event.data.object;
        const id = invoiceSubscriptionId(invoice);
        if (id) await settlePaygRenewal(env, stripe, id, invoice);
        return { status: 200, body: { received: true } };
      }
      case 'invoice.payment_failed':
      case 'invoice.paid': {
        const id = invoiceSubscriptionId(event.data.object);
        if (!id) return { status: 200, body: { received: true, patched: false } };
        subscriptionId = id;
        row = await getSubscriptionByStripeSubscription(env, id);
        if (!row && event.type === 'invoice.payment_failed') {
          const customerId = expandableObjectId(event.data.object.customer);
          const candidate = customerId
            ? await getSubscriptionByStripeCustomer(env, customerId)
            : null;
          // The first invoice can arrive before the Checkout or subscription event.
          if (candidate?.stripe_checkout_attempt) row = candidate;
        }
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
    const snapshot = await stripe.subscriptions.retrieve(subscriptionId);
    const {
      observed,
      subscription: sub,
      updated,
    } = await reconcileSubscription(env, stripe, row, snapshot, paidCheckoutId);
    if (event.type === 'invoice.payment_failed') {
      const invoice = event.data.object;
      const attempt = observed.stripe_checkout_attempt;
      if (
        (updated || (attempt && attempt.id === sub.metadata?.announceit_checkout_id)) &&
        (sub.status === 'past_due' || sub.status === 'incomplete' || sub.status === 'unpaid') &&
        expandableObjectId(sub.latest_invoice) === invoice.id
      ) {
        await notifyPaymentFailure(env, row.user_id, invoice);
      }
    }
    return {
      status: 200,
      body: { received: true, userId: row.user_id, patched: updated !== null },
    };
  } catch (err) {
    // Log internals only; never leak them to the caller.
    console.error('Stripe webhook processing failed', err);
    return { status: 500, body: { error: 'webhook_processing_failed' } };
  }
}
