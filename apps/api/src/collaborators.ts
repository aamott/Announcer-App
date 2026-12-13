/**
 * Collaboration handlers (WP-09): invites, role assignment, collaborator-limit
 * enforcement, ownership transfer, and immutable audit-log writes.
 *
 * These are pure of the Workers runtime: they depend only on an injected
 * {@link CollaboratorStore} and an email delivery function, so they are
 * unit-testable with in-memory fakes. The shared permission engine (`@announceit/permissions`)
 * is the single source for the collaborator-limit and ownership-transfer rules —
 * they are NOT re-derived here.
 *
 * Authorization: the worker authenticates the caller and passes their user id as
 * `actorId`. Every handler re-checks ownership server-side; the dashboard's
 * role gating is UX only. RLS (`supabase/migrations/20261207230846_rls.sql`) is the final
 * guard for any direct database access.
 *
 * Source of truth for the rules: `plans/features/auth.md`.
 */
import type {
  AcceptInviteResponse,
  AssignableCollaboratorRole,
  CollaboratorsResponse,
  InviteCollaboratorRequest,
  MembershipView,
  Tier,
  TransferOwnershipRequest,
} from '@announceit/types';
import { TIER_LIMITS, isAssignableCollaboratorRole } from '@announceit/types';
import { canAddCollaborator, evaluateOwnershipTransfer } from '@announceit/permissions';
import type { CreateNotificationInput, NotificationRecord } from '@announceit/email';
import type {
  CollaborationMutation,
  CollaboratorStore,
  WidgetRecord,
} from './collaboratorsStore.js';
import { PostgrestError } from './postgrest.js';
import { buildCollaboratorsResponse } from './collaboratorViews.js';
import { ownershipTransferErrorShape } from './ownershipTransferErrors.js';
import {
  prepareCollaboratorRemoved,
  prepareInviteAccepted,
  prepareInviteSent,
  prepareOwnershipTransferred,
  prepareRoleChanged,
} from './collaboratorNotifications.js';
import { assertNotTombstoned } from './tombstone.js';

/** A handler failure carrying the HTTP status the worker should return. */
export class CollaborationError extends Error {
  constructor(
    message: string,
    readonly status: number,
    /** Stable machine-readable detail for clients that need more than human copy. */
    readonly code?: string,
  ) {
    super(message);
    this.name = 'CollaborationError';
  }
}

/** Injected dependencies for the collaboration handlers. */
export interface CollaborationDeps {
  readonly store: CollaboratorStore;
  readonly deliverEmail: (notification: NotificationRecord) => Promise<unknown>;
  /** Dashboard base URL used to build the invite accept link. */
  readonly dashboardUrl: string;
}

/** Delivers only reservations returned by the committed mutation. */
async function mutateCollaboration(
  deps: CollaborationDeps,
  command: CollaborationMutation,
  emails: readonly CreateNotificationInput[],
): Promise<void> {
  let reserved: NotificationRecord[];
  try {
    reserved = await deps.store.mutate(command, emails);
  } catch (error) {
    if (
      error instanceof PostgrestError &&
      error.status === 409 &&
      error.body.includes('collaboration_state_changed')
    ) {
      throw new CollaborationError('Sharing changed. Reload and try again.', 409);
    }
    throw error;
  }

  await Promise.all(
    reserved.map(async (row) => {
      try {
        await deps.deliverEmail(row);
      } catch (error) {
        console.error('collaboration.email.delivery_failed', { notificationId: row.id, error });
      }
    }),
  );
}

/**
 * Loads a live widget (no owner check — see {@link requireOwnerWidget} for
 * owner-only enforcement).
 *
 * Soft-deleted tombstones are immutable to customer collaboration/ownership
 * endpoints (409 conflict before any mutation, email, or audit write).
 */
async function requireWidget(deps: CollaborationDeps, widgetId: string): Promise<WidgetRecord> {
  const widget = await deps.store.getWidget(widgetId);
  if (!widget) throw new CollaborationError('Widget not found.', 404);
  assertNotTombstoned(widget);
  return widget;
}

async function requireOwnerWidget(
  deps: CollaborationDeps,
  actorId: string,
  widgetId: string,
): Promise<WidgetRecord> {
  const widget = await requireWidget(deps, widgetId);
  if (widget.ownerId !== actorId) {
    throw new CollaborationError('Only the owner can manage collaborators.', 403);
  }
  return widget;
}

