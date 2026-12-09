import { describe, expect, it } from 'vitest';
import { SupabaseNotificationStore } from './store.js';
import type { FetchLike } from './transport.js';

interface Call {
  url: string;
  method: string;
  body: unknown;
}

/**
 * Minimal in-memory PostgREST fake: supports the single-table REST verbs the
 * store uses (insert, patch by id, select by filter) and records every call.
 */
function fakeSupabase(): { fetchImpl: FetchLike; calls: Call[] } {
  const calls: Call[] = [];
  let seq = 0;
  const rows = new Map<string, Record<string, unknown>>();

  const fetchImpl: FetchLike = async (url, init) => {
    const method = init.method ?? 'GET';
    const body = init.body ? JSON.parse(init.body as string) : undefined;
    calls.push({ url, method, body });

    if (method === 'POST') {
      seq += 1;
      const row = {
        id: `db_${seq}`,
        created_at: '2026-01-01T00:00:00.000Z',
        sent_at: null,
        ...(body as Record<string, unknown>),
      };
      rows.set(row.id as string, row);
      return new Response(JSON.stringify([row]), { status: 201 });
    }

    if (method === 'PATCH') {
      const id = /id=eq\.([^&]+)/.exec(url)?.[1];
      const existing = id ? rows.get(id) : undefined;
      const updated = { ...existing, ...(body as Record<string, unknown>) };
      if (id) rows.set(id, updated);
      return new Response(JSON.stringify([updated]), { status: 200 });
    }

    // GET (select): return matching rows. Supports id=eq and payload->>key=eq.
    const idMatch = /id=eq\.([^&]+)/.exec(url)?.[1];
    const keyMatch = /payload->>idempotencyKey=eq\.([^&]+)/.exec(url)?.[1];
    let result = [...rows.values()];
    if (idMatch) result = result.filter((r) => r.id === idMatch);
    if (keyMatch) {
      const key = decodeURIComponent(keyMatch);
      result = result.filter(
        (r) => (r.payload as Record<string, unknown> | undefined)?.idempotencyKey === key,
      );
    }
    return new Response(JSON.stringify(result.slice(0, 1)), { status: 200 });
  };

  return { fetchImpl, calls };
}

function makeStore() {
  const { fetchImpl, calls } = fakeSupabase();
  const store = new SupabaseNotificationStore({
    supabaseUrl: 'https://proj.supabase.co/',
    serviceRoleKey: 'service_key',
    fetchImpl,
    now: () => new Date('2026-02-02T00:00:00.000Z'),
  });
  return { store, calls };
}

describe('SupabaseNotificationStore', () => {
  it('creates a pending row with the service-role headers', async () => {
    const { store, calls } = makeStore();
    const record = await store.create({
      userId: 'u1',
      recipientEmail: 'a@x.com',
      channel: 'email',
      kind: 'account.verification',
      payload: { idempotencyKey: 'k1', email: { to: 'a@x.com' } },
    });

    expect(record.id).toBe('db_1');
    expect(record.status).toBe('pending');
    expect(record.userId).toBe('u1');

    const create = calls[0];
    expect(create?.url).toBe('https://proj.supabase.co/rest/v1/notifications');
    expect((create?.body as { status: string }).status).toBe('pending');
    // The delivery address is persisted on the row (recipient_email column).
    expect((create?.body as { recipient_email: string }).recipient_email).toBe('a@x.com');
    expect(record.recipientEmail).toBe('a@x.com');
  });

  it('persists a null user_id for accountless recipients', async () => {
    const { store, calls } = makeStore();
    const record = await store.create({
      userId: null,
      recipientEmail: 'invitee@example.com',
      channel: 'email',
      kind: 'collaboration.invite_revoked',
      payload: { email: { to: 'invitee@example.com' } },
    });

    expect(record.userId).toBeNull();
    expect(record.recipientEmail).toBe('invitee@example.com');
    const create = calls[0];
    expect((create?.body as { user_id: string | null }).user_id).toBeNull();
    expect((create?.body as { recipient_email: string }).recipient_email).toBe(
      'invitee@example.com',
    );
  });

  it('marks a row sent with sentAt + provider id merged into payload', async () => {
    const { store } = makeStore();
    const created = await store.create({
      userId: 'u1',
      recipientEmail: 'a@x.com',
      channel: 'email',
      kind: 'account.verification',
      payload: { email: { to: 'a@x.com' } },
    });
    const sent = await store.markSent(created, 'resend_9');
    expect(sent.status).toBe('sent');
    expect(sent.sentAt).toBe('2026-02-02T00:00:00.000Z');
    expect(sent.payload.providerMessageId).toBe('resend_9');
  });

  it('marks a row failed and increments the attempts counter', async () => {
    const { store } = makeStore();
    const created = await store.create({
      userId: 'u1',
      recipientEmail: 'a@x.com',
      channel: 'email',
      kind: 'account.verification',
      payload: {},
    });
    const failed = await store.markFailed(created, 'boom');
    expect(failed.status).toBe('failed');
    expect(failed.payload.lastError).toBe('boom');
    expect(failed.payload.attempts).toBe(1);
  });

  it('finds by idempotency key and by id', async () => {
    const { store } = makeStore();
    const created = await store.create({
      userId: 'u1',
      recipientEmail: 'a@x.com',
      channel: 'email',
      kind: 'account.verification',
      payload: { idempotencyKey: 'unique-key' },
    });

    expect(await store.findByIdempotencyKey('unique-key')).toMatchObject({ id: created.id });
    expect(await store.findByIdempotencyKey('nope')).toBeNull();
    expect(await store.findById(created.id)).toMatchObject({ id: created.id });
    expect(await store.findById('missing')).toBeNull();
  });
});
