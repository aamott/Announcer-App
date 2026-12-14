import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type Stripe from 'stripe';
import type { Env } from './env.js';

const mocks = vi.hoisted(() => ({
  addPaygInvoiceLine: vi.fn(),
  createStripe: vi.fn(),
  notifyPaygBudget: vi.fn(),
  notifyPaymentFailure: vi.fn(),
  request: vi.fn(),
  runThresholdBilling: vi.fn(),
  retrieveSubscription: vi.fn(),
}));

vi.mock('@announceit/billing/stripe', () => ({
  addPaygInvoiceLine: mocks.addPaygInvoiceLine,
  createStripe: mocks.createStripe,
  runThresholdBilling: mocks.runThresholdBilling,
}));
vi.mock('./email.js', () => ({
  notifyPaygBudget: mocks.notifyPaygBudget,
  notifyPaymentFailure: mocks.notifyPaymentFailure,
}));
vi.mock('./postgrest.js', () => ({
  createPostgrestClient: () => ({ request: mocks.request }),
}));

import { runPaygBilling, settlePaygRenewal } from './payg.js';

const env: Env = {
  SUPABASE_URL: 'https://db.test',
  SUPABASE_ANON_KEY: 'anon',
  SUPABASE_SERVICE_ROLE_KEY: 'service',
  STRIPE_SECRET_KEY: 'rk_test_example',
  PAYG_ACTIVATED: 'true',
  ALLOWED_ORIGINS: 'https://dashboard.test',
  ALLOW_DEV_AUTH: 'false',
};

const claim = {
  cycleId: 'cycle_123',
  operationId: 'operation_stable',
  cents: 725,
  customerId: 'cus_123',
  userId: 'user_123',
  subscriptionId: 'sub_123',
  tier: 'standard',
  periodStart: '2030-01-01T00:00:00.000Z',
  periodEnd: '2030-02-01T00:00:00.000Z',
};

const invoice = {
  id: 'in_renewal',
  billing_reason: 'subscription_cycle',
  currency: 'usd',
  customer: 'cus_123',
  period_end: Date.parse(claim.periodEnd) / 1_000,
} as Stripe.Invoice;

function response(body: unknown, status = 200): Response {
  return Response.json(body, { status });
}

function rpcPath(index: number): string {
  const call = mocks.request.mock.calls[index];
  return String(call?.[0]);
}

function rpcBody(index: number): Record<string, unknown> {
  const call = mocks.request.mock.calls[index];
  return JSON.parse(String(call?.[2]?.body)) as Record<string, unknown>;
}

function makeStripe(defaultPaymentMethod: unknown = null) {
  const stripe = { subscriptions: { retrieve: mocks.retrieveSubscription } };
  mocks.createStripe.mockReturnValue(stripe);
  mocks.retrieveSubscription.mockResolvedValue({ default_payment_method: defaultPaymentMethod });
  return stripe as unknown as Stripe;
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  makeStripe();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('runPaygBilling', () => {
  it('uses the stable operation key and finishes one claimed threshold invoice', async () => {
    let claimed = false;
    mocks.request.mockImplementation(async (path: string) => {
      if (path === 'rpc/claim_payg_invoice') {
        if (claimed) return response(null);
        claimed = true;
        return response(claim);
      }
      if (path === 'rpc/finish_payg_invoice') return response(null);
      if (path === 'rpc/list_payg_budget_notices') return response([]);
      throw new Error(`Unexpected RPC: ${path}`);
    });
    mocks.retrieveSubscription.mockResolvedValue({
      default_payment_method: { id: 'pm_saved' },
    });
    mocks.runThresholdBilling.mockResolvedValue({
      invoice: { id: 'in_threshold', status: 'paid', attempted: false },
    });

    await runPaygBilling(env);

    expect(mocks.createStripe).toHaveBeenCalledWith(env.STRIPE_SECRET_KEY);
    expect(mocks.retrieveSubscription).toHaveBeenCalledWith(claim.subscriptionId);
    expect(mocks.runThresholdBilling).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        customerId: claim.customerId,
        defaultPaymentMethod: 'pm_saved',
        unbilledCents: claim.cents,
        idempotencyKey: claim.operationId,
        operationId: claim.operationId,
        description: 'AnnounceIt Standard overage (2030-01-01 – 2030-02-01)',
      }),
    );
    expect(mocks.request.mock.calls.map(([path]) => path)).toEqual([
      'rpc/claim_payg_invoice',
      'rpc/finish_payg_invoice',
      'rpc/claim_payg_invoice',
      'rpc/list_payg_budget_notices',
    ]);
    expect(rpcPath(1)).toBe('rpc/finish_payg_invoice');
    expect(rpcBody(1)).toEqual({ p_id: claim.cycleId, p_operation_id: claim.operationId });
  });

  it('leaves Stripe to use the customer default when no subscription payment method is set', async () => {
    mocks.request.mockImplementation(async (path: string) => {
      if (path === 'rpc/claim_payg_invoice') return response(claim);
      if (path === 'rpc/finish_payg_invoice') return response(null);
      if (path === 'rpc/list_payg_budget_notices') return response([]);
      throw new Error(`Unexpected RPC: ${path}`);
    });
    mocks.runThresholdBilling.mockResolvedValue({
      invoice: { id: 'in_threshold', status: 'paid', attempted: false },
    });

    await runPaygBilling(env);

    const [, input] = mocks.runThresholdBilling.mock.calls[0] as [Stripe, Record<string, unknown>];
    expect(input).not.toHaveProperty('defaultPaymentMethod');
  });

  it('does not finish a claim when Stripe threshold billing fails', async () => {
    let claimed = false;
    mocks.request.mockImplementation(async (path: string) => {
      if (path === 'rpc/claim_payg_invoice') {
        if (claimed) return response(null);
        claimed = true;
        return response(claim);
      }
      if (path === 'rpc/list_payg_budget_notices') return response([]);
      throw new Error(`Unexpected RPC: ${path}`);
    });
    mocks.runThresholdBilling.mockRejectedValue(new Error('Stripe unavailable'));

    await runPaygBilling(env);

    expect(mocks.request).toHaveBeenCalledTimes(3);
    expect(mocks.request.mock.calls.map(([path]) => path)).toEqual([
      'rpc/claim_payg_invoice',
      'rpc/claim_payg_invoice',
      'rpc/list_payg_budget_notices',
    ]);
    expect(mocks.request).not.toHaveBeenCalledWith(
      'rpc/finish_payg_invoice',
      expect.anything(),
      expect.anything(),
    );
    expect(console.error).toHaveBeenCalledWith(
      'PAYG threshold invoice failed',
      expect.objectContaining({ cycleId: claim.cycleId, operationId: claim.operationId }),
    );
  });

  it('does not access Stripe or PostgREST when PAYG is disabled', async () => {
    await runPaygBilling({ ...env, PAYG_ACTIVATED: 'false' });

    expect(mocks.createStripe).not.toHaveBeenCalled();
    expect(mocks.request).not.toHaveBeenCalled();
  });

  it('sends a budget warning and completes its durable notice claim', async () => {
    const notice = {
      cycleId: claim.cycleId,
      userId: claim.userId,
      email: 'owner@example.com',
      capCents: 2_000,
      accruedCents: 1_600,
      percent: 80,
    } as const;
    mocks.request.mockImplementation(async (path: string) => {
      if (path === 'rpc/claim_payg_invoice') return response(null);
      if (path === 'rpc/list_payg_budget_notices') return response([notice]);
      if (path === 'rpc/finish_payg_budget_notice') return response(null);
      throw new Error(`Unexpected RPC: ${path}`);
    });

    await runPaygBilling(env);

    expect(mocks.notifyPaygBudget).toHaveBeenCalledWith(env, notice);
    expect(mocks.request.mock.calls.map(([path]) => path)).toEqual([
      'rpc/claim_payg_invoice',
      'rpc/list_payg_budget_notices',
      'rpc/finish_payg_budget_notice',
    ]);
    expect(rpcBody(2)).toEqual({ p_id: notice.cycleId, p_percent: notice.percent });
  });
});

