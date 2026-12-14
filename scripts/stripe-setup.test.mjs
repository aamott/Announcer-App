import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ensureTierPrice, main } from './stripe-setup.mjs';

const current = {
  id: 'price_current',
  active: true,
  currency: 'usd',
  unit_amount: 1000,
  product: 'prod_standard',
  recurring: { interval: 'month', interval_count: 1 },
};

test('reuses the active tier price without provisioning writes', async () => {
  const stripe = { prices: { list: async () => ({ data: [current] }) } };
  assert.deepEqual(await ensureTierPrice(stripe, 'standard'), { id: current.id, action: 'reused' });
});

test('moves the lookup key to a replacement and archives the stale price', async () => {
  const existing = { ...current, id: 'price_stale', unit_amount: 900 };
  let active = existing;
  const updates = [];
  const stripe = {
    prices: {
      list: async () => ({ data: [active] }),
      create: async (input) => {
        assert.equal(input.lookup_key, 'announceit_standard_monthly');
        assert.equal(input.transfer_lookup_key, true);
        assert.equal(input.product, existing.product);
        assert.equal(input.unit_amount, current.unit_amount);
        active = current;
        return current;
      },
      update: async (id, update) => updates.push([id, update]),
    },
  };

  assert.deepEqual(await ensureTierPrice(stripe, 'standard'), {
    id: current.id,
    action: 'replaced',
  });
  assert.deepEqual(updates, [[existing.id, { active: false }]]);
});

test('adopts a concurrent provisioner’s active price after a lookup-key collision', async () => {
  let active = null;
  const stripe = {
    products: { create: async () => ({ id: current.product }) },
    prices: {
      list: async () => ({ data: active ? [active] : [] }),
      create: async () => {
        active = current;
        throw new Error('Lookup key already in use.');
      },
    },
  };

  assert.deepEqual(await ensureTierPrice(stripe, 'standard'), {
    id: current.id,
    action: 'reused-concurrent',
  });
});

test('rejects live keys before constructing a Stripe client', async () => {
  const errors = [];
  const result = await main(
    { STRIPE_SETUP_SECRET_KEY: 'rk_live_contains_test' },
    {
      error: (message) => errors.push(message),
      createClient: () => assert.fail('The setup script must refuse a live Stripe key.'),
    },
  );

  assert.equal(result, 1);
  assert.match(errors[0], /test-mode key/);
});
