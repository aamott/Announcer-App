/**
 * Unit tests for billing tier mirroring (security-hardening, offline).
 *
 * Verifies that `changeSubscription` mirrors the paid tier into the local
 * `subscriptions` table ONLY when Stripe reports the subscription as active —
 * an `incomplete` subscription (no payment collected) must not grant the tier.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { changeSubscription } from './billing.js';
import type { Env } from './env.js';

const { createSubscriptionMock, changeTierMock } = vi.hoisted(() => ({
  createSubscriptionMock: vi.fn(),
  changeTierMock: vi.fn(),
}));

vi.mock('@announceit/billing/stripe', async () => {
  const StripeReal = (await import('stripe')).default;
  return {
    createStripe: () => new StripeReal('sk_test_x'),
    attachTestCard: vi.fn(async () => undefined),
    ensureCustomer: vi.fn(async () => ({ id: 'cus_123', deleted: false })),
    ensureTierPrices: vi.fn(async () => ({ standard: 'price_std', premium: 'price_prem' })),
    createSubscription: createSubscriptionMock,
    changeSubscriptionTier: changeTierMock,
  };
});

const baseEnv: Env = {
  SUPABASE_URL: 'https://db.test',
  SUPABASE_ANON_KEY: 'anon',
  SUPABASE_SERVICE_ROLE_KEY: 'service',
  STRIPE_SECRET_KEY: 'sk_test_x',
  ALLOWED_ORIGINS: 'http://localhost:5173',
  PAYG_CENTS_PER_VIEW: '0.05',
  ALLOW_DEV_AUTH: 'false',
};

const freeRow = {
  user_id: 'user-1',
  tier: 'free',
  status: 'active',
  stripe_customer_id: 'cus_123',
  stripe_subscription_id: null,
  payg_enabled: false,
  spending_cap_cents: null,
  current_period_start: new Date(0).toISOString(),
  current_period_end: new Date(0).toISOString(),
};

interface CapturedPatch {
  body: Record<string, unknown>;
}

function stubSupabase(row: Record<string, unknown>): { patches: CapturedPatch[] } {
  const patches: CapturedPatch[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: string | URL | Request, init?: { method?: string; body?: string }) => {
      const url = String(input);
      if (init?.method === 'PATCH') {
        patches.push({ body: JSON.parse(init.body ?? '{}') as Record<string, unknown> });
        return {
          ok: true,
          json: async () => [{ ...row, ...(JSON.parse(init.body ?? '{}') as object) }],
        } as unknown as Response;
      }
      if (url.includes('subscriptions?')) {
        return { ok: true, json: async () => [row] } as unknown as Response;
      }
      // widgets / usage_events
      return { ok: true, json: async () => [] } as unknown as Response;
    }),
  );
  return { patches };
}

describe('changeSubscription tier mirroring', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    createSubscriptionMock.mockReset();
    changeTierMock.mockReset();
  });

  it('mirrors the tier when Stripe reports the subscription active', async () => {
    createSubscriptionMock.mockResolvedValue({ id: 'sub_1', status: 'active' });
    const { patches } = stubSupabase(freeRow);

    const result = await changeSubscription(baseEnv, 'user-1', 'u@example.com', {
      tier: 'premium',
    });

    expect(patches).toHaveLength(1);
    expect(patches[0]?.body.tier).toBe('premium');
    expect(patches[0]?.body.status).toBe('active');
    expect(result).not.toHaveProperty('message');
  });

  it('does NOT mirror the tier when the subscription is incomplete (unpaid)', async () => {
    createSubscriptionMock.mockResolvedValue({ id: 'sub_1', status: 'incomplete' });
    const { patches } = stubSupabase(freeRow);

    await changeSubscription(baseEnv, 'user-1', 'u@example.com', { tier: 'premium' });

    expect(patches).toHaveLength(1);
    // The critical security invariant: no tier write without payment confirmation.
    expect(patches[0]?.body.tier).toBeUndefined();
    expect(patches[0]?.body.status).toBe('incomplete');
    // The Stripe ids ARE mirrored so the webhook can reconcile this user later.
    expect(patches[0]?.body.stripe_subscription_id).toBe('sub_1');
    expect(patches[0]?.body.stripe_customer_id).toBe('cus_123');
  });

  it('does NOT mirror the tier on a tier change that stays incomplete', async () => {
    changeTierMock.mockResolvedValue({ id: 'sub_1', status: 'incomplete' });
    const { patches } = stubSupabase({ ...freeRow, stripe_subscription_id: 'sub_1' });

    await changeSubscription(baseEnv, 'user-1', 'u@example.com', { tier: 'standard' });

    expect(patches[0]?.body.tier).toBeUndefined();
    expect(patches[0]?.body.status).toBe('incomplete');
  });

  it('mirrors the tier on a tier change that remains active', async () => {
    changeTierMock.mockResolvedValue({ id: 'sub_1', status: 'active' });
    const { patches } = stubSupabase({
      ...freeRow,
      tier: 'standard',
      stripe_subscription_id: 'sub_1',
    });

    await changeSubscription(baseEnv, 'user-1', 'u@example.com', { tier: 'premium' });

    expect(patches[0]?.body.tier).toBe('premium');
    expect(patches[0]?.body.status).toBe('active');
  });

  it('downgrade to free mirrors free tier immediately (no payment involved)', async () => {
    const { patches } = stubSupabase({ ...freeRow, tier: 'premium', stripe_subscription_id: null });

    await changeSubscription(baseEnv, 'user-1', 'u@example.com', { tier: 'free' });

    expect(patches[0]?.body.tier).toBe('free');
    expect(patches[0]?.body.payg_enabled).toBe(false);
  });
});
