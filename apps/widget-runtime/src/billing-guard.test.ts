import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  decideServing,
  entitledPaygEnabled,
  entitledTier,
  evaluateWidgetSpending,
  type WidgetSpendingInputs,
} from './billing-guard.js';
import type { Env } from './env.js';

const inputs = (overrides: Partial<WidgetSpendingInputs> = {}): WidgetSpendingInputs => ({
  tier: 'standard',
  viewsThisPeriod: 0,
  paygEnabled: true,
  paygCentsPerView: 0.05,
  spendingCapCents: 5_000,
  ...overrides,
});

describe('decideServing (pure cap enforcement)', () => {
  it('serves when usage is below the cap', () => {
    // standard base = 900c; well under a 5000c cap.
    const decision = decideServing(inputs({ viewsThisPeriod: 100_000 }));
    expect(decision.canServe).toBe(true);
    expect(decision.evaluation.billableUsageBlocked).toBe(false);
  });

  it('blocks billable serving once accrued spend reaches the cap', () => {
    // standard: 100k included. overage views billed at 0.05c each.
    // base 900c. To hit a 5000c cap we need 4100c of PAYG => 82,000 overage views.
    const decision = decideServing({
      tier: 'standard',
      viewsThisPeriod: 100_000 + 82_000,
      paygEnabled: true,
      paygCentsPerView: 0.05,
      spendingCapCents: 5_000,
    });
    expect(decision.evaluation.state).toBe('capped');
    expect(decision.canServe).toBe(false);
  });

  it('restricts exactly at the included allowance when PAYG is disabled and no money cap exists', () => {
    const decision = decideServing({
      tier: 'standard',
      viewsThisPeriod: 100_000,
      paygEnabled: false,
      paygCentsPerView: 0.05,
      spendingCapCents: null,
    });
    expect(decision.evaluation.state).toBe('ok');
    expect(decision.evaluation.billableUsageBlocked).toBe(false);
    expect(decision.canServe).toBe(false);
  });

  it('serves below the included allowance when PAYG is disabled and no money cap exists', () => {
    const decision = decideServing({
      tier: 'standard',
      viewsThisPeriod: 99_999,
      paygEnabled: false,
      paygCentsPerView: 0.05,
      spendingCapCents: null,
    });
    expect(decision.canServe).toBe(true);
  });

  it('lets enabled PAYG serve beyond the allowance subject to the money cap', () => {
    const decision = decideServing({
      tier: 'standard',
      viewsThisPeriod: 100_000,
      paygEnabled: true,
      paygCentsPerView: 0.05,
      spendingCapCents: null,
    });
    expect(decision.canServe).toBe(true);
  });

  it('never treats malformed Free-tier PAYG state as chargeable overage', () => {
    const decision = decideServing({
      tier: 'free',
      viewsThisPeriod: 10_100,
      paygEnabled: true,
      paygCentsPerView: 0.05,
      spendingCapCents: 1,
    });
    expect(decision.evaluation.state).toBe('ok');
    expect(decision.canServe).toBe(false);
  });

  it('keeps the money cap independent below the included allowance', () => {
    const decision = decideServing({
      tier: 'standard',
      viewsThisPeriod: 0,
      paygEnabled: false,
      paygCentsPerView: 0.05,
      spendingCapCents: 900,
    });
    expect(decision.evaluation.state).toBe('capped');
    expect(decision.canServe).toBe(false);
  });

  it('composes allowance and money caps as independent restrictions', () => {
    const allowanceOnly = decideServing({
      tier: 'standard',
      viewsThisPeriod: 100_000,
      paygEnabled: false,
      paygCentsPerView: 0.05,
      spendingCapCents: 5_000,
    });
    expect(allowanceOnly.evaluation.state).not.toBe('capped');
    expect(allowanceOnly.canServe).toBe(false);

    const moneyOnly = decideServing({
      tier: 'standard',
      viewsThisPeriod: 0,
      paygEnabled: false,
      paygCentsPerView: 0.05,
      spendingCapCents: 900,
    });
    expect(moneyOnly.evaluation.state).toBe('capped');
    expect(moneyOnly.canServe).toBe(false);
  });
});

