/**
 * Unit tests for the Stripe webhook handler (offline).
 *
 * Signature verification uses the REAL stripe-node verifier with the SubtleCrypto
 * provider (same code path as the worker); test payloads are signed with a test
 * secret using Web Crypto. Stripe API reads (`subscriptions.retrieve`) are mocked
 * by wrapping the real client; Supabase REST calls are stubbed via global fetch.
 */
import { webcrypto } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { handleStripeWebhook, mapStripeStatus, tierFromSubscription } from './webhook.js';
import type { Env } from './env.js';

// Node < 19 does not expose Web Crypto as a global; the stripe verifier's
// SubtleCrypto provider (and the test signer) need it.
if (!globalThis.crypto?.subtle) {
  Object.defineProperty(globalThis, 'crypto', { value: webcrypto, configurable: true });
}

const WEBHOOK_SECRET = 'whsec_testsecret';

const { retrieveMock, notifyPaymentFailure, settlePaygRenewal, constructEventSpy } = vi.hoisted(
  () => ({
    retrieveMock: vi.fn(),
    notifyPaymentFailure: vi.fn(),
    settlePaygRenewal: vi.fn(),
    constructEventSpy: vi.fn(),
  }),
);
vi.mock('./email.js', () => ({ notifyPaymentFailure }));
vi.mock('./payg.js', () => ({ settlePaygRenewal }));

// Keep real signature verification (constructEventAsync is offline crypto) but
// prevent any network calls by replacing subscriptions.retrieve. The wrapped
// constructEventAsync records invocations so tests can prove oversized bodies
// never reach verification.
vi.mock('@announceit/billing/stripe', async () => {
  const StripeReal = (await import('stripe')).default;
  return {
    createStripe: () => {
      const client = new StripeReal('sk_test_x');
      Object.assign(client.subscriptions, { retrieve: retrieveMock });
      const realConstruct = client.webhooks.constructEventAsync.bind(client.webhooks);
      Object.assign(client.webhooks, {
        constructEventAsync: (...args: Parameters<typeof realConstruct>) => {
          constructEventSpy();
          return realConstruct(...args);
        },
      });
      return client;
    },
  };
});

const baseEnv: Env = {
  SUPABASE_URL: 'https://db.test',
  SUPABASE_ANON_KEY: 'anon',
  SUPABASE_SERVICE_ROLE_KEY: 'service',
  STRIPE_SECRET_KEY: 'sk_test_x',
  STRIPE_WEBHOOK_SECRET: WEBHOOK_SECRET,
  ALLOWED_ORIGINS: 'http://localhost:5173',
  ALLOW_DEV_AUTH: 'false',
};

/** Signs a payload the way Stripe would, using Web Crypto HMAC-SHA256. */
async function signPayload(payload: string, secret: string): Promise<string> {
  const timestamp = Math.floor(Date.now() / 1000);
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const signed = await crypto.subtle.sign(
    'HMAC',
    key,
    new TextEncoder().encode(`${timestamp}.${payload}`),
  );
  const hex = Array.from(new Uint8Array(signed))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return `t=${timestamp},v1=${hex}`;
}

function subscriptionFixture(overrides: Record<string, unknown> = {}) {
  return {
    id: 'sub_123',
    object: 'subscription',
    customer: 'cus_123',
    status: 'active',
    items: {
      data: [
        {
          current_period_start: 1_700_000_000,
          current_period_end: 1_702_592_000,
          price: { lookup_key: 'announceit_premium_monthly', metadata: {} },
        },
      ],
    },
    ...overrides,
  };
}

function eventPayload(type: string, object: unknown): string {
  return JSON.stringify({ id: 'evt_1', object: 'event', type, data: { object } });
}

interface CapturedPatch {
  body: Record<string, unknown>;
  url: string;
}