/**
 * The typed collaborator-limit message. Shared by the application-level check
 * and the database-trigger mapping below so both enforcement layers return the
 * exact same client-visible 409 shape.
 */
function collaboratorLimitMessage(tier: Tier): string {
  const limit = TIER_LIMITS[tier].maxCollaborators;
  return (
    `You have reached the ${tier} plan limit of ${limit} collaborator${limit === 1 ? '' : 's'}. ` +
    'Upgrade your plan to invite more.'
  );
}

/**
 * Whether a store failure is the database tier-quota trigger rejecting the
 * insert. The trigger (migration `enforce_tier_quotas`) raises with the stable
 * machine-matchable `tier_limit_exceeded` prefix, which PostgREST returns in
 * the error response body.
 */
function isTierLimitExceededError(err: unknown): boolean {
  if (err instanceof PostgrestError) return err.body.includes('tier_limit_exceeded');
  return err instanceof Error && err.message.includes('tier_limit_exceeded');
}

/**
 * Whether a store failure is the `widget_collaborators` unique constraint
 * rejecting a concurrent invite that raced past the application-level
 * duplicate check above. Match SQLSTATE `23505` rather than HTTP 409 alone:
 * PostgREST can also use 409 for other integrity violations (for example a
 * foreign-key failure caused by a concurrent delete), which must not be
 * misreported as a duplicate membership.
 */
function isUniqueViolationError(err: unknown): boolean {
  if (!(err instanceof PostgrestError)) return false;
  try {
    const body: unknown = JSON.parse(err.body);
    return (
      typeof body === 'object' &&
      body !== null &&
      'code' in body &&
      (body as { code?: unknown }).code === '23505'
    );
  } catch {
    return false;
  }
}

const UUID_SHAPE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function invalidTransferInput(): CollaborationError {
  return new CollaborationError(
    'A valid widget id, new owner user id, and confirmation are required.',
    400,
    'ownership_transfer_invalid_input',
  );
}

/**
 * Lists a widget's collaborators. Owner-only (mirrors the Sharing tab gating).
 *
 * @throws {CollaborationError} 404 when the widget is missing, 403 for non-owners.
 */
export async function listCollaborators(
  deps: CollaborationDeps,
  actorId: string,
  widgetId: string,
): Promise<CollaboratorsResponse> {
  const widget = await requireOwnerWidget(deps, actorId, widgetId);
  return buildCollaboratorsResponse(deps.store, widget);
}

/**
 * Returns the actor's own membership status on a widget. Available to any
 * authenticated user (so a pending invitee can discover + accept an invite).
 */
export async function getMembership(
  deps: CollaborationDeps,
  actorId: string,
  widgetId: string,
): Promise<MembershipView> {
  const widget = await requireWidget(deps, widgetId);
  if (widget.ownerId === actorId) {
    return { widgetId, isOwner: true, role: 'owner', accepted: true, pending: false };
  }
  const membership = await deps.store.getCollaborator(widgetId, actorId);
  return {
    widgetId,
    isOwner: false,
    role: membership?.role ?? null,
    accepted: membership?.accepted ?? false,
    pending: membership ? !membership.accepted : false,
  };
}

/**
 * Invites a collaborator by email with a role. The invite is created as
 * `pending` (accept-before-active) and an `inviteSent` email is dispatched.
 *
 * Server-side guards: owner-only, valid assignable role, the invitee must have an
 * account, the invitee is not already the owner/collaborator, and the per-tier
 * collaborator limit (owner excluded) is not exceeded.
 */
