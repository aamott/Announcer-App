import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CollaboratorsResponse, WidgetInvitationView } from '@announceit/types';
import type { Env } from './env.js';
import { CollaborationError } from './collaborators.js';
import worker from './index.js';

const mock = vi.hoisted(() => ({
  review: vi.fn(),
  respond: vi.fn(),
  invite: vi.fn(),
  manage: vi.fn(),
  invitations: vi.fn(),
  summary: vi.fn(),
  legacyInvite: vi.fn(),
  member: vi.fn(),
  pending: vi.fn(),
  accept: vi.fn(),
  acceptLegacy: vi.fn(),
  newRole: vi.fn(),
  remove: vi.fn(),
}));

vi.mock('./invitations.js', () => ({
  reviewInvitation: mock.review,
  respondToInvitation: mock.respond,
  inviteByEmail: mock.invite,
  manageInvitation: mock.manage,
  pendingInvitationForUser: mock.pending,
  acceptInvitationByEmail: mock.accept,
}));
vi.mock('./invitationsStore.js', () => ({
  createInvitationStore: () => ({ list: mock.invitations }),
}));
vi.mock('./collaborators.js', async (original) => ({
  ...(await original<typeof import('./collaborators.js')>()),
  listCollaborators: mock.summary,
  inviteCollaborator: mock.legacyInvite,
  getMembership: mock.member,
  acceptInvite: mock.acceptLegacy,
  changeCollaboratorRole: mock.newRole,
  removeCollaborator: mock.remove,
}));

const env: Env = {
  SUPABASE_URL: 'https://db.test',
  SUPABASE_ANON_KEY: 'anon',
  SUPABASE_SERVICE_ROLE_KEY: 'service',
  STRIPE_SECRET_KEY: 'test',
  ALLOWED_ORIGINS: 'https://dashboard.test',
  PAYG_CENTS_PER_VIEW: '0.05',
  ALLOW_DEV_AUTH: 'true',
  WIDGET_INVITATIONS_ENABLED: 'true',
};
const owner = 'owner-1';
const path = '/widgets/widget-1';
const summary: CollaboratorsResponse = {
  widgetId: 'widget-1',
  collaboratorCount: 0,
  collaboratorLimit: 1,
  canInvite: true,
  collaborators: [],
};
const pending: WidgetInvitationView = {
  id: 'invite-1',
  email: 'recipient@example.test',
  role: 'viewer',
  state: 'pending',
  expiresAt: '2031-03-01T00:00:00Z',
  invitedAt: '2031-02-01T00:00:00Z',
};

function call(
  route: string,
  options: { user?: string; method?: string; body?: object; enabled?: boolean } = {},
) {
  const request = new Request(`https://api.test${route}`, {
    method: options.method ?? (options.body ? 'POST' : 'GET'),
    headers: options.user ? { 'X-Dev-User-Id': options.user } : {},
    ...(options.body ? { body: JSON.stringify(options.body) } : {}),
  });
  return worker.fetch(
    request,
    options.enabled === false ? { ...env, WIDGET_INVITATIONS_ENABLED: 'false' } : env,
  );
}

