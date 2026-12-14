/** Live Stripe Test Clock check for renewal failure, recovery, and webhook dedupe. */
import { describe, expect, it } from 'vitest';
import type Stripe from 'stripe';
import type { BillingStatus } from '@announceit/types';
import { createStripe, resolveTierPrices } from '@announceit/billing/stripe';
import worker from './index.js';
import type { Env } from './env.js';

const supabaseUrl = process.env.SUPABASE_URL ?? '';
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';
const stripeKey = process.env.STRIPE_SECRET_KEY ?? '';
const run = describe.skipIf(process.env.VERIFY_PAYMENT_RECOVERY !== 'true');
const webhookSecret = 'whsec_payment_recovery_test';

const env: Env = {
  SUPABASE_URL: supabaseUrl,
  SUPABASE_ANON_KEY: process.env.SUPABASE_ANON_KEY ?? '',
  SUPABASE_SERVICE_ROLE_KEY: serviceKey,
  STRIPE_SECRET_KEY: stripeKey,
  STRIPE_WEBHOOK_SECRET: webhookSecret,
  HOSTED_BILLING_ENABLED: 'false',
  ALLOWED_ORIGINS: 'http://localhost:5173',
  PAYG_CENTS_PER_VIEW: '0.05',
  ALLOW_DEV_AUTH: 'true',
};

function restHeaders(extra: Record<string, string> = {}): Record<string, string> {
  return {
    apikey: serviceKey,
    Authorization: `Bearer ${serviceKey}`,
    'Content-Type': 'application/json',
    ...extra,
  };
}

async function waitUntil<T>(read: () => Promise<T>, accept: (value: T) => boolean): Promise<T> {
  const deadline = Date.now() + 90_000;
  let value = await read();
  while (!accept(value) && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 1_000));
    value = await read();
  }
  if (!accept(value)) throw new Error('Timed out waiting for Stripe Test Clock state.');
  return value;
}

function idOf(value: string | { readonly id: string } | null): string | null {
  if (typeof value === 'string') return value;
  return value?.id ?? null;
}

function signedWebhook(stripe: Stripe, event: Stripe.Event): Promise<Response> {
  const payload = JSON.stringify(event);
  const signature = stripe.webhooks.generateTestHeaderString({
    payload,
    secret: webhookSecret,
  });
  return worker.fetch(
    new Request('https://api.test/billing/webhook', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'stripe-signature': signature },
      body: payload,
    }),
    env,
  );
}

function invoiceEvent(
  type: 'invoice.payment_failed' | 'invoice.paid',
  invoice: Stripe.Invoice,
): Stripe.Event {
  return {
    id: `evt_payment_recovery_${crypto.randomUUID()}`,
    object: 'event',
    api_version: null,
    created: Math.floor(Date.now() / 1000),
    data: { object: invoice, previous_attributes: null },
    livemode: false,
    pending_webhooks: 1,
    request: null,
    type,
  } as unknown as Stripe.Event;
}

async function billingStatus(userId: string): Promise<BillingStatus> {
  const response = await worker.fetch(
    new Request('https://api.test/billing/status', {
      headers: { 'X-Dev-User-Id': userId, Origin: 'http://localhost:5173' },
    }),
    env,
  );
  if (!response.ok) throw new Error(`Billing status returned ${response.status}.`);
  return (await response.json()) as BillingStatus;
}

