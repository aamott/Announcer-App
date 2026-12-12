import { describe, expect, it, vi } from 'vitest';
import {
  AMOUNTS,
  createStripeClient,
  ensureTierPrice,
  lookupKeyFor,
  main,
  priceForLookupKey,
  productIdFor,
  provisionTierPrices,
  termsMatch,
} from '../../../scripts/stripe-setup.mjs';

function makePrice({
  id = 'price_test',
  tier = 'standard',
  lookupKey = lookupKeyFor(tier),
  amountCents = AMOUNTS[tier],
  active = true,
  currency = 'usd',
  interval = 'month',
  intervalCount = 1,
  product = `prod_${tier}`,
} = {}) {
  return {
    id,
    lookup_key: lookupKey,
    active,
    currency,
    unit_amount: amountCents,
    recurring: { interval, interval_count: intervalCount },
    product,
  };
}

function fakeStripe(initialPrices = []) {
  const pricesById = new Map(initialPrices.map((price) => [price.id, { ...price }]));
  let createdCount = 0;
  let productCount = 0;
  const mocks = {
    list: vi.fn(async ({ lookup_keys: lookupKeys }) => ({
      data: [...pricesById.values()].filter((price) => lookupKeys.includes(price.lookup_key)),
    })),
    create: vi.fn(async (params) => {
      createdCount += 1;
      if (params.transfer_lookup_key) {
        for (const price of pricesById.values()) {
          if (price.lookup_key === params.lookup_key) delete price.lookup_key;
        }
      }
      const price = {
        id: `price_created_${createdCount}`,
        lookup_key: params.lookup_key,
        active: true,
        currency: params.currency,
        unit_amount: params.unit_amount,
        recurring: { interval: params.recurring.interval, interval_count: 1 },
        product: params.product,
      };
      pricesById.set(price.id, price);
      return price;
    }),
    update: vi.fn(async (id, params) => {
      const price = pricesById.get(id);
      if (!price) throw new Error(`unknown price ${id}`);
      Object.assign(price, params);
      return price;
    }),
    createProduct: vi.fn(async () => {
      productCount += 1;
      return { id: `prod_created_${productCount}` };
    }),
  };
  return {
    stripe: {
      prices: { list: mocks.list, create: mocks.create, update: mocks.update },
      products: { create: mocks.createProduct },
    },
    pricesById,
    mocks,
  };
}

describe('stripe setup helpers', () => {
  it('checks exact launch recurring-price terms and product shapes', () => {
    expect(lookupKeyFor('premium')).toBe('announceit_premium_monthly');
    expect(termsMatch(makePrice({ tier: 'standard' }), AMOUNTS.standard)).toBe(true);
    expect(termsMatch(makePrice({ currency: 'eur' }), AMOUNTS.standard)).toBe(false);
    expect(termsMatch(makePrice({ amountCents: 900 }), AMOUNTS.standard)).toBe(false);
    expect(termsMatch(makePrice({ interval: 'year' }), AMOUNTS.standard)).toBe(false);
    expect(termsMatch(makePrice({ intervalCount: 3 }), AMOUNTS.standard)).toBe(false);
    expect(productIdFor(makePrice({ product: 'prod_string' }))).toBe('prod_string');
    expect(productIdFor(makePrice({ product: { id: 'prod_expanded' } }))).toBe('prod_expanded');
  });

  it('constructs a Stripe client without contacting the network', () => {
    expect(createStripeClient('sk_test_construct_only')).toHaveProperty('prices');
  });
});

