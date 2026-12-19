/** PostgREST contract tests for the production lifecycle persistence adapter. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Env } from './env.js';
import { createSupabaseLifecycleStore } from './lifecycleStore.js';

const env = {
  SUPABASE_URL: 'https://supabase.test',
  SUPABASE_ANON_KEY: 'anon-key',
  SUPABASE_SERVICE_ROLE_KEY: 'service-key',
  STRIPE_SECRET_KEY: 'stripe-key',
  ALLOWED_ORIGINS: 'http://localhost:5173',
  ALLOW_DEV_AUTH: 'false',
} satisfies Env;

function jsonRows(rows: unknown[]): Response {
  return { ok: true, status: 200, json: async () => rows } as Response;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('createSupabaseLifecycleStore.getWidgetLifecycle', () => {
  it('uses the lifecycle-only projection and maps the persisted row', async () => {
    const fetchMock = vi.fn(async () =>
      jsonRows([
        {
          id: 'w1',
          owner_id: 'u1',
          status: 'archived',
          deleted_at: '2026-03-01T00:00:00.000Z',
        },
      ]),
    ) as unknown as typeof fetch;
    vi.stubGlobal('fetch', fetchMock);

    const store = createSupabaseLifecycleStore(env);
    await expect(store.getWidgetLifecycle('w1')).resolves.toEqual({
      id: 'w1',
      ownerId: 'u1',
      status: 'archived',
      deletedAt: '2026-03-01T00:00:00.000Z',
    });

    const [url, init] = vi.mocked(fetchMock).mock.calls[0] as [string, RequestInit];
    expect(url).toBe(
      'https://supabase.test/rest/v1/widgets?id=eq.w1&select=id,owner_id,status,deleted_at&limit=1',
    );
    expect(init.headers).toMatchObject({ Authorization: 'Bearer service-key' });
  });

  it('returns null when the widget row is absent', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => jsonRows([])),
    );
    const store = createSupabaseLifecycleStore(env);
    await expect(store.getWidgetLifecycle('missing')).resolves.toBeNull();
  });
});

describe('createSupabaseLifecycleStore.setWidgetLifecycle', () => {
  it.each([true, false])(
    'returns the result of the atomic lifecycle write (%s)',
    async (applied) => {
      const fetchMock = vi.fn(async () => Response.json(applied)) as unknown as typeof fetch;
      vi.stubGlobal('fetch', fetchMock);

      const store = createSupabaseLifecycleStore(env);
      await expect(
        store.setWidgetLifecycle(
          { id: 'w1', ownerId: 'u1', status: 'active', deletedAt: null },
          { status: 'archived', deletedAt: null },
        ),
      ).resolves.toBe(applied);

      const [url, init] = vi.mocked(fetchMock).mock.calls[0] as [string, RequestInit];
      expect(url).toBe('https://supabase.test/rest/v1/rpc/set_widget_lifecycle');
      expect(init.method).toBe('POST');
      expect(init.headers).toMatchObject({ Authorization: 'Bearer service-key' });
      expect(JSON.parse(String(init.body))).toEqual({
        p_widget_id: 'w1',
        p_owner_id: 'u1',
        p_expected_status: 'active',
        p_status: 'archived',
        p_deleted_at: null,
      });
      expect(fetchMock).toHaveBeenCalledTimes(1);
    },
  );
});
