import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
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

const mockStatus: BillingStatus = {
  tier: 'standard',
  status: 'active',
  paygEnabled: false,
  paygAvailable: true,
  spendingCapCents: null,
  includedViews: 100_000,
  viewsThisPeriod: 25_000,
  baseCents: 900,
  paygCents: 0,
  accruedCents: 900,
  spending: {
    state: 'ok',
    capFraction: null,
    billableUsageBlocked: false,
    thresholdBillingDue: false,
  },
  currentPeriodEnd: '2026-12-31T00:00:00Z',
};

function mockFetchOnceWith(body: BillingStatus) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => ({ ok: true, status: 200, json: async () => body }) as unknown as Response),
  );
}

describe('BillingPage', () => {
  beforeEach(() => {
    mockSupabaseSession();
    mockFetchOnceWith(mockStatus);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('renders subscription, usage, and PAYG for an owner', async () => {
    render(
      <StaticSessionProvider value={makeSession()}>
        <BillingPage />
      </StaticSessionProvider>,
    );

    // Owner sees the panel (default mock session role is owner).
    expect(await screen.findByRole('heading', { name: 'Subscription' })).toBeInTheDocument();
    expect(screen.getByText(/Current plan:/)).toBeInTheDocument();
    expect(screen.getAllByText('standard').length).toBeGreaterThan(0);
    expect(screen.getByRole('heading', { name: 'Usage this period' })).toBeInTheDocument();
    expect(screen.getByText('25,000 / 100,000 views')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Pay as you go' })).toBeInTheDocument();
  });

  it('shows a capped warning when at the spending cap', async () => {
    mockFetchOnceWith({
      ...mockStatus,
      spending: {
        state: 'capped',
        capFraction: 1,
        billableUsageBlocked: true,
        thresholdBillingDue: false,
      },
    });
    render(
      <StaticSessionProvider value={makeSession()}>
        <BillingPage />
      </StaticSessionProvider>,
    );
    expect(await screen.findByText(/Spending cap reached/)).toBeInTheDocument();
  });
});
