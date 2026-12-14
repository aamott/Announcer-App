import type {
  OwnershipTransferView,
  RespondToOwnershipRequest,
  TransferOwnershipRequest,
} from '@announceit/types';
import {
  buildOwnershipTransferRequestedEmail,
  prepareEmailNotification,
  mapNotificationRow,
  type NotificationRow,
} from '@announceit/email';
import { CollaborationError } from './collaborators.js';
import { prepareOwnershipTransferred } from './collaboratorNotifications.js';
import { createSupabaseCollaboratorStore } from './collaboratorsStore.js';
import { createApiEmailDelivery } from './email.js';
import { dashboardUrl, type Env } from './env.js';
import { ownershipTransferErrorShape } from './ownershipTransferErrors.js';
import { createPostgrestClient, PostgrestError } from './postgrest.js';
import { assertNotTombstoned } from './tombstone.js';

const UUID_SHAPE = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;

interface TransferRow {
  readonly id: string;
  readonly widget_id: string;
  readonly recipient_id: string;
  readonly owner_id: string;
  readonly membership_id: string | null;
  readonly status: Exclude<OwnershipTransferView['state'], 'expired'>;
  readonly expires_at: string;
  readonly widgets: { readonly id: string; readonly name: string; readonly owner_id: string };
}

async function findTransfer(env: Env, widgetId: string, actorId: string) {
  if (!UUID_SHAPE.test(widgetId)) throw new CollaborationError('Widget not found.', 404);
  const actor = encodeURIComponent(actorId);
  const [row] = await createPostgrestClient(env).getRows<TransferRow>(
    `widget_ownership_transfers?widget_id=eq.${widgetId}&or=(owner_id.eq.${actor},recipient_id.eq.${actor})` +
      '&select=id,widget_id,recipient_id,owner_id,membership_id,status,expires_at,widgets!inner(id,name,owner_id)' +
      '&widgets.deleted_at=is.null&limit=1',
    'getOwnershipRequest',
  );
  return row ?? null;
}

export async function getOwnershipRequest(
  env: Env,
  actorId: string,
  widgetId: string,
): Promise<OwnershipTransferView | null> {
  const row = await findTransfer(env, widgetId, actorId);
  if (!row) return null;
  const stale =
    row.membership_id === null ||
    row.owner_id !== row.widgets.owner_id ||
    Date.parse(row.expires_at) <= Date.now();
  return {
    id: row.id,
    widgetId: row.widget_id,
    widgetName: row.widgets.name,
    recipientId: row.recipient_id,
    viewer: row.recipient_id === actorId ? 'recipient' : 'owner',
    state: row.status === 'pending' && stale ? 'expired' : row.status,
    expiresAt: row.expires_at,
  };
}

async function mutate(env: Env, operation: string, command: Record<string, unknown>) {
  let rows: NotificationRow[];
  try {
    const response = await createPostgrestClient(env).request(`rpc/${operation}`, operation, {
      method: 'POST',
      body: JSON.stringify(command),
    });
    rows = (await response.json()) as NotificationRow[];
  } catch (error) {
    const failure = ownershipTransferErrorShape(error);
    if (failure) throw new CollaborationError(failure.message, failure.status, failure.code);
    if (error instanceof PostgrestError && error.status === 409) {
      throw new CollaborationError(
        'Cancel the pending request before choosing a different recipient.',
        409,
      );
    }
    throw error;
  }
  const send = createApiEmailDelivery(env);
  await Promise.all(
    rows.map(async (row) => {
      try {
        await send(mapNotificationRow(row));
      } catch (error) {
        console.error('ownership.email.delivery_failed', { notificationId: row.id, error });
      }
    }),
  );
}

export async function requestOwnership(
  env: Env,
  actorId: string,
  widgetId: string,
  body: TransferOwnershipRequest,
) {
  if (
    !UUID_SHAPE.test(widgetId) ||
    !UUID_SHAPE.test(body.newOwnerUserId) ||
    body.confirmed !== true
  ) {
    throw new CollaborationError('Select a collaborator and confirm the ownership request.', 400);
  }
  const store = createSupabaseCollaboratorStore(env);
  const widget = await store.getWidget(widgetId);
  if (!widget) throw new CollaborationError('Widget not found.', 404);
  assertNotTombstoned(widget);
  if (widget.ownerId !== actorId)
    throw new CollaborationError('Only the owner can request a transfer.', 403);

  const users = await store.getUsersByIds([actorId, body.newOwnerUserId]);
  const owner = users.find((user) => user.id === actorId);
  const recipient = users.find((user) => user.id === body.newOwnerUserId);
  if (!owner || !recipient)
    throw new CollaborationError('The new owner account was not found.', 404);
  const notice = prepareEmailNotification({
    userId: recipient.id,
    to: recipient.email,
    kind: 'collaboration.ownership_transfer_requested',
    content: buildOwnershipTransferRequestedEmail(
      widget.name,
      owner.displayName ?? owner.email,
      `${dashboardUrl(env)}/widgets/${widgetId}/ownership`,
    ),
  });
  await mutate(env, 'request_widget_ownership_transfer', {
    p_widget_id: widgetId,
    p_owner_id: actorId,
    p_recipient_id: recipient.id,
    p_notice: notice,
  });
  return getOwnershipRequest(env, actorId, widgetId);
}

export async function respondToOwnership(
  env: Env,
  actorId: string,
  widgetId: string,
  body: RespondToOwnershipRequest,
) {
  if (!UUID_SHAPE.test(body.transferId) || !['accept', 'decline', 'cancel'].includes(body.action)) {
    throw new CollaborationError('Invalid ownership response.', 400);
  }
  const row = await findTransfer(env, widgetId, actorId);
  const allowedActor = body.action === 'cancel' ? row?.owner_id : row?.recipient_id;
  if (!row || row.id !== body.transferId || allowedActor !== actorId) {
    throw new CollaborationError('This ownership request is unavailable.', 404);
  }

  let notices: ReturnType<typeof prepareOwnershipTransferred> = [];
  if (body.action === 'accept') {
    if (body.confirmed !== true)
      throw new CollaborationError('Confirm the billing responsibility first.', 400);
    const users = await createSupabaseCollaboratorStore(env).getUsersByIds([
      row.owner_id,
      row.recipient_id,
    ]);
    const owner = users.find((user) => user.id === row.owner_id);
    const recipient = users.find((user) => user.id === row.recipient_id);
    if (!owner || !recipient)
      throw new CollaborationError('This ownership request is unavailable.', 404);
    notices = prepareOwnershipTransferred(
      {
        id: row.widget_id,
        name: row.widgets.name,
        ownerId: row.owner_id,
        deletedAt: null,
      },
      owner,
      recipient,
    );
  }

  await mutate(env, 'respond_to_widget_ownership_transfer', {
    p_widget_id: widgetId,
    p_transfer_id: row.id,
    p_actor_id: actorId,
    p_action: body.action,
    p_confirmed: body.confirmed === true,
    p_notices: notices,
  });
  return { widgetId };
}
