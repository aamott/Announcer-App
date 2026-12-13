/**
 * Unit tests for billing tier mirroring (security-hardening, offline).
 *
 * Verifies that `changeSubscription` mirrors the paid tier into the local
 * `subscriptions` table ONLY when Stripe reports the subscription as active —
 * an `incomplete` subscription (no payment collected) must not grant the tier.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import Stripe from 'stripe';
import { buildStatus, changeSubscription, updatePayg } from './billing.js';
import type { Env } from './env.js';

const { createSubscriptionMock, changeTierMock, cancelMock } = vi.hoisted(() => ({
  createSubscriptionMock: vi.fn(),
  changeTierMock: vi.fn(),
  cancelMock: vi.fn(),
}));

vi.mock('@announceit/billing/stripe', async () => {
  return {
    createStripe: () => ({ subscriptions: { cancel: cancelMock } }),
    attachTestCard: vi.fn(async () => undefined),
    ensureCustomer: vi.fn(async () => ({ id: 'cus_123', deleted: false })),
    resolveTierPrices: vi.fn(async () => ({ standard: 'price_std', premium: 'price_prem' })),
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
const paygEnv: Env = { ...baseEnv, PAYG_ACTIVATED: 'true' };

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

type FetchInput = string | URL | Request;

function stubSupabase(
  row: Record<string, unknown>,
  views = 0,
): { patches: CapturedPatch[]; usageQueries: Record<string, unknown>[] } {
  const patches: CapturedPatch[] = [];
  const usageQueries: Record<string, unknown>[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: FetchInput, init?: { method?: string; body?: string }) => {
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
      if (url.endsWith('/rpc/sum_owner_widget_views_since') && init?.method === 'POST') {
        usageQueries.push(JSON.parse(init.body ?? '{}') as Record<string, unknown>);
        return Response.json(views);
      }
      throw new Error(`Unexpected billing request: ${url}`);
    }),
  );
  return { patches, usageQueries };
}

describe('changeSubscription tier mirroring', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    createSubscriptionMock.mockReset();
    changeTierMock.mockReset();
    cancelMock.mockReset();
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
    expect(result).toMatchObject({ tier: 'premium', status: 'active' });
    expect(fetch).toHaveBeenCalledTimes(3);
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
      100_500,
    );

    const status = await buildStatus(paygEnv, 'user-1');

    expect(status.tier).toBe('standard');
    expect(status.status).toBe('incomplete');
    expect(status.paygEnabled).toBe(true);
    expect(status.paygAvailable).toBe(false);
    expect(status.includedViews).toBe(1_000);
    expect(status.baseCents).toBe(0);
    expect(status.paygCents).toBe(0);
    expect(status.accruedCents).toBe(0);
  });

  it('uses the current UTC month rather than a static/epoch period for free-effective rows', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-06-15T12:00:00.000Z'));
    const { usageQueries } = stubSupabase({
      ...freeRow,
      current_period_start: new Date(0).toISOString(),
    });

    await buildStatus(baseEnv, 'user-1');

    expect(usageQueries).toEqual([{ p_owner_id: 'user-1', p_since: '2026-06-01T00:00:00.000Z' }]);
    vi.useRealTimers();
  });

  it('uses the mirrored Stripe period for an entitled paid subscription', async () => {
    const stripePeriodStart = '2026-06-07T08:00:00.000Z';
    const { usageQueries } = stubSupabase({
      ...freeRow,
      tier: 'standard',
      stripe_subscription_id: 'sub_1',
      current_period_start: stripePeriodStart,
    });

    await buildStatus(baseEnv, 'user-1');

    expect(usageQueries).toEqual([{ p_owner_id: 'user-1', p_since: stripePeriodStart }]);
  });

  it('keeps paid-tier entitlements during the past_due dunning window', async () => {
    stubSupabase({ ...freeRow, tier: 'standard', status: 'past_due', payg_enabled: true }, 30_000);

    const status = await buildStatus(paygEnv, 'user-1');

    expect(status.paygAvailable).toBe(true);
    expect(status.includedViews).toBe(25_000);
    expect(status.baseCents).toBe(1000);
    expect(status.paygCents).toBe(250);
    expect(status.accruedCents).toBe(1250);
  });

  it('rejects PAYG enablement when a paid mirror is not currently entitled', async () => {
    stubSupabase({ ...freeRow, tier: 'premium', status: 'incomplete' });

    const result = await updatePayg(paygEnv, 'user-1', {
      enabled: true,
      spendingCapCents: 1_000,
    });

    expect(result).toMatchObject({ status: 400 });
  });

  it('rejects PAYG activation before looking up or changing the subscription at launch', async () => {
    stubSupabase({ ...freeRow, tier: 'standard' });

    const result = await updatePayg(baseEnv, 'user-1', {
      enabled: true,
      spendingCapCents: 5_000,
    });

    expect(result).toMatchObject({ status: 403 });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('ignores stored PAYG opt-ins when reporting launch billing status', async () => {
    stubSupabase({ ...freeRow, tier: 'standard', payg_enabled: true }, 100_500);

    const status = await buildStatus(baseEnv, 'user-1');

    expect(status).toMatchObject({
      paygAvailable: false,
      paygEnabled: false,
      paygCents: 0,
    });
  });

  it('continues to allow spending cap changes while PAYG is dormant', async () => {
    const { patches } = stubSupabase({ ...freeRow, tier: 'standard' });

    const result = await updatePayg(baseEnv, 'user-1', {
      enabled: false,
      spendingCapCents: 5_000,
    });

    expect(patches).toEqual([{ body: { payg_enabled: false, spending_cap_cents: 5_000 } }]);
    expect(result).toMatchObject({ spendingCapCents: 5_000 });
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it.each([null, 'sub_old'])(
    'does not clear a replacement after observing %s',
    async (observedId) => {
      let row = {
        ...freeRow,
        tier: 'premium',
        stripe_subscription_id: observedId as string | null,
      };
      if (observedId) {
        cancelMock.mockImplementation(async () => {
          row = { ...row, stripe_subscription_id: 'sub_new' };
        });
      }
      vi.stubGlobal(
        'fetch',
        vi.fn(async (input: FetchInput, init?: { method?: string }) => {
          const url = new URL(String(input));
          if (init?.method === 'PATCH') {
            if (!observedId) row = { ...row, stripe_subscription_id: 'sub_new' };
            const expected = observedId ? `eq.${observedId}` : 'is.null';
            expect(url.searchParams.get('stripe_subscription_id')).toBe(expected);
            return Response.json([]);
          }
          return Response.json([row]);
        }),
      );

      const result = await changeSubscription(baseEnv, 'user-1', 'u@example.com', { tier: 'free' });

      expect(result).toMatchObject({ status: 409 });
      expect(row.stripe_subscription_id).toBe('sub_new');
      expect(cancelMock).toHaveBeenCalledTimes(observedId ? 1 : 0);
    },
  );

  it('accepts a cancellation webhook that already cleared the subscription', async () => {
    let row = { ...freeRow, tier: 'premium', stripe_subscription_id: 'sub_old' as string | null };
    cancelMock.mockImplementation(async () => {
      row = { ...row, tier: 'free', status: 'canceled', stripe_subscription_id: null };
    });
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: FetchInput, init?: { method?: string }) => {
        if (init?.method === 'PATCH') return Response.json([]);
        if (String(input).includes('/rpc/')) return Response.json(0);
        return Response.json([row]);
      }),
    );

    const result = await changeSubscription(baseEnv, 'user-1', 'u@example.com', { tier: 'free' });
    expect(result).toMatchObject({ tier: 'free', status: 'canceled' });
    expect(fetch).toHaveBeenCalledTimes(4);
  });

  it('cancels and conditionally clears the observed subscription', async () => {
    cancelMock.mockResolvedValue({});
    const { patches } = stubSupabase({
      ...freeRow,
      tier: 'premium',
      stripe_subscription_id: 'sub_old',
    });
    await changeSubscription(baseEnv, 'user-1', 'u@example.com', { tier: 'free' });
    expect(cancelMock).toHaveBeenCalledWith('sub_old');
    expect(patches[0]?.body).toMatchObject({
      tier: 'free',
      stripe_subscription_id: null,
      payg_enabled: false,
    });
  });

  it('does not update the mirror when cancellation fails', async () => {
    cancelMock.mockRejectedValue(new Error('Stripe unavailable'));
    const { patches } = stubSupabase({ ...freeRow, stripe_subscription_id: 'sub_old' });
    await expect(
      changeSubscription(baseEnv, 'user-1', 'u@example.com', { tier: 'free' }),
    ).rejects.toThrow('Stripe unavailable');
    expect(patches).toHaveLength(0);
  });

  it('clears the observed mirror when Stripe confirms the subscription is gone', async () => {
    cancelMock.mockRejectedValue(
      new Stripe.errors.StripeInvalidRequestError({
        code: 'resource_missing',
        statusCode: 404,
      }),
    );
    const { patches } = stubSupabase({
      ...freeRow,
      tier: 'premium',
      stripe_subscription_id: 'sub_old',
    });

    const result = await changeSubscription(baseEnv, 'user-1', 'u@example.com', { tier: 'free' });

    expect(result).toMatchObject({ tier: 'free' });
    expect(patches[0]?.body).toMatchObject({ stripe_subscription_id: null });
  });

  it('downgrade to free mirrors free tier immediately (no payment involved)', async () => {
    const { patches } = stubSupabase({ ...freeRow, tier: 'premium', stripe_subscription_id: null });

    await changeSubscription(baseEnv, 'user-1', 'u@example.com', { tier: 'free' });

    expect(patches[0]?.body.tier).toBe('free');
    expect(patches[0]?.body.payg_enabled).toBe(false);
  });
});
