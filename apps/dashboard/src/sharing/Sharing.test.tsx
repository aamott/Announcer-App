import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import type { CollaboratorsResponse } from '@announceit/types';
import { Sharing, type SharingProps } from './Sharing.js';

const OWNER_ROW = {
  userId: 'owner',
  email: 'owner@example.com',
  displayName: 'Owner Olive',
  role: 'owner' as const,
  accepted: true,
  invitedAt: '',
  acceptedAt: null,
  isOwner: true,
};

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
    onInvite: vi.fn(),
    onChangeRole: vi.fn(),
    onRemove: vi.fn(),
    onTransfer: vi.fn(),
    ...overrides,
  };
  return { props, ...render(<Sharing {...props} />) };
}

describe('Sharing', () => {
  it('shows the owner row and an empty state when there are no collaborators', () => {
    renderSharing();
    expect(screen.getByText('Owner Olive')).toBeInTheDocument();
    expect(screen.getByText('Owner')).toBeInTheDocument();
    expect(screen.getByText('No collaborators yet')).toBeInTheDocument();
  });

  it('submits the invite form with the chosen email and role', () => {
    const onInvite = vi.fn();
    renderSharing({ onInvite });

    fireEvent.change(screen.getByLabelText('Email address'), {
      target: { value: 'new@example.com' },
    });
    fireEvent.change(screen.getByLabelText('Role'), { target: { value: 'editor' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send invite' }));

    expect(onInvite).toHaveBeenCalledWith('new@example.com', 'editor');
  });

  it('disables inviting and warns when the collaborator limit is reached', () => {
    renderSharing({
      data: makeData({ collaboratorCount: 1, collaboratorLimit: 1, canInvite: false }),
    });
    expect(screen.getByLabelText('Email address')).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Send invite' })).toBeDisabled();
    expect(screen.getByText(/reached your plan/i)).toBeInTheDocument();
  });

  it('renders pending invites and role/remove/transfer controls', () => {
    const collaborator = {
      userId: 'c1',
      email: 'cole@example.com',
      displayName: 'Cole',
      role: 'viewer' as const,
      accepted: false,
      invitedAt: '2026-01-01T00:00:00.000Z',
      acceptedAt: null,
      isOwner: false,
    };
    renderSharing({
      data: makeData({ collaborators: [OWNER_ROW, collaborator], collaboratorCount: 1 }),
    });

    expect(screen.getByText('Cole')).toBeInTheDocument();
    expect(screen.getByText('Pending invite')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Make owner' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Remove' })).toBeInTheDocument();
  });

  it('changes a collaborator role through the row select', () => {
    const onChangeRole = vi.fn();
    const collaborator = {
      userId: 'c1',
      email: 'cole@example.com',
      displayName: 'Cole',
      role: 'viewer' as const,
      accepted: true,
      invitedAt: '2026-01-01T00:00:00.000Z',
      acceptedAt: '2026-01-02T00:00:00.000Z',
      isOwner: false,
    };
    renderSharing({
      onChangeRole,
      data: makeData({ collaborators: [OWNER_ROW, collaborator], collaboratorCount: 1 }),
    });

    fireEvent.change(screen.getByLabelText('Role for Cole'), { target: { value: 'editor' } });
    expect(onChangeRole).toHaveBeenCalledWith('c1', 'editor');
  });

  it('requires confirmation before transferring ownership', () => {
    const onTransfer = vi.fn();
    const collaborator = {
      userId: 'c1',
      email: 'cole@example.com',
      displayName: 'Cole',
      role: 'editor' as const,
      accepted: true,
      invitedAt: '2026-01-01T00:00:00.000Z',
      acceptedAt: '2026-01-02T00:00:00.000Z',
      isOwner: false,
    };
    renderSharing({
      onTransfer,
      data: makeData({ collaborators: [OWNER_ROW, collaborator], collaboratorCount: 1 }),
    });

    // First click arms the confirmation; transfer only fires after confirming.
    fireEvent.click(screen.getByRole('button', { name: 'Make owner' }));
    expect(onTransfer).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Transfer ownership' }));
    expect(onTransfer).toHaveBeenCalledWith('c1');
  });
});
