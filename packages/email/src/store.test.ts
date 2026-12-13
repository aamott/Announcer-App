import { describe, expect, it, vi } from 'vitest';
import { SupabaseNotificationStore } from './store.js';
import type { FetchLike } from './transport.js';

const row = {
  id: 'db_1',
  user_id: null,
  recipient_email: 'invitee@example.com',
  channel: 'email',
  kind: 'collaboration.invite_revoked',
  status: 'pending',
  payload: { idempotencyKey: 'k1' },
  created_at: '2026-01-01T00:00:00.000Z',
  sent_at: null,
  delivery_attempts: 1,
  next_attempt_at: '2026-01-01T00:20:00.000Z',
};

function makeStore() {
  const fetchImpl = vi.fn<FetchLike>();
  const store = new SupabaseNotificationStore({
    supabaseUrl: 'https://proj.supabase.co/',
    serviceRoleKey: 'service_key',
    fetchImpl,
    now: () => new Date('2026-01-01T00:01:00.000Z'),
  });
  return { store, fetchImpl };
}

describe('SupabaseNotificationStore', () => {
  it('reserves a notification in one service-role call and maps accountless recipients', async () => {
    const { store, fetchImpl } = makeStore();
    fetchImpl.mockResolvedValueOnce(Response.json({ record: row, created: true }));
    const { record, created } = await store.create({
      userId: null,
      recipientEmail: 'invitee@example.com',
      channel: 'email',
      kind: 'collaboration.invite_revoked',
      payload: { idempotencyKey: 'k1' },
    });

    expect(created).toBe(true);
    expect(record).toMatchObject({
      id: 'db_1',
      status: 'pending',
      userId: null,
      recipientEmail: 'invitee@example.com',
      deliveryAttempts: 1,
    });
    expect(fetchImpl).toHaveBeenCalledOnce();
    expect(fetchImpl).toHaveBeenCalledWith(
      'https://proj.supabase.co/rest/v1/rpc/create_email_notification',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({ Authorization: 'Bearer service_key' }),
        body: JSON.stringify({
          p_user_id: null,
          p_recipient_email: 'invitee@example.com',
          p_kind: 'collaboration.invite_revoked',
          p_payload: { idempotencyKey: 'k1' },
        }),
      }),
    );
  });

  it('maps claimed retries and reads individual notification records', async () => {
    const { store, fetchImpl } = makeStore();
    fetchImpl.mockResolvedValueOnce(Response.json([{ ...row, delivery_attempts: 2 }]));
    expect(await store.claimRetries('db_1')).toMatchObject([{ id: 'db_1', deliveryAttempts: 2 }]);
    expect(fetchImpl).toHaveBeenCalledWith(
      'https://proj.supabase.co/rest/v1/rpc/claim_email_retries',
      expect.objectContaining({ method: 'POST', body: '{"p_notification_id":"db_1"}' }),
    );

    fetchImpl.mockResolvedValueOnce(Response.json([row])).mockResolvedValueOnce(Response.json([]));
    expect(await store.findById('db_1')).toMatchObject({ id: 'db_1' });
    expect(await store.findById('missing')).toBeNull();
  });

  it('records the provider id and clears retries after a successful send', async () => {
    const { store, fetchImpl } = makeStore();
    fetchImpl.mockResolvedValueOnce(Response.json([row]));
    const record = (await store.findById(row.id))!;
    fetchImpl.mockResolvedValueOnce(
      Response.json([
        {
          ...row,
          status: 'sent',
          sent_at: '2026-01-01T00:01:00.000Z',
          next_attempt_at: null,
          payload: { ...row.payload, providerMessageId: 'resend_9' },
        },
      ]),
    );
    expect(await store.markSent(record, 'resend_9')).toMatchObject({
      status: 'sent',
      sentAt: '2026-01-01T00:01:00.000Z',
      nextAttemptAt: null,
      payload: { providerMessageId: 'resend_9' },
    });
    const request = fetchImpl.mock.calls[1]?.[1];
    expect(JSON.parse(String(request?.body))).toMatchObject({
      status: 'sent',
      next_attempt_at: null,
      payload: { providerMessageId: 'resend_9' },
    });
  });

  it('guards failure writes by the observed attempt and keeps the scheduled retry', async () => {
    const { store, fetchImpl } = makeStore();
    fetchImpl.mockResolvedValueOnce(Response.json([row]));
    const record = (await store.findById(row.id))!;
    fetchImpl.mockResolvedValueOnce(Response.json([row]));
    await store.markFailed(record, 'boom');

    const [url, request] = fetchImpl.mock.calls[1]!;
    expect(url).toContain('delivery_attempts=eq.1&status=neq.sent');
    expect(JSON.parse(String(request.body))).toEqual({
      status: 'failed',
      payload: { idempotencyKey: 'k1', lastError: 'boom', attempts: 1 },
    });
  });
});