describe('ensureTierPrice provisioning', () => {
  it('reuses an active current price without mutating Stripe', async () => {
    const existing = makePrice({ id: 'price_current' });
    const { stripe, mocks } = fakeStripe([existing]);

    await expect(ensureTierPrice(stripe, 'standard')).resolves.toEqual({
      id: 'price_current',
      action: 'reused',
    });
    expect(mocks.createProduct).not.toHaveBeenCalled();
    expect(mocks.create).not.toHaveBeenCalled();
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it('reactivates an inactive price whose immutable terms are current', async () => {
    const existing = makePrice({ id: 'price_inactive', active: false });
    const { stripe, mocks } = fakeStripe([existing]);

    await expect(ensureTierPrice(stripe, 'standard')).resolves.toEqual({
      id: 'price_inactive',
      action: 'reactivated',
    });
    expect(mocks.update).toHaveBeenCalledWith(
      'price_inactive',
      { active: true },
      { idempotencyKey: 'announceit-reactivate-price_inactive' },
    );
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it('creates the product and price when the lookup key does not exist', async () => {
    const { stripe, mocks } = fakeStripe();

    const result = await ensureTierPrice(stripe, 'standard');

    expect(result).toEqual({ id: 'price_created_1', action: 'created' });
    expect(mocks.createProduct).toHaveBeenCalledWith(
      {
        name: 'AnnounceIt Standard',
        metadata: { tier: 'standard', app: 'announceit' },
      },
      { idempotencyKey: 'announceit-product-standard' },
    );
    expect(mocks.create).toHaveBeenCalledWith(
      expect.objectContaining({
        product: 'prod_created_1',
        currency: 'usd',
        unit_amount: 1000,
        lookup_key: 'announceit_standard_monthly',
        transfer_lookup_key: true,
      }),
      { idempotencyKey: 'announceit-price-announceit_standard_monthly-usd-1000-month' },
    );
  });

  it('transfers the lookup key to a replacement price and archives the stale price', async () => {
    const stale = makePrice({ id: 'price_old', amountCents: 900, product: 'prod_existing' });
    const { stripe, pricesById, mocks } = fakeStripe([stale]);

    const result = await ensureTierPrice(stripe, 'standard');

    expect(result).toEqual({ id: 'price_created_1', action: 'replaced' });
    expect(mocks.createProduct).not.toHaveBeenCalled();
    expect(mocks.create).toHaveBeenCalledWith(
      expect.objectContaining({ product: 'prod_existing', unit_amount: 1000 }),
      expect.anything(),
    );
    expect(mocks.update).toHaveBeenCalledWith(
      'price_old',
      { active: false },
      { idempotencyKey: 'announceit-archive-price_old-replaced-by-price_created_1' },
    );
    expect(pricesById.get('price_old')).toMatchObject({ active: false });
    expect(pricesById.get('price_old').lookup_key).toBeUndefined();
  });

  it('adopts a concurrent winner with the required terms after a create collision', async () => {
    const winner = makePrice({ id: 'price_winner' });
    const list = vi
      .fn()
      .mockResolvedValueOnce({ data: [] })
      .mockResolvedValue({ data: [winner] });
    const create = vi.fn(async () => {
      throw new Error('lookup key collision');
    });
    const stripe = {
      prices: { list, create, update: vi.fn() },
      products: { create: vi.fn(async () => ({ id: 'prod_created' })) },
    };

    await expect(ensureTierPrice(stripe, 'standard')).resolves.toEqual({
      id: 'price_winner',
      action: 'reused-concurrent',
    });
  });

  it('rethrows a create failure when no valid concurrent winner appears', async () => {
    const stripe = {
      prices: {
        list: vi.fn(async () => ({ data: [] })),
        create: vi.fn(async () => {
          throw new Error('stripe unavailable');
        }),
        update: vi.fn(),
      },
      products: { create: vi.fn(async () => ({ id: 'prod_created' })) },
    };

    await expect(ensureTierPrice(stripe, 'standard')).rejects.toThrow('stripe unavailable');
  });

  it('fails loudly when the replacement does not win the lookup key', async () => {
    const stripe = {
      prices: {
        list: vi.fn(async () => ({ data: [] })),
        create: vi.fn(async () => makePrice({ id: 'price_created', lookupKey: undefined })),
        update: vi.fn(),
      },
      products: { create: vi.fn(async () => ({ id: 'prod_created' })) },
    };

    await expect(ensureTierPrice(stripe, 'standard')).rejects.toThrow(
      'did not resolve to replacement price price_created',
    );
  });

  it('fails loudly for duplicate lookup prices or a stale price without a product', async () => {
    const duplicate = makePrice({ id: 'price_duplicate' });
    await expect(
      priceForLookupKey(
        { prices: { list: vi.fn(async () => ({ data: [duplicate, duplicate] })) } },
        duplicate.lookup_key,
      ),
    ).rejects.toThrow('expected at most one price');

    const productless = makePrice({ id: 'price_old', amountCents: 900, product: null });
    const { stripe } = fakeStripe([productless]);
    await expect(ensureTierPrice(stripe, 'standard')).rejects.toThrow(
      'could not determine product for announceit_standard_monthly',
    );
  });

  it('provisions both paid tiers in order', async () => {
    const { stripe } = fakeStripe();
    await expect(provisionTierPrices(stripe)).resolves.toEqual({
      standard: { id: 'price_created_1', action: 'created' },
      premium: { id: 'price_created_2', action: 'created' },
    });
  });
});

describe('stripe setup CLI entrypoint', () => {
  it('requires a key and refuses keys that do not look like test-mode keys', async () => {
    const error = vi.fn();
    await expect(main({}, { error })).resolves.toBe(1);
    expect(error).toHaveBeenLastCalledWith(
      'STRIPE_SETUP_SECRET_KEY (or STRIPE_SECRET_KEY fallback) is required.',
    );

    await expect(main({ STRIPE_SETUP_SECRET_KEY: 'sk_live_not_allowed' }, { error })).resolves.toBe(
      1,
    );
    expect(error).toHaveBeenLastCalledWith(
      'Refusing to run: STRIPE_SECRET_KEY does not look like a test-mode key.',
    );
  });

  it('prefers the setup key, provisions both tiers, and prints no secret material', async () => {
    const { stripe } = fakeStripe();
    const createClient = vi.fn(() => stripe);
    const log = vi.fn();
    const error = vi.fn();

    await expect(
      main(
        {
          STRIPE_SETUP_SECRET_KEY: 'rk_test_setup_secret_value',
          STRIPE_SECRET_KEY: 'rk_test_runtime_secret_value',
        },
        { createClient, log, error },
      ),
    ).resolves.toBe(0);

    expect(createClient).toHaveBeenCalledWith('rk_test_setup_secret_value');
    expect(log).toHaveBeenCalledWith('Stripe test-mode tier prices are configured:');
    expect(log).toHaveBeenCalledWith('  standard: price_created_1 ($10.00/mo, created)');
    expect(log).toHaveBeenCalledWith('  premium: price_created_2 ($20.00/mo, created)');
    expect(error).not.toHaveBeenCalled();
    for (const call of log.mock.calls.flat()) {
      expect(String(call)).not.toContain('rk_test_');
    }
  });
});
