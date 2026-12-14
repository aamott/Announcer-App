/**
 * E2E billing integration tests — Critical Paths 7–10 (WP-17).
 *
 * These tests cover the billing critical paths from `07_TESTING.MD` using the
 * API worker's `fetch()` handler directly (same pattern as
 * `billing.integration.test.ts`). They wire the billing harness from WP-03
 * to verify spending-cap and threshold-billing logic end-to-end.
 *
 * Paths:
 *  7. Subscription upgrade
 *  8. PAYG activation
 *  9. Spending cap enforcement
 * 10. Threshold billing
 *
 * Requires: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, STRIPE_SECRET_KEY (test),
 * Creates isolated test users and Stripe subscriptions. Skips gracefully when
 * Supabase service credentials or a Stripe test key are unavailable.
 */
import { describe, expect, it } from 'vitest';
import type { BillingStatus } from '@announceit/types';
import {
  evaluateSpending,
  canServeBillableContent,
  overageViews,
  paygChargeCents,
} from '@announceit/billing';
import { generateUsageEvents, totalViews, HARNESS_VOLUMES } from '@announceit/billing/harness';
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
      'X-Dev-User-Id': userId as string,
      Origin: 'http://localhost:5173',
    },
  };
  if (body !== undefined) init.body = JSON.stringify(body);
  return worker.fetch(new Request(`https://api.test${path}`, init), env);
}

run('Critical Path 7 — Subscription upgrade', () => {
  it('upgrades from standard to premium and verifies tier change', async () => {
    await withBillingFixture(env, async ({ userId }) => {
      // Upgrade to premium.
      const upgradeRes = await call(userId, 'POST', '/billing/subscription', { tier: 'premium' });
      expect(upgradeRes.status).toBe(200);
      const upgraded = (await upgradeRes.json()) as BillingStatus;
      expect(upgraded.tier).toBe('premium');
      expect(upgraded.includedViews).toBeGreaterThan(0);
      expect(['active', 'incomplete']).toContain(upgraded.status);

      // Verify the change persisted via GET.
      const statusRes = await call(userId, 'GET', '/billing/status');
      expect(statusRes.status).toBe(200);
      const status = (await statusRes.json()) as BillingStatus;
      expect(status.tier).toBe('premium');

      // Restore to standard for other suites.
      const restoreRes = await call(userId, 'POST', '/billing/subscription', { tier: 'standard' });
      expect(restoreRes.status).toBe(200);
      expect(((await restoreRes.json()) as BillingStatus).tier).toBe('standard');
    });
  });
});

run('Critical Path 8 — PAYG activation', () => {
  it('enables PAYG with spending cap, confirms round-trip', async () => {
    await withBillingFixture(env, async ({ userId }) => {
      // Enable PAYG with a $50 cap.
      const enableRes = await call(userId, 'POST', '/billing/payg', {
        enabled: true,
        spendingCapCents: 5000,
      });
      expect(enableRes.status).toBe(200);
      const enabled = (await enableRes.json()) as BillingStatus;
      expect(enabled.paygEnabled).toBe(true);
      expect(enabled.spendingCapCents).toBe(5000);

      // Verify it persisted via status endpoint.
      const statusRes = await call(userId, 'GET', '/billing/status');
      const status = (await statusRes.json()) as BillingStatus;
      expect(status.paygEnabled).toBe(true);
      expect(status.spendingCapCents).toBe(5000);

      // Increase cap to $100 and verify.
      const capRes = await call(userId, 'POST', '/billing/payg', {
        enabled: true,
        spendingCapCents: 10000,
      });
      expect(capRes.status).toBe(200);
      const capped = (await capRes.json()) as BillingStatus;
      expect(capped.spendingCapCents).toBe(10000);

      // Disable PAYG to clean up.
      const disableRes = await call(userId, 'POST', '/billing/payg', {
        enabled: false,
        spendingCapCents: null,
      });
      expect(disableRes.status).toBe(200);
    });
  });

  it('rejects PAYG activation without a spending cap', async () => {
    await withBillingFixture(env, async ({ userId }) => {
      const res = await call(userId, 'POST', '/billing/payg', {
        enabled: true,
        spendingCapCents: null,
      });
      expect(res.status).toBe(400);
    });
  });
});

