import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AdminLookupResponse } from '@announceit/types';
import { AdminLookupError } from '../api/adminLookup.js';
import { LookupPanel } from './LookupPanel.js';

const mocks = vi.hoisted(() => ({ adminLookup: vi.fn() }));

vi.mock('../api/adminLookup.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../api/adminLookup.js')>();
  return { ...actual, adminLookup: mocks.adminLookup };
});

vi.mock('../auth/AdminSessionContext.js', () => ({
  useAdminSession: () => ({ accessToken: 'admin-access-token' }),
}));

const groupedResponse: AdminLookupResponse = {
  query: 'owner',
  results: [
    {
      kind: 'user',
      id: 'user-1',
      email: 'owner@example.com',
      displayName: 'Owner Olive',
      emailVerified: true,
      isAdmin: true,
      createdAt: '2026-01-01T00:00:00Z',
    },
    {
      kind: 'widget',
      id: 'widget-1',
      ownerId: 'user-1',
      ownerEmail: 'owner@example.com',
      name: 'Homepage banner',
      type: 'announcement',
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-02T00:00:00Z',
    },
    {
      kind: 'subscription',
      id: 'subscription-1',
      userId: 'user-1',
      userEmail: 'owner@example.com',
      tier: 'standard',
      status: 'past_due',
      stripeSubscriptionId: 'sub_123',
      stripeCustomerId: 'cus_123',
      paygEnabled: true,
      spendingCapCents: 1200,
      currentPeriodEnd: '2026-02-01T00:00:00Z',
    },
  ],
};

function submitSearch(query: string) {
  fireEvent.change(screen.getByLabelText('Search query'), { target: { value: query } });
  fireEvent.click(screen.getByRole('button', { name: 'Search' }));
}

describe('LookupPanel', () => {
  beforeEach(() => {
    mocks.adminLookup.mockReset();
  });

  it('caps the search input at the API query length limit', () => {
    render(<LookupPanel />);
    expect(screen.getByLabelText('Search query')).toHaveAttribute('maxlength', '200');
  });

  it('does not query the API for blank or one-character input', () => {
    mocks.adminLookup.mockResolvedValue({ query: '', results: [] });
    render(<LookupPanel />);

    expect(screen.getByRole('button', { name: 'Search' })).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Search query'), { target: { value: ' a ' } });
    expect(screen.getByRole('button', { name: 'Search' })).toBeDisabled();
    expect(mocks.adminLookup).not.toHaveBeenCalled();
  });

  it('trims the query and renders grouped user, widget, and subscription results', async () => {
    mocks.adminLookup.mockResolvedValue(groupedResponse);
    render(<LookupPanel />);
    submitSearch('  owner  ');

    expect(await screen.findByRole('heading', { name: 'Users' })).toBeInTheDocument();
    expect(mocks.adminLookup).toHaveBeenCalledWith('owner', 'admin-access-token');
    expect(screen.getByRole('heading', { name: 'Widgets' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Subscriptions' })).toBeInTheDocument();
    expect(screen.getByText('Owner Olive')).toBeInTheDocument();
    expect(screen.getByText('Admin')).toBeInTheDocument();
    expect(screen.getByText('Homepage banner')).toBeInTheDocument();
    expect(screen.getByText('past_due')).toBeInTheDocument();
    expect(screen.getByText('$12.00')).toBeInTheDocument();
  });

  it('shows an empty-results state', async () => {
    mocks.adminLookup.mockResolvedValue({ query: 'missing', results: [] });
    render(<LookupPanel />);
    submitSearch('missing');

    expect(await screen.findByText('No results')).toBeInTheDocument();
    expect(
      screen.getByText('No users, widgets, or subscriptions matched "missing".'),
    ).toBeInTheDocument();
  });

  it('surfaces admin lookup API errors', async () => {
    mocks.adminLookup.mockRejectedValue(new AdminLookupError('Admin access required.', 403));
    render(<LookupPanel />);
    submitSearch('owner');

    expect(await screen.findByText('Admin access required.')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Users' })).not.toBeInTheDocument();
  });
});
