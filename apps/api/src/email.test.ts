import { afterEach, describe, expect, it, vi } from 'vitest';
import { notifyPaymentFailure, notifyPaygBudget } from './email.js';
import type { Env } from './env.js';

const env: Env = {
  SUPABASE_URL: 'https://db.test',
  SUPABASE_ANON_KEY: 'anon',
  SUPABASE_SERVICE_ROLE_KEY: 'service',
  STRIPE_SECRET_KEY: 'sk_test_x',
  ALLOWED_ORIGINS: 'https://dashboard.test',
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

describe('PAYG budget notification', () => {
  afterEach(() => vi.unstubAllGlobals());

  it.each([
    { percent: 80 as const, accruedCents: 800, kind: 'billing.budget_warning_80' },
    { percent: 90 as const, accruedCents: 900, kind: 'billing.budget_warning_90' },
    { percent: 100 as const, accruedCents: 1000, kind: 'billing.budget_capped' },
  ])('reserves the $percent% notice with a durable key and cap details', async (notice) => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      Response.json({
        created: false,
        record: {
          id: 'notification-1',
          user_id: 'owner-1',
          recipient_email: 'owner@example.test',
          channel: 'email',
          kind: notice.kind,
          status: 'sent',
          payload: {},
          created_at: '2026-01-01T00:00:00.000Z',
          sent_at: '2026-01-01T00:00:01.000Z',
          delivery_attempts: 1,
          next_attempt_at: null,
        },
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    await notifyPaygBudget(
      { ...env, DASHBOARD_URL: 'https://dashboard.test' },
      {
        cycleId: 'cycle-1',
        userId: 'owner-1',
        email: 'owner@example.test',
        capCents: 1000,
        accruedCents: notice.accruedCents,
        percent: notice.percent,
      },
    );

    expect(fetchMock).toHaveBeenCalledOnce();
    const [, init] = fetchMock.mock.calls[0] ?? [];
    const body = JSON.parse(String(init?.body)) as {
      p_user_id: string;
      p_recipient_email: string;
      p_kind: string;
      p_payload: { idempotencyKey: string; email: { text: string } };
    };
    expect(body).toMatchObject({
      p_user_id: 'owner-1',
      p_recipient_email: 'owner@example.test',
      p_kind: notice.kind,
      p_payload: { idempotencyKey: `payg-budget:cycle-1:${notice.percent}` },
    });
    expect(body.p_payload.email.text).toContain('$10.00 monthly spending cap');
    expect(body.p_payload.email.text).toContain(
      `$${(notice.accruedCents / 100).toFixed(2)} accrued`,
    );
    if (notice.percent === 100) {
      expect(body.p_payload.email.text).toContain('Billable widget views are paused');
    }
  });
});
