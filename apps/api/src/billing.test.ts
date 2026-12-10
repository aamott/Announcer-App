/**
 * Unit tests for billing tier mirroring (security-hardening, offline).
 *
 * Verifies that `changeSubscription` mirrors the paid tier into the local
 * `subscriptions` table ONLY when Stripe reports the subscription as active —
 * an `incomplete` subscription (no payment collected) must not grant the tier.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildStatus, changeSubscription, updatePayg } from './billing.js';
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

function stubSupabase(
  row: Record<string, unknown>,
  options: { widgets?: Record<string, unknown>[]; usage?: Record<string, unknown>[] } = {},
): { patches: CapturedPatch[]; urls: string[] } {
  const patches: CapturedPatch[] = [];
  const urls: string[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: string | URL | Request, init?: { method?: string; body?: string }) => {
      const url = String(input);
      urls.push(url);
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
      if (url.includes('widgets?')) {
        return { ok: true, json: async () => options.widgets ?? [] } as unknown as Response;
      }
      return { ok: true, json: async () => options.usage ?? [] } as unknown as Response;
    }),
  );
  return { patches, urls };
}

describe('changeSubscription tier mirroring', () => {
  afterEach(() => {
    vi.useRealTimers();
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

  it('uses the shared Stripe status mapping for unpaid tier changes', async () => {
    changeTierMock.mockResolvedValue({ id: 'sub_1', status: 'unpaid' });
    const { patches } = stubSupabase({
      ...freeRow,
      tier: 'standard',
      stripe_subscription_id: 'sub_1',
    });

    await changeSubscription(baseEnv, 'user-1', 'u@example.com', { tier: 'premium' });

    expect(patches[0]?.body.status).toBe('past_due');
    expect(patches[0]?.body.tier).toBeUndefined();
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

  it('keeps paid-tier display facts but free-tier entitlements for an incomplete mirror', async () => {
    stubSupabase(
      {
        ...freeRow,
        tier: 'standard',
        status: 'incomplete',
        payg_enabled: true,
      },
      { widgets: [{ id: 'w1' }], usage: [{ view_count: 100_500 }] },
    );

    const status = await buildStatus(baseEnv, 'user-1');

    expect(status.tier).toBe('standard');
    expect(status.status).toBe('incomplete');
    expect(status.paygEnabled).toBe(true);
    expect(status.paygAvailable).toBe(false);
    expect(status.includedViews).toBe(10_000);
    expect(status.baseCents).toBe(0);
    expect(status.paygCents).toBe(0);
    expect(status.accruedCents).toBe(0);
  });

  it('uses the current UTC month rather than a static/epoch period for free-effective rows', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-06-15T12:00:00.000Z'));
    const { urls } = stubSupabase(
      { ...freeRow, current_period_start: new Date(0).toISOString() },
      { widgets: [{ id: 'w1' }], usage: [] },
    );

    await buildStatus(baseEnv, 'user-1');

    const usageUrl = urls.find((url) => url.includes('usage_events?'));
    expect(decodeURIComponent(usageUrl ?? '')).toContain(
      'occurred_at=gte.2026-06-01T00:00:00.000Z',
    );
    expect(decodeURIComponent(usageUrl ?? '')).not.toContain('occurred_at=gte.1970-01-01');
    vi.useRealTimers();
  });

  it('uses the mirrored Stripe period for an entitled paid subscription', async () => {
    const stripePeriodStart = '2026-06-07T08:00:00.000Z';
    const { urls } = stubSupabase(
      {
        ...freeRow,
        tier: 'standard',
        stripe_subscription_id: 'sub_1',
        current_period_start: stripePeriodStart,
      },
      { widgets: [{ id: 'w1' }], usage: [] },
    );

    await buildStatus(baseEnv, 'user-1');

    const usageUrl = urls.find((url) => url.includes('usage_events?'));
    expect(decodeURIComponent(usageUrl ?? '')).toContain(`occurred_at=gte.${stripePeriodStart}`);
  });

  it('keeps paid-tier entitlements during the past_due dunning window', async () => {
    stubSupabase(
      { ...freeRow, tier: 'standard', status: 'past_due', payg_enabled: true },
      { widgets: [{ id: 'w1' }], usage: [{ view_count: 100_500 }] },
    );

    const status = await buildStatus(baseEnv, 'user-1');

    expect(status.paygAvailable).toBe(true);
    expect(status.includedViews).toBe(100_000);
    expect(status.baseCents).toBe(900);
    expect(status.paygCents).toBe(25);
    expect(status.accruedCents).toBe(925);
  });

  it('rejects PAYG enablement when a paid mirror is not currently entitled', async () => {
    stubSupabase({ ...freeRow, tier: 'premium', status: 'incomplete' });

    const result = await updatePayg(baseEnv, 'user-1', {
      enabled: true,
      spendingCapCents: 1_000,
    });

    expect(result).toMatchObject({ status: 400 });
  });

  it('downgrade to free mirrors free tier immediately (no payment involved)', async () => {
    const { patches } = stubSupabase({ ...freeRow, tier: 'premium', stripe_subscription_id: null });

    await changeSubscription(baseEnv, 'user-1', 'u@example.com', { tier: 'free' });

    expect(patches[0]?.body.tier).toBe('free');
    expect(patches[0]?.body.payg_enabled).toBe(false);
  });
});
