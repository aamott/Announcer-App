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
 * reaches $5.00, create an invoice item, finalize an invoice, and attempt
 * payment. Below threshold, usage is billed normally at cycle renewal.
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

/** Creates a Stripe client from a secret key. */
export function createStripe(secretKey: string): Stripe {
  return new Stripe(secretKey);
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
 * lookup key. Idempotent: safe to run repeatedly.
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
    const existing = await stripe.prices.list({ lookup_keys: [lookupKey], active: true, limit: 1 });
    const found = existing.data[0];
    if (found) return found.id;

    const product = await stripe.products.create({
      name: `AnnounceIt ${tier[0]?.toUpperCase()}${tier.slice(1)}`,
      metadata: { announceit_tier: tier },
    });
    const price = await stripe.prices.create({
      product: product.id,
      currency: 'usd',
      unit_amount: amountCents,
      recurring: { interval: 'month' },
      lookup_key: lookupKey,
      metadata: { announceit_tier: tier },
    });
    return price.id;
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
}

export interface ThresholdBillingResult {
  readonly triggered: boolean;
  readonly invoice: Stripe.Invoice | null;
}

/**
 * Runs threshold billing if accrued spend has reached the $5.00 trigger.
 *
 * Steps (matching plans/features/billing-payg.md): create invoice item → create invoice
 * → finalize → attempt payment.
 *
 * @param stripe - Stripe client.
 * @param input - Customer, accrued unbilled cents, and a line-item description.
 * @returns Whether billing triggered and the resulting (paid) invoice.
 */
export async function runThresholdBilling(
  stripe: Stripe,
  input: ThresholdBillingInput,
): Promise<ThresholdBillingResult> {
  // Stripe amounts must be whole cents. Validate before the threshold comparison:
  // NaN otherwise bypasses `<` and malformed floats would reach invoiceItems.create.
  if (!Number.isInteger(input.unbilledCents) || input.unbilledCents < 0) {
    throw new Error('unbilledCents must be a non-negative integer number of cents.');
  }
  if (input.unbilledCents < THRESHOLD_BILLING_CENTS) {
    return { triggered: false, invoice: null };
  }

  await stripe.invoiceItems.create({
    customer: input.customerId,
    amount: input.unbilledCents,
    currency: 'usd',
    description: input.description,
  });

  const draft = await stripe.invoices.create({
    customer: input.customerId,
    collection_method: 'charge_automatically',
    auto_advance: false,
    // Recent Stripe API versions default to 'exclude'; we must opt in so the
    // pending PAYG invoice item is pulled onto this invoice.
    pending_invoice_items_behavior: 'include',
  });
  if (!draft.id) throw new Error('Invoice creation returned no id');

  const finalized = await stripe.invoices.finalizeInvoice(draft.id);
  const invoiceId = finalized.id;
  if (!invoiceId) throw new Error('Invoice finalization returned no id');

  // With a default payment method, Stripe may auto-charge on finalize. Pay
  // explicitly only if still unpaid, and treat an "already paid" race as success.
  if (finalized.status === 'paid') {
    return { triggered: true, invoice: finalized };
  }
  try {
    const paid = await stripe.invoices.pay(invoiceId);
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
