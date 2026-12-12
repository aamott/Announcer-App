import { afterEach, describe, expect, it, vi } from 'vitest';
import { ensureSubscription } from './supabase.js';
import type { Env } from './env.js';

const env: Env = {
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
  stripe_subscription_id: null,
  stripe_customer_id: null,
  payg_enabled: false,
  spending_cap_cents: null,
  current_period_start: new Date(0).toISOString(),
  current_period_end: new Date(30 * 24 * 60 * 60 * 1000).toISOString(),
};

const paidRow = { ...freeRow, tier: 'premium', stripe_subscription_id: 'sub_paid' };

function jsonResponse(rows: unknown[]): Response {
  return Response.json(rows);
}

describe('ensureSubscription', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('returns an existing subscription without inserting', async () => {
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) =>
      jsonResponse([paidRow]),
    );
    vi.stubGlobal('fetch', fetchMock);

    await expect(ensureSubscription(env, 'user-1')).resolves.toEqual(paidRow);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('creates and returns a free row when no row exists', async () => {
    const fetchMock = vi
      .fn(async (_input: RequestInfo | URL, _init?: RequestInit) => jsonResponse([]))
      .mockResolvedValueOnce(jsonResponse([]))
      .mockResolvedValueOnce(jsonResponse([freeRow]));
    vi.stubGlobal('fetch', fetchMock);

    await expect(ensureSubscription(env, 'user-1')).resolves.toEqual(freeRow);
    const [url, request] = fetchMock.mock.calls[1] ?? [];
    expect(new URL(String(url)).searchParams.get('on_conflict')).toBe('user_id');
    expect(request?.method).toBe('POST');
    expect(request?.headers).toMatchObject({
      Prefer: 'return=representation,resolution=ignore-duplicates',
    });
  });

  it('refetches and preserves a row inserted concurrently by billing', async () => {
    const fetchMock = vi
      .fn(async (_input: RequestInfo | URL, _init?: RequestInit) => jsonResponse([]))
      .mockResolvedValueOnce(jsonResponse([]))
      // PostgREST returns no representation when ignore-duplicates encounters
      // the concurrent insert.
      .mockResolvedValueOnce(jsonResponse([]))
      .mockResolvedValueOnce(jsonResponse([paidRow]));
    vi.stubGlobal('fetch', fetchMock);

    await expect(ensureSubscription(env, 'user-1')).resolves.toEqual(paidRow);
    const [url, request] = fetchMock.mock.calls[1] ?? [];
    expect(new URL(String(url)).searchParams.get('on_conflict')).toBe('user_id');
    expect(request?.headers).toMatchObject({
      Prefer: 'return=representation,resolution=ignore-duplicates',
    });
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('throws when the insert returns no row and refetch still finds none', async () => {
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) =>
      jsonResponse([]),
    );
    vi.stubGlobal('fetch', fetchMock);

    await expect(ensureSubscription(env, 'user-1')).rejects.toThrow(
      'ensureSubscription could not create row',
    );
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('preserves PostgREST errors from the insert', async () => {
    const fetchMock = vi
      .fn(async (_input: RequestInfo | URL, _init?: RequestInit) => jsonResponse([]))
      .mockResolvedValueOnce(jsonResponse([]))
      .mockResolvedValueOnce(new Response('database unavailable', { status: 503 }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(ensureSubscription(env, 'user-1')).rejects.toMatchObject({
      name: 'PostgrestError',
      status: 503,
      body: 'database unavailable',
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
