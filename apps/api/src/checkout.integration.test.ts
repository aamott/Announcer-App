import { chromium } from '@playwright/test';
import type { BillingRedirect, BillingStatus, PaidTier } from '@announceit/types';
import { createStripe } from '@announceit/billing/stripe';
import { describe, expect, it } from 'vitest';
import type { Env } from './env.js';
import worker from './index.js';
import { getSubscription } from './supabase.js';

const env: Env = {
  SUPABASE_URL: process.env.SUPABASE_URL ?? '',
  SUPABASE_ANON_KEY: process.env.SUPABASE_ANON_KEY ?? '',
  SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY ?? '',
  STRIPE_SECRET_KEY: process.env.STRIPE_SECRET_KEY ?? '',
  STRIPE_WEBHOOK_SECRET: 'whsec_checkout_integration',
  HOSTED_BILLING_ENABLED: 'true',
  ALLOW_DEV_AUTH: 'false',
  ALLOWED_ORIGINS: 'https://develop.announceit-dashboard.pages.dev',
  PAYG_CENTS_PER_VIEW: '0.05',
};
const devApi = 'https://announceit-api-dev.adam-amott-bcb.workers.dev';
const hosted = process.env.VERIFY_HOSTED_CHECKOUT === 'deployed';
const run = describe.skipIf(!hosted && process.env.VERIFY_HOSTED_CHECKOUT !== 'local');

async function payInCheckout(url: string, email: string): Promise<void> {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.goto(url);
    const form = page.frameLocator('iframe[title="Secure embedded form frame"]');
    await form.locator('#linkAuthentication-emailInput').fill(email);
    await form.getByText('Card', { exact: true }).click();
    await form.locator('input[autocomplete="cc-number"]').fill('4242424242424242');
    await form.locator('input[autocomplete="cc-exp"]').fill('1235');
    await form.locator('input[autocomplete="cc-csc"]').fill('123');
    const name = form.locator('input[autocomplete="cc-name"]');
    if (await name.isVisible()) await name.fill('AnnounceIt Dev Test');
    const postalCode = form.getByRole('textbox', { name: /zip|postal/i });
    await postalCode.fill('80202');
    const saveInfo = form.getByRole('checkbox', { name: /save.*information|save.*info/i });
    if (await saveInfo.isVisible()) await saveInfo.uncheck();
    const phone = form.locator('input[type="tel"]');
    if (await phone.isVisible()) await phone.fill('2025550145');
    try {
      await Promise.all([
        page.waitForRequest(
          (request) => new URL(request.url()).searchParams.get('checkout') === 'success',
          { timeout: 15_000 },
        ),
        form.getByRole('button', { name: /subscribe/i }).click(),
      ]);
    } catch (error) {
      const messages = await form
        .getByRole('alert')
        .allTextContents()
        .catch(() => []);
      throw new Error(
        `Stripe Checkout did not return to the dashboard. Form alerts: ${messages.join(', ')}`,
        { cause: error },
      );
    }
  } finally {
    await browser.close();
  }
}

run('Stripe hosted Checkout in dev', () => {
  it('serves Free until payment, settles one purchase, and opens the customer portal', async () => {
    if (
      new URL(env.SUPABASE_URL).hostname !== 'shxvcdyxphabegmtlsuh.supabase.co' ||
      !/^[sr]k_test_/.test(env.STRIPE_SECRET_KEY)
    ) {
      throw new Error('Hosted Checkout verification requires dev Supabase and a Stripe test key.');
    }
    const stripe = createStripe(env.STRIPE_SECRET_KEY);
    const email = `checkout-${crypto.randomUUID()}@example.com`;
    const password = `Checkout-${crypto.randomUUID()}!`;
    const adminHeaders = {
      apikey: env.SUPABASE_SERVICE_ROLE_KEY,
      Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
      'Content-Type': 'application/json',
    };
    const authUrl = `${env.SUPABASE_URL}/auth/v1`;
    const setup = await fetch(`${authUrl}/admin/users`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({ email, password, email_confirm: true }),
    });
    expect(setup.ok).toBe(true);
    const { id: userId } = (await setup.json()) as { id: string };
    try {
      const tokenRes = await fetch(`${authUrl}/token?grant_type=password`, {
        method: 'POST',
        headers: { apikey: env.SUPABASE_ANON_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      expect(tokenRes.ok).toBe(true);
      const { access_token: token } = (await tokenRes.json()) as { access_token: string };
      const call = (path: string, body?: object) => {
        const request = new Request(`${devApi}/billing/${path}`, {
          method: body ? 'POST' : 'GET',
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
          ...(body ? { body: JSON.stringify(body) } : {}),
        });
        return hosted ? fetch(request) : worker.fetch(request, env);
      };

      const tiers: PaidTier[] = ['standard', 'premium'];
      const checkouts = await Promise.all(tiers.map((tier) => call('checkout', { tier })));
      expect(checkouts.map((response) => response.status).sort()).toEqual([200, 409]);
      const winner = checkouts.findIndex((response) => response.ok);
      const { url } = (await checkouts[winner]?.json()) as BillingRedirect;
      const tier = tiers[winner];
      expect(await (await call('checkout', { tier })).json()).toEqual({ url });
      const beforePayment = (await (await call('status')).json()) as BillingStatus;
      expect(beforePayment).toMatchObject({
        tier: 'free',
        includedViews: 1000,
        checkoutPendingTier: tier,
      });

      const row = await getSubscription(env, userId);
      const customer = row?.stripe_customer_id;
      const sessionId = row?.stripe_checkout_attempt?.sessionId;
      if (!customer || !sessionId)
        throw new Error('Checkout reservation is missing its Stripe IDs.');
      const sessions = await stripe.checkout.sessions.list({ customer });
      expect(sessions.data.map((session) => session.id)).toEqual([sessionId]);

      await payInCheckout(url, email);
      const session = await stripe.checkout.sessions.retrieve(sessionId);
      expect(session.payment_status).toBe('paid');
      if (!hosted) {
        const payload = JSON.stringify({
          type: 'checkout.session.completed',
          data: { object: session },
        });
        const signature = stripe.webhooks.generateTestHeaderString({
          payload,
          secret: env.STRIPE_WEBHOOK_SECRET ?? '',
        });
        const signed = await worker.fetch(
          new Request(`${devApi}/billing/webhook`, {
            method: 'POST',
            body: payload,
            headers: { 'stripe-signature': signature },
          }),
          env,
        );
        expect(signed.ok).toBe(true);
      }
      await expect
        .poll(async () => (await (await call('status')).json()) as BillingStatus, {
          timeout: 15_000,
        })
        .toMatchObject({ tier, status: 'active', checkoutPendingTier: null });
      expect((await stripe.subscriptions.list({ customer })).data).toHaveLength(1);
      expect((await stripe.invoices.list({ customer, status: 'paid' })).data).toHaveLength(1);
      const portal = await call('portal', {});
      expect(portal.ok).toBe(true);
      const redirect = (await portal.json()) as BillingRedirect;
      expect(new URL(redirect.url).hostname).toBe('billing.stripe.com');
    } finally {
      const row = await getSubscription(env, userId);
      const customerId = row?.stripe_customer_id;
      try {
        if (customerId) await stripe.customers.del(customerId);
      } finally {
        const cleaned = await fetch(`${authUrl}/admin/users/${userId}`, {
          method: 'DELETE',
          headers: adminHeaders,
        });
        expect(cleaned.ok).toBe(true);
      }
    }
  }, 60_000);
});
