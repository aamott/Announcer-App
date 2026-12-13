/** Renders collaboration emails before reserving them with the mutation. */
import type { AssignableCollaboratorRole, Role } from '@announceit/types';
import {
  buildCollaboratorRemovedEmail,
  buildInviteAcceptedEmail,
  buildInviteSentEmail,
  buildOwnershipTransferredEmail,
  buildRoleChangedEmail,
  prepareEmailNotification,
  type EmailContent,
  type EmailKind,
} from '@announceit/email';
import type { CollaboratorStore, UserRecord, WidgetRecord } from './collaboratorsStore.js';

function nameOf(user: UserRecord): string {
  return user.displayName ?? user.email;
}

function draft(kind: EmailKind, recipient: UserRecord, content: EmailContent) {
  return prepareEmailNotification({ kind, userId: recipient.id, to: recipient.email, content });
}

/** The recipient must exist for an email-bearing mutation to commit. */
async function recipientAndActor(store: CollaboratorStore, recipientId: string, actorId: string) {
  const users = await store.getUsersByIds([recipientId, actorId]);
  const recipient = users.find((user) => user.id === recipientId);
  if (!recipient) throw new Error('Collaboration notification recipient not found');
  return [recipient, users.find((user) => user.id === actorId)] as const;
}

export function prepareInviteSent(
  inviter: UserRecord | null,
  invitee: UserRecord,
  widget: WidgetRecord,
  role: AssignableCollaboratorRole,
  dashboardUrl: string,
) {
  return draft(
    'collaboration.invite_sent',
    invitee,
    buildInviteSentEmail({
      inviterName: inviter ? nameOf(inviter) : 'A teammate',
      widgetName: widget.name,
      role,
      acceptUrl: `${dashboardUrl}/widgets/${widget.id}/sharing`,
    }),
  );
}

export async function prepareRoleChanged(
  store: CollaboratorStore,
  widget: WidgetRecord,
  targetUserId: string,
  oldRole: Role,
  newRole: AssignableCollaboratorRole,
) {
  const [target, owner] = await recipientAndActor(store, targetUserId, widget.ownerId);
  return draft(
    'collaboration.role_changed',
    target,
    buildRoleChangedEmail({
      recipientName: nameOf(target),
      widgetName: widget.name,
      changedByName: owner ? nameOf(owner) : 'The widget owner',
      oldRole,
      newRole,
    }),
  );
}

export async function prepareCollaboratorRemoved(
  store: CollaboratorStore,
  widget: WidgetRecord,
  targetUserId: string,
  role: Role,
) {
  const [target, owner] = await recipientAndActor(store, targetUserId, widget.ownerId);
  return draft(
    'collaboration.collaborator_removed',
    target,
    buildCollaboratorRemovedEmail({
      recipientName: nameOf(target),
      widgetName: widget.name,
      removedByName: owner ? nameOf(owner) : 'The widget owner',
      role,
    }),
  );
}

export async function prepareInviteAccepted(
  store: CollaboratorStore,
  widget: WidgetRecord,
  actorId: string,
  role: Role,
) {
  const [owner, accepter] = await recipientAndActor(store, widget.ownerId, actorId);
  return draft(
    'collaboration.invite_accepted',
    owner,
    buildInviteAcceptedEmail({
      recipientName: nameOf(owner),
      collaboratorName: accepter ? nameOf(accepter) : 'A collaborator',
      widgetName: widget.name,
      role,
    }),
  );
}

export function prepareOwnershipTransferred(
  widget: WidgetRecord,
  priorOwner: UserRecord,
  newOwner: UserRecord,
) {
  return [newOwner, priorOwner].map((recipient) =>
    draft(
      'collaboration.ownership_transferred',
      recipient,
      buildOwnershipTransferredEmail({
        recipientName: nameOf(recipient),
        widgetName: widget.name,
        newOwnerName: nameOf(newOwner),
        previousOwnerName: nameOf(priorOwner),
        isNewOwner: recipient.id === newOwner.id,
      }),
    ),
  );
}
