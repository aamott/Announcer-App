/**
 * ShareSheet integration tests (plan:share-dialog): owner/non-owner gating,
 * mutation wiring through the existing API-worker client functions, server-error
 * honesty, and modal keyboard behavior. Sharing's presentational copy and row
 * rendering are covered in `sharing/Sharing.test.tsx`.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import type {
  CollaboratorView,
  CollaboratorsResponse,
  MembershipView,
  Role,
} from '@announceit/types';
import type { CollaboratorsState } from '../../sharing/sharingApi.js';
import { withSession } from '../../test/session.js';

const sharingMocks = vi.hoisted(() => ({
  useCollaborators: vi.fn(),
  inviteCollaborator: vi.fn(),
  changeCollaboratorRole: vi.fn(),
  removeCollaborator: vi.fn(),
  fetchMembership: vi.fn(),
  acceptInvite: vi.fn(),
}));

vi.mock('../../sharing/sharingApi.js', () => sharingMocks);

const { ShareSheet } = await import('./ShareSheet.js');

const CURRENT_USER_ID = '00000000-0000-0000-0000-000000000001';

const OWNER_ROW: CollaboratorView = {
  userId: CURRENT_USER_ID,
  email: 'owner@example.com',
  displayName: 'Owner Olive',
  role: 'owner',
  accepted: true,
  invitedAt: '',
  acceptedAt: null,
  isOwner: true,
};

const MEMBER_ROW: CollaboratorView = {
  userId: 'member-1',
  email: 'member@example.com',
  displayName: 'Mika Member',
  role: 'announcement_manager',
  accepted: true,
  invitedAt: '2026-01-01T00:00:00.000Z',
  acceptedAt: '2026-01-02T00:00:00.000Z',
  isOwner: false,
};

function makeResponse(overrides: Partial<CollaboratorsResponse> = {}): CollaboratorsResponse {
  return {
    widgetId: 'w1',
    collaborators: [OWNER_ROW, MEMBER_ROW],
    collaboratorCount: 1,
    collaboratorLimit: 5,
    canInvite: true,
    ...overrides,
  };
}

function makeMembership(overrides: Partial<MembershipView> = {}): MembershipView {
  return {
    widgetId: 'w1',
    isOwner: false,
    role: 'editor',
    accepted: true,
    pending: false,
    ...overrides,
  };
}

const applyMock = vi.fn();
let collaboratorsResponse: CollaboratorsResponse;

function renderSheet(role: Role = 'owner', onClose = vi.fn(), onAccepted?: () => void) {
  return render(
    <MemoryRouter>
      {withSession(
        <ShareSheet
          widgetId="w1"
          widgetName="Holiday Sale Banner"
          open
          onClose={onClose}
          {...(onAccepted ? { onAccepted } : {})}
        />,
        { widgetRoles: { w1: role } },
      )}
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  collaboratorsResponse = makeResponse();
  const state: CollaboratorsState = {
    data: collaboratorsResponse,
    loading: false,
    error: null,
    reload: vi.fn(),
    apply: applyMock,
  };
  sharingMocks.useCollaborators.mockReturnValue(state);
  sharingMocks.inviteCollaborator.mockResolvedValue(collaboratorsResponse);
  sharingMocks.changeCollaboratorRole.mockResolvedValue(collaboratorsResponse);
  sharingMocks.removeCollaborator.mockResolvedValue(collaboratorsResponse);
  sharingMocks.fetchMembership.mockResolvedValue(makeMembership());
  sharingMocks.acceptInvite.mockResolvedValue({ accepted: true });
});

describe('ShareSheet owner surface', () => {
  it('opens an accessibly labelled dialog with the widget-scoped sharing explanation', async () => {
    renderSheet();

    const dialog = await screen.findByRole('dialog', { name: 'Share Holiday Sale Banner' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(
      screen.getByText('People can work only on this widget — not your other widgets or billing.'),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Email address')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /settings → lifecycle & danger/i })).toHaveAttribute(
      'href',
      '/widgets/w1/settings',
    );
    expect(screen.queryByRole('button', { name: /resend|copy invite link/i })).toBeNull();
  });

  it('invites through the existing endpoint and applies the returned people list', async () => {
    renderSheet();

    fireEvent.change(await screen.findByLabelText('Email address'), {
      target: { value: 'new@example.com' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Invite' }));

    await waitFor(() =>
      expect(sharingMocks.inviteCollaborator).toHaveBeenCalledWith(
        'w1',
        'new@example.com',
        'announcement_manager',
      ),
    );
    expect(applyMock).toHaveBeenCalledWith(collaboratorsResponse);
    expect(await screen.findByText('Invitation created for new@example.com.')).toBeInTheDocument();
  });

  it('wires the selected collaborator role into the owner invitation action', async () => {
    renderSheet();

    fireEvent.change(await screen.findByLabelText('Email address'), {
      target: { value: 'editor@example.com' },
    });
    fireEvent.change(screen.getByLabelText('Role'), { target: { value: 'editor' } });
    fireEvent.click(screen.getByRole('button', { name: 'Invite' }));

    await waitFor(() =>
      expect(sharingMocks.inviteCollaborator).toHaveBeenCalledWith(
        'w1',
        'editor@example.com',
        'editor',
      ),
    );
  });

  it('keeps the server existing-account failure visible and preserves the email', async () => {
    sharingMocks.inviteCollaborator.mockRejectedValueOnce(
      new Error('No AnnounceIt account was found for that email. Ask them to sign up first.'),
    );
    renderSheet();

    fireEvent.change(await screen.findByLabelText('Email address'), {
      target: { value: 'missing@example.com' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Invite' }));

    expect(await screen.findByText(/No AnnounceIt account was found/)).toBeInTheDocument();
    expect(screen.getByLabelText('Email address')).toHaveValue('missing@example.com');
  });

  it('changes roles through the existing endpoint', async () => {
    renderSheet();

    fireEvent.change(await screen.findByLabelText('Role for Mika Member'), {
      target: { value: 'editor' },
    });

    await waitFor(() =>
      expect(sharingMocks.changeCollaboratorRole).toHaveBeenCalledWith('w1', 'member-1', 'editor'),
    );
    expect(applyMock).toHaveBeenCalledWith(collaboratorsResponse);
  });

  it('removes a member through the existing endpoint after confirmation', async () => {
    renderSheet();

    fireEvent.click(await screen.findByRole('button', { name: 'Remove' }));
    fireEvent.click(screen.getByRole('button', { name: 'Remove' }));

    await waitFor(() =>
      expect(sharingMocks.removeCollaborator).toHaveBeenCalledWith('w1', 'member-1'),
    );
    expect(applyMock).toHaveBeenCalledWith(collaboratorsResponse);
  });

  it('moves focus into the sheet and closes on Escape', async () => {
    const onClose = vi.fn();
    renderSheet('owner', onClose);

    const closeButton = await screen.findByRole('button', { name: 'Close sharing' });
    expect(document.activeElement).toBe(closeButton);

    fireEvent.keyDown(closeButton, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe('ShareSheet role gating', () => {
  it('never renders owner management controls for a non-owner', async () => {
    renderSheet('editor');

    expect(await screen.findByText('Sharing is owner-managed')).toBeInTheDocument();
    expect(screen.queryByLabelText('Email address')).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/role for/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /remove/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /lifecycle & danger/i })).not.toBeInTheDocument();
    expect(sharingMocks.useCollaborators).not.toHaveBeenCalled();
  });

  it('keeps the pending-invitation acceptance path for the invitee without management controls', async () => {
    sharingMocks.fetchMembership.mockResolvedValueOnce(
      makeMembership({ role: 'announcement_manager', accepted: false, pending: true }),
    );
    renderSheet('viewer');

    expect(await screen.findByText('You have a pending invitation')).toBeInTheDocument();
    expect(screen.getByText(/Can manage announcements/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Accept invitation' })).toBeInTheDocument();
    expect(screen.queryByLabelText('Email address')).not.toBeInTheDocument();
  });

  it('accepts the pending invitation and notifies the host so access-gated data can reload', async () => {
    sharingMocks.fetchMembership.mockResolvedValueOnce(
      makeMembership({ role: 'announcement_manager', accepted: false, pending: true }),
    );
    const onAccepted = vi.fn();
    renderSheet('viewer', vi.fn(), onAccepted);

    fireEvent.click(await screen.findByRole('button', { name: 'Accept invitation' }));

    await waitFor(() => expect(sharingMocks.acceptInvite).toHaveBeenCalledWith('w1'));
    expect(onAccepted).toHaveBeenCalledTimes(1);
    expect(
      await screen.findByText('Invitation accepted. Your access is active.'),
    ).toBeInTheDocument();
  });
});
