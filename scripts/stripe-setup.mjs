// Idempotent Stripe TEST-mode setup. Run: node --env-file=.env scripts/stripe-setup.mjs
// Ensures monthly tier prices exist (reused by lookup key) and writes their IDs
// into .env (STRIPE_PRICE_STANDARD / STRIPE_PRICE_PREMIUM). Test mode only.
import { readFileSync, writeFileSync } from 'node:fs';
import Stripe from 'stripe';

const LOOKUP = { standard: 'announceit_standard_monthly', premium: 'announceit_premium_monthly' };
const AMOUNTS = { standard: 900, premium: 2900 };

const key = process.env.STRIPE_SECRET_KEY;
if (!key) {
  console.error('STRIPE_SECRET_KEY missing');
  process.exit(1);
}
// This script writes seed prices into the local .env for test integration runs.
// A live-mode key must never create production products/prices here.
if (!key.startsWith('sk_test_') && !key.startsWith('rk_test_')) {
  console.error('STRIPE_SECRET_KEY is not a TEST-mode key; stripe-setup is test-mode only.');
  process.exit(1);
}
const stripe = new Stripe(key);

async function ensurePrice(tier) {
  const found = await stripe.prices.list({ lookup_keys: [LOOKUP[tier]], active: true, limit: 1 });
  if (found.data[0]) return found.data[0].id;
  const product = await stripe.products.create({
    name: `AnnounceIt ${tier[0].toUpperCase()}${tier.slice(1)}`,
    metadata: { announceit_tier: tier },
  });
  const price = await stripe.prices.create({
    product: product.id,
    currency: 'usd',
    unit_amount: AMOUNTS[tier],
    recurring: { interval: 'month' },
    lookup_key: LOOKUP[tier],
    metadata: { announceit_tier: tier },
  });
  return price.id;
}

function setEnvVar(content, key, value) {
  const line = `${key}=${value}`;
  const re = new RegExp(`^${key}=.*$`, 'm');
  return re.test(content) ? content.replace(re, line) : `${content.trimEnd()}\n${line}\n`;
}

const standard = await ensurePrice('standard');
const premium = await ensurePrice('premium');

let env = readFileSync('.env', 'utf8');
env = setEnvVar(env, 'STRIPE_PRICE_STANDARD', standard);
env = setEnvVar(env, 'STRIPE_PRICE_PREMIUM', premium);
writeFileSync('.env', env);

console.log(`stripe.setup.ok standard=${standard} premium=${premium} (written to .env)`);
