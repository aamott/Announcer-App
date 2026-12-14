import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { BillingStatus } from '@announceit/types';
import { StaticSessionProvider } from '../auth/SessionContext.js';
import { makeSession } from '../test/session.js';
import { BillingPage } from './BillingPage.js';

// Hoisted so the module mock is installed before the API client imports the
// Supabase accessor. The API client requires a Bearer token, so tests must
// resolve a fake session for the mocked fetch responses to be reached.
const mocks = vi.hoisted(() => ({
  getDashboardSupabase: vi.fn(),
  getSession: vi.fn(),
}));

vi.mock('../auth/supabaseClient.js', () => ({
  getDashboardSupabase: mocks.getDashboardSupabase,
}));

function mockSupabaseSession(): void {
  mocks.getSession.mockResolvedValue({
    data: { session: { access_token: 'test-access-token' } },
    error: null,
  });
  mocks.getDashboardSupabase.mockReturnValue({
    auth: { getSession: mocks.getSession },
  } as unknown as SupabaseClient);
}

const healthyStatus: BillingStatus = {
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

function mockFetchOnceWith(body: BillingStatus) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => ({ ok: true, status: 200, json: async () => body }) as unknown as Response),
  );
}

function mockFetchFailure() {
  vi.stubGlobal(
    'fetch',
    vi.fn(
      async () =>
        ({
          ok: false,
          status: 500,
          json: async () => ({ message: 'boom' }),
        }) as unknown as Response,
    ),
  );
}

function renderPage(initialEntry = '/billing') {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <StaticSessionProvider value={makeSession()}>
        <BillingPage />
      </StaticSessionProvider>
    </MemoryRouter>,
  );
}

function mockBillingApi(
  status: BillingStatus & {
    checkoutAvailable?: boolean;
    checkoutPendingTier?: 'standard' | 'premium' | null;
    hasBillingAccount?: boolean;
  },
) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.endsWith('/billing/status')) return Response.json(status);
    if (url.endsWith('/billing/checkout'))
      return Response.json({ url: 'https://checkout.stripe.com/session' });
    if (url.endsWith('/billing/portal'))
      return Response.json({ url: 'https://billing.stripe.com/session' });
    if (url.endsWith('/billing/payg')) return Response.json(status);
    throw new Error(`Unexpected billing request: ${init?.method ?? 'GET'} ${url}`);
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

