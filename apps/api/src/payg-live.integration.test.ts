/** Opt-in check against Stripe test clocks and local or deployed dev Workers. */
import { describe, expect, it } from 'vitest';
import type Stripe from 'stripe';
import { createStripe, resolveTierPrices } from '@announceit/billing/stripe';
import { getOwnerBillingUsage } from '@announceit/billing/usage';
import { TIER_LIMITS, type BillingStatus } from '@announceit/types';
import worker from './index.js';
import { runPaygBilling } from './payg.js';
import { expandableObjectId } from './stripeMirror.js';
import type { Env } from './env.js';

const mode = process.env.VERIFY_PAYG_LIVE;
const run = describe.skipIf(mode !== 'local' && mode !== 'deployed');
const env: Env = {
  SUPABASE_URL: process.env.SUPABASE_URL ?? '',
  SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY ?? '',
  SUPABASE_ANON_KEY: process.env.SUPABASE_ANON_KEY ?? '',
  STRIPE_SECRET_KEY: process.env.STRIPE_SECRET_KEY ?? '',
  STRIPE_WEBHOOK_SECRET: 'whsec_payg_live_fixture',
  PAYG_ACTIVATED: 'true',
  ALLOW_DEV_AUTH: 'true',
  ALLOWED_ORIGINS: 'https://develop.announceit-dashboard.pages.dev',
};

const apiUrl = 'https://announceit-api-dev.adam-amott-bcb.workers.dev';
const widgetUrl = 'https://announceit-widget-runtime-dev.adam-amott-bcb.workers.dev';

async function until<T>(read: () => Promise<T>, done: (value: T) => boolean): Promise<T> {
  const deadline = Date.now() + 80_000;
  do {
    const value = await read();
    if (done(value)) return value;
    await new Promise((resolve) => setTimeout(resolve, 1_000));
  } while (Date.now() < deadline);
  throw new Error('Timed out waiting for a PAYG fixture to settle.');
}

