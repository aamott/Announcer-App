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
  PAYG_CENTS_PER_VIEW: '0.05',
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
  it('conditions lifecycle writes on the widget still being live with the observed owner and status', async () => {
    const fetchMock = vi.fn(async () => jsonRows([{ id: 'w space' }])) as unknown as typeof fetch;
    vi.stubGlobal('fetch', fetchMock);

    const store = createSupabaseLifecycleStore(env);
    await expect(
      store.setWidgetLifecycle(
        { id: 'w space', ownerId: 'u1', status: 'active', deletedAt: null },
        { status: 'archived', deletedAt: null },
      ),
    ).resolves.toBe(true);

    const [url, init] = vi.mocked(fetchMock).mock.calls[0] as [string, RequestInit];
    expect(url).toBe(
      'https://supabase.test/rest/v1/widgets?id=eq.w%20space&owner_id=eq.u1&status=eq.active&deleted_at=is.null&select=id',
    );
    expect(init.method).toBe('PATCH');
    expect(init.headers).toMatchObject({
      Authorization: 'Bearer service-key',
      Prefer: 'return=representation',
    });
    const body = JSON.parse(String(init.body)) as Record<string, unknown>;
    expect(body['status']).toBe('archived');
    expect(body['deleted_at']).toBeNull();
    expect(typeof body['updated_at']).toBe('string');
    expect(Number.isNaN(Date.parse(String(body['updated_at'])))).toBe(false);
    expect(Object.keys(body).sort()).toEqual(['deleted_at', 'status', 'updated_at']);
  });
});

describe('createSupabaseLifecycleStore.insertAuditLog', () => {
  it('delegates immutable audit insertion with widget, actor, action, and metadata intact', async () => {
    const fetchMock = vi.fn(
      async () => ({ ok: true, status: 201 }) as Response,
    ) as unknown as typeof fetch;
    vi.stubGlobal('fetch', fetchMock);

    const store = createSupabaseLifecycleStore(env);
    await store.insertAuditLog({
      widgetId: 'w1',
      actorUserId: 'u1',
      action: 'widget.changed',
      metadata: { lifecycle: 'archive' },
    });

    const [url, init] = vi.mocked(fetchMock).mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://supabase.test/rest/v1/audit_logs');
    expect(init.method).toBe('POST');
    expect(init.headers).toMatchObject({ Prefer: 'return=minimal' });
    expect(JSON.parse(String(init.body))).toEqual({
      widget_id: 'w1',
      actor_user_id: 'u1',
      action: 'widget.changed',
      metadata: { lifecycle: 'archive' },
    });
  });
});
