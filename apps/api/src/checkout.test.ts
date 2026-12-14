import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { openBillingPortal, startCheckout } from './checkout.js';
import type { Env } from './env.js';
import type { CheckoutAttempt, SubscriptionRow } from './supabase.js';

const stripe = vi.hoisted(() => ({
  customer: vi.fn(),
  create: vi.fn(),
  retrieve: vi.fn(),
  list: vi.fn(),
  subscriptions: vi.fn(),
  subscription: vi.fn(),
  portal: vi.fn(),
}));

vi.mock('@announceit/billing/stripe', () => ({
  createStripe: () => ({
    customers: { create: stripe.customer },
    checkout: { sessions: { create: stripe.create, retrieve: stripe.retrieve, list: stripe.list } },
    subscriptions: { list: stripe.subscriptions, retrieve: stripe.subscription },
    billingPortal: { sessions: { create: stripe.portal } },
  }),
  resolveTierPrices: () => ({ standard: 'price_std', premium: 'price_premium' }),
}));

const env: Env = {
  SUPABASE_URL: 'https://db.test',
  SUPABASE_ANON_KEY: 'anon',
  SUPABASE_SERVICE_ROLE_KEY: 'service',
  STRIPE_SECRET_KEY: 'sk_test_x',
  ALLOWED_ORIGINS: 'https://dashboard.test',
  PAYG_CENTS_PER_VIEW: '0.05',
  ALLOW_DEV_AUTH: 'false',
  HOSTED_BILLING_ENABLED: 'true',
};

const hostedSession = {
  status: 'open',
  id: 'cs_test_1',
  url: 'https://checkout.stripe.com/session',
};

function stubMirror(overrides: Partial<SubscriptionRow> = {}) {
  const row: SubscriptionRow = {
    user_id: 'user-1',
    tier: 'free',
    status: 'active',
    stripe_customer_id: null,
    stripe_subscription_id: null,
    stripe_checkout_attempt: null,
    payg_enabled: false,
    spending_cap_cents: null,
    current_period_start: new Date(0).toISOString(),
    current_period_end: new Date(0).toISOString(),
    ...overrides,
  };
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: string, init: RequestInit) => {
      const url = new URL(input);
      if (init.method !== 'PATCH') return Response.json([row]);
      const matches = (key: string, value: string | null) => {
        const filter = url.searchParams.get(key);
        return !filter || filter === (value === null ? 'is.null' : `eq.${value}`);
      };
      if (
        !matches('stripe_subscription_id', row.stripe_subscription_id) ||
        !matches('stripe_checkout_attempt', row.stripe_checkout_attempt?.id ?? null) ||
        !matches('stripe_checkout_attempt->>id', row.stripe_checkout_attempt?.id ?? null)
      ) {
        return Response.json([]);
      }
      Object.assign(row, JSON.parse(String(init.body)));
      return Response.json([row]);
    }),
  );
  return row;
}

