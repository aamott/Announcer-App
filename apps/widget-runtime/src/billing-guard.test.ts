import { afterEach, describe, expect, it, vi } from 'vitest';
import { evaluateWidgetSpending } from './billing-guard.js';
import type { Env } from './env.js';

const env: Env = {
  DEFAULT_CACHE_TTL_SECONDS: '30',
  SUPABASE_URL: 'https://db.test',
  SUPABASE_SERVICE_ROLE_KEY: 'service-key',
};
const OWNER_ID = 'owner-1';
const STRIPE_PERIOD_START = '2026-06-07T08:00:00.000Z';
const subscription = {
  tier: 'standard',
  status: 'active',
  payg_enabled: false,
  spending_cap_cents: null,
  current_period_start: STRIPE_PERIOD_START,
};

function stubBilling(sub: Record<string, unknown> | null, usage: Response) {
  const fetch = vi.fn(async (url: string, _init?: RequestInit) => {
    if (url.includes('/subscriptions?')) return Response.json(sub ? [sub] : []);
    if (url.endsWith('/rpc/sum_owner_widget_views_since')) return usage;
    if (url.endsWith('/rpc/get_payg_usage')) {
      const views = (await usage.clone().json()) as number;
      return Response.json({
        views,
        cents: Math.round(Math.max(0, views - 25_000) * 0.075),
        cycleId: 'cycle-1',
        acceptingViews: sub?.status === 'active' && sub.payg_enabled === true,
      });
    }
    throw new Error(`Unexpected billing request: ${url}`);
  });
  vi.stubGlobal('fetch', fetch);
  return fetch;
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('widget serving billing', () => {
  it('fails open without Supabase credentials or on a network error', async () => {
    const fetch = vi.fn(async () => {
      throw new Error('network down');
    });
    vi.stubGlobal('fetch', fetch);
    expect(await evaluateWidgetSpending({ DEFAULT_CACHE_TTL_SECONDS: '30' }, OWNER_ID)).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
    expect(await evaluateWidgetSpending(env, OWNER_ID)).toBeNull();
  });

  it('fails open when the subscription cannot be read', async () => {
    const fetch = vi.fn(async () => Response.json({}, { status: 503 }));
    vi.stubGlobal('fetch', fetch);
    expect(await evaluateWidgetSpending(env, OWNER_ID)).toBeNull();
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it.each([
    { label: 'unavailable', status: 503, body: {} },
    { label: 'malformed', status: 200, body: { total: 0 } },
  ])('fails open for an $label usage total', async ({ status, body }) => {
    const fetch = stubBilling(subscription, Response.json(body, { status }));
    expect(await evaluateWidgetSpending(env, OWNER_ID)).toBeNull();
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it.each([
    { views: 0, canServe: true },
    { views: 24_999, canServe: true },
    { views: 25_000, canServe: false },
    { views: 118_800, canServe: false },
  ])(
    'uses a single exact usage total for the included allowance at $views views',
    async ({ views, canServe }) => {
      const fetch = stubBilling(subscription, Response.json(views));
      expect(await evaluateWidgetSpending(env, OWNER_ID)).toMatchObject({
        canServe,
        spending: { state: 'ok' },
      });
      expect(fetch).toHaveBeenCalledTimes(2);
    },
  );

  it.each([
    { label: 'active', status: 'active', views: 50_000, state: 'ok', canServe: true },
    {
      label: 'active over allowance',
      status: 'active',
      views: 30_000,
      state: 'ok',
      canServe: true,
    },
    { label: 'active at cap', status: 'active', views: 182_000, state: 'capped', canServe: false },
    { label: 'past due', status: 'past_due', views: 182_000, state: 'capped', canServe: false },
    { label: 'canceled', status: 'canceled', views: 182_000, state: 'capped', canServe: false },
    {
      label: 'incomplete',
      status: 'incomplete',
      views: 2_000_000,
      state: 'capped',
      canServe: false,
    },
  ])(
    'applies tier entitlements and PAYG for a $label subscription',
    async ({ status, views, state, canServe }) => {
      stubBilling(
        {
          ...subscription,
          status,
          payg_enabled: true,
          payg_consented_at: STRIPE_PERIOD_START,
          stripe_subscription_id: 'sub_test',
          spending_cap_cents: 5_000,
        },
        Response.json(views),
      );
      expect(
        await evaluateWidgetSpending({ ...env, PAYG_ACTIVATED: 'true' }, OWNER_ID, undefined, true),
      ).toMatchObject({
        canServe,
        spending: {
          state,
        },
      });
    },
  );

  it('enforces the included allowance on a paid widget with a stored PAYG opt-in at launch', async () => {
    stubBilling(
      {
        ...subscription,
        payg_enabled: true,
        payg_consented_at: STRIPE_PERIOD_START,
        stripe_subscription_id: 'sub_test',
        spending_cap_cents: 5_000,
      },
      Response.json(100_000),
    );

    expect(await evaluateWidgetSpending(env, OWNER_ID)).toMatchObject({ canServe: false });
  });

  it('stops open widgets at their included allowance even on a PAYG account', async () => {
    stubBilling(
      {
        ...subscription,
        status: 'active',
        payg_enabled: true,
        payg_consented_at: STRIPE_PERIOD_START,
        stripe_subscription_id: 'sub_test',
        spending_cap_cents: 5000,
      },
      Response.json(25_000),
    );
    expect(
      await evaluateWidgetSpending({ ...env, PAYG_ACTIVATED: 'true' }, OWNER_ID),
    ).toMatchObject({
      canServe: false,
      restriction: { allowanceRestricted: true, spendingCapBlocked: false },
    });
  });

  it.each([
    { sub: null, since: '2026-06-01T00:00:00.000Z' },
    {
      sub: { ...subscription, tier: 'free', current_period_start: '1970-01-01T00:00:00Z' },
      since: '2026-06-01T00:00:00.000Z',
    },
    {
      sub: { ...subscription, status: 'canceled' },
      since: '2026-06-01T00:00:00.000Z',
    },
    { sub: subscription, since: STRIPE_PERIOD_START },
  ])(
    'queries exactly the current entitlement period starting at $since',
    async ({ sub, since }) => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date('2026-06-15T12:00:00.000Z'));
      const fetch = stubBilling(sub, Response.json(0));

      expect(await evaluateWidgetSpending(env, OWNER_ID)).toMatchObject({ canServe: true });
      expect(fetch).toHaveBeenCalledTimes(2);
      expect(fetch).toHaveBeenLastCalledWith(
        'https://db.test/rest/v1/rpc/sum_owner_widget_views_since',
        expect.objectContaining({ body: JSON.stringify({ p_owner_id: OWNER_ID, p_since: since }) }),
      );
    },
  );
});