export async function inviteCollaborator(
  deps: CollaborationDeps,
  actorId: string,
  widgetId: string,
  body: InviteCollaboratorRequest,
): Promise<CollaboratorsResponse> {
  const widget = await requireOwnerWidget(deps, actorId, widgetId);

  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
  if (!email) throw new CollaborationError('An email address is required.', 400);
  if (!isAssignableCollaboratorRole(body.role)) {
    throw new CollaborationError('Invalid collaborator role.', 400);
  }

  // Resolve the invitee. Phase 1 requires the invitee to already have an account.
  const invitee = await deps.store.getUserByEmail(email);
  if (!invitee) {
    throw new CollaborationError(
      'No AnnounceIt account was found for that email. Ask them to sign up first.',
      404,
    );
  }
  if (invitee.id === widget.ownerId) {
    throw new CollaborationError('That user already owns this widget.', 409);
  }
  const existing = await deps.store.getCollaborator(widgetId, invitee.id);
  if (existing) {
    throw new CollaborationError(
      'That user is already a collaborator or has a pending invite.',
      409,
    );
  }

  // Collaborator-limit enforcement by tier (owner excluded) — via permissions.
  // This application-level check stays in place for the friendly early rejection,
  // but it is a read-then-write sequence that concurrent invites can race; the
  // database trigger is the authoritative backstop (see below).
  const tier = await deps.store.getOwnerTier(widget.ownerId);
  const currentCount = (await deps.store.listCollaborators(widgetId)).length;
  if (!canAddCollaborator(tier, currentCount)) {
    throw new CollaborationError(collaboratorLimitMessage(tier), 409);
  }

  const inviter = await deps.store.getUserById(actorId);
  const notice = prepareInviteSent(inviter, invitee, widget, body.role, deps.dashboardUrl);
  try {
    await mutateCollaboration(
      deps,
      {
        action: 'invite',
        widgetId,
        actorUserId: actorId,
        ownerId: widget.ownerId,
        userId: invitee.id,
        role: body.role,
      },
      [notice],
    );
  } catch (err) {
    // The enforce_collaborator_quota trigger rejects raced inserts that passed
    // the check above. Translate its stable marker into the same typed 409 —
    // a quota rejection is a client-visible conflict, never a 500.
    if (isTierLimitExceededError(err)) {
      throw new CollaborationError(collaboratorLimitMessage(tier), 409);
    }
    // A concurrent invite can win the read-then-write race above; the unique
    // constraint rejection is the same client-visible duplicate conflict as an
    // existing membership, never a 500.
    if (isUniqueViolationError(err)) {
      throw new CollaborationError(
        'That user is already a collaborator or has a pending invite.',
        409,
      );
    }
    throw err;
  }

  return buildCollaboratorsResponse(deps.store, widget);
}

/**
 * Changes an existing collaborator's role. Owner-only. `owner` is not assignable
 * here — use {@link transferOwnership}.
 *
 * Emails the affected member ONLY when the membership is active
 * (`accepted`): re-roling a pending invite has no access consequences, and the
 * pending-row email lifecycle is the invitation flow's job (a later slice).
 * Transport failures never fail the mutation — the email orchestration records
 * the failure on the notification row for retry instead of throwing.
 */
export async function changeCollaboratorRole(
  deps: CollaborationDeps,
  actorId: string,
  widgetId: string,
  targetUserId: string,
  role: AssignableCollaboratorRole,
): Promise<CollaboratorsResponse> {
  const widget = await requireOwnerWidget(deps, actorId, widgetId);
  if (!isAssignableCollaboratorRole(role)) {
    throw new CollaborationError('Invalid collaborator role.', 400);
  }

  const membership = await deps.store.getCollaborator(widgetId, targetUserId);
  if (!membership) throw new CollaborationError('Collaborator not found.', 404);
  if (membership.role === role) return buildCollaboratorsResponse(deps.store, widget);

  const emails = membership.accepted
    ? [await prepareRoleChanged(deps.store, widget, targetUserId, membership.role, role)]
    : [];
  await mutateCollaboration(
    deps,
    {
      action: 'role',
      widgetId,
      actorUserId: actorId,
      ownerId: widget.ownerId,
      userId: targetUserId,
      role,
      previous: membership,
    },
    emails,
  );

  return buildCollaboratorsResponse(deps.store, widget);
}

/**
 * Removes a collaborator from a widget. Owner-only.
 *
 * Emails the removed member ONLY when the membership was active (`accepted`):
 * deleting a pending row is a de-facto revoke of someone who never had access,
 * so they must never receive a "you've been removed" email (the invite-revoked
 * lifecycle is a later slice). Transport failures never fail the mutation — the
 * orchestration persists failed notifications for retry.
 */
