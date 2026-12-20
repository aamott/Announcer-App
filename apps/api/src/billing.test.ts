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

const { changeTierMock, cancelMock } = vi.hoisted(() => ({
  changeTierMock: vi.fn(),
  cancelMock: vi.fn(),
}));

vi.mock('@announceit/billing/stripe', async () => {
  return {
    createStripe: () => ({ subscriptions: { cancel: cancelMock } }),
    resolveTierPrices: vi.fn(async () => ({ standard: 'price_std', premium: 'price_prem' })),
    changeSubscriptionTier: changeTierMock,
  };
});

const baseEnv: Env = {
  SUPABASE_URL: 'https://db.test',
  SUPABASE_ANON_KEY: 'anon',
  SUPABASE_SERVICE_ROLE_KEY: 'service',
  STRIPE_SECRET_KEY: 'sk_test_x',
  ALLOWED_ORIGINS: 'http://localhost:5173',
  ALLOW_DEV_AUTH: 'false',
};
const paygEnv: Env = { ...baseEnv, PAYG_ACTIVATED: 'true' };

const freeRow = {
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

interface CapturedPatch {
  body: Record<string, unknown>;
}

type FetchInput = string | URL | Request;

function stubSupabase(
  row: Record<string, unknown>,
  views = 0,
  meteredCents = 0,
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
      if (url.endsWith('/rpc/get_payg_usage')) {
        return Response.json({
          views,
          cents: meteredCents,
          cycleId: 'cycle',
          acceptingViews: row.status === 'active',
        });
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
    changeTierMock.mockReset();
    cancelMock.mockReset();
  });

  it('requires hosted Checkout before starting a paid plan', async () => {
    const { patches } = stubSupabase(freeRow);
    const result = await changeSubscription(baseEnv, 'user-1', { tier: 'premium' });
    expect(result).toMatchObject({ status: 409 });
    expect(patches).toHaveLength(0);
    expect(changeTierMock).not.toHaveBeenCalled();
  });

  it('does NOT mirror the tier on a tier change that stays incomplete', async () => {
    changeTierMock.mockResolvedValue({
      id: 'sub_1',
      status: 'incomplete',
      customer: 'cus_123',
      items: { data: [] },
    });
    const { patches } = stubSupabase({ ...freeRow, stripe_subscription_id: 'sub_1' });

    await changeSubscription(baseEnv, 'user-1', { tier: 'standard' });

    expect(patches[0]?.body.tier).toBeUndefined();
    expect(patches[0]?.body.status).toBe('incomplete');
  });

  it('uses the shared Stripe status mapping for unpaid tier changes', async () => {
    changeTierMock.mockResolvedValue({
      id: 'sub_1',
      status: 'unpaid',
      customer: 'cus_123',
      items: { data: [] },
    });
    const { patches } = stubSupabase({
      ...freeRow,
      tier: 'standard',
      stripe_subscription_id: 'sub_1',
    });

    await changeSubscription(baseEnv, 'user-1', { tier: 'premium' });

    expect(patches[0]?.body.status).toBe('incomplete');
    expect(patches[0]?.body.tier).toBeUndefined();
  });

  it('mirrors the tier on a tier change that remains active', async () => {
    changeTierMock.mockResolvedValue({
      id: 'sub_1',
      status: 'active',
      customer: 'cus_123',
      items: { data: [{ price: { lookup_key: 'announceit_premium_monthly' } }] },
    });
    const { patches } = stubSupabase({
      ...freeRow,
      tier: 'standard',
      stripe_subscription_id: 'sub_1',
    });

    await changeSubscription(baseEnv, 'user-1', { tier: 'premium' });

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
    stubSupabase(
      {
        ...freeRow,
        tier: 'standard',
        status: 'past_due',
        payg_enabled: true,
        stripe_subscription_id: 'sub_paid',
        payg_consented_at: '2026-12-01',
      },
      30_000,
      375,
    );

    const status = await buildStatus(paygEnv, 'user-1');

    expect(status.paygAvailable).toBe(false);
    expect(status.includedViews).toBe(25_000);
    expect(status.baseCents).toBe(1000);
    expect(status.paygCents).toBe(375);
    expect(status.accruedCents).toBe(1375);
  });

  it('rejects PAYG enablement when a paid mirror is not currently entitled', async () => {
    stubSupabase({ ...freeRow, tier: 'premium', status: 'incomplete' });

    const result = await updatePayg(paygEnv, 'user-1', {
      enabled: true,
      spendingCapCents: 1_000,
    });

    expect(result).toMatchObject({ status: 400 });
  });

  it('requires an explicit rate confirmation and a cap above the paid plan', async () => {
    const { patches } = stubSupabase({
      ...freeRow,
      tier: 'standard',
      stripe_subscription_id: 'sub_paid',
    });
    expect(
      await updatePayg(paygEnv, 'user-1', {
        enabled: true,
        spendingCapCents: 1200,
      }),
    ).toMatchObject({ status: 400, message: expect.stringContaining('Confirm') });
    expect(
      await updatePayg(paygEnv, 'user-1', {
        enabled: true,
        spendingCapCents: 1000,
        acceptTerms: true,
      }),
    ).toMatchObject({ status: 400, message: expect.stringContaining('monthly plan price') });
    expect(patches).toHaveLength(0);
    expect(
      await updatePayg(paygEnv, 'user-1', {
        enabled: true,
        spendingCapCents: 1200,
        acceptTerms: true,
      }),
    ).toMatchObject({ paygEnabled: true, paygCentsPerThousand: 75, spendingCapCents: 1200 });
    expect(patches[0]?.body).toMatchObject({ payg_consented_at: expect.any(String) });
  });

  it.each([
    ['payg_cap_below_accrued', 400, 'cover the total already accrued'],
    ['payg_cycle_terms_changed', 409, 'after renewal'],
  ])('reports a recoverable cap or terms conflict (%s)', async (message, status, hint) => {
    const paid = { ...freeRow, tier: 'standard', stripe_subscription_id: 'sub_paid' };
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, init?: RequestInit) => {
        if (init?.method === 'PATCH') {
          return Response.json({ message }, { status: 400 });
        }
        return Response.json([paid]);
      }),
    );
    expect(
      await updatePayg(paygEnv, 'user-1', {
        enabled: true,
        spendingCapCents: 1200,
        acceptTerms: true,
      }),
    ).toMatchObject({ status, message: expect.stringContaining(hint) });
  });

  it('rejects consent when the reviewed Stripe subscription changes concurrently', async () => {
    const paid = { ...freeRow, tier: 'premium', stripe_subscription_id: 'sub_paid' };
    const fetch = vi.fn(async (url: string, init?: RequestInit) => {
      if (init?.method === 'PATCH') {
        const { searchParams } = new URL(url);
        expect(searchParams.get('stripe_subscription_id')).toBe('eq.sub_paid');
        expect(searchParams.get('tier')).toBe('eq.premium');
        expect(searchParams.get('payg_enabled')).toBe('eq.false');
        return Response.json([]);
      }
      return Response.json([paid]);
    });
    vi.stubGlobal('fetch', fetch);
    expect(
      await updatePayg(paygEnv, 'user-1', {
        enabled: true,
        spendingCapCents: 2500,
        acceptTerms: true,
      }),
    ).toMatchObject({ status: 409 });
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('requires opting out before changing between paid tiers', async () => {
    const { patches } = stubSupabase({
      ...freeRow,
      tier: 'standard',
      stripe_subscription_id: 'sub_paid',
      payg_enabled: true,
      payg_consented_at: '2026-12-01',
    });
    expect(await changeSubscription(paygEnv, 'user-1', { tier: 'premium' })).toMatchObject({
      status: 409,
      message: expect.stringContaining('Turn off PAYG'),
    });
    expect(patches).toHaveLength(0);
    expect(changeTierMock).not.toHaveBeenCalled();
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

      const result = await changeSubscription(baseEnv, 'user-1', { tier: 'free' });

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

    const result = await changeSubscription(baseEnv, 'user-1', { tier: 'free' });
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
    await changeSubscription(baseEnv, 'user-1', { tier: 'free' });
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
    await expect(changeSubscription(baseEnv, 'user-1', { tier: 'free' })).rejects.toThrow(
      'Stripe unavailable',
    );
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

    const result = await changeSubscription(baseEnv, 'user-1', { tier: 'free' });

    expect(result).toMatchObject({ tier: 'free' });
    expect(patches[0]?.body).toMatchObject({ stripe_subscription_id: null });
  });

  it('downgrade to free mirrors free tier immediately (no payment involved)', async () => {
    const { patches } = stubSupabase({ ...freeRow, tier: 'premium', stripe_subscription_id: null });

    await changeSubscription(baseEnv, 'user-1', { tier: 'free' });

    expect(patches[0]?.body.tier).toBe('free');
    expect(patches[0]?.body.payg_enabled).toBe(false);
  });
});
