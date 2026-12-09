/**
 * Collaboration handlers (WP-09): invites, role assignment, collaborator-limit
 * enforcement, ownership transfer, and immutable audit-log writes.
 *
 * These are pure of the Workers runtime: they depend only on an injected
 * {@link CollaboratorStore}, an `@announceit/email` {@link EmailService}, and a
 * clock, so they are unit-testable with in-memory fakes (see
 * `collaborators.test.ts`). The shared permission engine (`@announceit/permissions`)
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
  CollaboratorView,
  CollaboratorsResponse,
  InviteCollaboratorRequest,
  MembershipView,
  Tier,
  TransferOwnershipRequest,
} from '@announceit/types';
import { TIER_LIMITS, isAssignableCollaboratorRole } from '@announceit/types';
import { canAddCollaborator, evaluateOwnershipTransfer } from '@announceit/permissions';
import type { EmailService } from '@announceit/email';
import type { CollaboratorStore, WidgetRecord } from './collaboratorsStore.js';
import { PostgrestError } from './postgrest.js';
import { assertNotTombstoned } from './tombstone.js';

/** A handler failure carrying the HTTP status the worker should return. */
export class CollaborationError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = 'CollaborationError';
  }
}

/** Injected dependencies for the collaboration handlers. */
export interface CollaborationDeps {
  readonly store: CollaboratorStore;
  readonly email: EmailService;
  /** Dashboard base URL used to build the invite accept link. */
  readonly dashboardUrl: string;
  /** Clock injection for deterministic timestamps (tests). */
  readonly now?: () => Date;
}

/** Returns the current time as an ISO string, honouring an injected clock. */
function nowIso(deps: CollaborationDeps): string {
  return (deps.now ?? (() => new Date()))().toISOString();
}

/** A user's best display name for copy, falling back to their email. */
function nameOf(user: { displayName: string | null; email: string }): string {
  return user.displayName ?? user.email;
}

/**
 * Loads a live widget or rejects the operation.
 *
 * Soft-deleted tombstones are immutable to customer collaboration/ownership
 * endpoints. They intentionally use the same 409 conflict style as lifecycle
 * mutations: the resource exists, but its tombstoned state forbids the
 * requested change (and prevents invite emails/audit writes after deletion).
 */
async function requireWidget(deps: CollaborationDeps, widgetId: string): Promise<WidgetRecord> {
  const widget = await deps.store.getWidget(widgetId);
  if (!widget) throw new CollaborationError('Widget not found.', 404);
  assertNotTombstoned(widget);
  return widget;
}

