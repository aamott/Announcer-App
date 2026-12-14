import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import type { InvitationReview } from '@announceit/types';
import { withSession } from '../test/session.js';

const apiMocks = vi.hoisted(() => ({
  getOptionalAuth: vi.fn(),
  post: vi.fn(),
  postOptionalAuth: vi.fn(),
}));

vi.mock('../api/client.js', () => ({
  ApiError: class ApiError extends Error {
    constructor(
      message: string,
      readonly status: number,
    ) {
      super(message);
    }
  },
  api: apiMocks,
}));

const { InviteReviewPage } = await import('./InviteReviewPage.js');
const { ApiError } = await import('../api/client.js');

const invitation: InvitationReview = {
  widgetId: 'widget-1',
  widgetName: 'Store announcements',
  email: 'invitee@example.com',
  role: 'announcement_manager',
  state: 'pending',
  inviterEmail: 'owner@example.com',
  inviterName: 'Morgan Owner',
  invitedAt: '2026-12-01T00:00:00.000Z',
  expiresAt: '2026-12-31T00:00:00.000Z',
  viewer: 'recipient',
  signedInEmail: 'invitee@example.com',
};

let renderedLocation = '';
let renderedState: unknown;
function LocationProbe() {
  const location = useLocation();
  renderedLocation = location.pathname + location.search;
  renderedState = location.state;
  return null;
}

function renderInvite(
  review: InvitationReview,
  session: Parameters<typeof withSession>[1] = {},
  loadFailure?: Error,
) {
  if (loadFailure) apiMocks.getOptionalAuth.mockRejectedValue(loadFailure);
  else apiMocks.getOptionalAuth.mockResolvedValue(review);
  const ui = (
    <MemoryRouter initialEntries={['/invite/secret-token?source=email']}>
      <LocationProbe />
      <Routes>
        <Route path="/invite/:token" element={<InviteReviewPage />} />
      </Routes>
    </MemoryRouter>
  );
  render(withSession(ui, session));
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('InviteReviewPage', () => {
  it('shows recipient role details and accepts into the shared widget', async () => {
    apiMocks.post.mockResolvedValue({ widgetId: invitation.widgetId });
    renderInvite(invitation);

    expect(await screen.findByText('Morgan Owner')).toBeInTheDocument();
    expect(screen.getByText('Can manage announcements')).toBeInTheDocument();
    expect(screen.getByText(/Cannot change design, settings, or people/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Accept invitation' }));

    await waitFor(() => expect(renderedLocation).toBe('/widgets/widget-1'));
    expect(apiMocks.post).toHaveBeenCalledWith('/invites/secret-token/accept', {});
  });

  it('requires a second explicit confirmation before a signed-out decline', async () => {
    apiMocks.postOptionalAuth.mockResolvedValue({ widgetId: invitation.widgetId });
    renderInvite(
      { ...invitation, viewer: 'anonymous', signedInEmail: null },
      { status: 'unauthenticated' },
    );

    expect(await screen.findByRole('link', { name: 'Sign in to accept' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Create one in a new tab' })).toHaveAttribute(
      'target',
      '_blank',
    );
    expect(screen.queryByRole('button', { name: 'Accept invitation' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Decline invitation' }));
    expect(apiMocks.postOptionalAuth).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Confirm decline' }));

    expect(await screen.findByRole('heading', { name: 'Invitation declined' })).toBeInTheDocument();
    expect(apiMocks.postOptionalAuth).toHaveBeenCalledWith('/invites/secret-token/decline', {
      confirmed: true,
    });
  });

  it('does not allow a wrong account to accept and offers safe sign-in recovery', async () => {
    renderInvite(
      { ...invitation, viewer: 'wrong_account', signedInEmail: 'other@example.com' },
      { user: null },
    );

    expect(
      await screen.findByText(/invitation was sent to invitee@example.com/i),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Accept invitation' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Sign in as invitee@example.com' }));
    await waitFor(() => expect(renderedLocation).toBe('/signin'));
    expect(renderedState).toEqual({ from: '/invite/secret-token?source=email' });
  });

  it.each([
    ['expired', 'Invitation expired'],
    ['revoked', 'Invitation withdrawn'],
    ['declined', 'Invitation declined'],
  ] as const)('renders the %s state without response actions', async (state, title) => {
    renderInvite({ ...invitation, state });
    expect(await screen.findByRole('heading', { name: title })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Accept invitation' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Decline invitation' })).not.toBeInTheDocument();
  });

  it('shows the widget link for an already accepted recipient only', async () => {
    renderInvite({ ...invitation, state: 'accepted', viewer: 'recipient' });
    expect(await screen.findByRole('link', { name: 'Open Store announcements' })).toHaveAttribute(
      'href',
      '/widgets/widget-1',
    );
  });

  it('does not disclose acceptance to another viewer', async () => {
    renderInvite({ ...invitation, state: 'accepted', viewer: 'wrong_account' });
    expect(
      await screen.findByRole('heading', { name: 'Invitation unavailable' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: 'Open Store announcements' }),
    ).not.toBeInTheDocument();
  });

  it('directs an unverified recipient to verify email before accepting', async () => {
    renderInvite({ ...invitation, viewer: 'unverified' }, { status: 'unverified' });
    expect(await screen.findByRole('link', { name: 'Go to email verification' })).toHaveAttribute(
      'href',
      '/verify-email',
    );
    expect(screen.queryByRole('button', { name: 'Accept invitation' })).not.toBeInTheDocument();
  });

  it('uses the same unavailable message for unknown tokens', async () => {
    renderInvite(invitation, {}, new ApiError('not found', 404));
    expect(
      await screen.findByRole('heading', { name: 'Invitation unavailable' }),
    ).toBeInTheDocument();
    expect(screen.getByText(/may have expired or been withdrawn/)).toBeInTheDocument();
    expect(screen.queryByText('Store announcements')).not.toBeInTheDocument();
  });
});
