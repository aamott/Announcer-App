import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { BillingStatus } from '@announceit/types';
import { CapControlsSheet } from './CapControlsSheet.js';

const status: BillingStatus = {
  tier: 'standard',
  status: 'active',
  paygEnabled: false,
  paygAvailable: true,
  paygCentsPerThousand: 75,
  spendingCapCents: 1200,
  includedViews: 25_000,
  viewsThisPeriod: 25_000,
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
    allowanceExhausted: true,
    allowanceRestricted: true,
    spendingCapBlocked: false,
    billableUsageBlocked: true,
  },
  currentPeriodEnd: '2026-12-31T00:00:00Z',
};

function renderSheet(currentStatus: BillingStatus = status, onSave = vi.fn(async () => true)) {
  render(
    <CapControlsSheet open status={currentStatus} busy={false} onClose={vi.fn()} onSave={onSave} />,
  );
  return onSave;
}

describe('CapControlsSheet PAYG controls', () => {
  it('shows the tier rate and early threshold billing terms when available', () => {
    renderSheet();
    expect(screen.getByRole('checkbox', { name: 'Pay as you go' })).toBeInTheDocument();
    expect(screen.getByText(/\$0\.75 per 1,000 views/i)).toBeInTheDocument();
    expect(screen.getByText(/billed earlier when it reaches \$5/i)).toBeInTheDocument();
  });

  it('requires a cap above the plan fee and explicit rate and cap terms before new opt-in', async () => {
    const onSave = renderSheet();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Pay as you go' }));
    const save = screen.getByRole('button', { name: 'Save cap' });
    expect(save).toBeDisabled();
    expect(
      screen.getByRole('checkbox', {
        name: /I agree to pay \$0\.75 per 1,000 overage views/i,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Each widget needs an approved website to accrue overage/),
    ).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Monthly spending cap'), {
      target: { value: '10.00' },
    });
    expect(screen.getByText(/greater than your \$10\.00 plan fee/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('checkbox', { name: /I agree to pay/ }));
    expect(save).toBeDisabled();

    fireEvent.change(screen.getByLabelText('Monthly spending cap'), {
      target: { value: '10.01' },
    });
    expect(save).toBeEnabled();
    fireEvent.click(save);
    await vi.waitFor(() => expect(onSave).toHaveBeenCalledWith(true, 1001, true));
  });

  it('does not require new opt-in terms to update an already enabled PAYG cap', async () => {
    const onSave = renderSheet({ ...status, paygEnabled: true });
    fireEvent.click(screen.getByRole('button', { name: 'Save cap' }));
    await vi.waitFor(() => expect(onSave).toHaveBeenCalledWith(true, 1200, false));
    expect(screen.queryByText(/I agree to pay/)).not.toBeInTheDocument();
  });

  it('keeps standalone cap editing available when the tier has no PAYG', async () => {
    const onSave = renderSheet({
      ...status,
      tier: 'free',
      paygEnabled: false,
      paygAvailable: false,
      spendingCapCents: null,
      baseCents: 0,
      accruedCents: 0,
    });
    expect(screen.queryByRole('checkbox', { name: 'Pay as you go' })).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Monthly spending cap'), {
      target: { value: '5.00' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save cap' }));
    await vi.waitFor(() => expect(onSave).toHaveBeenCalledWith(false, 500, false));
  });
});