/** Throws 403 unless the actor owns the widget (owner-only management guard). */
function requireOwner(widget: WidgetRecord, actorId: string): void {
  if (widget.ownerId !== actorId) {
    throw new CollaborationError('Only the owner can manage collaborators.', 403);
  }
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
 * Builds the {@link CollaboratorsResponse} for a widget: a synthetic owner row
 * first, then collaborators (accepted + pending), plus tier-limit context.
 */
async function buildResponse(
  deps: CollaborationDeps,
  widget: WidgetRecord,
): Promise<CollaboratorsResponse> {
  const rows = await deps.store.listCollaborators(widget.id);
  const owner = await deps.store.getUserById(widget.ownerId);

  const ownerView: CollaboratorView = {
    userId: widget.ownerId,
    email: owner?.email ?? '',
    displayName: owner?.displayName ?? null,
    role: 'owner',
    accepted: true,
    invitedAt: '',
    acceptedAt: null,
    isOwner: true,
  };

  const collaboratorViews: CollaboratorView[] = [];
  for (const row of rows) {
    const user = await deps.store.getUserById(row.userId);
    collaboratorViews.push({
      userId: row.userId,
      email: user?.email ?? '',
      displayName: user?.displayName ?? null,
      role: row.role,
      accepted: row.accepted,
      invitedAt: row.invitedAt,
      acceptedAt: row.acceptedAt,
      isOwner: false,
    });
  }

  const tier = await deps.store.getOwnerTier(widget.ownerId);
  const collaboratorCount = rows.length;
  const collaboratorLimit = TIER_LIMITS[tier].maxCollaborators;

  return {
    widgetId: widget.id,
    collaborators: [ownerView, ...collaboratorViews],
    collaboratorCount,
    collaboratorLimit,
    canInvite: canAddCollaborator(tier, collaboratorCount),
  };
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
  const widget = await requireWidget(deps, widgetId);
  requireOwner(widget, actorId);
  return buildResponse(deps, widget);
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
  const widget = await requireWidget(deps, widgetId);
  requireOwner(widget, actorId);

  const email = body.email?.trim().toLowerCase();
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

  try {
    await deps.store.insertCollaborator({
      widgetId,
      userId: invitee.id,
      role: body.role,
      accepted: false,
      acceptedAt: null,
    });
  } catch (err) {
    // The enforce_collaborator_quota trigger rejects raced inserts that passed
    // the check above. Translate its stable marker into the same typed 409 —
    // a quota rejection is a client-visible conflict, never a 500.
    if (isTierLimitExceededError(err)) {
      throw new CollaborationError(collaboratorLimitMessage(tier), 409);
    }
    throw err;
  }

  // Audit: a widget was shared via an invitation (immutable insert).
  await deps.store.insertAuditLog({
    widgetId,
    actorUserId: actorId,
    action: 'widget.shared',
    metadata: { invitedUserId: invitee.id, email, role: body.role, accepted: false },
  });

  // Notify the invitee (WP-14). No-ops when email is not configured.
  const inviter = await deps.store.getUserById(actorId);
  await deps.email.sendInviteSent({
    userId: invitee.id,
    to: invitee.email,
    inviterName: inviter ? nameOf(inviter) : 'A teammate',
    widgetName: widget.name,
    role: body.role,
    acceptUrl: `${deps.dashboardUrl}/widgets/${widgetId}/sharing`,
  });

  return buildResponse(deps, widget);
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
  const widget = await requireWidget(deps, widgetId);
  requireOwner(widget, actorId);
  if (!isAssignableCollaboratorRole(role)) {
    throw new CollaborationError('Invalid collaborator role.', 400);
  }

  const membership = await deps.store.getCollaborator(widgetId, targetUserId);
  if (!membership) throw new CollaborationError('Collaborator not found.', 404);
  if (membership.role === role) return buildResponse(deps, widget);

  await deps.store.updateCollaboratorRole(membership.id, role);
  await deps.store.insertAuditLog({
    widgetId,
    actorUserId: actorId,
    action: 'role.changed',
    metadata: { targetUserId, from: membership.role, to: role },
  });

  // Notify the affected member (WP-14) — active memberships only. The role
  // change has already committed, so a notification-pipeline failure (e.g. the
  // notifications store is down) must not surface as a mutation failure —
  // the client would retry into the no-op early return and the email would be
  // lost either way. Log and continue.
  if (membership.accepted) {
    try {
      const target = await deps.store.getUserById(targetUserId);
      const actor = await deps.store.getUserById(actorId);
      if (target) {
        await deps.email.sendRoleChanged({
          userId: target.id,
          to: target.email,
          recipientName: nameOf(target),
          widgetName: widget.name,
          changedByName: actor ? nameOf(actor) : 'The widget owner',
          oldRole: membership.role,
          newRole: role,
          idempotencyKey: `role-changed:${widgetId}:${targetUserId}:${membership.role}:${role}`,
        });
      }
    } catch (err) {
      console.error('role-changed notification failed after committed role change', err);
    }
  }

  return buildResponse(deps, widget);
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
  const widget = await requireWidget(deps, widgetId);
  requireOwner(widget, actorId);

  const membership = await deps.store.getCollaborator(widgetId, targetUserId);
  if (!membership) throw new CollaborationError('Collaborator not found.', 404);

  await deps.store.deleteCollaborator(membership.id);
  await deps.store.insertAuditLog({
    widgetId,
    actorUserId: actorId,
    action: 'collaborator.removed',
    metadata: { targetUserId, role: membership.role },
  });

  // Notify the removed member (WP-14) — active memberships only. Same
  // post-commit isolation as role change: notification failures are logged,
  // never surfaced as mutation failures.
  if (membership.accepted) {
    try {
      const target = await deps.store.getUserById(targetUserId);
      const actor = await deps.store.getUserById(actorId);
      if (target) {
        await deps.email.sendCollaboratorRemoved({
          userId: target.id,
          to: target.email,
          recipientName: nameOf(target),
          widgetName: widget.name,
          removedByName: actor ? nameOf(actor) : 'The widget owner',
          role: membership.role,
          idempotencyKey: `collaborator-removed:${widgetId}:${targetUserId}`,
        });
      }
    } catch (err) {
      console.error('collaborator-removed notification failed after committed removal', err);
    }
  }

  return buildResponse(deps, widget);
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

  await deps.store.acceptCollaborator(membership.id, nowIso(deps));
  await deps.store.insertAuditLog({
    widgetId,
    actorUserId: actorId,
    action: 'collaborator.added',
    metadata: { role: membership.role },
  });

  // Notify the owner that the invite was accepted (WP-14).
  const owner = await deps.store.getUserById(widget.ownerId);
  const accepter = await deps.store.getUserById(actorId);
  if (owner) {
    await deps.email.sendInviteAccepted({
      userId: owner.id,
      to: owner.email,
      recipientName: nameOf(owner),
      collaboratorName: accepter ? nameOf(accepter) : 'A collaborator',
      widgetName: widget.name,
      role: membership.role,
    });
  }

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
  const widget = await requireWidget(deps, widgetId);
  requireOwner(widget, actorId);

  const targetIsCurrentOwner = body.newOwnerUserId === widget.ownerId;
  // Actor is the owner (asserted above); ask the shared engine to validate.
  const decision = evaluateOwnershipTransfer('owner', targetIsCurrentOwner, body.confirmed);
  if (!decision.allowed) {
    throw new CollaborationError(decision.reason ?? 'Ownership transfer not allowed.', 400);
  }

  const newOwner = await deps.store.getUserById(body.newOwnerUserId);
  if (!newOwner) throw new CollaborationError('The new owner account was not found.', 404);

  // 1) Promote the target to owner (single source: widgets.owner_id).
  await deps.store.setWidgetOwner(widgetId, body.newOwnerUserId);

  // 2) The new owner must not also hold a collaborator row.
  const newOwnerMembership = await deps.store.getCollaborator(widgetId, body.newOwnerUserId);
  if (newOwnerMembership) await deps.store.deleteCollaborator(newOwnerMembership.id);

  // 3) Demote the prior owner to an active editor collaborator.
  await deps.store.insertCollaborator({
    widgetId,
    userId: actorId,
    role: decision.previousOwnerNewRole,
    accepted: true,
    acceptedAt: nowIso(deps),
  });

  // 4) Immutable audit entry for the transfer.
  await deps.store.insertAuditLog({
    widgetId,
    actorUserId: actorId,
    action: 'ownership.transferred',
    metadata: {
      previousOwnerId: actorId,
      newOwnerId: body.newOwnerUserId,
      previousOwnerNewRole: decision.previousOwnerNewRole,
    },
  });

  // 5) Notify both parties (WP-14), framed for each recipient.
  const priorOwner = await deps.store.getUserById(actorId);
  const newOwnerName = nameOf(newOwner);
  const previousOwnerName = priorOwner ? nameOf(priorOwner) : 'The previous owner';
  await deps.email.sendOwnershipTransferred({
    userId: newOwner.id,
    to: newOwner.email,
    recipientName: newOwnerName,
    widgetName: widget.name,
    newOwnerName,
    previousOwnerName,
    isNewOwner: true,
  });
  if (priorOwner) {
    await deps.email.sendOwnershipTransferred({
      userId: priorOwner.id,
      to: priorOwner.email,
      recipientName: previousOwnerName,
      widgetName: widget.name,
      newOwnerName,
      previousOwnerName,
      isNewOwner: false,
    });
  }

  // The widget's owner changed; reload via the updated record for the response.
  const updated = await requireWidget(deps, widgetId);
  return buildResponse(deps, updated);
}
