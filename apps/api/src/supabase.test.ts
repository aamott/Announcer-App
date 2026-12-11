/**
 * Unit tests for the API-worker's Supabase REST store, focused on the
 * paginated usage summing in `sumViewsSince` (offline, fetch-stubbed).
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Env } from './env.js';
import { sumViewsSince } from './supabase.js';

const env: Env = {
  SUPABASE_URL: 'https://db.test',
  SUPABASE_ANON_KEY: 'anon',
  SUPABASE_SERVICE_ROLE_KEY: 'service-key',
  STRIPE_SECRET_KEY: 'sk_test_x',
  ALLOWED_ORIGINS: 'http://localhost:5173',
  PAYG_CENTS_PER_VIEW: '0.05',
  ALLOW_DEV_AUTH: 'false',
};

afterEach(() => {
  vi.unstubAllGlobals();
});

/** Stubs fetch with a handler keyed off the request URL, returning JSON. */
function stubFetchWith(handler: (url: string) => { ok: boolean; status?: number; body: unknown }) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: string | URL) => {
      const res = handler(String(input));
      return {
        ok: res.ok,
        status: res.status ?? (res.ok ? 200 : 500),
        json: async () => res.body,
        text: async () => JSON.stringify(res.body),
      } as unknown as Response;
    }),
  );
}

/** Extracts the `offset` query param from a PostgREST request URL. */
function offsetOf(url: string): number {
  return Number(/[?&]offset=(\d+)/.exec(url)?.[1] ?? '0');
}

describe('sumViewsSince', () => {
  it('returns zero for an empty widget list without hitting the network', async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    expect(await sumViewsSince(env, [], '2026-01-01T00:00:00Z')).toBe(0);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('sums a single short page', async () => {
    stubFetchWith(() => ({ ok: true, body: [{ view_count: 7 }, { view_count: 5 }] }));
    expect(await sumViewsSince(env, ['w1'], '2026-01-01T00:00:00Z')).toBe(12);
  });

  it('counts totals beyond the PostgREST 1,000-row max_rows cap by paginating', async () => {
    const requestedOffsets: number[] = [];
    stubFetchWith((url) => {
      const offset = offsetOf(url);
      requestedOffsets.push(offset);
      // Full first page (1,000 rows), short second page (500 rows).
      const rows =
        offset === 0
          ? Array.from({ length: 1_000 }, () => ({ view_count: 1 }))
          : Array.from({ length: 500 }, () => ({ view_count: 1 }));
      return { ok: true, body: rows };
    });
    const total = await sumViewsSince(env, ['w1'], '2026-01-01T00:00:00Z');
    // 1,500 rows of one view each: impossible to reach if truncated at 1,000.
    expect(total).toBe(1_500);
    expect(requestedOffsets).toEqual([0, 1_000]);
  });

  it('keeps fail-loud semantics on a non-OK response', async () => {
    stubFetchWith(() => ({ ok: false, status: 503, body: 'upstream down' }));
    await expect(sumViewsSince(env, ['w1'], '2026-01-01T00:00:00Z')).rejects.toThrow(
      'sumViewsSince failed: 503',
    );
  });

  it('throws on a malformed (non-array) page instead of looping or fabricating a total', async () => {
    stubFetchWith(() => ({ ok: true, body: { error: 'not rows' } }));
    await expect(sumViewsSince(env, ['w1'], '2026-01-01T00:00:00Z')).rejects.toThrow(
      'malformed (non-array) page',
    );
  });

  it('throws on a row with a malformed view_count', async () => {
    stubFetchWith(() => ({ ok: true, body: [{ view_count: 'lots' }] }));
    await expect(sumViewsSince(env, ['w1'], '2026-01-01T00:00:00Z')).rejects.toThrow(
      'malformed view_count',
    );
  });

  it('throws when the server never yields a short page (defensive pagination bound)', async () => {
    let fetches = 0;
    stubFetchWith(() => {
      fetches += 1;
      // Misbehaving server: every page is full, so pagination never ends.
      return { ok: true, body: Array.from({ length: 1_000 }, () => ({ view_count: 1 })) };
    });
    await expect(sumViewsSince(env, ['w1'], '2026-01-01T00:00:00Z')).rejects.toThrow(
      'pagination bound',
    );
    // The defensive bound caps the loop at exactly 2,000 page fetches.
    expect(fetches).toBe(2_000);
  });
});