describe('settlePaygRenewal', () => {
  it('claims a renewal once across webhook replay and uses its stable line key', async () => {
    mocks.request
      .mockResolvedValueOnce(response(claim))
      .mockResolvedValueOnce(response(null))
      .mockResolvedValueOnce(response(null));
    const stripe = makeStripe();

    await settlePaygRenewal(env, stripe, claim.subscriptionId, invoice);
    await settlePaygRenewal(env, stripe, claim.subscriptionId, invoice);

    expect(mocks.request.mock.calls.map(([path]) => path)).toEqual([
      'rpc/claim_payg_invoice',
      'rpc/finish_payg_invoice',
      'rpc/claim_payg_invoice',
    ]);
    expect(rpcBody(0)).toEqual({
      p_subscription_id: claim.subscriptionId,
      p_period_end: claim.periodEnd,
      p_invoice_id: invoice.id,
    });
    expect(mocks.addPaygInvoiceLine).toHaveBeenCalledOnce();
    expect(mocks.addPaygInvoiceLine).toHaveBeenCalledWith(
      stripe,
      invoice.id,
      claim.cents,
      'AnnounceIt Standard overage (2030-01-01 – 2030-02-01)',
      claim.operationId,
    );
    expect(rpcBody(1)).toEqual({ p_id: claim.cycleId, p_operation_id: claim.operationId });
  });

  it.each([
    { label: 'disabled', eventEnv: { ...env, PAYG_ACTIVATED: 'false' }, eventInvoice: invoice },
    {
      label: 'manual invoice',
      eventEnv: env,
      eventInvoice: { ...invoice, billing_reason: 'manual' } as Stripe.Invoice,
    },
  ])('ignores $label events before claiming', async ({ eventEnv, eventInvoice }) => {
    await settlePaygRenewal(eventEnv, makeStripe(), claim.subscriptionId, eventInvoice);

    expect(mocks.request).not.toHaveBeenCalled();
    expect(mocks.addPaygInvoiceLine).not.toHaveBeenCalled();
  });

  it('does not finish when the durable claim cannot be obtained', async () => {
    mocks.request.mockRejectedValue(new Error('database unavailable'));

    await expect(
      settlePaygRenewal(env, makeStripe(), claim.subscriptionId, invoice),
    ).rejects.toThrow('database unavailable');

    expect(mocks.addPaygInvoiceLine).not.toHaveBeenCalled();
    expect(mocks.request).toHaveBeenCalledOnce();
  });

  it('rejects a Stripe invoice whose customer does not match its claimed cycle', async () => {
    mocks.request.mockResolvedValueOnce(response(claim));

    await expect(
      settlePaygRenewal(env, makeStripe(), claim.subscriptionId, {
        ...invoice,
        customer: 'cus_other',
      }),
    ).rejects.toThrow('PAYG renewal does not match the cycle customer');

    expect(mocks.addPaygInvoiceLine).not.toHaveBeenCalled();
    expect(mocks.request).toHaveBeenCalledOnce();
  });
});
