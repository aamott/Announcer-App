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

async function findTierPrice(stripe: Stripe, lookupKey: string): Promise<Stripe.Price | null> {
  const existing = await stripe.prices.list({
    lookup_keys: [lookupKey],
    limit: 1,
  });
  return existing.data[0] ?? null;
}

/**
 * Resolves the active tier prices through their stable lookup keys without
 * mutating Stripe. This is the runtime path: application keys only need price
 * read permission, while price creation/migration stays in the separate setup
 * path with a provisioning key.
 *
 * @param stripe - Stripe client.
 * @returns The active Stripe price IDs for the standard and premium tiers.
 */
export async function resolveTierPrices(stripe: Stripe): Promise<TierPriceIds> {
  const lookupKeys = Object.values(TIER_PRICE_LOOKUP_KEYS);
  const { data } = await stripe.prices.list({
    lookup_keys: lookupKeys,
    active: true,
    limit: lookupKeys.length,
  });

  function resolveOne(tier: keyof TierPriceIds): string {
    const lookupKey = TIER_PRICE_LOOKUP_KEYS[tier];
    const amountCents = DEFAULT_TIER_PRICE_CENTS[tier];
    const price = data.find((candidate) => candidate.lookup_key === lookupKey);
    if (!price) {
      throw new Error(
        `Missing active Stripe price for ${lookupKey}; run scripts/stripe-setup.mjs first.`,
      );
    }
    if (!tierPriceTermsMatch(price, amountCents)) {
      throw new Error(
        `Stripe price ${price.id} for ${lookupKey} does not match the expected $${amountCents / 100}/month terms; run scripts/stripe-setup.mjs.`,
      );
    }
    return price.id;
  }

  return { standard: resolveOne('standard'), premium: resolveOne('premium') };
}

/**
 * Whether a Stripe price has the exact recurring terms for a tier amount.
 * Amounts are immutable in Stripe, so a mismatch requires a replacement price.
 */
function tierPriceTermsMatch(price: Stripe.Price, amountCents: number): boolean {
  return (
    price.currency === 'usd' &&
    price.unit_amount === amountCents &&
    price.recurring?.interval === 'month' &&
    price.recurring.interval_count === 1
  );
}

function priceProductId(price: Stripe.Price): string {
  return typeof price.product === 'string' ? price.product : price.product.id;
}

/**
 * Ensures recurring monthly prices exist for the paid tiers, reusing them by
 * lookup key. Idempotent: safe to run repeatedly and race-tolerant. Stable
 * idempotency keys make concurrent cold-start calls replay the same product
 * and price creation. Because Stripe price amounts are immutable, an outdated
 * lookup-key holder is replaced by a new price and the lookup key transfers
 * atomically; the superseded price is then archived so new subscriptions use
 * only the current amount. Existing subscriptions are not rewritten.
 *
 * @param stripe - Stripe client.
 * @returns The Stripe price IDs for the standard and premium tiers.
 */
export async function ensureTierPrices(stripe: Stripe): Promise<TierPriceIds> {
  async function ensureOne(
    tier: 'standard' | 'premium',
    lookupKey: string,
    amountCents: number,
  ): Promise<string> {
    const existing = await findTierPrice(stripe, lookupKey);
    if (existing && tierPriceTermsMatch(existing, amountCents)) {
      if (existing.active) return existing.id;
      const reactivated = await stripe.prices.update(
        existing.id,
        { active: true },
        { idempotencyKey: `announceit-tier-price-reactivate:${existing.id}` },
      );
      return reactivated.id;
    }

    const productId = existing
      ? priceProductId(existing)
      : (
          await stripe.products.create(
            {
              name: `AnnounceIt ${tier[0]?.toUpperCase()}${tier.slice(1)}`,
              metadata: { announceit_tier: tier },
            },
            // Stable singleton idempotency keys: concurrent cold-start calls
            // replay the same product creation rather than manufacturing duplicates.
            { idempotencyKey: `announceit-tier-product:${lookupKey}` },
          )
        ).id;

    try {
      const price = await stripe.prices.create(
        {
          product: productId,
          currency: 'usd',
          unit_amount: amountCents,
          recurring: { interval: 'month' },
          lookup_key: lookupKey,
          transfer_lookup_key: true,
          metadata: { announceit_tier: tier },
        },
        // Include the immutable terms: reusing an idempotency key with a
        // different amount would replay the old price instead of provisioning
        // the logically new launch price.
        { idempotencyKey: `announceit-tier-price:${lookupKey}:usd:${amountCents}:month` },
      );
      if (existing && existing.id !== price.id && existing.active) {
        await stripe.prices.update(
          existing.id,
          { active: false },
          {
            idempotencyKey: `announceit-tier-price-archive:${existing.id}:replaced-by:${price.id}`,
          },
        );
      }
      return price.id;
    } catch (err) {
      // Lookup-key collision recovery: a concurrent cold-start call won the
      // race. Re-list and adopt the winner only when its immutable terms match;
      // rethrow anything else rather than silently using the wrong amount.
      const winner = await findTierPrice(stripe, lookupKey);
      if (winner?.active && tierPriceTermsMatch(winner, amountCents)) return winner.id;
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
  readonly defaultPaymentMethod?: string;
  readonly operationId?: string;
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

export async function addPaygInvoiceLine(
  stripe: Stripe,
  invoiceId: string,
  cents: number,
  description: string,
  key: string,
): Promise<void> {
  await stripe.invoices.addLines(
    invoiceId,
    { lines: [{ amount: cents, description }] },
    { idempotencyKey: `${key}:lines` },
  );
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
      ...(input.operationId ? { metadata: { announceit_payg_operation: input.operationId } } : {}),
    },
    { idempotencyKey: `${key}:invoice` },
  );
  if (!draft.id) throw new Error('Invoice creation returned no id');

  await addPaygInvoiceLine(stripe, draft.id, input.unbilledCents, input.description, key);

  const finalized = await stripe.invoices.finalizeInvoice(
    draft.id,
    input.operationId ? { auto_advance: true } : {},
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
    const paymentMethod = input.defaultPaymentMethod;
    const paid = await stripe.invoices.pay(
      invoiceId,
      paymentMethod ? { payment_method: paymentMethod } : {},
      { idempotencyKey: paymentMethod ? `${key}:pay:${paymentMethod}` : `${key}:pay` },
    );
    return { triggered: true, invoice: paid };
  } catch (err) {
    const code = (err as { code?: string } | null)?.code;
    const message = (err as { message?: string } | null)?.message ?? '';
    if (input.operationId && err instanceof Stripe.errors.StripeCardError) {
      return { triggered: true, invoice: await stripe.invoices.retrieve(invoiceId) };
    }
    if (code === 'invoice_already_paid' || /already paid/i.test(message)) {
      const retrieved = await stripe.invoices.retrieve(invoiceId);
      return { triggered: true, invoice: retrieved };
    }
    throw err;
  }
}
