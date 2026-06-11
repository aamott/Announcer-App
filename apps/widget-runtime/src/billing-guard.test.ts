import { afterEach, describe, expect, it, vi } from 'vitest';
import { decideServing, evaluateWidgetSpending, type WidgetSpendingInputs } from './billing-guard.js';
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

  it('does not bill overage when PAYG is disabled (cap never reached on usage alone)', () => {
    const decision = decideServing({
      tier: 'standard',
      viewsThisPeriod: 10_000_000,
      paygEnabled: false,
      paygCentsPerView: 0.05,
      spendingCapCents: 5_000,
    });
    // Only the base subscription cost accrues; 900c < 5000c.
    expect(decision.canServe).toBe(true);
  });

  it('treats a missing cap as unrestricted (ok state)', () => {
    const decision = decideServing(inputs({ spendingCapCents: null, viewsThisPeriod: 10_000_000 }));
    expect(decision.evaluation.state).toBe('ok');
    expect(decision.canServe).toBe(true);
  });
});

describe('evaluateWidgetSpending (Supabase-backed, fail-open)', () => {
  afterEach(() => vi.unstubAllGlobals());

  const env: Env = {
    DEFAULT_CACHE_TTL_SECONDS: '30',
    SUPABASE_URL: 'https://db.test',
    SUPABASE_SERVICE_ROLE_KEY: 'service-key',
    PAYG_CENTS_PER_VIEW: '0.05',
  };

  it('returns null (fail open) when Supabase is unconfigured', async () => {
    const result = await evaluateWidgetSpending({ DEFAULT_CACHE_TTL_SECONDS: '30' }, 'w1');
    expect(result).toBeNull();
  });

  it('returns null (fail open) on a fetch error', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new Error('network down');
      }),
    );
    expect(await evaluateWidgetSpending(env, 'w1')).toBeNull();
  });

  it('returns null when the account has no spending cap', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string) => {
        if (input.includes('/widgets?id=eq.')) {
          return jsonResponse([{ owner_id: 'owner-1' }]);
        }
        if (input.includes('/subscriptions?')) {
          return jsonResponse([
            { tier: 'standard', payg_enabled: true, spending_cap_cents: null, current_period_start: '2026-01-01T00:00:00Z' },
          ]);
        }
        return jsonResponse([]);
      }),
    );
    expect(await evaluateWidgetSpending(env, 'w1')).toBeNull();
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
    const result = await evaluateWidgetSpending(env, 'w1');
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
    const result = await evaluateWidgetSpending(env, 'w1');
    expect(result?.canServe).toBe(true);
  });
});

/** Minimal `fetch` Response stub returning JSON. */
function jsonResponse(body: unknown): Response {
  return { ok: true, status: 200, json: async () => body } as unknown as Response;
}
