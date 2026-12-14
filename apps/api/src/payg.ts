/** At most a small batch of Stripe writes per scheduled run, with durable SQL claims. */
import { isPaygActivated } from '@announceit/billing';
import { addPaygInvoiceLine, createStripe, runThresholdBilling } from '@announceit/billing/stripe';
import type { PaidTier } from '@announceit/types';
import type Stripe from 'stripe';
import { notifyPaygBudget, notifyPaymentFailure } from './email.js';
import type { Env } from './env.js';
import { createPostgrestClient } from './postgrest.js';
import { expandableObjectId } from './stripeMirror.js';

interface InvoiceClaim {
  cycleId: string;
  operationId: string;
  cents: number;
  customerId: string;
  userId: string;
  subscriptionId: string;
  tier: PaidTier;
  periodStart: string;
  periodEnd: string;
}

async function rpc<T>(env: Env, name: string, body: Record<string, unknown> = {}): Promise<T> {
  const response = await createPostgrestClient(env).request(`rpc/${name}`, name, {
    method: 'POST',
    body: JSON.stringify(body),
  });
  return (response.status === 204 ? undefined : await response.json()) as T;
}

function description(claim: InvoiceClaim): string {
  const plan = claim.tier === 'standard' ? 'Standard' : 'Premium';
  return `AnnounceIt ${plan} overage (${claim.periodStart.slice(0, 10)} – ${claim.periodEnd.slice(0, 10)})`;
}

function finish(env: Env, claim: InvoiceClaim): Promise<unknown> {
  return rpc(env, 'finish_payg_invoice', {
    p_id: claim.cycleId,
    p_operation_id: claim.operationId,
  });
}

export async function settlePaygRenewal(
  env: Env,
  stripe: Stripe,
  subscriptionId: string,
  invoice: Stripe.Invoice,
): Promise<void> {
  if (
    !isPaygActivated(env.PAYG_ACTIVATED) ||
    invoice.billing_reason !== 'subscription_cycle' ||
    !invoice.id ||
    invoice.currency !== 'usd'
  )
    return;
  const periodEnd = new Date(invoice.period_end * 1000).toISOString();
  const claim = await rpc<InvoiceClaim | null>(env, 'claim_payg_invoice', {
    p_subscription_id: subscriptionId,
    p_period_end: periodEnd,
    p_invoice_id: invoice.id,
  });
  if (!claim) return;
  if (expandableObjectId(invoice.customer) !== claim.customerId) {
    throw new Error('PAYG renewal does not match the cycle customer');
  }
  await addPaygInvoiceLine(stripe, invoice.id, claim.cents, description(claim), claim.operationId);
  await finish(env, claim);
}

const MAX_THRESHOLD_INVOICES_PER_RUN = 5;

export async function runPaygBilling(env: Env): Promise<void> {
  if (!isPaygActivated(env.PAYG_ACTIVATED)) return;
  const stripe = createStripe(env.STRIPE_SECRET_KEY);
  for (let i = 0; i < MAX_THRESHOLD_INVOICES_PER_RUN; i++) {
    const claim = await rpc<InvoiceClaim | null>(env, 'claim_payg_invoice');
    if (!claim) break;
    try {
      const sub = await stripe.subscriptions.retrieve(claim.subscriptionId);
      const paymentMethod = expandableObjectId(sub.default_payment_method);
      const { invoice } = await runThresholdBilling(stripe, {
        customerId: claim.customerId,
        ...(paymentMethod ? { defaultPaymentMethod: paymentMethod } : {}),
        description: description(claim),
        unbilledCents: claim.cents,
        idempotencyKey: claim.operationId,
        operationId: claim.operationId,
      });
      if (!invoice?.id) throw new Error('Reserved PAYG amount produced no invoice');
      await finish(env, claim);
      if (invoice.status === 'open' && invoice.attempted === true) {
        await notifyPaymentFailure(env, claim.userId, invoice);
      }
    } catch (error) {
      console.error('PAYG threshold invoice failed', {
        cycleId: claim.cycleId,
        operationId: claim.operationId,
        error,
      });
    }
  }
  const notices = await rpc<Parameters<typeof notifyPaygBudget>[1][]>(
    env,
    'list_payg_budget_notices',
  );
  for (const notice of notices) {
    try {
      await notifyPaygBudget(env, notice);
      await rpc(env, 'finish_payg_budget_notice', {
        p_id: notice.cycleId,
        p_percent: notice.percent,
      });
    } catch (error) {
      console.error('PAYG budget notice failed', { cycleId: notice.cycleId, error });
    }
  }
}

/** Reclaims raw events while preserving daily totals, independently of PAYG activation. */
export function pruneRawWidgetUsage(env: Env): Promise<number> {
  return rpc(env, 'prune_raw_widget_usage');
}