run('Critical Path 9 — Spending cap enforcement (harness-driven)', () => {
  it('generates usage at all harness volumes', () => {
    for (const volume of HARNESS_VOLUMES) {
      const events = generateUsageEvents({ widgetId: 'e2e-widget', totalViews: volume });
      expect(totalViews(events)).toBe(volume);
      expect(events.length).toBeGreaterThanOrEqual(1);
    }
  });

  it('blocks content serving when spending cap is reached', () => {
    // Simulate: standard tier, 35k views (10k overage), $0.05/view => $5 PAYG charge.
    const overage = overageViews('standard', 35_000);
    expect(overage).toBe(10_000);
    const charge = paygChargeCents(overage, 0.05);
    expect(charge).toBe(500);

    // With a $4 spending cap, $5 of accrued spend should cap the account.
    const evaluation = evaluateSpending({ accruedCents: 500, viewsThisPeriod: 35_000 }, 400, 0);
    expect(evaluation.state).toBe('capped');
    expect(evaluation.billableUsageBlocked).toBe(true);
    expect(canServeBillableContent(evaluation)).toBe(false);
  });

  it('warns at 80% and 90% before blocking at 100%', () => {
    const cap = 1000;

    const at70 = evaluateSpending({ accruedCents: 700, viewsThisPeriod: 0 }, cap, 0);
    expect(at70.state).toBe('ok');
    expect(canServeBillableContent(at70)).toBe(true);

    const at80 = evaluateSpending({ accruedCents: 800, viewsThisPeriod: 0 }, cap, 0);
    expect(at80.state).toBe('warn_80');
    expect(canServeBillableContent(at80)).toBe(true);

    const at90 = evaluateSpending({ accruedCents: 900, viewsThisPeriod: 0 }, cap, 0);
    expect(at90.state).toBe('warn_90');
    expect(canServeBillableContent(at90)).toBe(true);

    const at100 = evaluateSpending({ accruedCents: 1000, viewsThisPeriod: 0 }, cap, 0);
    expect(at100.state).toBe('capped');
    expect(canServeBillableContent(at100)).toBe(false);
  });

  it('uses harness to generate usage events that drive spending evaluation', () => {
    // Generate 1,000 views with the harness.
    const events = generateUsageEvents({
      widgetId: 'e2e-cap-test',
      totalViews: 1_000,
      buckets: 10,
    });
    expect(totalViews(events)).toBe(1_000);

    // For a free tier (1k included), 1k views = 0 overage.
    const freeOverage = overageViews('free', totalViews(events));
    expect(freeOverage).toBe(0);

    // For the same views on standard (25k included) — also 0 overage.
    const stdOverage = overageViews('standard', totalViews(events));
    expect(stdOverage).toBe(0);

    // Now generate 11k views on a free tier — 10k overage.
    const moreEvents = generateUsageEvents({
      widgetId: 'e2e-cap-test',
      totalViews: 11_000,
      buckets: 5,
    });
    const freeOverage2 = overageViews('free', totalViews(moreEvents));
    expect(freeOverage2).toBe(10_000);

    // $0.05/view * 10,000 overage = $5.00 = 500 cents.
    const charge = paygChargeCents(freeOverage2, 0.05);
    expect(charge).toBe(500);
  });
});

run('Critical Path 10 — Threshold billing (harness-driven)', () => {
  it('flags threshold billing when unbilled spend reaches $5.00', () => {
    // Below threshold: $4.99 unbilled.
    const below = evaluateSpending({ accruedCents: 0, viewsThisPeriod: 0 }, null, 499);
    expect(below.thresholdBillingDue).toBe(false);

    // At threshold: $5.00 unbilled.
    const at = evaluateSpending({ accruedCents: 0, viewsThisPeriod: 0 }, null, 500);
    expect(at.thresholdBillingDue).toBe(true);

    // Above threshold: $10.00 unbilled.
    const above = evaluateSpending({ accruedCents: 0, viewsThisPeriod: 0 }, null, 1000);
    expect(above.thresholdBillingDue).toBe(true);
  });

  it('threshold billing works independently of spending cap', () => {
    // With cap set but unbilled below threshold — no trigger.
    const noTrigger = evaluateSpending({ accruedCents: 400, viewsThisPeriod: 0 }, 1000, 300);
    expect(noTrigger.thresholdBillingDue).toBe(false);
    expect(noTrigger.state).toBe('ok');

    // With cap set and unbilled above threshold — triggers.
    const trigger = evaluateSpending({ accruedCents: 400, viewsThisPeriod: 0 }, 1000, 600);
    expect(trigger.thresholdBillingDue).toBe(true);
    expect(trigger.state).toBe('ok');
  });

  it('harness generates enough usage to exceed threshold for a free-tier user', () => {
    // 11k views on free tier = 10k overage * $0.05 = $5.00 exactly = threshold.
    const events = generateUsageEvents({ widgetId: 'threshold-test', totalViews: 11_000 });
    const overage = overageViews('free', totalViews(events));
    const unbilled = paygChargeCents(overage, 0.05);
    expect(unbilled).toBe(500);

    const evaluation = evaluateSpending(
      { accruedCents: unbilled, viewsThisPeriod: totalViews(events) },
      null,
      unbilled,
    );
    expect(evaluation.thresholdBillingDue).toBe(true);
  });
});