describe('evaluateWidgetSpending (Supabase-backed, fail-open)', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  const env: Env = {
    DEFAULT_CACHE_TTL_SECONDS: '30',
    SUPABASE_URL: 'https://db.test',
    SUPABASE_SERVICE_ROLE_KEY: 'service-key',
    PAYG_CENTS_PER_VIEW: '0.05',
  };

  it('returns null (fail open) when Supabase is unconfigured', async () => {
    const result = await evaluateWidgetSpending({ DEFAULT_CACHE_TTL_SECONDS: '30' }, 'owner-1');
    expect(result).toBeNull();
  });

  it('returns null (fail open) on a fetch error', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new Error('network down');
      }),
    );
    expect(await evaluateWidgetSpending(env, 'owner-1')).toBeNull();
  });

  it('returns null (fail open) when the usage events fetch is non-OK, with a diagnostic', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string) => {
        if (input.includes('/widgets?id=eq.')) return jsonResponse([{ owner_id: 'owner-1' }]);
        if (input.includes('/subscriptions?')) {
          return jsonResponse([
            {
              tier: 'standard',
              payg_enabled: true,
              spending_cap_cents: 5_000,
              current_period_start: '2026-01-01T00:00:00Z',
            },
          ]);
        }
        if (input.includes('/widgets?owner_id=eq.')) return jsonResponse([{ id: 'w1' }]);
        if (input.includes('/usage_events?')) {
          return { ok: false, status: 503, json: async () => ({}) } as unknown as Response;
        }
        return jsonResponse([]);
      }),
    );
    // A failed usage lookup must NOT masquerade as zero views.
    expect(await evaluateWidgetSpending(env, 'owner-1')).toBeNull();
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('usage events lookup failed'));
    // Diagnostics must never leak the service-role key or request URLs.
    for (const call of warn.mock.calls) {
      expect(String(call[0])).not.toContain('service-key');
      expect(String(call[0])).not.toContain('supabase.co');
    }
    warn.mockRestore();
  });

  it('returns null (fail open) when the owner-widgets lookup is non-OK', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string) => {
        if (input.includes('/widgets?id=eq.')) return jsonResponse([{ owner_id: 'owner-1' }]);
        if (input.includes('/subscriptions?')) return jsonResponse([{ tier: 'standard' }]);
        if (input.includes('/widgets?owner_id=eq.')) {
          return { ok: false, status: 500, json: async () => ({}) } as unknown as Response;
        }
        return jsonResponse([]);
      }),
    );
    expect(await evaluateWidgetSpending(env, 'owner-1')).toBeNull();
    vi.restoreAllMocks();
  });

  it('returns a real decision (not null) when usage rows are legitimately empty', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string) => {
        if (input.includes('/widgets?id=eq.')) return jsonResponse([{ owner_id: 'owner-1' }]);
        if (input.includes('/subscriptions?')) {
          return jsonResponse([
            {
              tier: 'standard',
              payg_enabled: false,
              spending_cap_cents: null,
              current_period_start: '2026-01-01T00:00:00Z',
            },
          ]);
        }
        if (input.includes('/widgets?owner_id=eq.')) return jsonResponse([{ id: 'w1' }]);
        // Legitimate empty usage: zero views this period, not a failure.
        if (input.includes('/usage_events?')) return jsonResponse([]);
        return jsonResponse([]);
      }),
    );
    const result = await evaluateWidgetSpending(env, 'owner-1');
    expect(result).not.toBeNull();
    expect(result?.canServe).toBe(true);
  });

  it('returns a real decision when the owner legitimately has no widgets', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string) => {
        if (input.includes('/widgets?id=eq.')) return jsonResponse([{ owner_id: 'owner-1' }]);
        if (input.includes('/subscriptions?')) {
          return jsonResponse([
            {
              tier: 'standard',
              payg_enabled: false,
              spending_cap_cents: null,
              current_period_start: '2026-01-01T00:00:00Z',
            },
          ]);
        }
        if (input.includes('/widgets?owner_id=eq.')) return jsonResponse([]);
        return jsonResponse([]);
      }),
    );
    const result = await evaluateWidgetSpending(env, 'owner-1');
    expect(result).not.toBeNull();
    expect(result?.canServe).toBe(true);
  });

  it('serves below the allowance when the account has no spending cap', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string) => {
        if (input.includes('/widgets?id=eq.')) {
          return jsonResponse([{ owner_id: 'owner-1' }]);
        }
        if (input.includes('/subscriptions?')) {
          return jsonResponse([
            {
              tier: 'standard',
              payg_enabled: false,
              spending_cap_cents: null,
              current_period_start: '2026-01-01T00:00:00Z',
            },
          ]);
        }
        if (input.includes('/widgets?owner_id=eq.')) return jsonResponse([{ id: 'w1' }]);
        if (input.includes('/usage_events?')) return jsonResponse([{ view_count: 99_999 }]);
        return jsonResponse([]);
      }),
    );
    const result = await evaluateWidgetSpending(env, 'owner-1');
    expect(result).not.toBeNull();
    expect(result?.canServe).toBe(true);
  });

  it('restricts at the included allowance when no spending cap exists', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string) => {
        if (input.includes('/widgets?id=eq.')) {
          return jsonResponse([{ owner_id: 'owner-1' }]);
        }
        if (input.includes('/subscriptions?')) {
          return jsonResponse([
            {
              tier: 'standard',
              status: 'active',
              payg_enabled: false,
              spending_cap_cents: null,
              current_period_start: '2026-01-01T00:00:00Z',
            },
          ]);
        }
        if (input.includes('/widgets?owner_id=eq.')) return jsonResponse([{ id: 'w1' }]);
        if (input.includes('/usage_events?')) return jsonResponse([{ view_count: 100_000 }]);
        return jsonResponse([]);
      }),
    );
    const result = await evaluateWidgetSpending(env, 'owner-1');
    expect(result).not.toBeNull();
    expect(result?.canServe).toBe(false);
    expect(result?.evaluation.state).toBe('ok');
  });

  it('blocks serving when recorded usage pushes the account over its cap', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string) => {
        if (input.includes('/widgets?id=eq.')) {
          return jsonResponse([{ owner_id: 'owner-1' }]);
        }
        if (input.includes('/subscriptions?')) {
          return jsonResponse([
            {
              tier: 'standard',
              payg_enabled: true,
              spending_cap_cents: 5_000,
              current_period_start: '2026-01-01T00:00:00Z',
            },
          ]);
        }
        if (input.includes('/widgets?owner_id=eq.')) {
          return jsonResponse([{ id: 'w1' }, { id: 'w2' }]);
        }
        if (input.includes('/usage_events?')) {
          // 182,000 views => 82,000 overage * 0.05c = 4100c + 900c base = cap.
          return jsonResponse([{ view_count: 100_000 }, { view_count: 82_000 }]);
        }
        return jsonResponse([]);
      }),
    );
    const result = await evaluateWidgetSpending(env, 'owner-1');
    expect(result).not.toBeNull();
    expect(result?.canServe).toBe(false);
    expect(result?.evaluation.state).toBe('capped');
  });

  it('serves when usage is comfortably under the cap', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string) => {
        if (input.includes('/widgets?id=eq.')) return jsonResponse([{ owner_id: 'owner-1' }]);
        if (input.includes('/subscriptions?')) {
          return jsonResponse([
            {
              tier: 'standard',
              payg_enabled: true,
              spending_cap_cents: 5_000,
              current_period_start: '2026-01-01T00:00:00Z',
            },
          ]);
        }
        if (input.includes('/widgets?owner_id=eq.')) return jsonResponse([{ id: 'w1' }]);
        if (input.includes('/usage_events?')) return jsonResponse([{ view_count: 50_000 }]);
        return jsonResponse([]);
      }),
    );
    const result = await evaluateWidgetSpending(env, 'owner-1');
    expect(result?.canServe).toBe(true);
  });

  it('counts usage beyond the PostgREST 1,000-row cap by paginating', async () => {
    // Standard tier, PAYG off, no money cap: the included allowance (100k)
    // restricts exactly at 100,000 views. Page 1 alone sums to 99,000 (under
    // the allowance); only if page 2 is counted does the total cross it, so a
    // regression to unpaginated fetching flips this test back to canServe.
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string) => {
        if (input.includes('/widgets?id=eq.')) return jsonResponse([{ owner_id: 'owner-1' }]);
        if (input.includes('/subscriptions?')) {
          return jsonResponse([
            {
              tier: 'standard',
              payg_enabled: false,
              spending_cap_cents: null,
              current_period_start: '2026-01-01T00:00:00Z',
            },
          ]);
        }
        if (input.includes('/widgets?owner_id=eq.')) return jsonResponse([{ id: 'w1' }]);
        if (input.includes('/usage_events?')) {
          const offset = Number(/[?&]offset=(\d+)/.exec(input)?.[1] ?? '0');
          // Full first page (1,000 rows × 99 views), short second page.
          const rows =
            offset === 0
              ? Array.from({ length: 1_000 }, () => ({ view_count: 99 }))
              : Array.from({ length: 200 }, () => ({ view_count: 99 }));
          return jsonResponse(rows);
        }
        return jsonResponse([]);
      }),
    );
    const result = await evaluateWidgetSpending(env, 'owner-1');
    expect(result).not.toBeNull();
    // 99,000 + 19,800 = 118,800 views ≥ 100,000 allowance ⇒ restricted.
    expect(result?.canServe).toBe(false);
  });

  it('returns null (fail open) when a usage page body is not an array', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string) => {
        if (input.includes('/widgets?id=eq.')) return jsonResponse([{ owner_id: 'owner-1' }]);
        if (input.includes('/subscriptions?')) return jsonResponse([{ tier: 'standard' }]);
        if (input.includes('/widgets?owner_id=eq.')) return jsonResponse([{ id: 'w1' }]);
        if (input.includes('/usage_events?')) return jsonResponse({ error: 'not rows' });
        return jsonResponse([]);
      }),
    );
    expect(await evaluateWidgetSpending(env, 'owner-1')).toBeNull();
    vi.restoreAllMocks();
  });

  it('returns null (fail open) when a usage row has a malformed view_count', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string) => {
        if (input.includes('/widgets?id=eq.')) return jsonResponse([{ owner_id: 'owner-1' }]);
        if (input.includes('/subscriptions?')) return jsonResponse([{ tier: 'standard' }]);
        if (input.includes('/widgets?owner_id=eq.')) return jsonResponse([{ id: 'w1' }]);
        if (input.includes('/usage_events?')) return jsonResponse([{ view_count: 'lots' }]);
        return jsonResponse([]);
      }),
    );
    expect(await evaluateWidgetSpending(env, 'owner-1')).toBeNull();
    vi.restoreAllMocks();
  });

  it('uses the current UTC month when no subscription mirror row exists', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-06-15T12:00:00.000Z'));
    const urls: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string) => {
        urls.push(input);
        if (input.includes('/subscriptions?')) return jsonResponse([]);
        if (input.includes('/widgets?owner_id=eq.')) return jsonResponse([{ id: 'w1' }]);
        if (input.includes('/usage_events?')) return jsonResponse([]);
        return jsonResponse([]);
      }),
    );

    const result = await evaluateWidgetSpending(env, 'owner-1');

    expect(result).not.toBeNull();
    const usageUrl = decodeURIComponent(urls.find((url) => url.includes('/usage_events?')) ?? '');
    expect(usageUrl).toContain('occurred_at=gte.2026-06-01T00:00:00.000Z');
    expect(usageUrl).not.toContain('occurred_at=gte.1970-01-01');
  });

  it('ignores a static free-row period start and resets usage at the UTC month boundary', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-06-15T12:00:00.000Z'));
    const urls: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string) => {
        urls.push(input);
        if (input.includes('/subscriptions?')) {
          return jsonResponse([
            {
              tier: 'free',
              status: 'active',
              stripe_subscription_id: null,
              current_period_start: '1970-01-01T00:00:00.000Z',
            },
          ]);
        }
        if (input.includes('/widgets?owner_id=eq.')) return jsonResponse([{ id: 'w1' }]);
        if (input.includes('/usage_events?')) return jsonResponse([]);
        return jsonResponse([]);
      }),
    );

    await evaluateWidgetSpending(env, 'owner-1');

    const usageUrl = decodeURIComponent(urls.find((url) => url.includes('/usage_events?')) ?? '');
    expect(usageUrl).toContain('occurred_at=gte.2026-06-01T00:00:00.000Z');
  });

  it('uses the mirrored Stripe period for an entitled paid subscription', async () => {
    const stripePeriodStart = '2026-06-07T08:00:00.000Z';
    const urls: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string) => {
        urls.push(input);
        if (input.includes('/subscriptions?')) {
          return jsonResponse([
            {
              tier: 'standard',
              status: 'active',
              stripe_subscription_id: 'sub_1',
              current_period_start: stripePeriodStart,
            },
          ]);
        }
        if (input.includes('/widgets?owner_id=eq.')) return jsonResponse([{ id: 'w1' }]);
        if (input.includes('/usage_events?')) return jsonResponse([]);
        return jsonResponse([]);
      }),
    );

    await evaluateWidgetSpending(env, 'owner-1');

    const usageUrl = decodeURIComponent(urls.find((url) => url.includes('/usage_events?')) ?? '');
    expect(usageUrl).toContain(`occurred_at=gte.${stripePeriodStart}`);
  });

  it('returns null (fail open) when the server never yields a short page', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    let usageFetches = 0;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string) => {
        if (input.includes('/widgets?id=eq.')) return jsonResponse([{ owner_id: 'owner-1' }]);
        if (input.includes('/subscriptions?')) return jsonResponse([{ tier: 'standard' }]);
        if (input.includes('/widgets?owner_id=eq.')) return jsonResponse([{ id: 'w1' }]);
        if (input.includes('/usage_events?')) {
          usageFetches += 1;
          // Misbehaving server: every page is full, so pagination never ends.
          return jsonResponse(Array.from({ length: 1_000 }, () => ({ view_count: 1 })));
        }
        return jsonResponse([]);
      }),
    );
    expect(await evaluateWidgetSpending(env, 'owner-1')).toBeNull();
    // The defensive bound caps the loop at exactly 2,000 page fetches.
    expect(usageFetches).toBe(2_000);
    vi.restoreAllMocks();
  });
});

