#!/usr/bin/env node
/**
 * Idempotent Stripe TEST-mode setup for AnnounceIt tier prices.
 *
 * Usage:
 *   STRIPE_SETUP_SECRET_KEY=rk_test_... node scripts/stripe-setup.mjs
 *
 * `STRIPE_SETUP_SECRET_KEY` is a short-lived provisioning key with Products
 * and Prices write permission. Do not give the runtime `STRIPE_SECRET_KEY`
 * those writes; the runtime resolves prices read-only by lookup key. For
 * convenience this script falls back to `STRIPE_SECRET_KEY` when no separate
 * provisioning key is set.
 *
 * Uses lookup keys so re-runs reuse the current price. Price amounts are
 * immutable in Stripe: when the launch amount changes, this script creates a
 * replacement price and atomically transfers the lookup key to it, then
 * archives the superseded price. Existing subscriptions are not rewritten.
 */
import Stripe from 'stripe';

const secretKey = process.env.STRIPE_SETUP_SECRET_KEY ?? process.env.STRIPE_SECRET_KEY;
if (!secretKey) {
  console.error('STRIPE_SETUP_SECRET_KEY (or STRIPE_SECRET_KEY fallback) is required.');
  process.exit(1);
}
if (!secretKey.includes('test')) {
  console.error('Refusing to run: STRIPE_SECRET_KEY does not look like a test-mode key.');
  process.exit(1);
}

const stripe = new Stripe(secretKey);
const AMOUNTS = { standard: 1000, premium: 2000 };
const CURRENCY = 'usd';
const INTERVAL = 'month';

const lookupKeyFor = (tier) => `announceit_${tier}_monthly`;

function termsMatch(price, amountCents) {
  return (
    price.currency === CURRENCY &&
    price.unit_amount === amountCents &&
    price.recurring?.interval === INTERVAL &&
    price.recurring?.interval_count === 1
  );
}

function productIdFor(price) {
  return typeof price.product === 'string' ? price.product : price.product?.id;
}

async function priceForLookupKey(lookupKey) {
  const prices = await stripe.prices.list({ lookup_keys: [lookupKey], limit: 10 });
  if (prices.data.length > 1) {
    throw new Error(`expected at most one price for ${lookupKey}, found ${prices.data.length}`);
  }
  return prices.data[0] ?? null;
}

async function createProduct(tier) {
  const product = await stripe.products.create(
    {
      name: `AnnounceIt ${tier[0].toUpperCase()}${tier.slice(1)}`,
      metadata: { tier, app: 'announceit' },
    },
    { idempotencyKey: `announceit-product-${tier}` },
  );
  return product.id;
}

async function ensureTierPrice(tier) {
  const lookupKey = lookupKeyFor(tier);
  const amountCents = AMOUNTS[tier];
  const existing = await priceForLookupKey(lookupKey);

  if (existing && termsMatch(existing, amountCents)) {
    if (existing.active) return { id: existing.id, action: 'reused' };
    const reactivated = await stripe.prices.update(
      existing.id,
      { active: true },
      { idempotencyKey: `announceit-reactivate-${existing.id}` },
    );
    return { id: reactivated.id, action: 'reactivated' };
  }

  const product = existing ? productIdFor(existing) : await createProduct(tier);
  if (!product) throw new Error(`could not determine product for ${lookupKey}`);

  let created;
  try {
    created = await stripe.prices.create(
      {
        product,
        currency: CURRENCY,
        unit_amount: amountCents,
        recurring: { interval: INTERVAL },
        lookup_key: lookupKey,
        // Required when a prior amount already owns the lookup key; harmless
        // when no prior price exists because Stripe ignores the no-op transfer.
        transfer_lookup_key: true,
        metadata: { tier, app: 'announceit' },
      },
      { idempotencyKey: `announceit-price-${lookupKey}-${CURRENCY}-${amountCents}-${INTERVAL}` },
    );
  } catch (error) {
    // A concurrent setup run may have won the lookup-key transfer. Treat that
    // as success only when the winner has exactly the required launch terms.
    const winner = await priceForLookupKey(lookupKey).catch(() => null);
    if (winner?.active && termsMatch(winner, amountCents)) {
      return { id: winner.id, action: 'reused-concurrent' };
    }
    throw error;
  }

  if (existing && existing.id !== created.id && existing.active) {
    await stripe.prices.update(
      existing.id,
      { active: false },
      { idempotencyKey: `announceit-archive-${existing.id}-replaced-by-${created.id}` },
    );
  }

  const winner = await priceForLookupKey(lookupKey);
  if (!winner?.active || winner.id !== created.id || !termsMatch(winner, amountCents)) {
    throw new Error(`lookup key ${lookupKey} did not resolve to replacement price ${created.id}`);
  }

  return { id: created.id, action: existing ? 'replaced' : 'created' };
}

const results = {};
for (const tier of ['standard', 'premium']) {
  results[tier] = await ensureTierPrice(tier);
}

console.log('Stripe test-mode tier prices are configured:');
for (const [tier, result] of Object.entries(results)) {
  console.log(
    `  ${tier}: ${result.id} ($${(AMOUNTS[tier] / 100).toFixed(2)}/mo, ${result.action})`,
  );
}
