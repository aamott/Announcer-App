/** PostgREST contract tests for collaboration reads and mutations. */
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

describe('createSupabaseCollaboratorStore.mutate', () => {
  const base = {
    widgetId: '10000000-0000-4000-8000-000000000001',
    actorUserId: '00000000-0000-4000-8000-000000000001',
    ownerId: '00000000-0000-4000-8000-000000000001',
    userId: '00000000-0000-4000-8000-000000000002',
  };
  const transfer = { ...base, action: 'transfer', confirmed: true } as const;
  const previous = { id: 'c1', role: 'viewer', accepted: true } as const;

  const rpcRow = {
    id: 'n1',
    user_id: base.userId,
    recipient_email: 'next@example.com',
    kind: 'collaboration.ownership_transferred',
    channel: 'email',
    payload: {
      email: { to: 'next@example.com', subject: 'Ownership transferred', html: '', text: '' },
    },
    status: 'pending',
    created_at: '2026-12-12T21:00:00.000Z',
    sent_at: null,
    delivery_attempts: 1,
    next_attempt_at: '2026-12-12T21:20:00.000Z',
  };

  it('passes the prepared emails to the atomic transfer and maps its claimed deliveries', async () => {
    const second = {
      ...rpcRow,
      id: 'n2',
      user_id: base.ownerId,
      recipient_email: 'previous@example.com',
      payload: { email: { ...rpcRow.payload.email, to: 'previous@example.com' } },
    };
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(Response.json([rpcRow, second]));
    vi.stubGlobal('fetch', fetchMock);

    const store = createSupabaseCollaboratorStore(env);
    const emails = [rpcRow, second].map((row) => ({
      userId: row.user_id,
      recipientEmail: row.recipient_email,
      kind: row.kind,
      channel: 'email' as const,
      payload: row.payload,
    }));
    await expect(store.mutate(transfer, emails)).resolves.toEqual(
      emails.map((email, index) => ({
        ...email,
        id: index === 0 ? 'n1' : 'n2',
        status: 'pending',
        createdAt: rpcRow.created_at,
        sentAt: null,
        deliveryAttempts: 1,
        nextAttemptAt: rpcRow.next_attempt_at,
      })),
    );

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe('https://supabase.test/rest/v1/rpc/mutate_widget_collaboration');
    expect(init).toMatchObject({
      method: 'POST',
      headers: { apikey: 'service-key', Authorization: 'Bearer service-key' },
    });
    expect(JSON.parse(String(init?.body))).toEqual({
      p_widget_id: base.widgetId,
      p_actor_user_id: base.actorUserId,
      p_owner_id: base.ownerId,
      p_user_id: base.userId,
      p_action: 'transfer',
      p_role: null,
      p_previous: null,
      p_confirmed: true,
      p_emails: emails,
    });
  });

  it.each([
    ['invite', { ...base, action: 'invite', role: 'editor' }, 'editor', null],
    ['role', { ...base, action: 'role', role: 'editor', previous }, 'editor', previous],
    ['accept', { ...base, actorUserId: base.userId, action: 'accept', previous }, null, previous],
    ['remove', { ...base, action: 'remove', previous }, null, previous],
  ] as const)(
    'passes role and membership preconditions for %s',
    async (_, command, role, snapshot) => {
      const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(Response.json([]));
      vi.stubGlobal('fetch', fetchMock);
      const store = createSupabaseCollaboratorStore(env);
      await expect(store.mutate(command, [])).resolves.toEqual([]);
      const [, init] = fetchMock.mock.calls[0] ?? [];
      expect(JSON.parse(String(init?.body))).toEqual({
        p_widget_id: command.widgetId,
        p_actor_user_id: command.actorUserId,
        p_owner_id: command.ownerId,
        p_user_id: command.userId,
        p_action: command.action,
        p_role: role,
        p_previous: snapshot,
        p_confirmed: false,
        p_emails: [],
      });
    },
  );

  it('preserves the PostgREST error body for typed ownership-transfer mapping', async () => {
    const body = JSON.stringify({
      code: 'P0001',
      message: 'ownership_transfer_widget_quota_exceeded',
    });
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>().mockResolvedValue(new Response(body, { status: 400 })),
    );
    const store = createSupabaseCollaboratorStore(env);
    await expect(store.mutate(transfer, [])).rejects.toMatchObject({
      name: 'PostgrestError',
      status: 400,
      body,
    });
  });
});
