/**
 * PAYG billing integration test (Stripe TEST mode).
 *
 * Verifies the full pay-as-you-go chain end-to-end against the real Stripe test
 * API — no deployment or webhook required:
 *   1. Generate usage with the billing harness (10/100/1000/10000 views).
 *   2. Compute overage + PAYG cents with the pure billing logic.
 *   3. Run threshold billing ($5.00 trigger): add invoice line -> finalize -> pay.
 *   4. Assert the invoice is paid for the exact accrued amount.
 *   5. Verify spending-cap enforcement blocks billable usage at 100%.
 *
 * Skips automatically when STRIPE_SECRET_KEY is absent so offline runs stay green.
 */
import { describe, expect, it, beforeAll } from 'vitest';
import { evaluateSpending } from './index.js';
import { generateUsageEvents, totalViews } from './harness.js';
import {
  changeSubscriptionTier,
  createStripe,
  createSubscription,
  createTestCustomerWithCard,
  ensureTierPrices,
  paygCentsForViews,
  runThresholdBilling,
  type PaygRate,
  type TierPriceIds,
} from './stripe.js';
import { THRESHOLD_BILLING_CENTS } from '@announceit/types';

const secretKey = process.env.STRIPE_SECRET_KEY;
const run = describe.skipIf(!secretKey || !secretKey.includes('test'));

// PAYG rate: $0.50 per 1000 views => 0.05 cents per view.
const RATE: PaygRate = { centsPerView: 0.05 };

run('PAYG threshold billing (Stripe test mode)', () => {
  let stripe: ReturnType<typeof createStripe>;

  beforeAll(() => {
    stripe = createStripe(secretKey as string);
  });

  it('does not bill below the $5.00 threshold', async () => {
    const customer = await createTestCustomerWithCard(stripe, 'payg-below@example.test');
    const result = await runThresholdBilling(stripe, {
      customerId: customer.id,
      unbilledCents: THRESHOLD_BILLING_CENTS - 1,
      description: 'below threshold',
      idempotencyKey: `payg-below-${crypto.randomUUID()}`,
    });
    expect(result.triggered).toBe(false);
    expect(result.invoice).toBeNull();
  });

  it('bills, finalizes, and pays when usage crosses the threshold', async () => {
    // Standard tier includes 25k views; generate enough overage to exceed $5.
    // 25k included + 275k overage * 0.05c = 13750c = $137.50 (well above threshold).
    const events = generateUsageEvents({ widgetId: 'w-it', totalViews: 300_000, buckets: 30 });
    expect(totalViews(events)).toBe(300_000);

    const accruedCents = paygCentsForViews('standard', totalViews(events), RATE);
    expect(accruedCents).toBeGreaterThanOrEqual(THRESHOLD_BILLING_CENTS);

    const customer = await createTestCustomerWithCard(stripe, 'payg-cross@example.test');
    const result = await runThresholdBilling(stripe, {
      customerId: customer.id,
      unbilledCents: accruedCents,
      description: 'AnnounceIt PAYG widget views',
      // Unique per test run: these are independent logical charges, so each
      // must NOT replay a previous run's responses.
      idempotencyKey: `payg-cross-${crypto.randomUUID()}`,
    });

    expect(result.triggered).toBe(true);
    expect(result.invoice).not.toBeNull();
    expect(result.invoice?.status).toBe('paid');
    expect(result.invoice?.amount_paid).toBe(accruedCents);
  });

  it('replays a retried logical charge instead of double-charging', async () => {
    const customer = await createTestCustomerWithCard(stripe, 'payg-replay@example.test');
    const input = {
      customerId: customer.id,
      unbilledCents: THRESHOLD_BILLING_CENTS,
      description: 'AnnounceIt PAYG retry replay',
      // Stable across the two calls: this simulates a worker retrying the SAME
      // logical charge after a timeout, not two independent test runs.
      idempotencyKey: `payg-replay-${crypto.randomUUID()}`,
    };

    const first = await runThresholdBilling(stripe, input);
    const replayed = await runThresholdBilling(stripe, input);

    expect(first.invoice?.status).toBe('paid');
    expect(replayed.invoice?.id).toBe(first.invoice?.id);
    const invoices = await stripe.invoices.list({ customer: customer.id, limit: 10 });
    expect(invoices.data).toHaveLength(1);
    expect(invoices.data[0]?.amount_paid).toBe(THRESHOLD_BILLING_CENTS);
  });

  it('creates and upgrades subscriptions across tiers', async () => {
    const prices: TierPriceIds = await ensureTierPrices(stripe);
    expect(prices.standard).toMatch(/^price_/);
    expect(prices.premium).toMatch(/^price_/);

    const customer = await createTestCustomerWithCard(stripe, 'sub-lifecycle@example.test');

    const sub = await createSubscription(stripe, customer.id, prices.standard);
    expect(['active', 'trialing', 'incomplete']).toContain(sub.status);
    expect(sub.items.data[0]?.price.id).toBe(prices.standard);
    expect(sub.billing_mode.type).toBe('classic');

    const upgraded = await changeSubscriptionTier(stripe, sub.id, prices.premium);
    expect(upgraded.items.data[0]?.price.id).toBe(prices.premium);
    expect(upgraded.billing_mode.type).toBe('classic');
  });

  it('enforces the spending cap by blocking billable usage at 100%', () => {
    const capCents = 1_000;
    const atCap = evaluateSpending({ viewsThisPeriod: 0, accruedCents: capCents }, capCents, 0);
    expect(atCap.state).toBe('capped');
    expect(atCap.billableUsageBlocked).toBe(true);

    const underCap = evaluateSpending({ viewsThisPeriod: 0, accruedCents: 900 }, capCents, 0);
    expect(underCap.billableUsageBlocked).toBe(false);
  });
});
