/** Stripe adapter and usage-harness checks with disposable sandbox customers. */
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { evaluateSpending, overageViews, paygChargeCents } from './index.js';
import { generateUsageEvents, totalViews } from './harness.js';
import {
  changeSubscriptionTier,
  createStripe,
  createSubscription,
  createTestCustomerWithCard,
  resolveTierPrices,
  runThresholdBilling,
} from './stripe.js';
import { paygCentsPerView, THRESHOLD_BILLING_CENTS } from '@announceit/types';

const secretKey = process.env.STRIPE_SECRET_KEY;
const run = describe.skipIf(!/^[sr]k_test_/.test(secretKey ?? ''));

run('PAYG threshold billing (Stripe test mode)', () => {
  let stripe: ReturnType<typeof createStripe>;
  let fixtureCustomerId: string | undefined;

  beforeAll(() => {
    stripe = createStripe(secretKey as string);
  });

  async function createFixtureCustomer(label: string) {
    const customer = await createTestCustomerWithCard(
      stripe,
      `${label}-${crypto.randomUUID()}@example.test`,
    );
    fixtureCustomerId = customer.id;
    return customer;
  }

  afterEach(async () => {
    if (!fixtureCustomerId) return;
    const customerId = fixtureCustomerId;
    fixtureCustomerId = undefined;
    await stripe.customers.del(customerId);
  });

  it('does not bill below the $5.00 threshold', async () => {
    const result = await runThresholdBilling(stripe, {
      customerId: 'cus_no_invoice_expected',
      unbilledCents: THRESHOLD_BILLING_CENTS - 1,
      description: 'below threshold',
      idempotencyKey: `payg-below-${crypto.randomUUID()}`,
    });
    expect(result.triggered).toBe(false);
    expect(result.invoice).toBeNull();
  });

  it('bills, finalizes, and pays when usage crosses the threshold', async () => {
    const events = generateUsageEvents({ widgetId: 'w-it', totalViews: 300_000, buckets: 30 });
    expect(totalViews(events)).toBe(300_000);

    const accruedCents = paygChargeCents(
      overageViews('standard', totalViews(events)),
      paygCentsPerView('standard'),
    );
    expect(accruedCents).toBeGreaterThanOrEqual(THRESHOLD_BILLING_CENTS);

    const customer = await createFixtureCustomer('payg-cross');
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
    const customer = await createFixtureCustomer('payg-replay');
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
    const prices = await resolveTierPrices(stripe);
    expect(prices.standard).toMatch(/^price_/);
    expect(prices.premium).toMatch(/^price_/);

    const customer = await createFixtureCustomer('sub-lifecycle');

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