/** Minimal `fetch` Response stub returning JSON. */
function jsonResponse(body: unknown): Response {
  return { ok: true, status: 200, json: async () => body } as unknown as Response;
}

describe('entitledTier / entitledPaygEnabled (subscription-status enforcement)', () => {
  it('keeps the mirrored tier for active subscriptions', () => {
    expect(entitledTier('premium', 'active')).toBe('premium');
    expect(entitledTier('standard', 'active')).toBe('standard');
    expect(entitledTier('free', 'active')).toBe('free');
  });

  it('grants past_due subscriptions a grace period (dunning in flight)', () => {
    expect(entitledTier('premium', 'past_due')).toBe('premium');
    expect(entitledPaygEnabled(true, 'past_due')).toBe(true);
  });

  it('strips paid tier entitlements for canceled subscriptions', () => {
    expect(entitledTier('premium', 'canceled')).toBe('free');
    expect(entitledTier('standard', 'canceled')).toBe('free');
    expect(entitledPaygEnabled(true, 'canceled')).toBe(false);
  });

  it('strips paid tier entitlements for incomplete (never paid) subscriptions', () => {
    expect(entitledTier('premium', 'incomplete')).toBe('free');
    expect(entitledTier('standard', 'incomplete')).toBe('free');
    expect(entitledPaygEnabled(true, 'incomplete')).toBe(false);
  });

  it('fails open on a missing status (consistent with the guard philosophy)', () => {
    expect(entitledTier('standard', null)).toBe('standard');
    expect(entitledTier('standard', undefined)).toBe('standard');
    expect(entitledPaygEnabled(true, null)).toBe(true);
  });
});

