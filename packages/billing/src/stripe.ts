/**
 * Stripe billing adapter (server-only).
 *
 * This is the side-effecting counterpart to the pure logic in `./index.ts`.
 * Stripe is the billing source of truth (AGENTS.md / plans/features/billing.md);
 * this module performs the actual reporting + threshold invoicing. It must run
 * ONLY in trusted server contexts (a Worker / server job) using the secret key —
 * never in the browser.
 *
 * PAYG threshold billing (plans/features/billing-payg.md): when accrued unbilled spend
 * reaches $5.00, add a line directly to a draft invoice, finalize it, and
 * attempt payment. Below threshold, usage is billed normally at cycle renewal.
 */
import Stripe from 'stripe';
import type { Tier } from '@announceit/types';
import { DEFAULT_TIER_PRICE_CENTS, THRESHOLD_BILLING_CENTS } from '@announceit/types';
import { overageViews, paygChargeCents } from './index.js';

/** Pay-as-you-go pricing for overage views. */
export interface PaygRate {
  /** Charge per overage view, in (fractional) cents. */
  readonly centsPerView: number;
}

/**
 * Clients proven to be test-mode. Only clients created by `createStripe` from
 * a `sk_test_`/`rk_test_` key are registered here, so the exported test-card
 * helpers below cannot accidentally run against a live-mode client — a client
 * built any other way (including a live key through `createStripe`) is rejected.
 */
const testModeClients = new WeakSet<Stripe>();

/** Creates a Stripe client from a secret key. */
export function createStripe(secretKey: string): Stripe {
  const client = new Stripe(secretKey);
  if (/^[sr]k_test_/.test(secretKey.trim())) {
    testModeClients.add(client);
  }
  return client;
}

/**
 * Throws unless the client was created by `createStripe` from a test-mode key.
 *
 * @param stripe - Stripe client to check.
 * @param helper - Name of the calling helper, for the error message.
 */
function assertTestModeClient(stripe: Stripe, helper: string): void {
  if (!testModeClients.has(stripe)) {
    throw new Error(
      `${helper} is TEST MODE ONLY: pass a client created by createStripe() with an sk_test_/rk_test_ key.`,
    );
  }
}

/**
 * Converts a period's total views into PAYG charge in whole cents for a tier.
 *
 * @param tier - Subscription tier (determines included allowance).
 * @param views - Total views recorded in the period.
 * @param rate - PAYG rate.
 * @returns Whole-cent charge for overage beyond the included allowance.
 */
export function paygCentsForViews(tier: Tier, views: number, rate: PaygRate): number {
  return paygChargeCents(overageViews(tier, views), rate.centsPerView);
}

/**
 * Returns an existing customer by id, or creates a new one.
 *
 * @param stripe - Stripe client.
 * @param params - Existing customer id (reused if present) and/or an email.
 */
export async function ensureCustomer(
  stripe: Stripe,
  params: { customerId?: string | null; email?: string | null },
): Promise<Stripe.Customer> {
  if (params.customerId) {
    const existing = await stripe.customers.retrieve(params.customerId);
    if (!existing.deleted) return existing;
  }
  return stripe.customers.create(params.email ? { email: params.email } : {});
}

/**
 * Attaches Stripe's test card (`pm_card_visa`) as the customer's default payment
 * method. TEST MODE ONLY — used so subscriptions/invoices settle during
 * verification. Production uses Stripe Checkout/Elements instead.
 *
 * @param stripe - Stripe client (must be a test key).
 * @param customerId - Customer to attach the card to.
 */
export async function attachTestCard(stripe: Stripe, customerId: string): Promise<void> {
  assertTestModeClient(stripe, 'attachTestCard');
  const pm = await stripe.paymentMethods.attach('pm_card_visa', { customer: customerId });
  await stripe.customers.update(customerId, {
    invoice_settings: { default_payment_method: pm.id },
  });
}

/**
 * Creates a TEST-mode customer with an attached default card, so invoices can be
 * finalized and paid during verification.
 *
 * @param stripe - Stripe client (must be a test key).
 * @param email - Customer email.
 */
export async function createTestCustomerWithCard(
  stripe: Stripe,
  email: string,
): Promise<Stripe.Customer> {
  assertTestModeClient(stripe, 'createTestCustomerWithCard');
  const customer = await stripe.customers.create({ email });
  await attachTestCard(stripe, customer.id);
  return customer;
}

