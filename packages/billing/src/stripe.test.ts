import { describe, expect, it, vi } from 'vitest';
import Stripe from 'stripe';
import { DEFAULT_TIER_PRICE_CENTS, THRESHOLD_BILLING_CENTS } from '@announceit/types';
import {
  attachTestCard,
  changeSubscriptionTier,
  createStripe,
  createSubscription,
  createTestCustomerWithCard,
  ensureCustomer,
  ensureTierPrices,
  paygCentsForViews,
  resolveTierPrices,
  runThresholdBilling,
} from './stripe.js';

const unusedStripe = {} as unknown as Stripe;

/** Minimal Stripe-ish shape for threshold billing tests. */
function mockThresholdStripe(overrides: {
  finalizeStatus?: string;
  payError?: Error | { code?: string; message?: string };
  retrievedStatus?: string;
  attempted?: boolean;
}) {
  const invoice = {
    id: 'in_1',
    status: overrides.finalizeStatus ?? 'open',
    attempted: overrides.attempted ?? false,
  };
  const mocks = {
    create: vi.fn(async (_params: unknown, _options: unknown) => ({ id: 'in_1', status: 'draft' })),
    addLines: vi.fn(async (_id: string, _params: unknown, _options: unknown) => invoice),
    finalizeInvoice: vi.fn(async (_id: string, _params: unknown, _options: unknown) => invoice),
    pay: vi.fn(async (_id: string, _params: unknown, _options: unknown) => {
      if (overrides.payError) throw overrides.payError;
      return { ...invoice, status: 'paid' };
    }),
    retrieve: vi.fn(async (_id: string) => ({
      ...invoice,
      status: overrides.retrievedStatus ?? 'paid',
    })),
  };
  const stripe = { invoices: mocks } as unknown as Stripe;
  return { stripe, mocks };
}

const validInput = {
  customerId: 'cus_test',
  unbilledCents: THRESHOLD_BILLING_CENTS,
  description: 'PAYG usage',
  idempotencyKey: 'widget-1:2026-12',
};

describe('runThresholdBilling input validation', () => {
  it('rejects malformed cent amounts before any Stripe call', async () => {
    for (const unbilledCents of [
      Number.NaN,
      Number.POSITIVE_INFINITY,
      -1,
      THRESHOLD_BILLING_CENTS + 0.5,
    ]) {
      await expect(
        runThresholdBilling(unusedStripe, { ...validInput, unbilledCents }),
      ).rejects.toThrow('non-negative integer');
    }
  });

  it('rejects a missing idempotency key before any Stripe call', async () => {
    await expect(
      runThresholdBilling(unusedStripe, { ...validInput, idempotencyKey: '' }),
    ).rejects.toThrow('idempotencyKey');
  });

  it('does not bill valid amounts below the threshold', async () => {
    await expect(
      runThresholdBilling(unusedStripe, {
        ...validInput,
        unbilledCents: THRESHOLD_BILLING_CENTS - 1,
      }),
    ).resolves.toEqual({ triggered: false, invoice: null });
  });
});

