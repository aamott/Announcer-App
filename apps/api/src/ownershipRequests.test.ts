import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Env } from './env.js';
import worker from './index.js';

const ownerId = '00000000-0000-4000-8000-000000000001';
const recipientId = '00000000-0000-4000-8000-000000000002';
const widgetId = '00000000-0000-4000-8000-000000000003';
const transferId = '00000000-0000-4000-8000-000000000004';
const env: Env = {
  SUPABASE_URL: 'https://db.test',
  SUPABASE_ANON_KEY: 'anon',
  SUPABASE_SERVICE_ROLE_KEY: 'service',
  STRIPE_SECRET_KEY: 'test',
  ALLOWED_ORIGINS: 'https://dashboard.test',
  PAYG_CENTS_PER_VIEW: '0.05',
  ALLOW_DEV_AUTH: 'true',
  WIDGET_INVITATIONS_ENABLED: 'true',
};
const widget = { id: widgetId, owner_id: ownerId, name: 'Shared widget', deleted_at: null };
const user = (id: string, label: string) => ({
  id,
  email: `${label}@example.test`,
  display_name: label,
});

function call(actor: string, body?: object, reply = false) {
  return worker.fetch(
    new Request(`https://api.test/widgets/${widgetId}/ownership${reply ? '/respond' : ''}`, {
      method: body ? 'POST' : 'GET',
      headers: { 'X-Dev-User-Id': actor },
      ...(body ? { body: JSON.stringify(body) } : {}),
    }),
    env,
  );
}

function stub({ expired = false } = {}) {
  const writes: Array<{ operation: string; body: Record<string, unknown> }> = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: string, init: RequestInit) => {
      const url = new URL(input);
      const operation = url.pathname.split('/').at(-1);
      if (init.method === 'POST') {
        writes.push({
          operation: operation ?? '',
          body: JSON.parse(String(init.body)) as Record<string, unknown>,
        });
        return Response.json([]);
      }
      switch (operation) {
        case 'users':
          return Response.json([user(ownerId, 'owner'), user(recipientId, 'recipient')]);
        case 'widgets':
          return Response.json([widget]);
        case 'widget_ownership_transfers':
          return Response.json([
            {
              id: transferId,
              widget_id: widgetId,
              owner_id: ownerId,
              recipient_id: recipientId,
              membership_id: 'membership-id',
              status: 'pending',
              widgets: widget,
              expires_at: new Date(Date.now() + (expired ? -60_000 : 60_000)).toISOString(),
            },
          ]);
        default:
          throw new Error(`Unexpected ownership request ${url.pathname}`);
      }
    }),
  );
  return writes;
}

describe('recipient-confirmed ownership', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('reserves a pending request and a recipient notice without invoking the transfer', async () => {
    const writes = stub();
    const response = await call(ownerId, { newOwnerUserId: recipientId, confirmed: true });
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      id: transferId,
      viewer: 'owner',
      state: 'pending',
    });
    expect(writes).toEqual([
      {
        operation: 'request_widget_ownership_transfer',
        body: expect.objectContaining({
          p_owner_id: ownerId,
          p_recipient_id: recipientId,
          p_notice: expect.objectContaining({
            userId: recipientId,
            kind: 'collaboration.ownership_transfer_requested',
          }),
        }),
      },
    ]);
  });

  it('allows the recipient to review, rejects unilateral or unconfirmed acceptance, then records consent', async () => {
    const writes = stub();
    const review = await call(recipientId);
    expect(review.headers.get('Cache-Control')).toBe('no-store');
    await expect(review.json()).resolves.toMatchObject({ state: 'pending', viewer: 'recipient' });
    const response = { transferId, action: 'accept', confirmed: true };
    expect((await call(ownerId, response, true)).status).toBe(404);
    expect((await call(recipientId, { ...response, confirmed: false }, true)).status).toBe(400);
    expect(writes).toHaveLength(0);
    expect((await call(recipientId, response, true)).status).toBe(200);
    expect(writes).toEqual([
      {
        operation: 'respond_to_widget_ownership_transfer',
        body: expect.objectContaining({
          p_actor_id: recipientId,
          p_action: 'accept',
          p_confirmed: true,
          p_notices: [
            expect.objectContaining({ userId: recipientId }),
            expect.objectContaining({ userId: ownerId }),
          ],
        }),
      },
    ]);
  });

  it('shows expired reservations without treating them as pending', async () => {
    stub({ expired: true });
    const review = await call(recipientId);
    await expect(review.json()).resolves.toMatchObject({ state: 'expired', viewer: 'recipient' });
  });
});