/** Stubs Supabase REST: subscription lookups return `row`; PATCHes are captured. */
function stubSupabase(
  row: Record<string, unknown> | null,
  options: { concurrentRow?: Record<string, unknown> } = {},
): { patches: CapturedPatch[] } {
  const patches: CapturedPatch[] = [];
  let current = row;
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: string | URL | Request, init?: { method?: string; body?: string }) => {
      const url = String(input);
      if (init?.method === 'PATCH') {
        patches.push({ url, body: JSON.parse(init.body ?? '{}') as Record<string, unknown> });
        if (options.concurrentRow && patches.length === 1) current = options.concurrentRow;
        const filters = new URL(url).searchParams;
        const revision = filters.get('mirror_revision');
        const id = filters.get('stripe_subscription_id');
        const subscription = current?.['stripe_subscription_id'];
        const noMatch =
          (revision && revision !== `eq.${current?.['mirror_revision']}`) ||
          (id && id !== (subscription === null ? 'is.null' : `eq.${subscription}`));
        return {
          ok: true,
          json: async () => (noMatch ? [] : [{ user_id: 'user-1' }]),
        } as unknown as Response;
      }
      if (url.includes('subscriptions?')) {
        return { ok: true, json: async () => (current ? [current] : []) } as unknown as Response;
      }
      return { ok: true, json: async () => [] } as unknown as Response;
    }),
  );
  return { patches };
}

async function call(payload: string, signature: string | null, env: Env = baseEnv) {
  const headers = new Headers({ 'Content-Type': 'application/json' });
  if (signature) headers.set('stripe-signature', signature);
  const request = new Request('https://api.test/billing/webhook', {
    method: 'POST',
    headers,
    body: payload,
  });
  return handleStripeWebhook(request, env);
}

const mirrorRow = {
  user_id: 'user-1',
  tier: 'free',
  status: 'active',
  stripe_customer_id: 'cus_123',
  stripe_subscription_id: null,
  mirror_revision: 0,
  payg_enabled: false,
  spending_cap_cents: null,
  current_period_start: new Date(0).toISOString(),
  current_period_end: new Date(0).toISOString(),
};

const checkoutAttempt = { id: 'checkout-1', tier: 'premium' };

describe('handleStripeWebhook signature verification', () => {
  beforeEach(() => {
    retrieveMock.mockReset();
    notifyPaymentFailure.mockReset();
  });
  afterEach(() => vi.unstubAllGlobals());

  it('rejects requests when STRIPE_WEBHOOK_SECRET is not configured', async () => {
    // exactOptionalPropertyTypes: omit the key entirely rather than setting undefined.
    const { STRIPE_WEBHOOK_SECRET: omittedSecret, ...envWithoutSecret } = baseEnv;
    expect(omittedSecret).toBe(WEBHOOK_SECRET);
    const result = await call('{}', 't=1,v1=abc', envWithoutSecret);
    expect(result.status).toBe(500);
    expect(result.body.error).toBe('webhook_not_configured');
  });

  it('rejects requests with a missing signature header', async () => {
    const result = await call('{}', null);
    expect(result.status).toBe(400);
    expect(result.body.error).toBe('missing_signature');
  });

  it('rejects an invalid signature', async () => {
    const logError = vi.spyOn(console, 'error').mockImplementation(() => {});
    const payload = eventPayload('customer.subscription.updated', subscriptionFixture());
    try {
      const result = await call(payload, `t=${Math.floor(Date.now() / 1000)},v1=deadbeef`);
      expect(result.status).toBe(400);
      expect(result.body.error).toBe('invalid_signature');
      expect(logError.mock.calls).toEqual([['Stripe webhook signature verification failed']]);
    } finally {
      logError.mockRestore();
    }
  });

  it('rejects a valid payload signed with the wrong secret', async () => {
    const payload = eventPayload('customer.subscription.updated', subscriptionFixture());
    const signature = await signPayload(payload, 'whsec_wrong');
    const result = await call(payload, signature);
    expect(result.status).toBe(400);
    expect(result.body.error).toBe('invalid_signature');
  });

  it('rejects an oversized payload before any signature verification', async () => {
    constructEventSpy.mockClear();
    const oversized = `{"pad":"${'x'.repeat(300 * 1024)}"}`;
    const result = await call(oversized, 't=1,v1=forged');
    expect(result.status).toBe(413);
    expect(result.body).toEqual({ error: 'payload_too_large' });
    expect(constructEventSpy).not.toHaveBeenCalled();
  });
});

