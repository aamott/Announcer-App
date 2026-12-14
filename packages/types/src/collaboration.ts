/**
 * Sharing & collaboration DTOs (WP-09).
 *
 * These are the request/response contracts exchanged between the dashboard
 * Sharing tab and the API worker's collaboration endpoints. They are shared so
 * the client and server agree on the wire shape (mirrors the billing DTOs in
 * `./billing.ts`).
 *
 * Authorization is enforced server-side (the worker re-checks ownership and the
 * RLS policies in `supabase/migrations`); these types only describe payloads.
 * Source of truth for the rules: `plans/features/auth.md`.
 */
import type { IsoTimestamp, WidgetLifecycleAction, WidgetStatus } from './models.js';
import type { Role } from './roles.js';

/**
 * Roles that may be assigned to a collaborator through the Sharing UI.
 *
 * `owner` is intentionally excluded: ownership is granted only via the dedicated
 * ownership-transfer flow (assigning owner transfers ownership; the prior owner
 * becomes an editor), never as a plain role assignment.
 */
export const ASSIGNABLE_COLLABORATOR_ROLES = ['editor', 'announcement_manager', 'viewer'] as const;

/** A role a collaborator can be invited with or reassigned to. */
export type AssignableCollaboratorRole = (typeof ASSIGNABLE_COLLABORATOR_ROLES)[number];

/** Narrows an arbitrary string to an {@link AssignableCollaboratorRole}. */
export function isAssignableCollaboratorRole(value: unknown): value is AssignableCollaboratorRole {
  return (
    typeof value === 'string' &&
    (ASSIGNABLE_COLLABORATOR_ROLES as readonly string[]).includes(value)
  );
}

/**
 * A collaborator (or the owner) as presented to the Sharing UI. The owner is
 * surfaced as a synthetic row (`isOwner: true`) derived from `widgets.owner_id`,
 * so the list shows the full membership in one place.
 */
export interface CollaboratorView {
  readonly userId: string;
  readonly email: string;
  readonly displayName: string | null;
  readonly role: Role;
  /** Invitations are inactive until accepted (see auth/permissions doc). */
  readonly accepted: boolean;
  readonly invitedAt: IsoTimestamp;
  readonly acceptedAt: IsoTimestamp | null;
  /** True for the synthetic owner row; owners cannot be removed or re-roled. */
  readonly isOwner: boolean;
}

/** Response for listing a widget's collaborators plus tier-limit context. */
export interface CollaboratorsResponse {
  readonly widgetId: string;
  /** Owner row first, then collaborators (accepted + pending). */
  readonly collaborators: readonly CollaboratorView[];
  readonly invitations?: readonly WidgetInvitationView[];
  /** Current non-owner collaborator count (accepted + pending). */
  readonly collaboratorCount: number;
  /** Per-tier collaborator cap; `null` means unlimited. Owner is excluded. */
  readonly collaboratorLimit: number | null;
  /** Whether another collaborator may be added under the owner's tier. */
  readonly canInvite: boolean;
}

/** Request body to invite a collaborator by email. */
export interface InviteCollaboratorRequest {
  readonly email: string;
  readonly role: AssignableCollaboratorRole;
}

/** Request body to change an existing collaborator's role. */
export interface ChangeCollaboratorRoleRequest {
  readonly role: AssignableCollaboratorRole;
}

/**
 * Request body to transfer ownership to an existing collaborator.
 *
 * `confirmed` MUST be `true`; the permission engine rejects unconfirmed
 * transfers (ownership transfer requires explicit confirmation).
 */
export interface TransferOwnershipRequest {
  readonly newOwnerUserId: string;
  readonly confirmed: boolean;
}

/** The current user's membership status on a widget (for non-owner views). */
export interface MembershipView {
  readonly widgetId: string;
  readonly isOwner: boolean;
  readonly role: Role | null;
  readonly accepted: boolean;
  /** True when the user has an invite awaiting their acceptance. */
  readonly pending: boolean;
}

/** Result of accepting a pending invitation. */
export interface AcceptInviteResponse {
  readonly accepted: boolean;
}

// ---------------------------------------------------------------------------
// Widget lifecycle (owner-only, API-worker mediated).
// ---------------------------------------------------------------------------

/** Request body for `POST /widgets/:id/lifecycle`. */
export interface WidgetLifecycleRequest {
  /**
   * - `activate` — publish/restore to `active` (from `draft` or `archived`).
   * - `draft` — unpublish to `draft` (renders nothing publicly).
   * - `archive` — retire to `archived` (user-restorable).
   * - `delete` — soft-delete tombstone (`archived` + `deletedAt`); hidden,
   *   history-preserving, operator-restore-only.
   */
  readonly action: WidgetLifecycleAction;
}

/** Response for a lifecycle transition: the widget's resulting lifecycle. */
export interface WidgetLifecycleResponse {
  readonly widgetId: string;
  readonly status: WidgetStatus;
  readonly deletedAt: IsoTimestamp | null;
}

/** Narrows an arbitrary value to a {@link WidgetLifecycleAction}. */
export function isWidgetLifecycleAction(value: unknown): value is WidgetLifecycleAction {
  return value === 'activate' || value === 'draft' || value === 'archive' || value === 'delete';
}

export type InvitationState = 'pending' | 'accepted' | 'declined' | 'revoked' | 'expired';

export interface WidgetInvitationView {
  readonly id: string;
  readonly email: string;
  readonly role: AssignableCollaboratorRole;
  readonly state: InvitationState;
  readonly invitedAt: IsoTimestamp;
  readonly expiresAt: IsoTimestamp;
}

export interface InvitationReview {
  readonly widgetId: string;
  readonly widgetName: string;
  readonly email: string;
  readonly role: AssignableCollaboratorRole;
  readonly state: InvitationState;
  readonly inviterEmail: string;
  readonly inviterName: string | null;
  readonly invitedAt: IsoTimestamp;
  readonly expiresAt: IsoTimestamp;
  readonly viewer: 'anonymous' | 'recipient' | 'wrong_account' | 'unverified';
  readonly signedInEmail: string | null;
}

export interface OwnershipTransferView {
  readonly id: string;
  readonly widgetId: string;
  readonly widgetName: string;
  readonly recipientId: string;
  readonly viewer: 'owner' | 'recipient';
  readonly state: 'pending' | 'accepted' | 'declined' | 'canceled' | 'expired';
  readonly expiresAt: IsoTimestamp;
}

export interface RespondToOwnershipRequest {
  readonly transferId: string;
  readonly action: 'accept' | 'decline' | 'cancel';
  readonly confirmed?: boolean;
}
