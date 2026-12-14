import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useParams } from 'react-router-dom';
import type { OwnershipTransferView } from '@announceit/types';
import { withSession } from '../test/session.js';

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  invalidateWidgetRoles: vi.fn(),
  subscribeToWidgetRoleInvalidations: vi.fn(() => () => {}),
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
  api: mocks,
}));
vi.mock('../auth/widgetMembershipApi.js', () => ({
  invalidateWidgetRoles: mocks.invalidateWidgetRoles,
  subscribeToWidgetRoleInvalidations: mocks.subscribeToWidgetRoleInvalidations,
}));

const { OwnershipReviewPage } = await import('./OwnershipReviewPage.js');

const pending: OwnershipTransferView = {
  id: 'transfer-1',
  widgetId: 'widget-1',
  widgetName: 'Store announcements',
  recipientId: 'recipient-1',
  viewer: 'recipient',
  state: 'pending',
  expiresAt: '2027-01-01T00:00:00.000Z',
};

function WidgetDestination() {
  const { widgetId } = useParams();
  return <p>Widget destination: {widgetId}</p>;
}

function renderOwnership(view: OwnershipTransferView | null) {
  mocks.get.mockResolvedValue(view);
  const ui = (
    <MemoryRouter initialEntries={['/widgets/widget-1/ownership']}>
      <Routes>
        <Route path="/widgets/:widgetId/ownership" element={<OwnershipReviewPage />} />
        <Route path="/widgets/:widgetId" element={<WidgetDestination />} />
      </Routes>
    </MemoryRouter>
  );
  render(withSession(ui));
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('OwnershipReviewPage', () => {
  it('requires an unchecked billing confirmation before recipient acceptance', async () => {
    mocks.post.mockResolvedValue({ widgetId: pending.widgetId });
    renderOwnership(pending);

    expect(await screen.findByRole('heading', { name: 'Store announcements' })).toBeInTheDocument();
    expect(
      screen.getByText(
        /future view usage and any related billing responsibility move to your account/i,
      ),
    ).toBeInTheDocument();
    const confirmation = screen.getByRole('checkbox');
    expect(confirmation).not.toBeChecked();
    const accept = screen.getByRole('button', { name: 'Accept ownership' });
    expect(accept).toBeDisabled();

    fireEvent.click(confirmation);
    expect(accept).toBeEnabled();
    fireEvent.click(accept);

    expect(await screen.findByText('Widget destination: widget-1')).toBeInTheDocument();
    expect(mocks.post).toHaveBeenCalledWith('/widgets/widget-1/ownership/respond', {
      transferId: 'transfer-1',
      action: 'accept',
      confirmed: true,
    });
    expect(mocks.invalidateWidgetRoles).toHaveBeenCalledExactlyOnceWith();
  });

  it('lets recipients decline after confirmation and shows the resulting state', async () => {
    mocks.post.mockResolvedValue({ widgetId: pending.widgetId });
    renderOwnership(pending);

    fireEvent.click(await screen.findByRole('button', { name: 'Decline transfer' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm decline' }));

    expect(await screen.findByText('This ownership transfer was declined.')).toBeInTheDocument();
    expect(mocks.post).toHaveBeenCalledWith('/widgets/widget-1/ownership/respond', {
      transferId: 'transfer-1',
      action: 'decline',
    });
    expect(mocks.invalidateWidgetRoles).not.toHaveBeenCalled();
  });

  it('shows owner-only cancellation for a pending request', async () => {
    mocks.post.mockResolvedValue({ widgetId: pending.widgetId });
    renderOwnership({ ...pending, viewer: 'owner' });

    expect(await screen.findByText(/invited collaborator has not responded/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Accept ownership' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel transfer request' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel request' }));

    expect(
      await screen.findByText('This ownership transfer request was canceled.'),
    ).toBeInTheDocument();
    expect(mocks.post).toHaveBeenCalledWith('/widgets/widget-1/ownership/respond', {
      transferId: 'transfer-1',
      action: 'cancel',
    });
  });

  it('shows completed states without response controls', async () => {
    renderOwnership({ ...pending, state: 'expired' });
    expect(await screen.findByText('This ownership transfer request expired.')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /accept|decline|cancel/i }),
    ).not.toBeInTheDocument();
  });

  it('links an accepted recipient back to the widget', async () => {
    renderOwnership({ ...pending, state: 'accepted' });
    expect(await screen.findByRole('link', { name: 'Open Store announcements' })).toHaveAttribute(
      'href',
      '/widgets/widget-1',
    );
  });

  it('shows an unavailable state when the API has no request', async () => {
    renderOwnership(null);
    expect(
      await screen.findByRole('heading', { name: 'Ownership request unavailable' }),
    ).toBeInTheDocument();
  });
});