describe('handleStripeWebhook reconciliation', () => {
  beforeEach(() => {
    retrieveMock.mockReset();
    settlePaygRenewal.mockReset();
  });
  afterEach(() => vi.unstubAllGlobals());

  it('mirrors tier + status for an active subscription event', async () => {
    const fixture = subscriptionFixture();
    retrieveMock.mockResolvedValue(fixture);
    const { patches } = stubSupabase(mirrorRow);

    const payload = eventPayload('customer.subscription.created', fixture);
    const result = await call(payload, await signPayload(payload, WEBHOOK_SECRET));

    expect(result.status).toBe(200);
    expect(patches).toHaveLength(1);
    expect(patches[0]?.url).toContain('stripe_subscription_id=is.null');
    expect(patches[0]?.body.tier).toBe('premium');
    expect(patches[0]?.body.status).toBe('active');
    expect(patches[0]?.body.stripe_subscription_id).toBe('sub_123');
    expect(patches[0]?.body.current_period_start).toBe(
      new Date(1_700_000_000 * 1000).toISOString(),
    );
    expect(patches[0]?.body.current_period_end).toBe(new Date(1_702_592_000 * 1000).toISOString());
  });

  it('keeps a delayed-payment Checkout on Free until Stripe confirms payment', async () => {
    const fixture = subscriptionFixture({
      metadata: { announceit_checkout_id: checkoutAttempt.id },
    });
    retrieveMock.mockResolvedValue(fixture);
    const { patches } = stubSupabase({ ...mirrorRow, stripe_checkout_attempt: checkoutAttempt });
    const session = {
      mode: 'subscription',
      subscription: fixture.id,
      customer: fixture.customer,
      client_reference_id: checkoutAttempt.id,
      payment_status: 'unpaid',
    };

    const created = eventPayload('customer.subscription.created', fixture);
    const completed = eventPayload('checkout.session.completed', session);
    for (const payload of [created, completed]) {
      const result = await call(payload, await signPayload(payload, WEBHOOK_SECRET));
      expect(result.body.patched).toBe(false);
    }
    expect(patches).toHaveLength(0);

    const paid = eventPayload('checkout.session.async_payment_succeeded', {
      ...session,
      payment_status: 'paid',
    });
    const result = await call(paid, await signPayload(paid, WEBHOOK_SECRET));
    expect(result.body.patched).toBe(true);
    expect(new URL(patches[0]?.url ?? '').searchParams.get('stripe_checkout_attempt->>id')).toBe(
      'eq.checkout-1',
    );
    expect(patches[0]?.body).toMatchObject({ tier: 'premium', stripe_checkout_attempt: null });
  });

  it('ignores a paid Checkout event for a retired reservation', async () => {
    const { patches } = stubSupabase({ ...mirrorRow, stripe_checkout_attempt: checkoutAttempt });
    const payload = eventPayload('checkout.session.completed', {
      mode: 'subscription',
      subscription: 'sub_old',
      customer: 'cus_123',
      client_reference_id: 'old-attempt',
      payment_status: 'paid',
    });
    const result = await call(payload, await signPayload(payload, WEBHOOK_SECRET));
    expect(result.body.patched).toBe(false);
    expect(retrieveMock).not.toHaveBeenCalled();
    expect(patches).toHaveLength(0);
  });

  it('retries a failed Stripe read without attaching an active event payload', async () => {
    const fixture = subscriptionFixture();
    retrieveMock.mockRejectedValueOnce(new Error('stripe unavailable'));
    const { patches } = stubSupabase(mirrorRow);

    const payload = eventPayload('customer.subscription.updated', fixture);
    const result = await call(payload, await signPayload(payload, WEBHOOK_SECRET));

    expect(result.status).toBe(500);
    expect(retrieveMock).toHaveBeenCalledWith('sub_123');
    expect(patches).toHaveLength(0);
  });

  it('does NOT mirror the paid tier for an incomplete (unpaid) subscription', async () => {
    const fixture = subscriptionFixture({ status: 'incomplete' });
    retrieveMock.mockResolvedValue(fixture);
    const { patches } = stubSupabase(mirrorRow);

    const payload = eventPayload('customer.subscription.created', fixture);
    const result = await call(payload, await signPayload(payload, WEBHOOK_SECRET));

    expect(result.status).toBe(200);
    expect(patches[0]?.body.status).toBe('incomplete');
    expect(patches[0]?.body.tier).toBeUndefined();
  });

  it('mirrors cancellation down to free tier', async () => {
    const fixture = subscriptionFixture({ status: 'canceled' });
    retrieveMock.mockResolvedValue(fixture);
    const { patches } = stubSupabase({
      ...mirrorRow,
      tier: 'premium',
      stripe_subscription_id: 'sub_123',
    });

    const payload = eventPayload('customer.subscription.deleted', fixture);
    const result = await call(payload, await signPayload(payload, WEBHOOK_SECRET));

    expect(result.status).toBe(200);
    expect(patches[0]?.body.tier).toBe('free');
    expect(patches[0]?.body.status).toBe('canceled');
    expect(patches[0]?.body.stripe_subscription_id).toBeNull();
  });

  it('does not let a delayed cancellation overwrite a replacement subscription', async () => {
    const oldSubscription = subscriptionFixture({ status: 'canceled' });
    retrieveMock.mockResolvedValue(oldSubscription);
    const { patches } = stubSupabase({
      ...mirrorRow,
      tier: 'standard',
      stripe_subscription_id: 'sub_replacement',
      payg_enabled: true,
    });

    const payload = eventPayload('customer.subscription.deleted', oldSubscription);
    const result = await call(payload, await signPayload(payload, WEBHOOK_SECRET));

    expect(result.status).toBe(200);
    expect(result.body.patched).toBe(false);
    expect(retrieveMock).not.toHaveBeenCalled();
    expect(patches).toHaveLength(0);
  });

  it('does not attach a canceled subscription to an empty mirror on replay', async () => {
    const fixture = subscriptionFixture({ status: 'canceled' });
    retrieveMock.mockResolvedValue(fixture);
    const { patches } = stubSupabase(mirrorRow);
    const payload = eventPayload('customer.subscription.deleted', fixture);
    const result = await call(payload, await signPayload(payload, WEBHOOK_SECRET));

    expect(result.body.patched).toBe(false);
    expect(patches).toHaveLength(0);
  });

  it('conditions reconciliation on the subscription identity observed in the mirror', async () => {
    const fixture = subscriptionFixture();
    retrieveMock.mockResolvedValue(fixture);
    const { patches } = stubSupabase(
      { ...mirrorRow, stripe_subscription_id: 'sub_123' },
      {
        concurrentRow: {
          ...mirrorRow,
          stripe_subscription_id: 'sub_replacement',
          mirror_revision: 1,
        },
      },
    );

    const payload = eventPayload('customer.subscription.updated', fixture);
    const result = await call(payload, await signPayload(payload, WEBHOOK_SECRET));

    expect(result.status).toBe(200);
    expect(result.body.patched).toBe(false);
    expect(patches).toHaveLength(1);
    expect(patches[0]?.url).toContain('stripe_subscription_id=eq.sub_123');
  });

  it('refetches Stripe when a newer mirror write lands for the same subscription', async () => {
    const row = { ...mirrorRow, stripe_subscription_id: 'sub_123', tier: 'premium' };
    const newer = subscriptionFixture({
      items: {
        data: [
          {
            current_period_start: 1_702_592_000,
            current_period_end: 1_705_184_000,
            price: { lookup_key: 'announceit_premium_monthly' },
          },
        ],
      },
    });
    const older = subscriptionFixture({ status: 'past_due' });
    retrieveMock.mockResolvedValueOnce(older).mockResolvedValueOnce(newer);
    const { patches } = stubSupabase(row, { concurrentRow: { ...row, mirror_revision: 1 } });
    const payload = eventPayload('customer.subscription.updated', older);

    const result = await call(payload, await signPayload(payload, WEBHOOK_SECRET));

    expect(result.status).toBe(200);
    expect(result.body.patched).toBe(true);
    expect(retrieveMock).toHaveBeenCalledTimes(2);
    expect(patches.map(({ url }) => new URL(url).searchParams.get('mirror_revision'))).toEqual([
      'eq.0',
      'eq.1',
    ]);
    expect(patches[1]?.body).toMatchObject({
      status: 'active',
      current_period_start: new Date(1_702_592_000_000).toISOString(),
    });
  });

  it('reconciles invoice.payment_failed via a fresh subscription retrieval', async () => {
    const fixture = subscriptionFixture({ status: 'past_due', latest_invoice: 'in_1' });
    retrieveMock.mockResolvedValue(fixture);
    const { patches } = stubSupabase({
      ...mirrorRow,
      tier: 'premium',
      stripe_subscription_id: 'sub_123',
    });

    const payload = eventPayload('invoice.payment_failed', {
      id: 'in_1',
      object: 'invoice',
      parent: {
        type: 'subscription_details',
        subscription_details: { subscription: 'sub_123', metadata: null },
      },
    });
    const result = await call(payload, await signPayload(payload, WEBHOOK_SECRET));

    expect(result.status).toBe(200);
    expect(retrieveMock).toHaveBeenCalledWith('sub_123');
    expect(patches[0]?.body.status).toBe('past_due');
    // past_due keeps the mirrored tier; entitlement enforcement is downstream.
    expect(patches[0]?.body.tier).toBeUndefined();
    expect(notifyPaymentFailure).toHaveBeenCalledExactlyOnceWith(
      baseEnv,
      'user-1',
      expect.objectContaining({ id: 'in_1' }),
    );
  });

  it.each([
    { shape: 'a string', subscription: 'sub_123' },
    { shape: 'an expanded object', subscription: { id: 'sub_123' } },
  ])('reconciles legacy invoice.subscription as $shape', async ({ subscription }) => {
    retrieveMock.mockResolvedValue(subscriptionFixture({ status: 'past_due' }));
    const { patches } = stubSupabase({
      ...mirrorRow,
      tier: 'premium',
      stripe_subscription_id: 'sub_123',
    });

    const payload = eventPayload('invoice.payment_failed', {
      id: 'in_1',
      object: 'invoice',
      subscription,
    });
    const result = await call(payload, await signPayload(payload, WEBHOOK_SECRET));

    expect(result.status).toBe(200);
    expect(retrieveMock).toHaveBeenCalledWith('sub_123');
    expect(patches).toHaveLength(1);
    expect(patches[0]?.body.status).toBe('past_due');
  });

  it('handles an expanded subscription object in invoice parent details', async () => {
    retrieveMock.mockResolvedValue(subscriptionFixture());
    const { patches } = stubSupabase({ ...mirrorRow, stripe_subscription_id: 'sub_123' });

    const payload = eventPayload('invoice.paid', {
      id: 'in_1',
      object: 'invoice',
      parent: {
        type: 'subscription_details',
        subscription_details: { subscription: { id: 'sub_123' }, metadata: null },
      },
    });
    const result = await call(payload, await signPayload(payload, WEBHOOK_SECRET));

    expect(result.status).toBe(200);
    expect(retrieveMock).toHaveBeenCalledWith('sub_123');
    expect(patches).toHaveLength(1);
  });

  it('retries a failed invoice reconciliation read', async () => {
    retrieveMock.mockRejectedValueOnce(new Error('stripe unavailable'));
    const { patches } = stubSupabase({ ...mirrorRow, stripe_subscription_id: 'sub_123' });
    const payload = eventPayload('invoice.paid', { subscription: 'sub_123' });
    const result = await call(payload, await signPayload(payload, WEBHOOK_SECRET));

    expect(result.status).toBe(500);
    expect(patches).toHaveLength(0);
  });

  it('acknowledges invoices without a subscription parent without writing', async () => {
    const { patches } = stubSupabase(mirrorRow);
    const payload = eventPayload('invoice.paid', {
      id: 'in_1',
      object: 'invoice',
      parent: null,
    });
    const result = await call(payload, await signPayload(payload, WEBHOOK_SECRET));

    expect(result.status).toBe(200);
    expect(result.body.patched).toBe(false);
    expect(retrieveMock).not.toHaveBeenCalled();
    expect(patches).toHaveLength(0);
  });

  it.each([
    {
      shape: 'modern string subscription',
      fields: {
        parent: {
          type: 'subscription_details',
          subscription_details: { subscription: 'sub_123', metadata: null },
        },
      },
    },
    {
      shape: 'modern expanded subscription',
      fields: {
        parent: {
          type: 'subscription_details',
          subscription_details: { subscription: { id: 'sub_123' }, metadata: null },
        },
      },
    },
    { shape: 'legacy string subscription', fields: { subscription: 'sub_123' } },
    { shape: 'legacy expanded subscription', fields: { subscription: { id: 'sub_123' } } },
  ])('dispatches invoice.created with a $shape', async ({ fields }) => {
    const invoice = {
      id: 'in_renewal',
      object: 'invoice',
      billing_reason: 'subscription_cycle',
      currency: 'usd',
      ...fields,
    };
    const payload = eventPayload('invoice.created', invoice);
    const result = await call(payload, await signPayload(payload, WEBHOOK_SECRET));

    expect(result).toMatchObject({ status: 200, body: { received: true } });
    expect(settlePaygRenewal).toHaveBeenCalledOnce();
    expect(settlePaygRenewal).toHaveBeenCalledWith(
      baseEnv,
      expect.anything(),
      'sub_123',
      expect.objectContaining({ id: 'in_renewal' }),
    );
    expect(retrieveMock).not.toHaveBeenCalled();
  });

  it('acknowledges a manual invoice without PAYG settlement', async () => {
    const invoice = { id: 'in_manual', object: 'invoice', billing_reason: 'manual' };
    const payload = eventPayload('invoice.created', invoice);
    const result = await call(payload, await signPayload(payload, WEBHOOK_SECRET));

    expect(result).toMatchObject({ status: 200, body: { received: true } });
    expect(settlePaygRenewal).not.toHaveBeenCalled();
    expect(retrieveMock).not.toHaveBeenCalled();
  });

  it('is idempotent: replaying the same event produces the same write', async () => {
    const fixture = subscriptionFixture();
    retrieveMock.mockResolvedValue(fixture);
    const { patches } = stubSupabase({ ...mirrorRow, stripe_subscription_id: 'sub_123' });

    const payload = eventPayload('customer.subscription.updated', fixture);
    const signature = await signPayload(payload, WEBHOOK_SECRET);
    await call(payload, signature);
    await call(payload, signature);

    expect(patches).toHaveLength(2);
    expect(patches[0]?.body).toEqual(patches[1]?.body);
  });

  it('acknowledges events for unknown customers without writing', async () => {
    retrieveMock.mockResolvedValue(subscriptionFixture());
    const { patches } = stubSupabase(null);

    const payload = eventPayload('customer.subscription.updated', subscriptionFixture());
    const result = await call(payload, await signPayload(payload, WEBHOOK_SECRET));

    expect(result.status).toBe(200);
    expect(patches).toHaveLength(0);
  });

  it('acknowledges and ignores unhandled event types', async () => {
    const { patches } = stubSupabase(mirrorRow);
    const payload = eventPayload('charge.succeeded', { id: 'ch_1' });
    const result = await call(payload, await signPayload(payload, WEBHOOK_SECRET));

    expect(result.status).toBe(200);
    expect(result.body.ignored).toBe('charge.succeeded');
    expect(patches).toHaveLength(0);
  });
});

