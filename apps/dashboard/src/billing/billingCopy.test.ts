import { describe, expect, it } from 'vitest';
import type { BillingStatus } from '@announceit/types';
import {
  billingBanner,
  PAYG_CONTROLS_VISIBLE,
  planChangeCopy,
  planRows,
  SPENDING_CONTROLS_COPY,
} from './billingCopy.js';

const base: BillingStatus = {
  tier: 'standard',
  status: 'active',
  paygEnabled: true,
  paygAvailable: true,
  spendingCapCents: 1200,
  includedViews: 25_000,
  viewsThisPeriod: 12_000,
  baseCents: 1000,
  paygCents: 0,
  accruedCents: 1000,
  spending: {
    state: 'ok',
    capFraction: 1000 / 1200,
    billableUsageBlocked: false,
    thresholdBillingDue: false,
  },
  servingRestriction: {
    allowanceExhausted: false,
    allowanceRestricted: false,
    spendingCapBlocked: false,
    billableUsageBlocked: false,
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

  it('uses allowance-specific capped copy when the included views boundary blocks serving', () => {
    const banner = billingBanner({
      ...base,
      viewsThisPeriod: 25_000,
      servingRestriction: {
        allowanceExhausted: true,
        allowanceRestricted: true,
        spendingCapBlocked: false,
        billableUsageBlocked: true,
      },
    });
    expect(banner?.tone).toBe('danger');
    expect(banner?.title).toBe('Monthly view allowance reached');
    expect(banner?.body).toContain('25,000 included monthly views');
    expect(banner?.body).toContain('Enforcement is best-effort');
    expect(banner?.body).not.toContain('spending cap reached');
    expect(banner?.action).toBe('none');
  });

  it('names both boundaries when allowance and money cap both block serving', () => {
    const banner = billingBanner({
      ...base,
      viewsThisPeriod: 25_000,
      spending: { ...base.spending, state: 'capped', capFraction: 1, billableUsageBlocked: true },
      servingRestriction: {
        allowanceExhausted: true,
        allowanceRestricted: true,
        spendingCapBlocked: true,
        billableUsageBlocked: true,
      },
    });
    expect(banner?.title).toBe('Monthly view allowance and spending cap reached');
    expect(banner?.action).toBe('none');
  });

  it('prioritizes payment failure over cap state and offers portal recovery', () => {
    const banner = billingBanner({
      ...base,
      status: 'past_due',
      spending: { ...base.spending, state: 'capped', capFraction: 1 },
    });
    expect(banner?.title).toBe('Payment failed');
    expect(banner?.action).toBe('portal');
    expect(banner?.actionLabel).toBe('Update payment method');
  });

  it('explains that incomplete payment removes paid access and offers recovery', () => {
    const banner = billingBanner({ ...base, status: 'incomplete' });
    expect(banner?.title).toBe('Payment needed');
    expect(banner?.body).toMatch(/paid plan can be active/i);
    expect(banner?.action).toBe('portal');
    expect(banner?.actionLabel).toBe('Complete payment');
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
    expect(copy.bullets.join(' ')).toContain('100,000 included monthly views');
    expect(copy.stripeNote).toContain('Stripe calculates any proration');
  });

  it('is honest about downgrade consequences without claiming deletion', () => {
    const copy = planChangeCopy('standard', 'free');
    expect(copy.title).toBe('Downgrade to Free?');
    expect(copy.downgrade).toBe(true);
    expect(copy.bullets.join(' ')).toContain('not deleted');
    expect(copy.bullets.join(' ')).not.toContain('archived');
  });

  it('never mentions pay as you go in launch copy (decision 4: PAYG hidden until 1.1)', () => {
    // While PAYG_CONTROLS_VISIBLE is false the downgrade bullet must not
    // reference a concept the user cannot see anywhere in the product.
    for (const [current, target] of [
      ['standard', 'free'],
      ['premium', 'free'],
      ['premium', 'standard'],
      ['free', 'premium'],
    ] as const) {
      const copy = planChangeCopy(current, target);
      expect(copy.bullets.join(' ')).not.toMatch(/pay as you go/i);
      expect(copy.stripeNote).not.toMatch(/pay as you go/i);
    }
  });
});

describe('launch copy surface (decision 4)', () => {
  it('hides every PAYG string while the launch flag is off', () => {
    expect(PAYG_CONTROLS_VISIBLE).toBe(false);
    const launchVisibleCopy = [
      SPENDING_CONTROLS_COPY.sectionTitle,
      SPENDING_CONTROLS_COPY.capRowLabel,
      SPENDING_CONTROLS_COPY.capUnavailable('free'),
      SPENDING_CONTROLS_COPY.dialogExplainer,
      SPENDING_CONTROLS_COPY.dialogCapInputHelp,
      SPENDING_CONTROLS_COPY.dialogExceededWarning,
    ].join(' ');
    expect(launchVisibleCopy).not.toMatch(/pay as you go|payg/i);
  });

  it('keeps cap copy honest: best-effort, never a guarantee', () => {
    expect(SPENDING_CONTROLS_COPY.dialogExplainer).toContain('best-effort');
    expect(SPENDING_CONTROLS_COPY.dialogExplainer).toContain('not a guarantee');
  });
});

describe('planRows', () => {
  it('lists all three tiers with compact facts', () => {
    const rows = planRows();
    expect(rows.map((row) => row.tier)).toEqual(['free', 'standard', 'premium']);
    const standard = rows.find((row) => row.tier === 'standard');
    expect(standard?.priceLabel).toBe('$10.00/mo');
    expect(standard?.limitsLabel).toBe('25k views · 5 widgets · 5 collaborators');
  });
});
