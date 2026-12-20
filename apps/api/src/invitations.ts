import type {
  AssignableCollaboratorRole,
  InvitationReview,
  InviteCollaboratorRequest,
} from '@announceit/types';
import { isAssignableCollaboratorRole } from '@announceit/types';
import {
  buildInviteAcceptedEmail,
  buildInviteDeclinedEmail,
  buildInviteRevokedEmail,
  buildInviteSentEmail,
  prepareEmailNotification,
  type NotificationRecord,
} from '@announceit/email';
import type { AuthUser } from './auth.js';
import { CollaborationError, inviteConflict } from './collaborators.js';
import { createSupabaseCollaboratorStore, type UserRecord } from './collaboratorsStore.js';
import { createApiEmailDelivery } from './email.js';
import { dashboardUrl, type Env } from './env.js';
import {
  createInvitationStore,
  invitationView,
  type InvitationRecord,
} from './invitationsStore.js';
import { PostgrestError } from './postgrest.js';
import { assertNotTombstoned } from './tombstone.js';

const INVITATION_LIFETIME_MS = 30 * 86_400_000;
const TOKEN_SHAPE = /^[A-Za-z0-9_-]{43}$/;
const UUID_SHAPE = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;
function isInviteEmail(email: string): boolean {
  const [local, domain, extra] = email.split('@');
  return Boolean(
    local &&
    domain?.includes('.') &&
    domain.split('.').every(Boolean) &&
    extra === undefined &&
    !/\s/.test(email),
  );
}

function unavailable() {
  return new CollaborationError('This invitation is unavailable.', 404, 'invitation_not_available');
}

function invalidAccount() {
  return new CollaborationError(
    'Sign in with the verified email on this invitation.',
    403,
    'invitation_wrong_account',
  );
}

export function invitationToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '');
}

function reviewUrl(env: Env, token: string) {
  return `${dashboardUrl(env)}/invite/${token}`;
}

function viewerFor(email: string, user: AuthUser | null): InvitationReview['viewer'] {
  if (!user) return 'anonymous';
  if (user.email?.trim().toLowerCase() !== email) return 'wrong_account';
  return user.emailConfirmed ? 'recipient' : 'unverified';
}

async function findToken(env: Env, token: string) {
  if (!TOKEN_SHAPE.test(token)) throw unavailable();
  const row = await createInvitationStore(env).findByToken(token);
  if (!row) throw unavailable();
  return row;
}

export async function reviewInvitation(
  env: Env,
  token: string,
  user: AuthUser | null,
): Promise<InvitationReview> {
  const row = await findToken(env, token);
  const view = invitationView(row);
  const viewer = viewerFor(row.email, user);
  if (view.state === 'accepted') {
    if (!user || viewer !== 'recipient' || row.accepted_by !== user.id) throw unavailable();
    if (row.widgets.owner_id !== user.id) {
      const member = await createSupabaseCollaboratorStore(env).getCollaborator(
        row.widgets.id,
        user.id,
      );
      if (!member?.accepted) throw unavailable();
    }
  }
  return {
    widgetId: row.widgets.id,
    widgetName: row.widgets.name,
    email: view.email,
    role: view.role,
    state: view.state,
    inviterName: row.inviter_display_name,
    inviterEmail: row.inviter_email,
    invitedAt: view.invitedAt,
    expiresAt: view.expiresAt,
    viewer,
    signedInEmail: user?.email ?? null,
  };
}

function mapInvitationWriteError(error: unknown): never {
  if (error instanceof PostgrestError) {
    if (error.status === 404) throw unavailable();
    if (error.status === 403) throw invalidAccount();
    if (error.status === 409) {
      if (error.body.includes('already_sharing')) {
        throw new CollaborationError('This email already has access or an active invitation.', 409);
      }
      throw new CollaborationError(
        'Sharing changed. Reload and try again.',
        409,
        'invitation_changed',
      );
    }
    if (error.status === 429)
      throw new CollaborationError('Invitation email limit reached. Try again later.', 429);
  }
  throw inviteConflict(error) ?? error;
}

async function deliver(env: Env, notifications: NotificationRecord[]) {
  const send = createApiEmailDelivery(env);
  for (const notification of notifications) {
    try {
      await send(notification);
    } catch (error) {
      console.error('invitation.email.delivery_failed', { notificationId: notification.id, error });
    }
  }
}

function prepareReviewEmail(
  env: Env,
  inviter: UserRecord,
  widgetName: string,
  email: string,
  role: AssignableCollaboratorRole,
  token: string,
  expiresAt: string,
) {
  return prepareEmailNotification({
    userId: null,
    to: email,
    kind: 'collaboration.invite_sent',
    content: buildInviteSentEmail({
      inviterName: inviter.displayName ?? inviter.email,
      inviterEmail: inviter.email,
      widgetName,
      role,
      reviewUrl: reviewUrl(env, token),
      expiresAt,
    }),
  });
}

