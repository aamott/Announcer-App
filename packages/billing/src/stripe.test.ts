import { describe, expect, it } from 'vitest';
import type Stripe from 'stripe';
import { THRESHOLD_BILLING_CENTS } from '@announceit/types';
import { runThresholdBilling } from './stripe.js';

const unusedStripe = {} as unknown as Stripe;

describe('runThresholdBilling input validation', () => {
  it('rejects malformed cent amounts before any Stripe call', async () => {
    for (const unbilledCents of [
      Number.NaN,
      Number.POSITIVE_INFINITY,
      -1,
      THRESHOLD_BILLING_CENTS + 0.5,
    ]) {
      await expect(
        runThresholdBilling(unusedStripe, {
          customerId: 'cus_test',
          unbilledCents,
          description: 'PAYG usage',
        }),
      ).rejects.toThrow('non-negative integer');
    }
  });

  it('does not bill valid amounts below the threshold', async () => {
    await expect(
      runThresholdBilling(unusedStripe, {
        customerId: 'cus_test',
        unbilledCents: THRESHOLD_BILLING_CENTS - 1,
        description: 'PAYG usage',
      }),
    ).resolves.toEqual({ triggered: false, invoice: null });
  });
});
