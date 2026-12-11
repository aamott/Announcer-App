/**
 * Post-commit collaboration notification orchestration.
 *
 * These helpers run after the authorizing mutation has already committed. A
 * notification-pipeline failure is logged rather than surfaced as a mutation
 * failure; the durable notification row/retry lifecycle is owned by
 * `@announceit/email`.
 */
import type { AssignableCollaboratorRole, Role } from '@announceit/types';
import type { EmailService } from '@announceit/email';
import type { CollaboratorStore, UserRecord, WidgetRecord } from './collaboratorsStore.js';

/** Store/email surface needed by collaboration notifications. */
export interface CollaboratorNotificationDeps {
  readonly store: Pick<CollaboratorStore, 'getUserById'>;
  readonly email: EmailService;
  /** Dashboard base URL used to build the invite accept link. */
  readonly dashboardUrl: string;
}

/** A user's best display name for copy, falling back to their email. */
function nameOf(user: UserRecord): string {
  return user.displayName ?? user.email;
}

/**
 * Post-commit notification isolation: once a collaboration mutation has
 * committed, notification-pipeline failures are logged rather than surfaced as
 * mutation failures.
 */
async function notifyPostCommit(label: string, send: () => Promise<void>): Promise<void> {
  try {
    await send();
  } catch (err) {
    console.error(`${label} notification failed after committed mutation`, err);
  }
}

function fallbackName(user: UserRecord | null | undefined, fallback: string): string {
  return user ? nameOf(user) : fallback;
}

async function recipientAndActor(
  deps: CollaboratorNotificationDeps,
  recipientId: string,
  actorId: string,
): Promise<readonly [UserRecord | null, UserRecord | null]> {
  return Promise.all([deps.store.getUserById(recipientId), deps.store.getUserById(actorId)]);
}

/** Notifies a pending invitee. No-ops when email is not configured. */
export async function notifyInviteSent(
  deps: CollaboratorNotificationDeps,
  input: {
    readonly actorId: string;
    readonly widget: WidgetRecord;
    readonly invitee: UserRecord;
    readonly role: AssignableCollaboratorRole;
  },
): Promise<void> {
  await notifyPostCommit('invite-sent', async () => {
    const inviter = await deps.store.getUserById(input.actorId);
    await deps.email.sendInviteSent({
      userId: input.invitee.id,
      to: input.invitee.email,
      inviterName: fallbackName(inviter, 'A teammate'),
      widgetName: input.widget.name,
      role: input.role,
      acceptUrl: `${deps.dashboardUrl}/widgets/${input.widget.id}/sharing`,
    });
  });
}

/**
 * Notifies an active member of a role change. Pending memberships have no
 * access consequences and are intentionally not emailed by the caller.
 */
export async function notifyRoleChanged(
  deps: CollaboratorNotificationDeps,
  input: {
    readonly actorId: string;
    readonly widget: WidgetRecord;
    readonly targetUserId: string;
    readonly oldRole: Role;
    readonly newRole: AssignableCollaboratorRole;
  },
): Promise<void> {
  await notifyPostCommit('role-changed', async () => {
    const [target, actor] = await recipientAndActor(deps, input.targetUserId, input.actorId);
    if (!target) return;
    await deps.email.sendRoleChanged({
      userId: target.id,
      to: target.email,
      recipientName: nameOf(target),
      widgetName: input.widget.name,
      changedByName: fallbackName(actor, 'The widget owner'),
      oldRole: input.oldRole,
      newRole: input.newRole,
      idempotencyKey: `role-changed:${input.widget.id}:${input.targetUserId}:${input.oldRole}:${input.newRole}`,
    });
  });
}

/**
 * Notifies an active removed member. Pending-row deletion is a de-facto invite
 * revoke and is intentionally not emailed by the caller.
 */
export async function notifyCollaboratorRemoved(
  deps: CollaboratorNotificationDeps,
  input: {
    readonly actorId: string;
    readonly widget: WidgetRecord;
    readonly targetUserId: string;
    readonly role: Role;
  },
): Promise<void> {
  await notifyPostCommit('collaborator-removed', async () => {
    const [target, actor] = await recipientAndActor(deps, input.targetUserId, input.actorId);
    if (!target) return;
    await deps.email.sendCollaboratorRemoved({
      userId: target.id,
      to: target.email,
      recipientName: nameOf(target),
      widgetName: input.widget.name,
      removedByName: fallbackName(actor, 'The widget owner'),
      role: input.role,
      idempotencyKey: `collaborator-removed:${input.widget.id}:${input.targetUserId}`,
    });
  });
}

/** Notifies the owner that their pending invitation was accepted. */
export async function notifyInviteAccepted(
  deps: CollaboratorNotificationDeps,
  input: {
    readonly actorId: string;
    readonly widget: WidgetRecord;
    readonly role: Role;
  },
): Promise<void> {
  await notifyPostCommit('invite-accepted', async () => {
    const [owner, accepter] = await recipientAndActor(deps, input.widget.ownerId, input.actorId);
    if (!owner) return;
    await deps.email.sendInviteAccepted({
      userId: owner.id,
      to: owner.email,
      recipientName: nameOf(owner),
      collaboratorName: fallbackName(accepter, 'A collaborator'),
      widgetName: input.widget.name,
      role: input.role,
    });
  });
}

/** Notifies both parties of an ownership transfer, framed for each recipient. */
export async function notifyOwnershipTransferred(
  deps: CollaboratorNotificationDeps,
  input: {
    readonly actorId: string;
    readonly widget: WidgetRecord;
    readonly newOwner: UserRecord;
  },
): Promise<void> {
  await notifyPostCommit('ownership-transferred', async () => {
    const priorOwner = await deps.store.getUserById(input.actorId);
    const newOwnerName = nameOf(input.newOwner);
    const previousOwnerName = fallbackName(priorOwner, 'The previous owner');
    await deps.email.sendOwnershipTransferred({
      userId: input.newOwner.id,
      to: input.newOwner.email,
      recipientName: newOwnerName,
      widgetName: input.widget.name,
      newOwnerName,
      previousOwnerName,
      isNewOwner: true,
    });
    if (priorOwner) {
      await deps.email.sendOwnershipTransferred({
        userId: priorOwner.id,
        to: priorOwner.email,
        recipientName: previousOwnerName,
        widgetName: input.widget.name,
        newOwnerName,
        previousOwnerName,
        isNewOwner: false,
      });
    }
  });
}