run('Stripe Test Clock payment recovery (live dev sandbox)', () => {
  it('reconciles failed renewal, deduplicates its notice, then restores paid entitlements', async () => {
    if (
      new URL(supabaseUrl).hostname !== 'shxvcdyxphabegmtlsuh.supabase.co' ||
      !/^[sr]k_test_/.test(stripeKey)
    ) {
      throw new Error('Payment recovery verification requires hosted dev Supabase and a test key.');
    }
    const stripe = createStripe(stripeKey);
    const suffix = crypto.randomUUID();
    const email = `payment-recovery.${suffix}@example.test`;
    const authBase = `${supabaseUrl.replace(/\/$/, '')}/auth/v1`;
    const createdUser = await fetch(`${authBase}/admin/users`, {
      method: 'POST',
      headers: restHeaders(),
      body: JSON.stringify({ email, password: `${crypto.randomUUID()}Aa1!`, email_confirm: true }),
    });
    if (!createdUser.ok)
      throw new Error(`Creating dev billing user failed: ${createdUser.status}.`);
    const { id: userId } = (await createdUser.json()) as { id: string };

    let clockId: string | null = null;
    try {
      const clock = await stripe.testHelpers.testClocks.create({
        frozen_time: Math.floor(Date.now() / 1000),
        name: `AnnounceIt recovery ${suffix}`,
      });
      clockId = clock.id;
      const customer = await stripe.customers.create({
        email,
        test_clock: clock.id,
      });
      const goodCard = await stripe.paymentMethods.attach('pm_card_visa', {
        customer: customer.id,
      });
      await stripe.customers.update(customer.id, {
        invoice_settings: { default_payment_method: goodCard.id },
      });
      const prices = await resolveTierPrices(stripe);
      const subscription = await stripe.subscriptions.create({
        customer: customer.id,
        items: [{ price: prices.standard }],
        billing_mode: { type: 'classic' },
        expand: ['latest_invoice'],
      });
      expect(subscription.status).toBe('active');
      const item = subscription.items.data[0];
      if (!item?.current_period_start || !item.current_period_end) {
        throw new Error('Test subscription omitted billing period boundaries.');
      }

      const subscriptionMirror = await fetch(
        `${supabaseUrl.replace(/\/$/, '')}/rest/v1/subscriptions?user_id=eq.${userId}`,
        {
          method: 'PATCH',
          headers: restHeaders({ Prefer: 'return=minimal' }),
          body: JSON.stringify({
            tier: 'standard',
            status: 'active',
            stripe_customer_id: customer.id,
            stripe_subscription_id: subscription.id,
            stripe_checkout_attempt: null,
            payg_enabled: false,
            spending_cap_cents: null,
            current_period_start: new Date(item.current_period_start * 1000).toISOString(),
            current_period_end: new Date(item.current_period_end * 1000).toISOString(),
          }),
        },
      );
      if (!subscriptionMirror.ok) {
        throw new Error(`Mirroring test subscription failed: ${subscriptionMirror.status}.`);
      }

      const beforeFailure = await billingStatus(userId);
      expect(beforeFailure).toMatchObject({
        tier: 'standard',
        status: 'active',
        includedViews: 25_000,
      });

      const failingMethod = await stripe.paymentMethods.attach('pm_card_chargeCustomerFail', {
        customer: customer.id,
      });
      await stripe.customers.update(customer.id, {
        invoice_settings: { default_payment_method: failingMethod.id },
      });

      await stripe.testHelpers.testClocks.advance(clock.id, {
        frozen_time: item.current_period_end + 24 * 60 * 60,
      });
      await waitUntil(
        () => stripe.testHelpers.testClocks.retrieve(clock.id),
        (state) => state.status === 'ready',
      );
      const failedSubscription = await waitUntil(
        () => stripe.subscriptions.retrieve(subscription.id),
        (state) => state.status === 'past_due',
      );
      const latestInvoiceId = idOf(failedSubscription.latest_invoice);
      if (!latestInvoiceId) throw new Error('Failed renewal has no latest invoice id.');
      const failedInvoice = await stripe.invoices.retrieve(latestInvoiceId);
      expect(failedInvoice.status).toBe('open');

      const failedEvent = invoiceEvent('invoice.payment_failed', failedInvoice);
      const failedResponse = await signedWebhook(stripe, failedEvent);
      expect(failedResponse.status).toBe(200);
      expect(await billingStatus(userId)).toMatchObject({
        tier: 'standard',
        status: 'past_due',
        includedViews: 25_000,
        baseCents: 1_000,
      });

      const notificationsQuery = new URLSearchParams({
        user_id: `eq.${userId}`,
        kind: 'eq.billing.payment_failure',
        select: 'id,payload',
      });
      const readNotifications = async () => {
        const response = await fetch(
          `${supabaseUrl.replace(/\/$/, '')}/rest/v1/notifications?${notificationsQuery}`,
          { headers: restHeaders() },
        );
        if (!response.ok) throw new Error(`Reading billing notice failed: ${response.status}.`);
        return (await response.json()) as Array<{ id: string; payload: Record<string, unknown> }>;
      };
      const notificationKey = `payment-failure:${failedInvoice.id}`;
      expect((await signedWebhook(stripe, failedEvent)).ok).toBe(true);
      expect(
        (await readNotifications()).filter(
          (notice) => notice.payload.idempotencyKey === notificationKey,
        ),
      ).toHaveLength(1);

      await stripe.customers.update(customer.id, {
        invoice_settings: { default_payment_method: goodCard.id },
      });
      const paidInvoice = await stripe.invoices.pay(failedInvoice.id);
      expect(paidInvoice.status).toBe('paid');
      await waitUntil(
        () => stripe.subscriptions.retrieve(subscription.id),
        (state) => state.status === 'active',
      );

      const paidEvent = invoiceEvent('invoice.paid', paidInvoice);
      const paidResponse = await signedWebhook(stripe, paidEvent);
      expect(paidResponse.status).toBe(200);
      expect(await billingStatus(userId)).toMatchObject({
        tier: 'standard',
        status: 'active',
        includedViews: 25_000,
        baseCents: 1_000,
      });
      expect(
        (await readNotifications()).filter(
          (notice) => notice.payload.idempotencyKey === notificationKey,
        ),
      ).toHaveLength(1);
    } finally {
      try {
        if (clockId) await stripe.testHelpers.testClocks.del(clockId);
      } finally {
        const removed = await fetch(`${authBase}/admin/users/${userId}`, {
          method: 'DELETE',
          headers: restHeaders(),
        });
        expect(removed.ok).toBe(true);
      }
    }
  }, 240_000);
});
