/** Live billing API tests against a Stripe test account and hosted Supabase. */
import { describe, expect, it } from 'vitest';
import type { BillingStatus } from '@announceit/types';
import worker from './index.js';
import type { Env } from './env.js';
import { withBillingFixture } from './billing.integration.fixture.js';

const ready = Boolean(
  process.env.SUPABASE_URL &&
  process.env.SUPABASE_SERVICE_ROLE_KEY &&
  process.env.STRIPE_SECRET_KEY?.includes('test'),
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

function call(userId: string, method: string, path: string, body?: unknown): Promise<Response> {
  const init: RequestInit = {
    method,
    headers: {
      'Content-Type': 'application/json',
      'X-Dev-User-Id': userId,
      Origin: 'http://localhost:5173',
    },
  };
  if (body !== undefined) init.body = JSON.stringify(body);
  return worker.fetch(new Request(`https://api.test${path}`, init), env);
}

run('API billing endpoints (live)', () => {
  it('reads billing status and updates PAYG for an isolated paid user', async () => {
    await withBillingFixture(env, async ({ userId }) => {
      const statusRes = await call(userId, 'GET', '/billing/status');
      expect(statusRes.status).toBe(200);
      const initial = (await statusRes.json()) as BillingStatus;
      expect(initial.tier).toBe('standard');
      expect(initial.includedViews).toBeGreaterThan(0);
      expect(initial.spending).toBeTruthy();

      const missingCap = await call(userId, 'POST', '/billing/payg', {
        enabled: true,
        spendingCapCents: null,
      });
      expect(missingCap.status).toBe(400);

      const enabledRes = await call(userId, 'POST', '/billing/payg', {
        enabled: true,
        spendingCapCents: 5000,
      });
      expect(enabledRes.status).toBe(200);
      const enabled = (await enabledRes.json()) as BillingStatus;
      expect(enabled.paygEnabled).toBe(true);
      expect(enabled.spendingCapCents).toBe(5000);

      const disabled = await call(userId, 'POST', '/billing/payg', {
        enabled: false,
        spendingCapCents: null,
      });
      expect(disabled.status).toBe(200);
    });
  });

  it('changes the tier of an existing Stripe subscription', async () => {
    await withBillingFixture(env, async ({ userId }) => {
      const upgrade = await call(userId, 'POST', '/billing/subscription', { tier: 'premium' });
      expect(upgrade.status).toBe(200);
      expect(((await upgrade.json()) as BillingStatus).tier).toBe('premium');

      const restore = await call(userId, 'POST', '/billing/subscription', { tier: 'standard' });
      expect(restore.status).toBe(200);
      expect(((await restore.json()) as BillingStatus).tier).toBe('standard');
    });
  });

  it('rejects unauthenticated requests', async () => {
    const response = await worker.fetch(
      new Request('https://api.test/billing/status', { method: 'GET' }),
      { ...env, ALLOW_DEV_AUTH: 'false' },
    );
    expect(response.status).toBe(401);
  });
});
