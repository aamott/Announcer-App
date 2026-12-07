import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { CollaboratorView, CollaboratorsResponse } from '@announceit/types';
import { Sharing, type SharingProps } from './Sharing.js';

const OWNER_ROW: CollaboratorView = {
  userId: 'owner',
  email: 'owner@example.com',
  displayName: 'Owner Olive',
  role: 'owner',
  accepted: true,
  invitedAt: '',
  acceptedAt: null,
  isOwner: true,
};

function makeCollaborator(overrides: Partial<CollaboratorView> = {}): CollaboratorView {
  return {
    userId: 'c1',
    email: 'cole@example.com',
    displayName: 'Cole Rivera',
    role: 'announcement_manager',
    accepted: true,
    invitedAt: '2026-01-01T00:00:00.000Z',
    acceptedAt: '2026-01-02T00:00:00.000Z',
    isOwner: false,
    ...overrides,
  };
}

function makeData(overrides: Partial<CollaboratorsResponse> = {}): CollaboratorsResponse {
  return {
    widgetId: 'w1',
    collaborators: [OWNER_ROW],
    collaboratorCount: 0,
    collaboratorLimit: 5,
    canInvite: true,
    ...overrides,
  };
}

function renderSharing(overrides: Partial<SharingProps> = {}) {
  const props: SharingProps = {
    data: makeData(),
    currentUserId: 'owner',
    onInvite: vi.fn(async () => true),
    onChangeRole: vi.fn(),
    onRemove: vi.fn(),
    ...overrides,
  };
  return { props, ...render(<Sharing {...props} />) };
}

