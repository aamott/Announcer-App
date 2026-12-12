/**
 * Live API billing test (Stripe test mode + hosted Supabase).
 *
 * Drives the worker's fetch handler end-to-end through the same code the
 * dashboard calls: status -> enable PAYG + cap -> change tier. Uses the dev-auth
 * header (ALLOW_DEV_AUTH) with the seeded TEST_USER_ID. Skips when unconfigured.
 */
import { describe, expect, it } from 'vitest';
import type { BillingStatus } from '@announceit/types';
import worker from './index.js';
import type { Env } from './env.js';

const userId = process.env.TEST_USER_ID;
const ready = Boolean(
  process.env.SUPABASE_URL &&
  process.env.SUPABASE_SERVICE_ROLE_KEY &&
  process.env.STRIPE_SECRET_KEY?.includes('test') &&
  userId,
);
const run = describe.skipIf(!ready);

const env: Env = {
  SUPABASE_URL: process.env.SUPABASE_URL ?? '',
  SUPABASE_ANON_KEY: process.env.SUPABASE_ANON_KEY ?? '',
  SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY ?? '',
  STRIPE_SECRET_KEY: process.env.STRIPE_SECRET_KEY ?? '',
  ALLOWED_ORIGINS: 'http://localhost:5173',
  PAYG_CENTS_PER_VIEW: '0.05',
  PAYG_ACTIVATED: 'true',
  ALLOW_DEV_AUTH: 'true',
};

function call(method: string, path: string, body?: unknown): Promise<Response> {
  const init: RequestInit = {
    method,
    headers: {
      'Content-Type': 'application/json',
      'X-Dev-User-Id': userId as string,
      Origin: 'http://localhost:5173',
    },
  };
  if (body !== undefined) init.body = JSON.stringify(body);
  return worker.fetch(new Request(`https://api.test${path}`, init), env);
}

run('API billing endpoints (live)', () => {
  it('returns billing status for the user', async () => {
    const res = await call('GET', '/billing/status');
    expect(res.status).toBe(200);
    const status = (await res.json()) as BillingStatus;
    expect(['free', 'standard', 'premium']).toContain(status.tier);
    expect(status.includedViews).toBeGreaterThan(0);
    expect(status.spending).toBeTruthy();
  });

  it('rejects enabling PAYG without a spending cap', async () => {
    const res = await call('POST', '/billing/payg', { enabled: true, spendingCapCents: null });
    expect(res.status).toBe(400);
  });

  it('enables PAYG with a spending cap and persists it', async () => {
    const res = await call('POST', '/billing/payg', { enabled: true, spendingCapCents: 5000 });
    expect(res.status).toBe(200);
    const status = (await res.json()) as BillingStatus;
    expect(status.paygEnabled).toBe(true);
    expect(status.spendingCapCents).toBe(5000);
  });

  it('changes the subscription tier (creates/updates Stripe subscription)', async () => {
    const res = await call('POST', '/billing/subscription', { tier: 'premium' });
    expect(res.status).toBe(200);
    const status = (await res.json()) as BillingStatus;
    expect(status.tier).toBe('premium');
    expect(['active', 'incomplete']).toContain(status.status);

    // Restore to standard to keep the seed stable for other suites.
    const back = await call('POST', '/billing/subscription', { tier: 'standard' });
    expect(back.status).toBe(200);
  });

  it('rejects unauthenticated requests', async () => {
    const res = await worker.fetch(
      new Request('https://api.test/billing/status', { method: 'GET' }),
      { ...env, ALLOW_DEV_AUTH: 'false' },
    );
    expect(res.status).toBe(401);
  });
});