/** Stable lookup keys so tier prices are reused, not duplicated, across runs. */
export const TIER_PRICE_LOOKUP_KEYS = {
  standard: 'announceit_standard_monthly',
  premium: 'announceit_premium_monthly',
} as const;

export interface TierPriceIds {
  readonly standard: string;
  readonly premium: string;
}

/**
 * Ensures recurring monthly prices exist for the paid tiers, reusing them by
 * lookup key. Idempotent: safe to run repeatedly and race-tolerant. Stable singleton
 * idempotency keys make concurrent cold-start calls replay the same product
 * and price creation. If a lookup-key uniqueness conflict still surfaces (for
 * example outside Stripe's idempotency retention window), the loser re-lists
 * and adopts the winner's price instead of crashing.
 *
 * @param stripe - Stripe client.
 * @returns The Stripe price IDs for the standard and premium tiers.
 */
export async function ensureTierPrices(stripe: Stripe): Promise<TierPriceIds> {
  async function findByLookupKey(lookupKey: string): Promise<string | null> {
    const existing = await stripe.prices.list({ lookup_keys: [lookupKey], active: true, limit: 1 });
    return existing.data[0]?.id ?? null;
  }

  async function ensureOne(
    tier: 'standard' | 'premium',
    lookupKey: string,
    amountCents: number,
  ): Promise<string> {
    const found = await findByLookupKey(lookupKey);
    if (found) return found;

    const product = await stripe.products.create(
      {
        name: `AnnounceIt ${tier[0]?.toUpperCase()}${tier.slice(1)}`,
        metadata: { announceit_tier: tier },
      },
      // Stable singleton idempotency keys: concurrent cold-start calls replay
      // the same product/price creation rather than manufacturing duplicates.
      // These keys are correct to reuse because the logical operation and all
      // parameters are identical for a given lookup key.
      { idempotencyKey: `announceit-tier-product:${lookupKey}` },
    );
    try {
      const price = await stripe.prices.create(
        {
          product: product.id,
          currency: 'usd',
          unit_amount: amountCents,
          recurring: { interval: 'month' },
          lookup_key: lookupKey,
          metadata: { announceit_tier: tier },
        },
        { idempotencyKey: `announceit-tier-price:${lookupKey}` },
      );
      return price.id;
    } catch (err) {
      // Lookup-key collision recovery: a concurrent cold-start call won the
      // race. Re-list and adopt the winner's price; rethrow anything else.
      const winner = await findByLookupKey(lookupKey);
      if (winner) return winner;
      throw err;
    }
  }

  const [standard, premium] = await Promise.all([
    ensureOne('standard', TIER_PRICE_LOOKUP_KEYS.standard, DEFAULT_TIER_PRICE_CENTS.standard),
    ensureOne('premium', TIER_PRICE_LOOKUP_KEYS.premium, DEFAULT_TIER_PRICE_CENTS.premium),
  ]);
  return { standard, premium };
}

/**
 * Creates a subscription for a customer on the given price.
 *
 * @param stripe - Stripe client.
 * @param customerId - Customer to subscribe.
 * @param priceId - Recurring price to subscribe to.
 */
export async function createSubscription(
  stripe: Stripe,
  customerId: string,
  priceId: string,
): Promise<Stripe.Subscription> {
  return stripe.subscriptions.create({
    customer: customerId,
    items: [{ price: priceId }],
    // Clover-or-newer Stripe APIs default an omitted billing_mode to flexible.
    // Pin classic mode to preserve pre-upgrade proration/invoice behavior; a
    // flexible-mode migration requires separate product/billing validation.
    billing_mode: { type: 'classic' },
  });
}

/**
 * Changes a subscription to a new tier price with prorations (upgrade/downgrade).
 *
 * @param stripe - Stripe client.
 * @param subscriptionId - Subscription to modify.
 * @param newPriceId - The target tier price.
 */
export async function changeSubscriptionTier(
  stripe: Stripe,
  subscriptionId: string,
  newPriceId: string,
): Promise<Stripe.Subscription> {
  const sub = await stripe.subscriptions.retrieve(subscriptionId);
  const itemId = sub.items.data[0]?.id;
  if (!itemId) throw new Error('Subscription has no items to update');
  return stripe.subscriptions.update(subscriptionId, {
    items: [{ id: itemId, price: newPriceId }],
    proration_behavior: 'create_prorations',
  });
}