export async function inviteByEmail(
  env: Env,
  actorId: string,
  widgetId: string,
  body: InviteCollaboratorRequest,
) {
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  if (email.length > 254 || !isInviteEmail(email))
    throw new CollaborationError('Enter a valid email address.', 400);
  if (!isAssignableCollaboratorRole(body.role))
    throw new CollaborationError('Invalid collaborator role.', 400);
  if (!UUID_SHAPE.test(widgetId)) throw new CollaborationError('Widget not found.', 404);

  const members = createSupabaseCollaboratorStore(env);
  const [widget, owner] = await Promise.all([
    members.getWidget(widgetId),
    members.getUserById(actorId),
  ]);
  if (!widget) throw new CollaborationError('Widget not found.', 404);
  assertNotTombstoned(widget);
  if (widget.ownerId !== actorId)
    throw new CollaborationError('Only the owner can manage collaborators.', 403);
  if (!owner) throw new Error('Invitation sender has no profile');

  const token = invitationToken();
  const expiresAt = new Date(Date.now() + INVITATION_LIFETIME_MS).toISOString();
  const notice = prepareReviewEmail(env, owner, widget.name, email, body.role, token, expiresAt);
  const store = createInvitationStore(env);
  try {
    await deliver(
      env,
      await store.create(
        {
          p_widget_id: widgetId,
          p_owner_id: actorId,
          p_email: email,
          p_role: body.role,
          p_token: token,
        },
        notice,
      ),
    );
  } catch (error) {
    mapInvitationWriteError(error);
  }
}

async function respond(
  env: Env,
  row: InvitationRecord,
  token: string | null,
  user: AuthUser | null,
  accept: boolean,
): Promise<{ widgetId: string }> {
  if (accept && !user) throw new CollaborationError('Sign in to accept the invitation.', 401);
  if (accept && viewerFor(row.email, user) !== 'recipient') throw invalidAccount();
  const owner = await createSupabaseCollaboratorStore(env).getUserById(row.widgets.owner_id);
  if (!owner) throw unavailable();
  const notice = prepareEmailNotification({
    userId: owner.id,
    to: owner.email,
    kind: accept ? 'collaboration.invite_accepted' : 'collaboration.invite_declined',
    content: accept
      ? buildInviteAcceptedEmail({
          collaboratorName: row.email,
          widgetName: row.widgets.name,
          role: row.role,
        })
      : buildInviteDeclinedEmail({
          inviteeEmail: row.email,
          widgetName: row.widgets.name,
          role: row.role,
        }),
  });

  try {
    await deliver(
      env,
      await createInvitationStore(env).respond(
        {
          p_invitation_id: row.id,
          p_token: token,
          p_user_id: accept ? (user?.id ?? null) : null,
          p_accept: accept,
          p_owner_id: owner.id,
          p_role: row.role,
        },
        notice,
      ),
    );
  } catch (error) {
    mapInvitationWriteError(error);
  }
  return { widgetId: row.widgets.id };
}

export async function respondToInvitation(
  env: Env,
  token: string,
  user: AuthUser | null,
  accept: boolean,
) {
  return respond(env, await findToken(env, token), token, user, accept);
}

/** Verified sign-ins can still accept invitations reached from the legacy widget link. */
export async function acceptInvitationByEmail(env: Env, user: AuthUser, widgetId: string) {
  if (!user.emailConfirmed || !user.email) return false;
  const row = await createInvitationStore(env).findByEmail(
    widgetId,
    user.email.trim().toLowerCase(),
  );
  if (!row) return false;
  await respond(env, row, null, user, true);
  return true;
}

export async function pendingInvitationForUser(env: Env, user: AuthUser, widgetId: string) {
  if (!user.emailConfirmed || !user.email) return null;
  const row = await createInvitationStore(env).findByEmail(
    widgetId,
    user.email.trim().toLowerCase(),
  );
  if (!row) return null;
  const view = invitationView(row);
  return view.state === 'pending' ? view : null;
}

export async function manageInvitation(
  env: Env,
  actorId: string,
  widgetId: string,
  invitationId: string,
  action: 'link' | 'resend' | 'role' | 'revoke',
  role?: unknown,
) {
  if (!UUID_SHAPE.test(widgetId) || !UUID_SHAPE.test(invitationId)) throw unavailable();
  const store = createInvitationStore(env);
  const row = await store.findForWidget(widgetId, invitationId);
  if (!row) throw unavailable();
  if (row.widgets.owner_id !== actorId)
    throw new CollaborationError('Only the owner can manage collaborators.', 403);
  if (row.status !== 'pending') throw unavailable();
  const expired = invitationView(row).state === 'expired';
  if (action === 'link') {
    if (expired)
      throw new CollaborationError('Resend the expired invitation to create a new link.', 409);
    return { url: reviewUrl(env, row.token) };
  }
  let desiredRole = row.role;
  if (action === 'role') {
    if (!isAssignableCollaboratorRole(role))
      throw new CollaborationError('Invalid collaborator role.', 400);
    desiredRole = role;
  }
  const token = action === 'resend' && expired ? invitationToken() : row.token;
  let notice = null;
  if (action !== 'role') {
    const owner = await createSupabaseCollaboratorStore(env).getUserById(actorId);
    if (!owner) throw unavailable();
    const expiresAt = expired
      ? new Date(Date.now() + INVITATION_LIFETIME_MS).toISOString()
      : row.expires_at;
    notice =
      action === 'resend'
        ? prepareReviewEmail(env, owner, row.widgets.name, row.email, row.role, token, expiresAt)
        : prepareEmailNotification({
            userId: null,
            to: row.email,
            kind: 'collaboration.invite_revoked',
            content: buildInviteRevokedEmail({
              widgetName: row.widgets.name,
              revokedByName: owner.displayName ?? owner.email,
            }),
          });
  }

  try {
    await deliver(
      env,
      await store.manage(
        {
          p_widget_id: widgetId,
          p_invitation_id: invitationId,
          p_owner_id: actorId,
          p_token: row.token,
          p_next_token: token,
          p_action: action,
          p_role: desiredRole,
        },
        notice,
      ),
    );
  } catch (error) {
    mapInvitationWriteError(error);
  }
  return { updated: true };
}