export async function removeCollaborator(
  deps: CollaborationDeps,
  actorId: string,
  widgetId: string,
  targetUserId: string,
): Promise<CollaboratorsResponse> {
  const widget = await requireOwnerWidget(deps, actorId, widgetId);

  const membership = await deps.store.getCollaborator(widgetId, targetUserId);
  if (!membership) throw new CollaborationError('Collaborator not found.', 404);

  const emails = membership.accepted
    ? [await prepareCollaboratorRemoved(deps.store, widget, targetUserId, membership.role)]
    : [];
  await mutateCollaboration(
    deps,
    {
      action: 'remove',
      widgetId,
      actorUserId: actorId,
      ownerId: widget.ownerId,
      userId: targetUserId,
      previous: membership,
    },
    emails,
  );

  return buildCollaboratorsResponse(deps.store, widget);
}

/**
 * Accepts the actor's own pending invitation, activating their membership, and
 * emails the owner that the invite was accepted. Available to the invitee only.
 */
export async function acceptInvite(
  deps: CollaborationDeps,
  actorId: string,
  widgetId: string,
): Promise<AcceptInviteResponse> {
  const widget = await requireWidget(deps, widgetId);
  const membership = await deps.store.getCollaborator(widgetId, actorId);
  if (!membership) throw new CollaborationError('No invitation found for your account.', 404);
  if (membership.accepted) return { accepted: true };

  const notice = await prepareInviteAccepted(deps.store, widget, actorId, membership.role);
  await mutateCollaboration(
    deps,
    {
      action: 'accept',
      widgetId,
      actorUserId: actorId,
      ownerId: widget.ownerId,
      userId: actorId,
      previous: membership,
    },
    [notice],
  );

  return { accepted: true };
}

/**
 * Transfers ownership of a widget to an existing collaborator. Confirmation is
 * required; the prior owner is demoted to editor; exactly one owner remains.
 *
 * The exactly-one-owner / confirmation / prior-owner→editor rules come from
 * `@announceit/permissions` ({@link evaluateOwnershipTransfer}); they are not
 * re-derived here. Both parties are emailed the ownership-transfer notice.
 */
export async function transferOwnership(
  deps: CollaborationDeps,
  actorId: string,
  widgetId: string,
  body: TransferOwnershipRequest,
): Promise<CollaboratorsResponse> {
  if (!UUID_SHAPE.test(widgetId)) throw invalidTransferInput();
  const widget = await requireOwnerWidget(deps, actorId, widgetId);

  const newOwnerUserId = typeof body?.newOwnerUserId === 'string' ? body.newOwnerUserId.trim() : '';
  if (!UUID_SHAPE.test(newOwnerUserId)) throw invalidTransferInput();

  // Confirmation must be the exact boolean `true`: the body is untyped JSON at
  // runtime, and truthy strings (e.g. "true", "yes") must not bypass the
  // explicit-confirmation rule.
  if (body.confirmed !== true) {
    throw new CollaborationError(
      'Ownership transfer requires confirmation.',
      400,
      'ownership_transfer_not_confirmed',
    );
  }

  const targetIsCurrentOwner = newOwnerUserId === widget.ownerId;
  // Actor is the owner (asserted above); ask the shared engine to validate.
  const decision = evaluateOwnershipTransfer('owner', targetIsCurrentOwner, body.confirmed);
  if (!decision.allowed) {
    throw new CollaborationError(decision.reason ?? 'Ownership transfer not allowed.', 400);
  }

  const users = await deps.store.getUsersByIds([actorId, newOwnerUserId]);
  const newOwner = users.find((user) => user.id === newOwnerUserId);
  if (!newOwner) throw new CollaborationError('The new owner account was not found.', 404);
  const priorOwner = users.find((user) => user.id === actorId);
  if (!priorOwner) throw new Error('Current owner account not found');

  // The database revalidates permissions and quotas under lock before applying
  // the transfer and reserving both emails.
  try {
    await mutateCollaboration(
      deps,
      {
        action: 'transfer',
        widgetId,
        actorUserId: actorId,
        ownerId: widget.ownerId,
        userId: newOwnerUserId,
        confirmed: true,
      },
      prepareOwnershipTransferred(widget, priorOwner, newOwner),
    );
  } catch (err) {
    const shape = ownershipTransferErrorShape(err);
    if (shape) throw new CollaborationError(shape.message, shape.status, shape.code);
    throw err;
  }

  // The widget's owner changed; reload via the updated record for the response.
  const updated = await requireWidget(deps, widgetId);
  return buildCollaboratorsResponse(deps.store, updated);
}