describe('evaluateWidgetSpending — subscription-status enforcement', () => {
  afterEach(() => vi.unstubAllGlobals());

  const env: Env = {
    DEFAULT_CACHE_TTL_SECONDS: '30',
    SUPABASE_URL: 'https://db.test',
    SUPABASE_SERVICE_ROLE_KEY: 'service-key',
    PAYG_CENTS_PER_VIEW: '0.05',
  };

  /** Stubs fetch for an owner whose subscription row carries the given status/tier. */
  function stubBillingFetch(subscription: Record<string, unknown>, viewCount: number) {
    const row =
      subscription.status === 'active' || subscription.status === 'past_due'
        ? { stripe_subscription_id: 'sub_1', ...subscription }
        : subscription;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string) => {
        if (input.includes('/widgets?id=eq.')) return jsonResponse([{ owner_id: 'owner-1' }]);
        if (input.includes('/subscriptions?')) return jsonResponse([row]);
        if (input.includes('/widgets?owner_id=eq.')) return jsonResponse([{ id: 'w1' }]);
        if (input.includes('/usage_events?')) return jsonResponse([{ view_count: viewCount }]);
        return jsonResponse([]);
      }),
    );
  }

  it('enforces the cap for a past_due subscription (grace: entitlements intact)', async () => {
    // 182k views on standard: 82k overage * 0.05c = 4100c + 900c base = 5000c cap.
    stubBillingFetch(
      {
        tier: 'standard',
        status: 'past_due',
        payg_enabled: true,
        spending_cap_cents: 5_000,
        current_period_start: '2026-01-01T00:00:00Z',
      },
      182_000,
    );
    const result = await evaluateWidgetSpending(env, 'owner-1');
    expect(result?.evaluation.state).toBe('capped');
    expect(result?.canServe).toBe(false);
  });

  it('ignores a mirrored paid tier + PAYG for a canceled subscription', async () => {
    // Same numbers as the active case — which would cap — but with the tier
    // stripped to free and PAYG off, nothing accrues: the account cannot be
    // charged for a subscription Stripe reports as canceled.
    stubBillingFetch(
      {
        tier: 'standard',
        status: 'canceled',
        payg_enabled: true,
        spending_cap_cents: 5_000,
        current_period_start: '2026-01-01T00:00:00Z',
      },
      182_000,
    );
    const result = await evaluateWidgetSpending(env, 'owner-1');
    expect(result).not.toBeNull();
    expect(result?.evaluation.state).toBe('ok');
    expect(result?.evaluation.capFraction).toBe(0);
    // PAYG is stripped, so the money cap is not reached; the free tier's
    // included-allowance boundary still restricts serving independently.
    expect(result?.canServe).toBe(false);
  });

  it('ignores a mirrored paid tier + PAYG for an incomplete (never paid) subscription', async () => {
    stubBillingFetch(
      {
        tier: 'premium',
        status: 'incomplete',
        payg_enabled: true,
        spending_cap_cents: 5_000,
        current_period_start: '2026-01-01T00:00:00Z',
      },
      2_000_000,
    );
    const result = await evaluateWidgetSpending(env, 'owner-1');
    // 2M views on premium would be 1M overage * 0.05c = 50,000c — way past cap
    // if the mirrored premium tier were honored. Enforcement strips it.
    expect(result?.evaluation.state).toBe('ok');
    expect(result?.evaluation.capFraction).toBe(0);
  });

  it('still enforces normally for active subscriptions', async () => {
    stubBillingFetch(
      {
        tier: 'standard',
        status: 'active',
        payg_enabled: true,
        spending_cap_cents: 5_000,
        current_period_start: '2026-01-01T00:00:00Z',
      },
      182_000,
    );
    const result = await evaluateWidgetSpending(env, 'owner-1');
    expect(result?.evaluation.state).toBe('capped');
    expect(result?.canServe).toBe(false);
  });
});
