import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CollaboratorsResponse } from '@announceit/types';

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  patch: vi.fn(),
  del: vi.fn(),
  fetchWidgetMembership: vi.fn(),
  invalidateWidgetRoles: vi.fn(),
}));

vi.mock('../api/client.js', () => ({
  api: { get: mocks.get, post: mocks.post, patch: mocks.patch, del: mocks.del },
}));
vi.mock('../auth/widgetMembershipApi.js', () => ({
  fetchWidgetMembership: mocks.fetchWidgetMembership,
  invalidateWidgetRoles: mocks.invalidateWidgetRoles,
}));

const {
  acceptInvite,
  changeCollaboratorRole,
  fetchCollaborators,
  fetchInvitationLink,
  fetchMembership,
  inviteCollaborator,
  manageInvitation,
  removeCollaborator,
  transferOwnership,
  useCollaborators,
} = await import('./sharingApi.js');

const response: CollaboratorsResponse = {
  widgetId: 'w/1',
  collaborators: [],
  collaboratorCount: 0,
  collaboratorLimit: 5,
  canInvite: true,
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.get.mockResolvedValue(response);
  mocks.post.mockResolvedValue(response);
  mocks.patch.mockResolvedValue(response);
  mocks.del.mockResolvedValue(response);
  mocks.fetchWidgetMembership.mockResolvedValue({
    widgetId: 'w/1',
    isOwner: false,
    role: 'viewer',
    accepted: true,
    pending: false,
  });
});

describe('sharing API requests', () => {
  it('encodes widget and user identifiers in list and member requests', async () => {
    await fetchCollaborators('w/1');
    await changeCollaboratorRole('w/1', 'user/2', 'viewer');
    await removeCollaborator('w/1', 'user/2');

    expect(mocks.get).toHaveBeenCalledWith('/widgets/w%2F1/collaborators');
    expect(mocks.patch).toHaveBeenCalledWith('/widgets/w%2F1/collaborators/user%2F2', {
      role: 'viewer',
    });
    expect(mocks.del).toHaveBeenCalledWith('/widgets/w%2F1/collaborators/user%2F2');
  });

  it('sends invitations and handles resend, revoke, and role updates', async () => {
    await inviteCollaborator('w1', 'person@example.com', 'editor');
    await manageInvitation('w1', 'invite/1', 'resend');
    await manageInvitation('w1', 'invite/1', 'revoke');
    await manageInvitation('w1', 'invite/1', 'role', 'viewer');

    expect(mocks.post).toHaveBeenCalledWith('/widgets/w1/collaborators', {
      email: 'person@example.com',
      role: 'editor',
    });
    expect(mocks.post).toHaveBeenCalledWith('/widgets/w1/invitations/invite%2F1/resend');
    expect(mocks.del).toHaveBeenCalledWith('/widgets/w1/invitations/invite%2F1');
    expect(mocks.patch).toHaveBeenCalledWith('/widgets/w1/invitations/invite%2F1', {
      role: 'viewer',
    });
  });

  it('returns invitation links and membership through their respective clients', async () => {
    mocks.get.mockResolvedValueOnce({ url: 'https://example.test/invite' });
    await expect(fetchInvitationLink('w1', 'invite1')).resolves.toBe('https://example.test/invite');
    await expect(fetchMembership('w/1')).resolves.toMatchObject({ widgetId: 'w/1' });

    expect(mocks.get).toHaveBeenNthCalledWith(1, '/widgets/w1/invitations/invite1/link');
    expect(mocks.fetchWidgetMembership).toHaveBeenCalledWith('w/1');
  });

  it('invalidates role assignments after acceptance and completed ownership transfer', async () => {
    mocks.post.mockResolvedValueOnce({ accepted: true });
    await acceptInvite('w1');
    expect(mocks.invalidateWidgetRoles).toHaveBeenCalledTimes(1);

    mocks.post.mockResolvedValueOnce(response);
    await transferOwnership('w1', 'new-owner');
    expect(mocks.post).toHaveBeenLastCalledWith('/widgets/w1/ownership', {
      newOwnerUserId: 'new-owner',
      confirmed: true,
    });
    expect(mocks.invalidateWidgetRoles).toHaveBeenCalledTimes(2);

    mocks.post.mockResolvedValueOnce({ id: 'transfer1', state: 'pending' });
    await transferOwnership('w1', 'new-owner');
    expect(mocks.invalidateWidgetRoles).toHaveBeenCalledTimes(2);
  });
});

describe('useCollaborators', () => {
  it('loads on mount, reloads on demand, and applies updated data', async () => {
    const { result } = renderHook(() => useCollaborators('w1'));
    await waitFor(() => expect(result.current).toMatchObject({ data: response, loading: false }));
    expect(mocks.get).toHaveBeenCalledWith('/widgets/w1/collaborators');

    const updated = { ...response, collaboratorCount: 1 };
    mocks.get.mockResolvedValueOnce(updated);
    act(() => result.current.reload());
    await waitFor(() => expect(result.current.data).toEqual(updated));

    const applied = { ...response, collaboratorCount: 2 };
    act(() => result.current.apply(applied));
    expect(result.current.data).toEqual(applied);
  });

  it('reports a load failure and can recover on reload', async () => {
    mocks.get.mockRejectedValueOnce(new Error('Server unavailable'));
    const { result } = renderHook(() => useCollaborators('w1'));
    await waitFor(() =>
      expect(result.current).toMatchObject({
        data: null,
        loading: false,
        error: 'Server unavailable',
      }),
    );

    act(() => result.current.reload());
    await waitFor(() => expect(result.current).toMatchObject({ data: response, error: null }));
  });
});
