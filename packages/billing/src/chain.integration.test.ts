/**
 * Full PAYG chain verification (DB -> billing logic -> Stripe), all live.
 *
 * Proves the end-to-end path the platform actually relies on:
 *   1. Read recorded usage from Supabase `usage_events` (NOT dashboard analytics).
 *   2. Compute PAYG charge with the real pure billing logic.
 *   3. Bill via the real Stripe adapter (add invoice line -> finalize -> pay).
 *   4. Assert Stripe collected exactly the computed amount.
 *
 * To guarantee the $5.00 threshold is crossed deterministically, the test first
 * appends one high-count usage_event (a widget could legitimately batch views),
 * then bills off the DB-sourced total. Skips when env is not configured.
 */
import { describe, expect, it } from 'vitest';
import {
  createStripe,
  createTestCustomerWithCard,
  paygCentsForViews,
  runThresholdBilling,
  type PaygRate,
} from './stripe.js';
import { THRESHOLD_BILLING_CENTS } from '@announceit/types';

const SUPABASE_URL = process.env.SUPABASE_URL;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const STRIPE_KEY = process.env.STRIPE_SECRET_KEY;
const WIDGET_ID = process.env.TEST_WIDGET_ID;

const ready = Boolean(SUPABASE_URL && SERVICE_KEY && STRIPE_KEY?.includes('test') && WIDGET_ID);
const run = describe.skipIf(!ready);

const RATE: PaygRate = { centsPerView: 0.05 }; // $0.50 / 1000 views

function restHeaders(extra: Record<string, string> = {}): Record<string, string> {
  return {
    apikey: SERVICE_KEY as string,
    Authorization: `Bearer ${SERVICE_KEY}`,
    'Content-Type': 'application/json',
    ...extra,
  };
}

async function insertUsageEvent(viewCount: number): Promise<void> {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/usage_events`, {
    method: 'POST',
    headers: restHeaders({ Prefer: 'return=minimal' }),
    body: JSON.stringify({ widget_id: WIDGET_ID, view_count: viewCount }),
  });
  if (!res.ok) throw new Error(`insertUsageEvent failed: ${res.status}`);
}

async function sumRecordedViews(): Promise<number> {
  const res = await fetch(
    `${SUPABASE_URL}/rest/v1/usage_events?widget_id=eq.${WIDGET_ID}&select=view_count`,
    { headers: restHeaders() },
  );
  if (!res.ok) throw new Error(`sumRecordedViews failed: ${res.status}`);
  const rows = (await res.json()) as Array<{ view_count: number }>;
  return rows.reduce((acc, r) => acc + r.view_count, 0);
}

run('full PAYG chain: usage_events -> billing -> Stripe', () => {
  it('bills the customer for exactly the DB-recorded overage', async () => {
    // Append a high-count batch so the standard tier (100k included) is exceeded
    // enough to cross the $5.00 threshold regardless of prior rows.
    await insertUsageEvent(200_000);

    const totalViews = await sumRecordedViews();
    expect(totalViews).toBeGreaterThan(110_000);

    const accruedCents = paygCentsForViews('standard', totalViews, RATE);
    expect(accruedCents).toBeGreaterThanOrEqual(THRESHOLD_BILLING_CENTS);

    const stripe = createStripe(STRIPE_KEY as string);
    const customer = await createTestCustomerWithCard(stripe, 'chain@example.test');
    const result = await runThresholdBilling(stripe, {
      customerId: customer.id,
      unbilledCents: accruedCents,
      description: `AnnounceIt PAYG: ${totalViews} recorded views`,
      // Unique per run: each execution is an independent logical charge.
      idempotencyKey: `chain-${crypto.randomUUID()}`,
    });

    expect(result.triggered).toBe(true);
    expect(result.invoice?.status).toBe('paid');
    expect(result.invoice?.amount_paid).toBe(accruedCents);
  });
});
