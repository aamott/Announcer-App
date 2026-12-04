// One-off Stripe connectivity check. Run: node --env-file=.env scripts/stripe-check.mjs
// Prints only non-sensitive metadata to confirm the key is valid + in TEST mode.
import Stripe from 'stripe';

const key = process.env.STRIPE_SECRET_KEY;
if (!key) {
  console.error('STRIPE_SECRET_KEY missing');
  process.exit(1);
}

const stripe = new Stripe(key);
try {
  const account = await stripe.accounts.retrieve();
  const isTest = key.startsWith('sk_test_') || key.startsWith('rk_test_');
  console.log(
    `stripe.ok account=${account.id} testKey=${isTest} country=${account.country ?? 'n/a'}`,
  );
} catch (err) {
  console.error('stripe.error', err?.message ?? err);
  process.exit(1);
}