async function supabase(path: string, method: string, body?: object): Promise<Response> {
  const response = await fetch(`${env.SUPABASE_URL}${path}`, {
    method,
    headers: {
      apikey: env.SUPABASE_SERVICE_ROLE_KEY,
      Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  if (!response.ok)
    throw new Error(`${method} ${path} failed: ${response.status} ${await response.text()}`);
  return response;
}

async function json<T>(response: Response): Promise<T> {
  if (!response.ok)
    throw new Error(`Expected success, got HTTP ${response.status}: ${await response.text()}`);
  return (await response.json()) as T;
}

async function renewal(stripe: Stripe, invoice: Stripe.Invoice) {
  const payload = JSON.stringify({ type: 'invoice.created', data: { object: invoice } });
  const signature = stripe.webhooks.generateTestHeaderString({
    payload,
    secret: env.STRIPE_WEBHOOK_SECRET as string,
  });
  return worker.fetch(
    new Request(`${apiUrl}/billing/webhook`, {
      method: 'POST',
      body: payload,
      headers: { 'stripe-signature': signature },
    }),
    env,
  );
}

run('PAYG caps, threshold charging, and subscription renewal', () => {
  it.each([
    { tier: 'standard', cap: 1600, batchViews: 7000, earlyInvoice: 525, remainder: 75, rate: 75 },
    { tier: 'premium', cap: 2125, batchViews: 0, earlyInvoice: 0, remainder: 125, rate: 50 },
  ] as const)(
    'bills $tier only up to its confirmed cap',
    async ({ tier, cap, batchViews, earlyInvoice, remainder, rate }) => {
      const hostname = new URL(env.SUPABASE_URL).hostname;
      const safeHost =
        mode === 'local'
          ? hostname === '127.0.0.1'
          : hostname === 'shxvcdyxphabegmtlsuh.supabase.co';
      if (!safeHost || !/^[sr]k_test_/.test(env.STRIPE_SECRET_KEY)) {
        throw new Error(
          'Verification requires the configured development environment and a Stripe test key.',
        );
      }
      const suffix = crypto.randomUUID();
      const email = `payg-${tier}-${suffix}@example.test`;
      const password = `Test-${suffix}A1`;
      const { id: userId } = await json<{ id: string }>(
        await supabase('/auth/v1/admin/users', 'POST', { email, password, email_confirm: true }),
      );
      const stripe = createStripe(env.STRIPE_SECRET_KEY);
      let clockId: string | undefined;
      try {
        const clock = await stripe.testHelpers.testClocks.create({
          frozen_time: Math.floor(Date.now() / 1000),
          name: `AnnounceIt PAYG ${tier} ${suffix}`,
        });
        clockId = clock.id;
        const { id: customer } = await stripe.customers.create({ email, test_clock: clock.id });
        const { id: paymentMethod } = await stripe.paymentMethods.attach('pm_card_visa', {
          customer,
        });
        await stripe.customers.update(customer, {
          invoice_settings: { default_payment_method: paymentMethod },
        });
        const prices = await resolveTierPrices(stripe);
        const subscription = await stripe.subscriptions.create({
          customer,
          items: [{ price: prices[tier] }],
          billing_mode: { type: 'classic' },
        });
        const item = subscription.items.data[0];
        if (!item || subscription.status !== 'active')
          throw new Error('Test subscription did not activate.');
        const stripeId = subscription.id;
        const periodStart = new Date(item.current_period_start * 1000).toISOString();
        await supabase(`/rest/v1/subscriptions?user_id=eq.${userId}`, 'PATCH', {
          tier,
          status: 'active',
          stripe_customer_id: customer,
          stripe_subscription_id: stripeId,
          current_period_start: periodStart,
          current_period_end: new Date(item.current_period_end * 1000).toISOString(),
        });
        const [{ id: widgetId }] = await json<[{ id: string }]>(
          await supabase('/rest/v1/widgets', 'POST', {
            owner_id: userId,
            name: 'PAYG fixture',
            status: 'active',
            config: {
              themeId: 'default',
              tokens: {},
              customCss: null,
              maxItems: 15,
              allowedDomains: ['payg-test.example'],
            },
          }),
        );
        await supabase('/rest/v1/announcements', 'POST', {
          widget_id: widgetId,
          title: 'Live fixture',
          content: 'Public content',
          published: true,
        });
        const { access_token: token } = await json<{ access_token: string }>(
          await fetch(`${env.SUPABASE_URL}/auth/v1/token?grant_type=password`, {
            method: 'POST',
            headers: { apikey: env.SUPABASE_ANON_KEY, 'Content-Type': 'application/json' },
            body: JSON.stringify({ email, password }),
          }),
        );
        function call(path: string, body?: object): Promise<Response> {
          const request = new Request(`${apiUrl}/billing/${path}`, {
            method: body ? 'POST' : 'GET',
            headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
            ...(body ? { body: JSON.stringify(body) } : {}),
          });
          return mode === 'deployed' ? fetch(request) : worker.fetch(request, env);
        }

        const included = TIER_LIMITS[tier].includedMonthlyViews;
        const billable = (views: number, cycleId?: string) =>
          supabase('/rest/v1/usage_events', 'POST', {
            widget_id: widgetId,
            view_count: views,
            billing_owner_id: userId,
            payg_cycle_id: cycleId,
          });
        await billable(included);
        const view = (origin = 'https://payg-test.example') =>
          fetch(`${widgetUrl}/widget/${widgetId}`, {
            headers: {
              'User-Agent': 'Mozilla/5.0 Chrome/131.0.0.0 Safari/537.36',
              Origin: origin,
            },
          });
        if (mode === 'deployed') {
          expect(await json(await view())).toMatchObject({ restricted: true });
        }
        expect(
          (await call('payg', { enabled: true, spendingCapCents: null, acceptTerms: true })).status,
        ).toBe(400);
        expect((await call('payg', { enabled: true, spendingCapCents: cap })).status).toBe(400);
        expect(
          await json<BillingStatus>(
            await call('payg', {
              enabled: true,
              spendingCapCents: cap,
              acceptTerms: true,
            }),
          ),
        ).toMatchObject({ paygEnabled: true, paygCents: 0, paygCentsPerThousand: rate });
        const usage = () =>
          getOwnerBillingUsage(
            env.SUPABASE_URL,
            env.SUPABASE_SERVICE_ROLE_KEY,
            userId,
            periodStart,
            stripeId,
          );
        if (mode === 'deployed') {
          for (const origin of ['null', 'https://copied-widget.example']) {
            expect(await json(await view(origin))).toMatchObject({
              unavailable: true,
              state: 'unapproved-site',
            });
          }
          expect((await usage()).views).toBe(included);
        }
        const { cycleId } = await usage();
        if (!cycleId) throw new Error('PAYG consent did not create a billing cycle.');
        if (mode === 'deployed') {
          expect(await json(await view())).toMatchObject({ rendered: { state: 'content' } });
          await until(usage, (result) => result.views === included + 1);
        }
        if (batchViews) {
          await billable(batchViews, cycleId);
          await Promise.all([runPaygBilling(env), runPaygBilling(env)]);
          const invoices = await stripe.invoices.list({ customer });
          expect(
            invoices.data
              .filter((invoice) => invoice.billing_reason === 'manual')
              .map((invoice) => [invoice.total, invoice.status]),
          ).toEqual([[earlyInvoice, 'paid']]);
        }

        // Both transactions can see a previously available cap. The ledger
        // serializes the writes and discards spend above the cap.
        await Promise.all([billable(10_000, cycleId), billable(10_000, cycleId)]);
        expect(await json<BillingStatus>(await call('status'))).toMatchObject({
          accruedCents: cap,
          servingRestriction: { allowanceExhausted: true, spendingCapBlocked: true },
        });
        if (mode === 'deployed') {
          expect(await json(await view())).toMatchObject({ restricted: true });
        }
        expect((await call('payg', { enabled: true, spendingCapCents: cap - 1 })).status).toBe(400);

        await stripe.testHelpers.testClocks.advance(clock.id, {
          frozen_time: item.current_period_end,
        });
        await until(
          () => stripe.testHelpers.testClocks.retrieve(clock.id),
          (state) => state.status === 'ready',
        );
        const renewed = await until(
          () => stripe.subscriptions.retrieve(stripeId),
          (value) => value.items.data[0]?.current_period_start === item.current_period_end,
        );
        const invoiceId = expandableObjectId(renewed.latest_invoice);
        if (!invoiceId) throw new Error('Test renewal did not produce an invoice.');
        if (mode === 'local') {
          const signedEvent = await stripe.invoices.retrieve(invoiceId);
          const responses = await Promise.all([
            renewal(stripe, signedEvent),
            renewal(stripe, signedEvent),
          ]);
          for (const response of responses) expect(response.status).toBe(200);
        }
        const lines = await until(
          () => stripe.invoices.listLineItems(invoiceId),
          (value) => value.data.some((line) => line.description?.includes('overage')),
        );
        expect(
          lines.data
            .filter((line) => line.description?.includes('overage'))
            .map((line) => line.amount),
        ).toEqual([remainder]);
        if (mode === 'deployed') {
          await until(
            async () => json<BillingStatus>(await call('status')),
            (status) => status.paygCents === 0 && !status.servingRestriction.allowanceExhausted,
          );
        }
      } finally {
        try {
          if (clockId) {
            const id = clockId;
            await until(
              () => stripe.testHelpers.testClocks.retrieve(id),
              (state) => state.status === 'ready',
            );
            await stripe.testHelpers.testClocks.del(id);
          }
        } finally {
          await supabase(`/auth/v1/admin/users/${userId}`, 'DELETE');
        }
      }
    },
    180_000,
  );
});