describe('BillingPage', () => {
  beforeEach(() => {
    mockSupabaseSession();
    mockFetchOnceWith(healthyStatus);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('renders the cost-control console for an owner', async () => {
    renderPage();
    expect(await screen.findByRole('heading', { name: 'Current period' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Usage this period' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Plan', level: 2 })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Spending controls' })).toBeInTheDocument();
    expect(screen.getByText('12,000')).toBeInTheDocument();
    expect(screen.getAllByText('$10.00').length).toBeGreaterThan(0);
    expect(screen.getByText('Current plan')).toBeInTheDocument();
  });

  it('renders no banner in the healthy state', async () => {
    renderPage();
    await screen.findByRole('heading', { name: 'Current period' });
    expect(screen.queryByText(/spending cap reached/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Approaching your monthly spending cap/)).not.toBeInTheDocument();
  });

  it('shows the canonical warning banner at the 80%+ warning states', async () => {
    mockFetchOnceWith({
      ...healthyStatus,
      accruedCents: 1020,
      paygCents: 20,
      spending: {
        state: 'warn_80',
        capFraction: 0.85,
        billableUsageBlocked: false,
        thresholdBillingDue: false,
      },
    });
    renderPage();
    expect(await screen.findByText('Approaching your monthly spending cap')).toBeInTheDocument();
    expect(screen.getByText(/used \$10\.20 of your \$12\.00 cap \(85%\)/)).toBeInTheDocument();
    expect(
      screen.getByText(/Widgets continue serving unless the cap is reached/),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Adjust cap' })).toBeInTheDocument();
  });

  it('shows the canonical capped banner with best-effort honesty', async () => {
    mockFetchOnceWith({
      ...healthyStatus,
      accruedCents: 1200,
      paygCents: 200,
      spending: {
        state: 'capped',
        capFraction: 1,
        billableUsageBlocked: true,
        thresholdBillingDue: false,
      },
      servingRestriction: {
        allowanceExhausted: false,
        allowanceRestricted: false,
        spendingCapBlocked: true,
        billableUsageBlocked: true,
      },
    });
    renderPage();
    expect(await screen.findByText('Monthly spending cap reached')).toBeInTheDocument();
    expect(screen.getAllByText(/Enforcement is best-effort/).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('button', { name: 'Raise spending cap' }).length).toBeGreaterThan(0);
    expect(screen.getByText(/not a guarantee/)).toBeInTheDocument();
  });

  it('explains allowance restriction without offering a money-cap raise as the fix', async () => {
    mockFetchOnceWith({
      ...healthyStatus,
      paygEnabled: false,
      viewsThisPeriod: 25_000,
      servingRestriction: {
        allowanceExhausted: true,
        allowanceRestricted: true,
        spendingCapBlocked: false,
        billableUsageBlocked: true,
      },
    });
    renderPage();
    expect(await screen.findByText('Monthly view allowance reached')).toBeInTheDocument();
    expect(screen.getByText(/25,000 included monthly views/)).toBeInTheDocument();
    expect(
      screen.getByText(/Reaching the included allowance pauses additional billable serving/),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Raise spending cap' })).not.toBeInTheDocument();
  });

  it('NEVER renders a restricted or cap warning when billing fails to load', async () => {
    mockFetchFailure();
    renderPage();
    expect(await screen.findByText('Billing information is unavailable')).toBeInTheDocument();
    expect(screen.getByText(/No billing changes were made/)).toBeInTheDocument();
    expect(screen.queryByText(/spending cap/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/[Rr]estricted/)).not.toBeInTheDocument();
  });

  it('prioritizes payment failure over cap state and offers portal recovery', async () => {
    mockFetchOnceWith({
      ...healthyStatus,
      status: 'past_due',
      hasBillingAccount: true,
      spending: {
        state: 'capped',
        capFraction: 1,
        billableUsageBlocked: true,
        thresholdBillingDue: false,
      },
    });
    renderPage();
    expect((await screen.findAllByText('Payment failed')).length).toBeGreaterThan(0);
    expect(screen.queryByText('Monthly spending cap reached')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Update payment method' })).toBeInTheDocument();
  });

  it('renders no fake payment-method or invoice data', async () => {
    renderPage();
    await screen.findByRole('heading', { name: 'Current period' });
    expect(screen.queryByText(/Visa|••••/)).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Invoices' })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Payment method' })).not.toBeInTheDocument();
    expect(screen.queryByText(/[Pp]rojected/)).not.toBeInTheDocument();
  });

  it('explains factually on the free tier why there is nothing to cap, without PAYG or upsell copy', async () => {
    mockFetchOnceWith({
      ...healthyStatus,
      tier: 'free',
      paygEnabled: false,
      paygAvailable: false,
      spendingCapCents: null,
      includedViews: 1_000,
      baseCents: 0,
      accruedCents: 0,
      spending: {
        state: 'ok',
        capFraction: null,
        billableUsageBlocked: false,
        thresholdBillingDue: false,
      },
    });
    renderPage();
    expect(
      await screen.findByText('The Free plan has no monthly charges, so there is nothing to cap.'),
    ).toBeInTheDocument();
    // Decision 4 (ruled): PAYG simply is not visible — no references, no upsell.
    expect(screen.queryByText(/pay as you go/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Upgrade to .* continue serving/i)).not.toBeInTheDocument();
  });

  it('shows PAYG controls and figures when the API reports tier availability', async () => {
    renderPage();
    await screen.findByRole('heading', { name: 'Spending controls' });
    expect(screen.getByText('Pay as you go')).toBeInTheDocument();
    expect(screen.getByText('Monthly spending cap')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Edit controls' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Edit controls' }));
    expect(await screen.findByRole('checkbox', { name: 'Pay as you go' })).toBeInTheDocument();
    expect(screen.getByText(/\$0\.75 per 1,000 views/i)).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Adjust spending cap' }).length).toBeGreaterThan(
      0,
    );
  });

  it('hides PAYG controls when unavailable while preserving independent cap editing', async () => {
    mockBillingApi({ ...healthyStatus, paygAvailable: false, paygEnabled: false });
    renderPage();
    const adjust = await screen.findAllByRole('button', { name: 'Adjust spending cap' });
    const first = adjust[0];
    if (!first) throw new Error('expected an Adjust spending cap button');
    fireEvent.click(first);
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    expect(screen.getByLabelText('Monthly spending cap')).toBeInTheDocument();
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
    expect(screen.queryByText(/pay as you go/i)).not.toBeInTheDocument();
  });

  it('sends explicit terms acceptance only when enabling PAYG', async () => {
    const fetchMock = mockBillingApi({ ...healthyStatus, paygEnabled: false });
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Edit controls' }));
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Pay as you go' }));
    const save = screen.getByRole('button', { name: 'Save cap' });
    expect(save).toBeDisabled();
    fireEvent.click(screen.getByRole('checkbox', { name: /I agree to pay/ }));
    fireEvent.click(save);

    await vi.waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringMatching(/\/billing\/payg$/),
        expect.objectContaining({
          method: 'POST',
          body: JSON.stringify({
            enabled: true,
            spendingCapCents: 1200,
            acceptTerms: true,
          }),
        }),
      ),
    );
  });

  it('does not send terms acceptance when saving a standalone cap', async () => {
    const fetchMock = mockBillingApi({ ...healthyStatus, paygEnabled: false });
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Edit controls' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save cap' }));

    await vi.waitFor(() => {
      const paygRequest = fetchMock.mock.calls.find(([input]) =>
        String(input).endsWith('/billing/payg'),
      );
      expect(paygRequest?.[1]).toEqual(
        expect.objectContaining({
          method: 'POST',
          body: JSON.stringify({ enabled: false, spendingCapCents: 1200 }),
        }),
      );
    });
  });

  it('confirms plan changes in a real dialog, never window.confirm', async () => {
    const confirmSpy = vi.spyOn(window, 'confirm');
    renderPage();
    const upgradeButtons = await screen.findAllByRole('button', { name: 'Upgrade' });
    const first = upgradeButtons[0];
    if (!first) throw new Error('expected an Upgrade button');
    fireEvent.click(first);
    expect(await screen.findByText('Upgrade to Premium?')).toBeInTheDocument();
    expect(screen.getByText(/Stripe calculates any proration/)).toBeInTheDocument();
    expect(confirmSpy).not.toHaveBeenCalled();
    confirmSpy.mockRestore();
  });

  it('opens the cap controls sheet from the hero action', async () => {
    mockBillingApi({ ...healthyStatus, paygAvailable: false });
    renderPage();
    const adjust = await screen.findAllByRole('button', { name: 'Adjust spending cap' });
    const first = adjust[0];
    if (!first) throw new Error('expected an Adjust spending cap button');
    fireEvent.click(first);
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText(/best-effort protection, not a guarantee/)).toBeInTheDocument();
  });

  it('confirms first purchase and starts hosted checkout', async () => {
    const fetchMock = mockBillingApi({
      ...healthyStatus,
      tier: 'free',
      status: 'active',
      paygEnabled: false,
      paygAvailable: false,
      spendingCapCents: null,
      includedViews: 1_000,
      baseCents: 0,
      accruedCents: 0,
    });
    const originalLocation = Object.getOwnPropertyDescriptor(window, 'location');
    const assign = vi.fn();
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: { ...window.location, assign },
    });
    try {
      renderPage();
      const choosePlan = await screen.findAllByRole('button', { name: 'Choose plan' });
      fireEvent.click(choosePlan[0]!);
      expect(
        await screen.findByRole('button', { name: 'Continue to checkout' }),
      ).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Continue to checkout' }));
      await vi.waitFor(() =>
        expect(assign).toHaveBeenCalledWith('https://checkout.stripe.com/session'),
      );
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringMatching(/\/billing\/checkout$/),
        expect.objectContaining({ method: 'POST', body: JSON.stringify({ tier: 'standard' }) }),
      );
    } finally {
      if (originalLocation) Object.defineProperty(window, 'location', originalLocation);
    }
  });

  it('resumes only the pending checkout tier and shows automatic expiry guidance', async () => {
    const fetchMock = mockBillingApi({
      ...healthyStatus,
      tier: 'free',
      checkoutPendingTier: 'standard',
    });
    const originalLocation = Object.getOwnPropertyDescriptor(window, 'location');
    const assign = vi.fn();
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: { ...window.location, assign },
    });
    try {
      renderPage();
      const resume = await screen.findByRole('button', { name: 'Resume checkout' });
      expect(screen.getByText(/checkout session expires automatically/i)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Choose plan' })).toBeDisabled();
      fireEvent.click(resume);
      await vi.waitFor(() =>
        expect(assign).toHaveBeenCalledWith('https://checkout.stripe.com/session'),
      );
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringMatching(/\/billing\/checkout$/),
        expect.objectContaining({ method: 'POST', body: JSON.stringify({ tier: 'standard' }) }),
      );
    } finally {
      if (originalLocation) Object.defineProperty(window, 'location', originalLocation);
    }
  });

  it('opens the billing portal for an account with a failed payment', async () => {
    const fetchMock = mockBillingApi({
      ...healthyStatus,
      status: 'past_due',
      hasBillingAccount: true,
    });
    const originalLocation = Object.getOwnPropertyDescriptor(window, 'location');
    const assign = vi.fn();
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: { ...window.location, assign },
    });
    try {
      renderPage();
      expect(
        await screen.findByText(/Update your payment method to keep the paid plan active/),
      ).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Update payment method' }));
      await vi.waitFor(() =>
        expect(assign).toHaveBeenCalledWith('https://billing.stripe.com/session'),
      );
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringMatching(/\/billing\/portal$/),
        expect.objectContaining({ method: 'POST', body: '{}' }),
      );
    } finally {
      if (originalLocation) Object.defineProperty(window, 'location', originalLocation);
    }
  });

  it('hides billing actions and explains when hosted checkout is unavailable', async () => {
    mockBillingApi({
      ...healthyStatus,
      tier: 'free',
      checkoutAvailable: false,
      hasBillingAccount: true,
    });
    renderPage();
    expect(
      await screen.findByText('Online checkout is temporarily unavailable.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Manage billing' })).not.toBeInTheDocument();
    for (const button of screen.getAllByRole('button', { name: 'Choose plan' })) {
      expect(button).toBeDisabled();
    }
  });

  it('loads billing once after Checkout and can refresh manually while payment is pending', async () => {
    const fetchMock = mockBillingApi({ ...healthyStatus, tier: 'free', baseCents: 0 });
    renderPage('/billing?checkout=success');
    expect(
      await screen.findByText('Waiting for Stripe to confirm your payment'),
    ).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Refresh billing status' }));
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
  });

  it('loads billing once after leaving Checkout', async () => {
    const fetchMock = mockBillingApi(healthyStatus);
    renderPage('/billing?checkout=cancel');
    expect(await screen.findByText(/You left Checkout/)).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
