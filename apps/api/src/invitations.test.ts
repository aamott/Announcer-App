import { afterEach, describe, expect, it, vi } from 'vitest';
import type { InvitationReview } from '@announceit/types';
import {
  acceptInvitationByEmail,
  inviteByEmail,
  manageInvitation,
  respondToInvitation,
  reviewInvitation,
} from './invitations.js';
import { CollaborationError } from './collaborators.js';
import { createInvitationStore, type InvitationRecord } from './invitationsStore.js';
import type { Env } from './env.js';

const OWNER = '00000000-0000-4000-8000-000000000001';
const RECIPIENT = '00000000-0000-4000-8000-000000000002';
const OTHER = '00000000-0000-4000-8000-000000000003';
const WIDGET = '10000000-0000-4000-8000-000000000001';
const INVITATION = '20000000-0000-4000-8000-000000000001';
const TOKEN = 'abcdefghijklmnopqrstuvwxyz0123456789ABCDEFG';

const env: Env = {
  SUPABASE_URL: 'https://supabase.example.test',
  SUPABASE_ANON_KEY: 'anon-test',
  SUPABASE_SERVICE_ROLE_KEY: 'service-test',
  STRIPE_SECRET_KEY: 'rk_test_placeholder',
  ALLOWED_ORIGINS: 'https://dashboard.example.test',
  ALLOW_DEV_AUTH: 'false',
  WIDGET_INVITATIONS_ENABLED: 'true',
};

function invitation(overrides: Partial<InvitationRecord> = {}): InvitationRecord {
  return {
    id: INVITATION,
    email: 'recipient@example.com',
    role: 'editor',
    status: 'pending',
    invited_at: '2030-01-01T00:00:00.000Z',
    expires_at: '2030-01-31T00:00:00.000Z',
    token: TOKEN,
    inviter_email: 'owner@example.com',
    inviter_display_name: 'Owner Olive',
    accepted_by: null,
    widgets: { id: WIDGET, name: 'Product updates', owner_id: OWNER },
    ...overrides,
  };
}

function setup(
  options: { row?: InvitationRecord; rpcStatus?: number; acceptedMember?: boolean } = {},
) {
  const row = options.row ?? invitation();
  const requests: Array<{ readonly url: string; readonly init?: RequestInit }> = [];
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = input instanceof Request ? input.url : String(input);
    requests.push(init ? { url, init } : { url });
    const parsed = new URL(url);

    if (parsed.pathname.endsWith('/widget_invitations')) {
      return Response.json([{ ...row, widget_id: WIDGET }]);
    }
    if (parsed.pathname.endsWith('/users')) {
      return Response.json([
        { id: OWNER, email: 'owner@example.com', display_name: 'Owner Olive' },
      ]);
    }
    if (parsed.pathname.endsWith('/widgets')) {
      return Response.json([
        { id: WIDGET, owner_id: OWNER, name: 'Product updates', deleted_at: null },
      ]);
    }
    if (parsed.pathname.endsWith('/widget_collaborators')) {
      return Response.json(options.acceptedMember ? [{ accepted: true }] : []);
    }
    if (parsed.pathname.endsWith('/rpc/create_widget_invitation')) {
      return Response.json([]);
    }
    if (parsed.pathname.endsWith('/rpc/respond_to_widget_invitation')) {
      return Response.json([], { status: options.rpcStatus ?? 200 });
    }
    if (parsed.pathname.endsWith('/rpc/manage_widget_invitation')) {
      if (options.rpcStatus && options.rpcStatus !== 200) {
        return Response.json({ code: 'invitation_resend_cooldown' }, { status: options.rpcStatus });
      }
      return Response.json([]);
    }
    throw new Error(`Unexpected fetch: ${parsed.pathname}`);
  });
  vi.stubGlobal('fetch', fetchMock);
  return { fetchMock, requests, row };
}

function authUser(overrides: Partial<{ id: string; email: string; emailConfirmed: boolean }> = {}) {
  return {
    id: RECIPIENT,
    email: 'recipient@example.com',
    emailConfirmed: true,
    ...overrides,
  };
}