describe('Sharing', () => {
  it('shows the owner first with the plain-language owner label and current-user annotation', () => {
    renderSharing({
      data: makeData({ collaborators: [OWNER_ROW, makeCollaborator()], collaboratorCount: 1 }),
    });

    const rows = screen.getAllByRole('listitem');
    expect(within(rows[0] as HTMLElement).getByText('Owner Olive (you)')).toBeInTheDocument();
    expect(within(rows[0] as HTMLElement).getByText('Widget owner')).toBeInTheDocument();
    expect(within(rows[0] as HTMLElement).queryByRole('combobox')).not.toBeInTheDocument();
  });

  it('shows an empty state when only the owner has access', () => {
    renderSharing();
    expect(screen.getByText('No collaborators yet')).toBeInTheDocument();
  });

  it('defaults invitations to Can manage announcements with capability and exclusion copy', async () => {
    const onInvite = vi.fn(async () => true);
    renderSharing({ onInvite });

    const roleSelect = screen.getByLabelText('Role');
    expect(roleSelect).toHaveDisplayValue('Can manage announcements');
    expect(screen.getByText(/Can create, edit, and delete announcements/)).toBeInTheDocument();
    expect(screen.getByText(/Cannot change design, settings, or people/)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Email address'), {
      target: { value: 'new@example.com' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Invite' }));

    await waitFor(() =>
      expect(onInvite).toHaveBeenCalledWith('new@example.com', 'announcement_manager'),
    );
    await waitFor(() => expect(screen.getByLabelText('Email address')).toHaveValue(''));
  });

  it('submits a deliberately upgraded role and updates the visible access description', async () => {
    const onInvite = vi.fn(async () => true);
    renderSharing({ onInvite });

    fireEvent.change(screen.getByLabelText('Email address'), {
      target: { value: 'editor@example.com' },
    });
    fireEvent.change(screen.getByLabelText('Role'), { target: { value: 'editor' } });

    expect(
      screen.getByText(/Can edit announcements, design, and widget settings/),
    ).toBeInTheDocument();
    expect(screen.getByText(/Cannot manage people or transfer ownership/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Invite' }));
    await waitFor(() => expect(onInvite).toHaveBeenCalledWith('editor@example.com', 'editor'));
  });

  it('keeps the typed email when the server rejects the invitation', async () => {
    const onInvite = vi.fn(async () => false);
    renderSharing({
      onInvite,
      error: 'No AnnounceIt account was found for that email. Ask them to sign up first.',
    });

    fireEvent.change(screen.getByLabelText('Email address'), {
      target: { value: 'missing@example.com' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Invite' }));

    await waitFor(() => expect(onInvite).toHaveBeenCalled());
    expect(screen.getByLabelText('Email address')).toHaveValue('missing@example.com');
    expect(screen.getByText(/No AnnounceIt account was found/)).toBeInTheDocument();
  });

  it('shows the honest seat line and disables inviting at the plan limit', () => {
    renderSharing({
      data: makeData({ collaboratorCount: 1, collaboratorLimit: 1, canInvite: false }),
    });

    expect(screen.getByText(/1 of 1 collaborator seats used/)).toBeInTheDocument();
    expect(screen.getByText(/pending invitations count/i)).toBeInTheDocument();
    expect(screen.getByLabelText('Email address')).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Invite' })).toBeDisabled();
    expect(screen.getByText(/reached your plan/i)).toBeInTheDocument();
  });

  it('renders accepted members and pending invitations together with access, state, and invited date', () => {
    const active = makeCollaborator();
    const pending = makeCollaborator({
      userId: 'p1',
      email: 'pat@example.com',
      displayName: null,
      role: 'viewer',
      accepted: false,
      acceptedAt: null,
    });
    renderSharing({
      data: makeData({ collaborators: [OWNER_ROW, active, pending], collaboratorCount: 2 }),
    });

    expect(screen.getByText(/Can manage announcements · Accepted · Invited/)).toBeInTheDocument();
    expect(screen.getByText(/Can view only · Pending invitation · Invited/)).toBeInTheDocument();
    expect(screen.getAllByText('pat@example.com').length).toBeGreaterThan(0);
    expect(screen.getByText('Pending')).toBeInTheDocument();
  });

  it('does not render deferred resend, cancel, copy-link, expiry, or ownership controls', () => {
    renderSharing({
      data: makeData({
        collaborators: [OWNER_ROW, makeCollaborator({ accepted: false, acceptedAt: null })],
        collaboratorCount: 1,
      }),
    });

    expect(screen.queryByRole('button', { name: /resend/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /cancel/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /copy invite link/i })).not.toBeInTheDocument();
    expect(screen.queryByText(/expires/i)).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /make owner|transfer ownership/i }),
    ).not.toBeInTheDocument();
  });

  it('changes a collaborator role through the plain-language row select', () => {
    const onChangeRole = vi.fn();
    renderSharing({
      onChangeRole,
      data: makeData({ collaborators: [OWNER_ROW, makeCollaborator()], collaboratorCount: 1 }),
    });

    const roleSelect = screen.getByLabelText('Role for Cole Rivera');
    expect(roleSelect).toHaveAttribute('aria-describedby', 'role-description-c1');
    fireEvent.change(roleSelect, {
      target: { value: 'editor' },
    });
    expect(onChangeRole).toHaveBeenCalledWith('c1', 'editor');
  });

  it('requires a second confirmation step before removing an active member', () => {
    const onRemove = vi.fn();
    renderSharing({
      onRemove,
      data: makeData({ collaborators: [OWNER_ROW, makeCollaborator()], collaboratorCount: 1 }),
    });

    fireEvent.click(screen.getByRole('button', { name: 'Remove' }));
    expect(screen.getByText(/access ends immediately/i)).toBeInTheDocument();
    expect(screen.getByText(/Announcements they created remain/i)).toBeInTheDocument();
    expect(onRemove).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Remove' }));
    expect(onRemove).toHaveBeenCalledWith('c1');
  });

  it('uses honest pending-invitation removal copy without calling it cancel or revoke', () => {
    renderSharing({
      data: makeData({
        collaborators: [
          OWNER_ROW,
          makeCollaborator({ accepted: false, acceptedAt: null, displayName: null }),
        ],
        collaboratorCount: 1,
      }),
    });

    fireEvent.click(screen.getByRole('button', { name: 'Remove' }));
    expect(screen.getByText(/Remove this pending invitation/)).toBeInTheDocument();
    expect(screen.getByText(/no longer be able to accept/i)).toBeInTheDocument();
    expect(screen.queryByText(/cancel invitation|revoke invitation/i)).not.toBeInTheDocument();
  });
});