describe('mapStripeStatus', () => {
  it('maps stripe statuses onto the local enum', () => {
    expect(mapStripeStatus('active')).toBe('active');
    expect(mapStripeStatus('trialing')).toBe('active');
    expect(mapStripeStatus('past_due')).toBe('past_due');
    expect(mapStripeStatus('unpaid')).toBe('incomplete');
    expect(mapStripeStatus('canceled')).toBe('canceled');
    expect(mapStripeStatus('incomplete_expired')).toBe('canceled');
    expect(mapStripeStatus('incomplete')).toBe('incomplete');
    expect(mapStripeStatus('paused')).toBe('incomplete');
  });
});

describe('tierFromSubscription', () => {
  it('derives the tier from the price lookup key', () => {
    expect(tierFromSubscription(subscriptionFixture())).toBe('premium');
  });

  it('derives the tier from price metadata when lookup key is absent', () => {
    const sub = {
      items: { data: [{ price: { lookup_key: null, metadata: { announceit_tier: 'standard' } } }] },
    };
    expect(tierFromSubscription(sub)).toBe('standard');
  });

  it('returns null for unknown prices', () => {
    const sub = { items: { data: [{ price: { lookup_key: 'something_else', metadata: {} } }] } };
    expect(tierFromSubscription(sub)).toBeNull();
  });
});