describe('runThresholdBilling idempotency + precision', () => {
  it('passes derived per-step idempotency keys as Stripe request options', async () => {
    const { stripe, mocks } = mockThresholdStripe({ finalizeStatus: 'paid' });
    await runThresholdBilling(stripe, validInput);

    expect(mocks.create).toHaveBeenCalledWith(
      expect.objectContaining({ customer: 'cus_test', currency: 'usd' }),
      { idempotencyKey: 'widget-1:2026-12:invoice' },
    );
    expect(mocks.addLines).toHaveBeenCalledWith(
      'in_1',
      expect.objectContaining({
        lines: [
          expect.objectContaining({ amount: THRESHOLD_BILLING_CENTS, description: 'PAYG usage' }),
        ],
      }),
      { idempotencyKey: 'widget-1:2026-12:lines' },
    );
    expect(mocks.finalizeInvoice).toHaveBeenCalledWith(
      'in_1',
      {},
      {
        idempotencyKey: 'widget-1:2026-12:finalize',
      },
    );
  });

  it('attaches the charge via addLines only — never the pending invoice item pool', async () => {
    const { stripe, mocks } = mockThresholdStripe({ finalizeStatus: 'paid' });
    await runThresholdBilling(stripe, validInput);

    // No invoiceItems.create at all, and no customer-scoped sweep behavior.
    expect((stripe as unknown as { invoiceItems?: unknown }).invoiceItems).toBeUndefined();
    const createParams = mocks.create.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(createParams).not.toHaveProperty('pending_invoice_items_behavior');
    expect(mocks.addLines).toHaveBeenCalledTimes(1);
    const lineParams = mocks.addLines.mock.calls[0]?.[1] as {
      lines: Array<Record<string, unknown>>;
    };
    expect(lineParams.lines[0]).not.toHaveProperty('quantity');
  });

  it('pays with an idempotency key only when finalize did not already pay', async () => {
    const { stripe, mocks } = mockThresholdStripe({ finalizeStatus: 'open' });
    const result = await runThresholdBilling(stripe, validInput);

    expect(mocks.pay).toHaveBeenCalledWith(
      'in_1',
      {},
      {
        idempotencyKey: 'widget-1:2026-12:pay',
      },
    );
    expect(result.invoice?.status).toBe('paid');
  });

  it('passes operation metadata, auto-advance, and the saved payment method to Stripe', async () => {
    const { stripe, mocks } = mockThresholdStripe({ finalizeStatus: 'open' });
    const operationId = 'operation_123';

    await runThresholdBilling(stripe, {
      ...validInput,
      operationId,
      defaultPaymentMethod: 'pm_saved',
    });

    expect(mocks.create).toHaveBeenCalledWith(
      expect.objectContaining({
        metadata: { announceit_payg_operation: operationId },
      }),
      expect.anything(),
    );
    expect(mocks.finalizeInvoice).toHaveBeenCalledWith(
      'in_1',
      { auto_advance: true },
      { idempotencyKey: `${validInput.idempotencyKey}:finalize` },
    );
    expect(mocks.pay).toHaveBeenCalledWith(
      'in_1',
      { payment_method: 'pm_saved' },
      { idempotencyKey: `${validInput.idempotencyKey}:pay:pm_saved` },
    );
  });

  it('skips the explicit pay call when finalize already paid', async () => {
    const { stripe, mocks } = mockThresholdStripe({ finalizeStatus: 'paid' });
    await runThresholdBilling(stripe, validInput);
    expect(mocks.pay).not.toHaveBeenCalled();
  });

  it('treats an already-paid race on pay as success', async () => {
    const { stripe, mocks } = mockThresholdStripe({
      finalizeStatus: 'open',
      payError: { code: 'invoice_already_paid', message: 'Invoice already paid' },
    });
    const result = await runThresholdBilling(stripe, validInput);
    expect(mocks.retrieve).toHaveBeenCalledWith('in_1');
    expect(result).toEqual({ triggered: true, invoice: expect.objectContaining({ id: 'in_1' }) });
  });

  it('keeps the original open invoice when the payment method is declined', async () => {
    const invoice = { id: 'in_1', status: 'open', attempted: true };
    const { stripe, mocks } = mockThresholdStripe({
      finalizeStatus: 'open',
      payError: new Stripe.errors.StripeCardError({
        type: 'card_error',
        code: 'card_declined',
        message: 'Your card was declined.',
      }),
      retrievedStatus: 'open',
      attempted: true,
    });

    const result = await runThresholdBilling(stripe, {
      ...validInput,
      operationId: 'operation_123',
    });

    expect(mocks.retrieve).toHaveBeenCalledWith(invoice.id);
    expect(result).toEqual({ triggered: true, invoice });
  });

  it('rethrows unrelated pay errors', async () => {
    const { stripe } = mockThresholdStripe({
      finalizeStatus: 'open',
      payError: { code: 'card_declined', message: 'Your card was declined.' },
    });
    await expect(runThresholdBilling(stripe, validInput)).rejects.toMatchObject({
      code: 'card_declined',
    });
  });
});

