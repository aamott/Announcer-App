import { describe, expect, it } from 'vitest';
import type { BillingStatus } from '@announceit/types';
import { billingBanner, planChangeCopy, planRows } from './billingCopy.js';

const base: BillingStatus = {
  tier: 'standard',
  status: 'active',
  paygEnabled: true,
  paygAvailable: true,
  spendingCapCents: 1200,
  includedViews: 100_000,
  viewsThisPeriod: 50_000,
  baseCents: 900,
  paygCents: 100,
  accruedCents: 1000,
  spending: {
    state: 'ok',
    capFraction: 1000 / 1200,
    billableUsageBlocked: false,
    thresholdBillingDue: false,
  },
  currentPeriodEnd: '2026-12-31T00:00:00Z',
};

describe('billingBanner', () => {
  it('renders nothing in the healthy state', () => {
    expect(billingBanner(base)).toBeNull();
  });

  it('warns with exact amounts and percentage at warn_80', () => {
    const banner = billingBanner({
      ...base,
      spending: { ...base.spending, state: 'warn_80', capFraction: 1000 / 1200 },
    });
    expect(banner?.tone).toBe('warning');
    expect(banner?.title).toBe('Approaching your monthly spending cap');
    expect(banner?.body).toContain('$10.00 of your $12.00 cap (83%)');
    expect(banner?.body).toContain('Widgets continue serving unless the cap is reached');
    expect(banner?.actionLabel).toBe('Adjust cap');
  });

  it('uses capped copy that never promises guaranteed enforcement', () => {
    const banner = billingBanner({
      ...base,
      spending: { ...base.spending, state: 'capped', capFraction: 1 },
    });
    expect(banner?.tone).toBe('danger');
    expect(banner?.title).toBe('Monthly spending cap reached');
    expect(banner?.body).toContain('Enforcement is best-effort');
    expect(banner?.body).not.toContain('guarantee.');
    expect(banner?.actionLabel).toBe('Raise spending cap');
  });

  it('prioritizes payment failure over cap state', () => {
    const banner = billingBanner({
      ...base,
      status: 'past_due',
      spending: { ...base.spending, state: 'capped', capFraction: 1 },
    });
    expect(banner?.title).toBe('Payment failed');
    expect(banner?.action).toBe('none');
  });

  it('surfaces incomplete setup without a dead action', () => {
    const banner = billingBanner({ ...base, status: 'incomplete' });
    expect(banner?.title).toBe('Finish setting up payment');
    expect(banner?.action).toBe('none');
  });

  it('notes cancellation as neutral information', () => {
    const banner = billingBanner({ ...base, status: 'canceled' });
    expect(banner?.tone).toBe('info');
    expect(banner?.title).toBe('Subscription canceled');
  });
});

describe('planChangeCopy', () => {
  it('describes upgrade consequences factually', () => {
    const copy = planChangeCopy('standard', 'premium');
    expect(copy.title).toBe('Upgrade to Premium?');
    expect(copy.downgrade).toBe(false);
    expect(copy.bullets.join(' ')).toContain('1,000,000 included monthly views');
    expect(copy.stripeNote).toContain('Stripe calculates any proration');
  });

  it('is honest about downgrade consequences without claiming deletion', () => {
    const copy = planChangeCopy('standard', 'free');
    expect(copy.title).toBe('Downgrade to Free?');
    expect(copy.downgrade).toBe(true);
    expect(copy.bullets.join(' ')).toContain('Pay as you go turns off.');
    expect(copy.bullets.join(' ')).toContain('not deleted');
    expect(copy.bullets.join(' ')).not.toContain('archived');
  });
});

describe('planRows', () => {
  it('lists all three tiers with compact facts', () => {
    const rows = planRows();
    expect(rows.map((row) => row.tier)).toEqual(['free', 'standard', 'premium']);
    const standard = rows.find((row) => row.tier === 'standard');
    expect(standard?.priceLabel).toBe('$9.00/mo');
    expect(standard?.limitsLabel).toBe('100k views · 5 widgets · 5 collaborators');
  });
});