describe('hosted Checkout', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    stripe.customer.mockResolvedValue({ id: 'cus_123' });
    stripe.create.mockResolvedValue(hostedSession);
    stripe.retrieve.mockResolvedValue(hostedSession);
    stripe.list.mockReturnValue([]);
    stripe.subscriptions.mockReturnValue([]);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('serializes purchases for different tiers, then resumes the winning session', async () => {
    const row = stubMirror();
    const results = await Promise.all([
      startCheckout(env, row.user_id, { tier: 'standard' }),
      startCheckout(env, row.user_id, { tier: 'premium' }),
    ]);
    expect(results).toEqual([{ url: hostedSession.url }, expect.objectContaining({ status: 409 })]);
    expect(row.stripe_checkout_attempt?.tier).toBe('standard');
    expect(row.stripe_subscription_id).toBeNull();
    expect(stripe.customer).toHaveBeenCalledTimes(1);
    expect(stripe.create).toHaveBeenCalledTimes(1);
    expect(stripe.create).toHaveBeenCalledWith(
      expect.objectContaining({
        customer: 'cus_123',
        line_items: [{ price: 'price_std', quantity: 1 }],
        client_reference_id: row.stripe_checkout_attempt?.id,
        expires_at: row.stripe_checkout_attempt?.expiresAt,
        success_url: 'https://dashboard.test/billing?checkout=success',
      }),
      { idempotencyKey: `announceit-checkout:${row.stripe_checkout_attempt?.id}` },
    );
    await expect(startCheckout(env, row.user_id, { tier: 'standard' })).resolves.toEqual({
      url: hostedSession.url,
    });
    expect(stripe.retrieve).toHaveBeenCalledWith(hostedSession.id);
    expect(stripe.create).toHaveBeenCalledTimes(1);
  });

  it('retries an ambiguous create with the same reserved price, expiry, and key', async () => {
    const row = stubMirror();
    stripe.create.mockRejectedValueOnce(new Error('Stripe connection interrupted'));
    await expect(startCheckout(env, row.user_id, { tier: 'premium' })).rejects.toThrow(
      'interrupted',
    );
    expect(row.stripe_checkout_attempt?.sessionId).toBeUndefined();
    await expect(startCheckout(env, row.user_id, { tier: 'standard' })).resolves.toMatchObject({
      status: 409,
    });
    await expect(startCheckout(env, row.user_id, { tier: 'premium' })).resolves.toEqual({
      url: hostedSession.url,
    });
    expect(stripe.customer).toHaveBeenCalledTimes(1);
    expect(stripe.create.mock.calls).toHaveLength(2);
    expect(stripe.create.mock.calls[0]).toEqual(stripe.create.mock.calls[1]);
  });

  it('renews an expired attempt using a fresh price and key', async () => {
    const previous: CheckoutAttempt = {
      id: 'old-attempt',
      tier: 'standard',
      priceId: 'price_std',
      expiresAt: 1,
      returnUrl: 'https://old-dashboard.test/billing',
      sessionId: 'cs_expired',
    };
    const row = stubMirror({ stripe_customer_id: 'cus_123', stripe_checkout_attempt: previous });
    stripe.retrieve.mockResolvedValue({ status: 'expired' });
    await expect(startCheckout(env, row.user_id, { tier: 'premium' })).resolves.toEqual({
      url: hostedSession.url,
    });
    expect(row.stripe_checkout_attempt).toMatchObject({
      tier: 'premium',
      priceId: 'price_premium',
    });
    expect(row.stripe_checkout_attempt?.id).not.toBe(previous.id);
    expect(stripe.customer).not.toHaveBeenCalled();
  });

  it('recovers an open session after the create retry window without opening another', async () => {
    const previous: CheckoutAttempt = {
      id: 'previous-attempt',
      tier: 'standard',
      priceId: 'price_std',
      expiresAt: Math.floor(Date.now() / 1000) + 600,
      returnUrl: 'https://dashboard.test/billing',
    };
    const row = stubMirror({ stripe_customer_id: 'cus_123', stripe_checkout_attempt: previous });
    stripe.list.mockReturnValue([{ ...hostedSession, client_reference_id: previous.id }]);
    await expect(startCheckout(env, row.user_id, { tier: 'standard' })).resolves.toEqual({
      url: hostedSession.url,
    });
    expect(stripe.create).not.toHaveBeenCalled();
  });

  it.each(['paid', 'unpaid'])(
    'recovers a completed session with %s payment without starting another',
    async (paymentStatus) => {
      const attempt: CheckoutAttempt = {
        id: 'previous-attempt',
        tier: 'premium',
        priceId: 'price_premium',
        expiresAt: 1,
        returnUrl: 'https://dashboard.test/billing',
        sessionId: 'cs_existing',
      };
      const row = stubMirror({ stripe_customer_id: 'cus_123', stripe_checkout_attempt: attempt });
      stripe.retrieve.mockResolvedValue({
        status: 'complete',
        payment_status: paymentStatus,
        subscription: 'sub_1',
      });
      stripe.subscription.mockResolvedValue({
        id: 'sub_1',
        customer: 'cus_123',
        status: 'active',
        metadata: { announceit_checkout_id: attempt.id },
        items: { data: [{ price: { lookup_key: 'announceit_premium_monthly' } }] },
      });

      await expect(startCheckout(env, row.user_id, { tier: 'premium' })).resolves.toMatchObject({
        status: 409,
      });
      expect(stripe.create).not.toHaveBeenCalled();
      expect(row.tier).toBe(paymentStatus === 'paid' ? 'premium' : 'free');
      expect(row.stripe_subscription_id).toBe(paymentStatus === 'paid' ? 'sub_1' : null);
    },
  );

  it('blocks Checkout and Portal while the launch switch is off', async () => {
    const row = stubMirror({ stripe_customer_id: 'cus_123' });
    const disabled = { ...env, HOSTED_BILLING_ENABLED: 'false' };
    await expect(startCheckout(disabled, row.user_id, { tier: 'standard' })).resolves.toMatchObject(
      { status: 503 },
    );
    await expect(openBillingPortal(disabled, row.user_id)).resolves.toMatchObject({ status: 503 });
    expect(fetch).not.toHaveBeenCalled();
    expect(stripe.create).not.toHaveBeenCalled();
  });

  it('opens a portal only for the current user’s existing billing customer', async () => {
    const row = stubMirror();
    await expect(openBillingPortal(env, row.user_id)).resolves.toMatchObject({ status: 409 });
    row.stripe_customer_id = 'cus_123';
    const url = 'https://billing.stripe.com/session';
    stripe.portal.mockResolvedValue({ url });
    await expect(openBillingPortal(env, row.user_id)).resolves.toEqual({ url });
    expect(stripe.portal).toHaveBeenCalledExactlyOnceWith({
      customer: 'cus_123',
      return_url: 'https://dashboard.test/billing',
    });
  });
});