describe('ensureTierPrices race tolerance', () => {
  function currentPrice(lookupKey: string, id = 'price_winner'): Stripe.Price {
    const tier = lookupKey.includes('standard') ? 'standard' : 'premium';
    return {
      id,
      active: true,
      lookup_key: lookupKey,
      currency: 'usd',
      unit_amount: DEFAULT_TIER_PRICE_CENTS[tier],
      recurring: { interval: 'month', interval_count: 1 },
      product: `prod_${tier}`,
    } as unknown as Stripe.Price;
  }

  function stalePrice(lookupKey: string): Stripe.Price {
    const tier = lookupKey.includes('standard') ? 'standard' : 'premium';
    return {
      ...currentPrice(lookupKey, `price_old_${tier}`),
      unit_amount: tier === 'standard' ? 900 : 2900,
    } as unknown as Stripe.Price;
  }

  function mockPriceStripe(opts: { failFirstCreates?: boolean }) {
    let createAttempts = 0;
    const mocks = {
      list: vi.fn(async (params: { lookup_keys?: string[] }) => {
        const lookupKey = params.lookup_keys?.[0] ?? '';
        // After the collision, the winner's price is visible on re-list.
        if (opts.failFirstCreates && createAttempts > 0) {
          return { data: [currentPrice(lookupKey)] };
        }
        return { data: [] };
      }),
      create: vi.fn(async (params: { lookup_key?: string }, _options: unknown) => {
        createAttempts += 1;
        if (opts.failFirstCreates) {
          throw new Error('A price with this lookup key already exists.');
        }
        return { id: `price_${params.lookup_key}` };
      }),
      update: vi.fn(async (id: string, params: { active?: boolean }, _options: unknown) => ({
        id,
        active: params.active,
      })),
    };
    const productsCreate = vi.fn(async (_params: unknown, _options: unknown) => ({ id: 'prod_1' }));
    const stripe = {
      prices: mocks,
      products: { create: productsCreate },
    } as unknown as Stripe;
    return { stripe, mocks, productsCreate };
  }

  it('creates prices when none exist using stable singleton idempotency keys', async () => {
    const { stripe, mocks, productsCreate } = mockPriceStripe({});
    const prices = await ensureTierPrices(stripe);
    expect(prices).toEqual({
      standard: 'price_announceit_standard_monthly',
      premium: 'price_announceit_premium_monthly',
    });
    expect(productsCreate).toHaveBeenCalledWith(expect.anything(), {
      idempotencyKey: 'announceit-tier-product:announceit_standard_monthly',
    });
    expect(productsCreate).toHaveBeenCalledWith(expect.anything(), {
      idempotencyKey: 'announceit-tier-product:announceit_premium_monthly',
    });
    expect(mocks.create).toHaveBeenCalledWith(
      expect.objectContaining({
        lookup_key: 'announceit_standard_monthly',
        unit_amount: 1000,
        transfer_lookup_key: true,
      }),
      {
        idempotencyKey: 'announceit-tier-price:announceit_standard_monthly:usd:1000:month',
      },
    );
    expect(mocks.create).toHaveBeenCalledWith(
      expect.objectContaining({
        lookup_key: 'announceit_premium_monthly',
        unit_amount: 2000,
        transfer_lookup_key: true,
      }),
      {
        idempotencyKey: 'announceit-tier-price:announceit_premium_monthly:usd:2000:month',
      },
    );
  });

  it('reuses current active prices without creating replacements', async () => {
    const { stripe, mocks, productsCreate } = mockPriceStripe({});
    mocks.list.mockImplementation(async (params: { lookup_keys?: string[] }) => ({
      data: [
        currentPrice(params.lookup_keys?.[0] ?? '', `price_current_${params.lookup_keys?.[0]}`),
      ],
    }));

    const prices = await ensureTierPrices(stripe);

    expect(prices).toEqual({
      standard: 'price_current_announceit_standard_monthly',
      premium: 'price_current_announceit_premium_monthly',
    });
    expect(productsCreate).not.toHaveBeenCalled();
    expect(mocks.create).not.toHaveBeenCalled();
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it('transfers lookup keys to replacement prices and archives stale amounts', async () => {
    const { stripe, mocks, productsCreate } = mockPriceStripe({});
    mocks.list.mockImplementation(async (params: { lookup_keys?: string[] }) => ({
      data: [stalePrice(params.lookup_keys?.[0] ?? '')],
    }));
    mocks.create.mockImplementation(async (params: { lookup_key?: string }) => ({
      id: `price_new_${params.lookup_key}`,
    }));

    const prices = await ensureTierPrices(stripe);

    expect(prices).toEqual({
      standard: 'price_new_announceit_standard_monthly',
      premium: 'price_new_announceit_premium_monthly',
    });
    expect(productsCreate).not.toHaveBeenCalled();
    expect(mocks.create).toHaveBeenCalledWith(
      expect.objectContaining({
        product: 'prod_standard',
        lookup_key: 'announceit_standard_monthly',
        unit_amount: 1000,
        transfer_lookup_key: true,
      }),
      expect.anything(),
    );
    expect(mocks.create).toHaveBeenCalledWith(
      expect.objectContaining({
        product: 'prod_premium',
        lookup_key: 'announceit_premium_monthly',
        unit_amount: 2000,
        transfer_lookup_key: true,
      }),
      expect.anything(),
    );
    expect(mocks.update).toHaveBeenCalledWith(
      'price_old_standard',
      { active: false },
      {
        idempotencyKey:
          'announceit-tier-price-archive:price_old_standard:replaced-by:price_new_announceit_standard_monthly',
      },
    );
    expect(mocks.update).toHaveBeenCalledWith(
      'price_old_premium',
      { active: false },
      {
        idempotencyKey:
          'announceit-tier-price-archive:price_old_premium:replaced-by:price_new_announceit_premium_monthly',
      },
    );
  });

  it('recovers from a lookup-key collision by adopting the winner price', async () => {
    const { stripe, mocks } = mockPriceStripe({ failFirstCreates: true });
    const prices = await ensureTierPrices(stripe);
    expect(mocks.create).toHaveBeenCalled();
    expect(prices.standard).toBe('price_winner');
    expect(prices.premium).toBe('price_winner');
  });

  it('rethrows the create error when no winner price appears', async () => {
    const listEmpty = vi.fn(async () => ({ data: [] }));
    const stripe = {
      prices: {
        list: listEmpty,
        create: vi.fn(async () => {
          throw new Error('stripe down');
        }),
        update: vi.fn(),
      },
      products: { create: vi.fn(async () => ({ id: 'prod_1' })) },
    } as unknown as Stripe;
    await expect(ensureTierPrices(stripe)).rejects.toThrow('stripe down');
  });

  it('resolves active current prices for runtime without provisioning writes', async () => {
    const list = vi.fn(async (params: { lookup_keys?: string[]; active?: boolean }) => ({
      data: (params.lookup_keys ?? [])
        .map((lookupKey) => currentPrice(lookupKey, `price_current_${lookupKey}`))
        .reverse(),
    }));
    const stripe = { prices: { list } } as unknown as Stripe;

    await expect(resolveTierPrices(stripe)).resolves.toEqual({
      standard: 'price_current_announceit_standard_monthly',
      premium: 'price_current_announceit_premium_monthly',
    });
    expect(list).toHaveBeenCalledExactlyOnceWith({
      lookup_keys: ['announceit_standard_monthly', 'announceit_premium_monthly'],
      active: true,
      limit: 2,
    });
  });

  it('fails runtime resolution loudly when the active lookup price has stale terms', async () => {
    const stripe = {
      prices: {
        list: vi.fn(async (params: { lookup_keys?: string[] }) => ({
          data: [stalePrice(params.lookup_keys?.[0] ?? '')],
        })),
      },
    } as unknown as Stripe;

    await expect(resolveTierPrices(stripe)).rejects.toThrow(/does not match the expected/);
  });

  it('fails runtime price resolution loudly when an active lookup price is missing', async () => {
    const stripe = {
      prices: {
        list: vi.fn(async () => ({ data: [currentPrice('announceit_standard_monthly')] })),
      },
    } as unknown as Stripe;

    await expect(resolveTierPrices(stripe)).rejects.toThrow(
      'Missing active Stripe price for announceit_premium_monthly',
    );
  });

  it('reactivates an inactive price whose immutable terms are current', async () => {
    const inactiveStandard = { ...currentPrice('announceit_standard_monthly'), active: false };
    const inactivePremium = { ...currentPrice('announceit_premium_monthly'), active: false };
    const list = vi.fn(async (params: { lookup_keys?: string[] }) => ({
      data: [params.lookup_keys?.[0]?.includes('standard') ? inactiveStandard : inactivePremium],
    }));
    const update = vi.fn(async (id: string, params: { active?: boolean }) => ({
      id,
      active: params.active,
    }));
    const create = vi.fn();
    const stripe = {
      prices: { list, update, create },
      products: { create: vi.fn() },
    } as unknown as Stripe;

    await expect(ensureTierPrices(stripe)).resolves.toEqual({
      standard: inactiveStandard.id,
      premium: inactivePremium.id,
    });
    expect(update).toHaveBeenCalledWith(
      inactiveStandard.id,
      { active: true },
      { idempotencyKey: `announceit-tier-price-reactivate:${inactiveStandard.id}` },
    );
    expect(create).not.toHaveBeenCalled();
  });

  it('reuses the expanded product object when replacing a stale price', async () => {
    const stale = {
      ...stalePrice('announceit_standard_monthly'),
      product: { id: 'prod_expanded' },
    } as unknown as Stripe.Price;
    const list = vi.fn(async () => ({ data: [stale] }));
    const create = vi.fn(async () => ({ id: 'price_new' }));
    const stripe = {
      prices: { list, create, update: vi.fn() },
      products: { create: vi.fn() },
    } as unknown as Stripe;

    await expect(ensureTierPrices(stripe)).resolves.toMatchObject({ standard: 'price_new' });
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({ product: 'prod_expanded' }),
      expect.anything(),
    );
  });
});

describe('small Stripe adapter branches', () => {
  it('converts overage views to whole PAYG cents', () => {
    expect(paygCentsForViews('standard', 30_000, { centsPerView: 0.05 })).toBe(250);
    expect(paygCentsForViews('free', 1_000, { centsPerView: 0.05 })).toBe(0);
  });

  it('reuses an existing non-deleted customer', async () => {
    const customer = { id: 'cus_existing', deleted: false } as unknown as Stripe.Customer;
    const retrieve = vi.fn(async () => customer);
    const create = vi.fn();
    const stripe = { customers: { retrieve, create } } as unknown as Stripe;

    await expect(ensureCustomer(stripe, { customerId: customer.id })).resolves.toBe(customer);
    expect(retrieve).toHaveBeenCalledWith('cus_existing');
    expect(create).not.toHaveBeenCalled();
  });

  it('creates a customer when none exists or the stored customer is deleted', async () => {
    const created = { id: 'cus_created' } as unknown as Stripe.Customer;
    const retrieve = vi.fn(async () => ({ id: 'cus_deleted', deleted: true }));
    const create = vi.fn(async () => created);
    const stripe = { customers: { retrieve, create } } as unknown as Stripe;

    await expect(
      ensureCustomer(stripe, { customerId: 'cus_deleted', email: 'owner@example.test' }),
    ).resolves.toBe(created);
    expect(create).toHaveBeenLastCalledWith({ email: 'owner@example.test' });

    await expect(ensureCustomer(stripe, {})).resolves.toBe(created);
    expect(create).toHaveBeenLastCalledWith({});
  });

  it('creates subscriptions in classic billing mode', async () => {
    const create = vi.fn(async () => ({ id: 'sub_created' }));
    const stripe = { subscriptions: { create } } as unknown as Stripe;

    await expect(createSubscription(stripe, 'cus_1', 'price_1')).resolves.toEqual({
      id: 'sub_created',
    });
    expect(create).toHaveBeenCalledWith({
      customer: 'cus_1',
      items: [{ price: 'price_1' }],
      billing_mode: { type: 'classic' },
    });
  });

  it('changes the first subscription item with prorations and rejects empty subscriptions', async () => {
    const update = vi.fn(async () => ({ id: 'sub_updated' }));
    const retrieve = vi.fn(async () => ({ items: { data: [{ id: 'si_1' }] } }));
    const stripe = { subscriptions: { retrieve, update } } as unknown as Stripe;

    await expect(changeSubscriptionTier(stripe, 'sub_1', 'price_new')).resolves.toEqual({
      id: 'sub_updated',
    });
    expect(update).toHaveBeenCalledWith('sub_1', {
      items: [{ id: 'si_1', price: 'price_new' }],
      proration_behavior: 'create_prorations',
    });

    retrieve.mockResolvedValueOnce({ items: { data: [] } });
    await expect(changeSubscriptionTier(stripe, 'sub_empty', 'price_new')).rejects.toThrow(
      'Subscription has no items to update',
    );
  });
});

describe('test-card helper test-mode guard', () => {
  it('rejects clients created by createStripe from a live key', async () => {
    const live = createStripe('sk_live_abc123');
    await expect(attachTestCard(live, 'cus_x')).rejects.toThrow('TEST MODE ONLY');
    await expect(createTestCustomerWithCard(live, 'x@example.test')).rejects.toThrow(
      'TEST MODE ONLY',
    );
  });

  it('rejects clients not created by createStripe at all', async () => {
    const foreign = unusedStripe;
    await expect(attachTestCard(foreign, 'cus_x')).rejects.toThrow('TEST MODE ONLY');
    await expect(createTestCustomerWithCard(foreign, 'x@example.test')).rejects.toThrow(
      'TEST MODE ONLY',
    );
  });

  it('allows clients created by createStripe from a test key', async () => {
    const test = createStripe('sk_test_abc123');
    // Monkeypatch network methods; the guard must pass before they are reached.
    const attach = vi.fn(async () => ({ id: 'pm_1' }));
    const update = vi.fn(async () => ({}));
    test.paymentMethods.attach = attach as never;
    test.customers.update = update as never;

    await expect(attachTestCard(test, 'cus_x')).resolves.toBeUndefined();
    expect(attach).toHaveBeenCalledWith('pm_card_visa', { customer: 'cus_x' });
    expect(update).toHaveBeenCalledWith('cus_x', {
      invoice_settings: { default_payment_method: 'pm_1' },
    });
  });

  it('rejects restricted live keys but accepts restricted test keys', async () => {
    await expect(attachTestCard(createStripe('rk_live_abc'), 'cus_x')).rejects.toThrow(
      'TEST MODE ONLY',
    );
    const rkTest = createStripe('rk_test_abc');
    rkTest.paymentMethods.attach = vi.fn(async () => ({ id: 'pm_1' })) as never;
    rkTest.customers.update = vi.fn(async () => ({})) as never;
    await expect(attachTestCard(rkTest, 'cus_x')).resolves.toBeUndefined();
  });
});
