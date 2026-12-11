/** PostgREST contract tests for collaboration widget reads. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Env } from './env.js';
import { createSupabaseCollaboratorStore } from './collaboratorsStore.js';

const env = {
  SUPABASE_URL: 'https://supabase.test',
  SUPABASE_ANON_KEY: 'anon-key',
  SUPABASE_SERVICE_ROLE_KEY: 'service-key',
  STRIPE_SECRET_KEY: 'stripe-key',
  ALLOWED_ORIGINS: 'http://localhost:5173',
  PAYG_CENTS_PER_VIEW: '0.05',
  ALLOW_DEV_AUTH: 'false',
} satisfies Env;

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('createSupabaseCollaboratorStore.getWidget', () => {
  it('selects deleted_at so handlers can reject tombstone mutations', async () => {
    const calls: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string | URL) => {
        calls.push(String(url));
        return {
          ok: true,
          status: 200,
          json: async () => [
            {
              id: 'w1',
              owner_id: 'u1',
              name: 'Updates',
              deleted_at: '2026-03-01T00:00:00.000Z',
            },
          ],
        } as Response;
      }),
    );

    const store = createSupabaseCollaboratorStore(env);
    await expect(store.getWidget('w1')).resolves.toEqual({
      id: 'w1',
      ownerId: 'u1',
      name: 'Updates',
      deletedAt: '2026-03-01T00:00:00.000Z',
    });
    expect(calls[0]).toContain('select=id,owner_id,name,deleted_at');
  });
});

describe('createSupabaseCollaboratorStore.getUsersByIds', () => {
  it('batches and deduplicates user ids in one PostgREST query', async () => {
    const calls: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string | URL) => {
        calls.push(String(url));
        return {
          ok: true,
          status: 200,
          json: async () => [
            { id: 'u1', email: 'one@example.com', display_name: 'One' },
            { id: 'u2', email: 'two@example.com', display_name: null },
          ],
        } as Response;
      }),
    );

    const store = createSupabaseCollaboratorStore(env);
    await expect(store.getUsersByIds(['u2', 'u1', 'u2'])).resolves.toEqual([
      { id: 'u1', email: 'one@example.com', displayName: 'One' },
      { id: 'u2', email: 'two@example.com', displayName: null },
    ]);
    expect(calls).toHaveLength(1);
    expect(calls[0]).toContain('users?id=in.(u2,u1)');
    expect(calls[0]).toContain('select=id,email,display_name');
  });

  it('does not query PostgREST for an empty id set', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const store = createSupabaseCollaboratorStore(env);
    await expect(store.getUsersByIds([])).resolves.toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('createSupabaseCollaboratorStore.getOwnerTier', () => {
  it.each([
    ['active', 'standard', 'standard'],
    ['past_due', 'premium', 'premium'],
    ['incomplete', 'premium', 'free'],
    ['canceled', 'standard', 'free'],
  ] as const)('maps a %s %s mirror to %s entitlement', async (status, tier, expected) => {
    const calls: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string | URL) => {
        calls.push(String(url));
        return {
          ok: true,
          status: 200,
          json: async () => [{ tier, status }],
        } as Response;
      }),
    );

    const store = createSupabaseCollaboratorStore(env);
    await expect(store.getOwnerTier('owner-1')).resolves.toBe(expected);
    expect(calls[0]).toContain('select=tier,status');
  });
});

describe('createSupabaseCollaboratorStore.transferWidgetOwnership', () => {
  const input = {
    widgetId: '10000000-0000-4000-8000-000000000001',
    actorUserId: '00000000-0000-4000-8000-000000000001',
    newOwnerUserId: '00000000-0000-4000-8000-000000000002',
    confirmed: true as const,
  };

  const rpcRow = {
    widget_id: input.widgetId,
    previous_owner_id: input.actorUserId,
    new_owner_id: input.newOwnerUserId,
    previous_owner_new_role: 'editor',
    collaborator_count: 2,
  };

  it('calls the atomic RPC with the exact service-role PostgREST payload and maps its row', async () => {
    const fetchMock = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => [rpcRow],
    })) as unknown as typeof fetch;
    vi.stubGlobal('fetch', fetchMock);

    const store = createSupabaseCollaboratorStore(env);
    await expect(store.transferWidgetOwnership(input)).resolves.toEqual({
      widgetId: input.widgetId,
      previousOwnerId: input.actorUserId,
      newOwnerId: input.newOwnerUserId,
      previousOwnerNewRole: 'editor',
      collaboratorCount: 2,
    });

    const [url, init] = vi.mocked(fetchMock).mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://supabase.test/rest/v1/rpc/transfer_widget_ownership');
    expect(init.method).toBe('POST');
    expect(init.headers).toMatchObject({
      apikey: 'service-key',
      Authorization: 'Bearer service-key',
    });
    expect(JSON.parse(String(init.body))).toEqual({
      p_widget_id: input.widgetId,
      p_actor_user_id: input.actorUserId,
      p_new_owner_user_id: input.newOwnerUserId,
      p_confirmed: true,
    });
  });

  it('fails loudly when the RPC contract does not return exactly one valid row', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: true, status: 200, json: async () => [] }) as Response),
    );
    const store = createSupabaseCollaboratorStore(env);
    await expect(store.transferWidgetOwnership(input)).rejects.toThrow(/expected exactly one/);
  });

  it('preserves the PostgREST error body for typed ownership-transfer mapping', async () => {
    const body = JSON.stringify({
      code: 'P0001',
      message: 'ownership_transfer_widget_quota_exceeded',
    });
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: false, status: 400, text: async () => body }) as Response),
    );
    const store = createSupabaseCollaboratorStore(env);
    const failure = await store.transferWidgetOwnership(input).catch((err: unknown) => err);
    expect(failure).toMatchObject({ name: 'PostgrestError', status: 400, body });
  });
});