describe('sharing worker routes', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mock.summary.mockResolvedValue(summary);
    mock.invitations.mockResolvedValue([pending, { ...pending, state: 'expired' }]);
    mock.newRole.mockResolvedValue(summary);
    mock.remove.mockResolvedValue(summary);
  });

  it('reviews links publicly and requires explicit decline confirmation', async () => {
    mock.review.mockResolvedValue({ widgetId: summary.widgetId, viewer: 'anonymous' });
    mock.respond.mockResolvedValue({ widgetId: summary.widgetId });
    const review = await call('/invites/token');
    expect(review.headers.get('Cache-Control')).toBe('no-store');
    expect(mock.review).toHaveBeenCalledWith(env, 'token', null);
    expect((await call('/invites/token/decline', { body: { confirmed: false } })).status).toBe(400);
    expect(mock.respond).not.toHaveBeenCalled();
    const decline = await call('/invites/token/decline', { body: { confirmed: true } });
    await expect(decline.json()).resolves.toEqual({ widgetId: summary.widgetId });
    expect(mock.respond).toHaveBeenCalledWith(env, 'token', null, false);
  });

  it('passes the authenticated actor to acceptance and keeps errors private', async () => {
    mock.respond.mockRejectedValue(
      new CollaborationError('Use the invited account.', 403, 'invitation_wrong_account'),
    );
    const response = await call('/invites/token/accept', { user: owner, body: {} });
    expect(response.status).toBe(403);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    await expect(response.json()).resolves.toMatchObject({ code: 'invitation_wrong_account' });
    expect(mock.respond).toHaveBeenCalledWith(env, 'token', { id: owner, email: null }, true);
  });

  it('keeps legacy collaboration responses while token invitations are disabled', async () => {
    const response = await call(`${path}/collaborators`, { user: owner, enabled: false });
    await expect(response.json()).resolves.toEqual(summary);
    expect(mock.invitations).not.toHaveBeenCalled();
    expect((await call('/invites/token', { enabled: false })).status).toBe(404);
    expect(
      (await call(`${path}/invitations/invite-1/link`, { user: owner, enabled: false })).status,
    ).toBe(404);
    mock.legacyInvite.mockResolvedValue(summary);
    await call(`${path}/collaborators`, {
      user: owner,
      body: { email: 'recipient@example.test', role: 'viewer' },
      enabled: false,
    });
    expect(mock.legacyInvite).toHaveBeenCalledTimes(1);
  });

  it('combines active invitations and membership seats for create and role changes', async () => {
    const body = { email: 'recipient@example.test', role: 'viewer' };
    const response = await call(`${path}/collaborators`, { user: owner, body });
    await expect(response.json()).resolves.toMatchObject({
      collaboratorCount: 1,
      canInvite: false,
    });
    expect(mock.invite).toHaveBeenCalledWith(env, owner, summary.widgetId, body);
    for (const method of ['PATCH', 'DELETE']) {
      const result = await call(`${path}/collaborators/recipient-1`, {
        user: owner,
        method,
        ...(method === 'PATCH' ? { body: { role: 'editor' } } : {}),
      });
      expect(result.ok).toBe(true);
      await expect(result.json()).resolves.toMatchObject({
        invitations: [pending, { ...pending, state: 'expired' }],
      });
    }
  });

  it('returns a private link and refreshes the owner summary after invitation updates', async () => {
    mock.manage
      .mockResolvedValueOnce({ url: 'https://dashboard.test/invite/token' })
      .mockResolvedValueOnce({ updated: true });
    const link = await call(`${path}/invitations/invite-1/link`, { user: owner });
    await expect(link.json()).resolves.toEqual({ url: 'https://dashboard.test/invite/token' });
    const result = await call(`${path}/invitations/invite-1`, {
      user: owner,
      method: 'PATCH',
      body: { role: 'editor' },
    });
    await expect(result.json()).resolves.toMatchObject({ collaboratorCount: 1 });
    expect(mock.manage).toHaveBeenLastCalledWith(
      env,
      owner,
      summary.widgetId,
      'invite-1',
      'role',
      'editor',
    );
  });

  it('keeps legacy review URLs working for verified email invitations', async () => {
    const membership = {
      widgetId: summary.widgetId,
      isOwner: false,
      role: null,
      pending: false,
      accepted: false,
    };
    mock.member.mockResolvedValue(membership);
    mock.pending.mockResolvedValueOnce(pending).mockResolvedValueOnce(null);
    const found = await call(`${path}/membership`, { user: owner });
    await expect(found.json()).resolves.toMatchObject({ pending: true, role: pending.role });
    await expect((await call(`${path}/membership`, { user: owner })).json()).resolves.toEqual(
      membership,
    );
    mock.accept.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    await expect(
      (await call(`${path}/collaborators/accept`, { user: owner, body: {} })).json(),
    ).resolves.toEqual({ accepted: true });
    mock.acceptLegacy.mockResolvedValue({ accepted: true });
    await call(`${path}/collaborators/accept`, { user: owner, body: {} });
    expect(mock.acceptLegacy).toHaveBeenCalledTimes(1);
  });
});
