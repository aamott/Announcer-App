import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { WidgetInvitationView } from '@announceit/types';
import { PendingInvitationsSection } from './PendingInvitationsSection.js';

const pending: WidgetInvitationView = {
  id: 'invite-pending',
  email: 'pending@example.com',
  role: 'editor',
  state: 'pending',
  invitedAt: '2030-01-01T00:00:00.000Z',
  expiresAt: '2030-01-08T00:00:00.000Z',
};

const expired: WidgetInvitationView = {
  ...pending,
  id: 'invite-expired',
  email: 'expired@example.com',
  role: 'viewer',
  state: 'expired',
};

const accepted: WidgetInvitationView = {
  ...pending,
  id: 'invite-accepted',
  email: 'accepted@example.com',
  state: 'accepted',
};

const handlers = {
  onCopyLink: vi.fn(async () => 'https://app.example.com/invite/secret'),
  onResend: vi.fn(),
  onRevoke: vi.fn(),
  onChangeRole: vi.fn(),
};

function renderSection(invitations = [pending, expired, accepted]) {
  return render(<PendingInvitationsSection invitations={invitations} busy={false} {...handlers} />);
}

beforeEach(() => {
  vi.clearAllMocks();
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: { writeText: vi.fn(async () => undefined) },
  });
});

describe('PendingInvitationsSection', () => {
  it('shows pending and expired invitations with copy available only for pending', async () => {
    renderSection();

    expect(screen.getByRole('heading', { name: 'Pending invitations' })).toBeInTheDocument();
    expect(screen.getByText('pending@example.com')).toBeInTheDocument();
    expect(screen.getByText('expired@example.com')).toBeInTheDocument();
    expect(screen.queryByText('accepted@example.com')).not.toBeInTheDocument();
    expect(screen.getByText('Expired')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Copy link' })).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Resend' })).toHaveLength(2);

    fireEvent.click(screen.getByRole('button', { name: 'Copy link' }));

    await waitFor(() => {
      expect(handlers.onCopyLink).toHaveBeenCalledWith('invite-pending');
      expect(navigator.clipboard.writeText).toHaveBeenCalledWith(
        'https://app.example.com/invite/secret',
      );
    });
    expect(await screen.findByRole('status')).toHaveTextContent('Invitation link copied.');
  });

  it('updates a role, resends, and confirms revocation', () => {
    renderSection();

    fireEvent.change(screen.getByLabelText('Role for expired@example.com'), {
      target: { value: 'announcement_manager' },
    });
    expect(handlers.onChangeRole).toHaveBeenCalledWith('invite-expired', 'announcement_manager');

    const expiredRow = screen.getByText('expired@example.com').closest('li');
    if (!expiredRow) throw new Error('Expected expired invitation row');
    fireEvent.click(within(expiredRow).getByRole('button', { name: 'Resend' }));
    expect(handlers.onResend).toHaveBeenCalledWith('invite-expired');
    fireEvent.click(within(expiredRow).getByRole('button', { name: 'Revoke' }));

    const confirmation = screen.getByRole('alertdialog', { name: 'Revoke invitation?' });
    expect(within(confirmation).getByText(/expired@example\.com/)).toBeInTheDocument();
    fireEvent.click(within(confirmation).getByRole('button', { name: 'Revoke invitation' }));
    expect(handlers.onRevoke).toHaveBeenCalledWith('invite-expired');
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });
});