afterEach(() => vi.unstubAllGlobals());

describe('invitation handlers', () => {
  it('shows the invitation role without exposing its token in review or owner list', async () => {
    setup();

    const review = await reviewInvitation(env, TOKEN, authUser());
    expect(review).toMatchObject<Partial<InvitationReview>>({
      widgetName: 'Product updates',
      role: 'editor',
      state: 'pending',
      viewer: 'recipient',
    });
    expect(review).not.toHaveProperty('token');
    expect(JSON.stringify(review)).not.toContain(TOKEN);

    const listed = await createInvitationStore(env).list(WIDGET);
    expect(listed[0]).toMatchObject({ id: INVITATION, role: 'editor', state: 'pending' });
    expect(listed[0]).not.toHaveProperty('token');
    expect(JSON.stringify(listed)).not.toContain(TOKEN);
  });

  it('accepts only for the matching verified email and preserves the invited role', async () => {
    const { requests } = setup();

    await expect(
      respondToInvitation(env, TOKEN, authUser({ id: OTHER, email: 'other@example.com' }), true),
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      respondToInvitation(env, TOKEN, authUser({ emailConfirmed: false }), true),
    ).rejects.toMatchObject({ status: 403 });

    await expect(respondToInvitation(env, TOKEN, authUser(), true)).resolves.toEqual({
      widgetId: WIDGET,
    });
    const mutation = requests.find((request) =>
      request.url.endsWith('/rpc/respond_to_widget_invitation'),
    );
    expect(JSON.parse(String(mutation?.init?.body))).toMatchObject({
      p_invitation_id: INVITATION,
      p_token: TOKEN,
      p_user_id: RECIPIENT,
      p_accept: true,
      p_owner_id: OWNER,
      p_role: 'editor',
    });
  });

  it('hides accepted invites from other accounts and maps a terminal response to unavailable', async () => {
    setup({ row: invitation({ status: 'accepted', accepted_by: RECIPIENT }) });

    await expect(reviewInvitation(env, TOKEN, authUser({ id: OTHER }))).rejects.toMatchObject({
      status: 404,
      code: 'invitation_not_available',
    });

    setup({
      row: invitation({ status: 'revoked' }),
      rpcStatus: 404,
    });
    await expect(respondToInvitation(env, TOKEN, null, false)).rejects.toMatchObject({
      status: 404,
      code: 'invitation_not_available',
    });
  });

  it('requires current access to show a previously accepted invitation', async () => {
    const row = invitation({ status: 'accepted', accepted_by: RECIPIENT });
    setup({ row });
    await expect(reviewInvitation(env, TOKEN, authUser())).rejects.toMatchObject({ status: 404 });

    setup({ row, acceptedMember: true });
    await expect(reviewInvitation(env, TOKEN, authUser())).resolves.toMatchObject({
      state: 'accepted',
    });

    setup({ row: { ...row, widgets: { ...row.widgets, owner_id: RECIPIENT } } });
    await expect(reviewInvitation(env, TOKEN, authUser())).resolves.toMatchObject({
      state: 'accepted',
    });
  });

  it('lets the owner copy or revoke an invite and maps resend limits', async () => {
    const { requests } = setup();

    await expect(manageInvitation(env, OWNER, WIDGET, INVITATION, 'link')).resolves.toEqual({
      url: `https://dashboard.example.test/invite/${TOKEN}`,
    });
    await expect(manageInvitation(env, OWNER, WIDGET, INVITATION, 'revoke')).resolves.toEqual({
      updated: true,
    });
    const revoke = requests.find((request) =>
      request.url.endsWith('/rpc/manage_widget_invitation'),
    );
    expect(JSON.parse(String(revoke?.init?.body))).toMatchObject({
      p_invitation_id: INVITATION,
      p_owner_id: OWNER,
      p_token: TOKEN,
      p_action: 'revoke',
    });

    setup({ rpcStatus: 429 });
    await expect(manageInvitation(env, OWNER, WIDGET, INVITATION, 'resend')).rejects.toMatchObject<
      Partial<CollaborationError>
    >({ status: 429, message: 'Invitation email limit reached. Try again later.' });
  });

  it('creates an invitation for the normalized email and reserves its email notification', async () => {
    const { requests } = setup();

    await inviteByEmail(env, OWNER, WIDGET, { email: ' New.Person@Example.com ', role: 'viewer' });

    const request = requests.find((item) => item.url.endsWith('/rpc/create_widget_invitation'));
    const body = JSON.parse(String(request?.init?.body));
    expect(body).toMatchObject({
      p_widget_id: WIDGET,
      p_owner_id: OWNER,
      p_email: 'new.person@example.com',
      p_role: 'viewer',
    });
    expect(body.p_token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(body.p_notice).toMatchObject({
      userId: null,
      recipientEmail: 'new.person@example.com',
      kind: 'collaboration.invite_sent',
      channel: 'email',
    });
    expect(body.p_notice.payload.email.text).toContain('Review invitation');
    expect(body.p_notice.payload.email.text).toContain(body.p_token);
  });

  it('rotates the expired invite token when the owner resends it', async () => {
    const { requests, row } = setup({
      row: invitation({ expires_at: '2020-01-01T00:00:00.000Z' }),
    });

    await expect(manageInvitation(env, OWNER, WIDGET, INVITATION, 'resend')).resolves.toEqual({
      updated: true,
    });
    const request = requests.find((item) => item.url.endsWith('/rpc/manage_widget_invitation'));
    const body = JSON.parse(String(request?.init?.body));
    expect(body.p_token).toBe(row.token);
    expect(body.p_next_token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(body.p_next_token).not.toBe(row.token);
    expect(body.p_notice.payload.email.text).toContain(body.p_next_token);
  });

  it('validates and updates a pending invitation role without sending email', async () => {
    const { requests } = setup();

    await expect(
      manageInvitation(env, OWNER, WIDGET, INVITATION, 'role', 'owner'),
    ).rejects.toMatchObject({
      status: 400,
      message: 'Invalid collaborator role.',
    });
    await expect(
      manageInvitation(env, OWNER, WIDGET, INVITATION, 'role', 'announcement_manager'),
    ).resolves.toEqual({ updated: true });

    const request = requests.find((item) => item.url.endsWith('/rpc/manage_widget_invitation'));
    expect(JSON.parse(String(request?.init?.body))).toMatchObject({
      p_action: 'role',
      p_role: 'announcement_manager',
      p_notice: null,
    });
  });

  it('lets an anonymous recipient decline and emails the widget owner', async () => {
    const { requests } = setup();

    await expect(respondToInvitation(env, TOKEN, null, false)).resolves.toEqual({
      widgetId: WIDGET,
    });
    const request = requests.find((item) => item.url.endsWith('/rpc/respond_to_widget_invitation'));
    expect(JSON.parse(String(request?.init?.body))).toMatchObject({
      p_invitation_id: INVITATION,
      p_token: TOKEN,
      p_user_id: null,
      p_accept: false,
      p_owner_id: OWNER,
      p_role: 'editor',
      p_notice: {
        userId: OWNER,
        recipientEmail: 'owner@example.com',
        kind: 'collaboration.invite_declined',
      },
    });
  });

  it('bridges legacy widget acceptance only for a verified matching invitation email', async () => {
    const { requests } = setup();

    await expect(
      acceptInvitationByEmail(env, authUser({ emailConfirmed: false }), WIDGET),
    ).resolves.toBe(false);
    expect(requests).toHaveLength(0);

    await expect(acceptInvitationByEmail(env, authUser(), WIDGET)).resolves.toBe(true);
    const request = requests.find((item) => item.url.endsWith('/rpc/respond_to_widget_invitation'));
    expect(JSON.parse(String(request?.init?.body))).toMatchObject({
      p_invitation_id: INVITATION,
      p_token: null,
      p_user_id: RECIPIENT,
      p_accept: true,
      p_owner_id: OWNER,
      p_role: 'editor',
    });
  });
});
