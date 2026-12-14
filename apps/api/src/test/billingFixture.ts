import {
  createSubscription,
  createStripe,
  createTestCustomerWithCard,
  resolveTierPrices,
} from '@announceit/billing/stripe';
import type { Env } from '../env.js';

export interface BillingFixture {
  readonly userId: string;
}

export async function withBillingFixture<T>(
  env: Env,
  test: (fixture: BillingFixture) => Promise<T>,
): Promise<T> {
  const host = new URL(env.SUPABASE_URL).hostname;
  if (
    !['localhost', '127.0.0.1', 'shxvcdyxphabegmtlsuh.supabase.co'].includes(host) ||
    !env.SUPABASE_SERVICE_ROLE_KEY ||
    !/^[sr]k_test_/.test(env.STRIPE_SECRET_KEY)
  ) {
    throw new Error('Billing fixtures require local or hosted dev Supabase and a Stripe test key.');
  }

  const baseUrl = env.SUPABASE_URL.replace(/\/$/, '');
  const headers = {
    apikey: env.SUPABASE_SERVICE_ROLE_KEY,
    Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
    'Content-Type': 'application/json',
  };
  const suffix = crypto.randomUUID();
  const userResponse = await fetch(`${baseUrl}/auth/v1/admin/users`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      email: `billing.integration.${suffix}@example.test`,
      password: `${crypto.randomUUID()}aA1!`,
      email_confirm: true,
    }),
  });
  if (!userResponse.ok) {
    throw new Error(
      `Creating billing test user failed: ${userResponse.status} ${await userResponse.text()}`,
    );
  }
  const { id: userId } = (await userResponse.json()) as { id: string };

  const stripe = createStripe(env.STRIPE_SECRET_KEY);
  let customerId: string | undefined;
  let subscriptionId: string | undefined;
  async function cleanup(): Promise<void> {
    const failures: string[] = [];
    if (subscriptionId) {
      try {
        await stripe.subscriptions.cancel(subscriptionId);
      } catch (error) {
        failures.push(`cancel test subscription: ${String(error)}`);
      }
    }
    if (customerId) {
      try {
        await stripe.customers.del(customerId);
      } catch (error) {
        failures.push(`delete test customer: ${String(error)}`);
      }
    }
    try {
      const response = await fetch(`${baseUrl}/auth/v1/admin/users/${userId}`, {
        method: 'DELETE',
        headers,
      });
      if (!response.ok) failures.push(`delete test user: HTTP ${response.status}`);
    } catch (error) {
      failures.push(`delete test user: ${String(error)}`);
    }
    if (failures.length) throw new Error(`Billing fixture cleanup failed: ${failures.join('; ')}`);
  }

  try {
    const customer = await createTestCustomerWithCard(stripe, `billing.${suffix}@example.test`);
    customerId = customer.id;
    const priceId = (await resolveTierPrices(stripe)).standard;
    const subscription = await createSubscription(stripe, customer.id, priceId);
    subscriptionId = subscription.id;
    const item = subscription.items.data[0];
    const mirrorResponse = await fetch(`${baseUrl}/rest/v1/subscriptions?user_id=eq.${userId}`, {
      method: 'PATCH',
      headers: { ...headers, Prefer: 'return=minimal' },
      body: JSON.stringify({
        tier: 'standard',
        status: subscription.status,
        stripe_customer_id: customer.id,
        stripe_subscription_id: subscription.id,
        stripe_checkout_attempt: null,
        payg_enabled: false,
        spending_cap_cents: null,
        ...(item?.current_period_start
          ? { current_period_start: new Date(item.current_period_start * 1000).toISOString() }
          : {}),
        ...(item?.current_period_end
          ? { current_period_end: new Date(item.current_period_end * 1000).toISOString() }
          : {}),
      }),
    });
    if (!mirrorResponse.ok) {
      throw new Error(
        `Mirroring billing test subscription failed: ${mirrorResponse.status} ${await mirrorResponse.text()}`,
      );
    }
  } catch (error) {
    try {
      await cleanup();
    } catch (cleanupError) {
      throw new Error(`${String(error)}. ${String(cleanupError)}`);
    }
    throw error;
  }

  try {
    return await test({ userId });
  } finally {
    await cleanup();
  }
}
