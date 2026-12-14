import { afterEach, describe, expect, it, vi } from 'vitest';
import { notifyPaymentFailure } from './email.js';
import type { Env } from './env.js';

const env: Env = {
  SUPABASE_URL: 'https://db.test',
  SUPABASE_ANON_KEY: 'anon',
  SUPABASE_SERVICE_ROLE_KEY: 'service',
  STRIPE_SECRET_KEY: 'sk_test_x',
  ALLOWED_ORIGINS: 'https://dashboard.test',
  PAYG_CENTS_PER_VIEW: '0.05',
  ALLOW_DEV_AUTH: 'false',
};

describe('payment failure notification', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('reserves the owner’s recovery link under the failing invoice identity', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json([{ email: 'owner@example.test' }]))
      .mockResolvedValueOnce(Response.json({ created: false, record: { status: 'sent' } }));
    vi.stubGlobal('fetch', fetchMock);
    await notifyPaymentFailure(env, 'owner-1', { id: 'in_123', amount_due: 1000 });
    expect(fetchMock.mock.calls[0]?.[0]).toContain('/users?id=eq.owner-1&select=email');
    const [url, init] = fetchMock.mock.calls[1] ?? [];
    expect(url).toBe('https://db.test/rest/v1/rpc/create_email_notification');
    expect(JSON.parse(String(init?.body))).toMatchObject({
      p_user_id: 'owner-1',
      p_recipient_email: 'owner@example.test',
      p_kind: 'billing.payment_failure',
      p_payload: { idempotencyKey: 'payment-failure:in_123' },
    });
    expect(String(init?.body)).toContain('https://dashboard.test/billing');
  });

  it('skips delivery for an account removed before the webhook arrives', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(Response.json([]));
    vi.stubGlobal('fetch', fetchMock);
    await notifyPaymentFailure(env, 'owner-1', { id: 'in_123', amount_due: 1000 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