export interface ThresholdBillingInput {
  readonly customerId: string;
  /** Accrued unbilled PAYG spend in whole cents. */
  readonly unbilledCents: number;
  readonly description: string;
  /**
   * Stable caller-provided idempotency key for the whole billing operation.
   * Must be unique per logical charge and reused across retries of that same
   * charge (e.g. derived from the widget/customer + billing period), so a
   * worker retry after a timeout replays Stripe responses instead of
   * double-charging. Per-step keys are derived from it with suffixes.
   */
  readonly idempotencyKey: string;
}

export interface ThresholdBillingResult {
  readonly triggered: boolean;
  readonly invoice: Stripe.Invoice | null;
}

/**
 * Runs threshold billing if accrued spend has reached the $5.00 trigger.
 *
 * Steps (matching plans/features/billing-payg.md): create draft invoice →
 * add the PAYG line directly onto it → finalize → attempt payment. Every step
 * passes a Stripe idempotency key derived from the caller-provided stable key,
 * so a worker retry/timeout replays the original responses instead of creating
 * duplicate charges.
 *
 * The charge line is attached with `invoices.addLines` rather than the legacy
 * pending-invoice-item pool (`invoiceItems.create` +
 * `pending_invoice_items_behavior: 'include'`). The pending pool is
 * customer-scoped, so `include` would sweep EVERY pending item for the
 * customer — unrelated subscription prorations, other widgets' PAYG items —
 * onto this invoice. `addLines` pins exactly this charge onto exactly this
 * draft invoice, which is the narrower Stripe-supported approach.
 *
 * @param stripe - Stripe client.
 * @param input - Customer, accrued unbilled cents, a line-item description, and
 *   a stable idempotency key reused across retries of the same logical charge.
 * @returns Whether billing triggered and the resulting (paid) invoice.
 */
export async function runThresholdBilling(
  stripe: Stripe,
  input: ThresholdBillingInput,
): Promise<ThresholdBillingResult> {
  // Stripe amounts must be whole cents. Validate before the threshold comparison:
  // NaN otherwise bypasses `<` and malformed floats would reach Stripe calls.
  if (!Number.isInteger(input.unbilledCents) || input.unbilledCents < 0) {
    throw new Error('unbilledCents must be a non-negative integer number of cents.');
  }
  if (!input.idempotencyKey) {
    throw new Error('idempotencyKey is required for threshold billing.');
  }
  if (input.unbilledCents < THRESHOLD_BILLING_CENTS) {
    return { triggered: false, invoice: null };
  }

  // Per-step idempotency keys: distinct (a key may not be reused across
  // different endpoints/params) yet stable across retries of the whole
  // operation, since they derive from the caller's stable base key.
  const key = input.idempotencyKey;

  const draft = await stripe.invoices.create(
    {
      customer: input.customerId,
      collection_method: 'charge_automatically',
      auto_advance: false,
      // Pin the invoice currency: lines added via addLines with a raw `amount`
      // inherit the invoice currency (the Line shape has no currency of its own).
      currency: 'usd',
    },
    { idempotencyKey: `${key}:invoice` },
  );
  if (!draft.id) throw new Error('Invoice creation returned no id');

  await stripe.invoices.addLines(
    draft.id,
    {
      lines: [
        {
          // `amount` is already the total for this line. Stripe rejects
          // amount+quantity together because quantity is only for price-based
          // lines; omitting it pins the exact whole-cent charge.
          amount: input.unbilledCents,
          description: input.description,
        },
      ],
    },
    { idempotencyKey: `${key}:lines` },
  );

  const finalized = await stripe.invoices.finalizeInvoice(
    draft.id,
    {},
    {
      idempotencyKey: `${key}:finalize`,
    },
  );
  const invoiceId = finalized.id;
  if (!invoiceId) throw new Error('Invoice finalization returned no id');

  // With a default payment method, Stripe may auto-charge on finalize. Pay
  // explicitly only if still unpaid, and treat an "already paid" race as success.
  if (finalized.status === 'paid') {
    return { triggered: true, invoice: finalized };
  }
  try {
    const paid = await stripe.invoices.pay(invoiceId, {}, { idempotencyKey: `${key}:pay` });
    return { triggered: true, invoice: paid };
  } catch (err) {
    const code = (err as { code?: string } | null)?.code;
    const message = (err as { message?: string } | null)?.message ?? '';
    if (code === 'invoice_already_paid' || /already paid/i.test(message)) {
      const retrieved = await stripe.invoices.retrieve(invoiceId);
      return { triggered: true, invoice: retrieved };
    }
    throw err;
  }
}
