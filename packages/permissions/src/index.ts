/**
 * Pure permission logic for AnnounceIt.
 *
 * No I/O, no framework dependencies — safe to import in the dashboard, admin,
 * the worker, and tests. Server-side enforcement (RLS) must mirror these rules.
 */
import type { Capability, Role, Tier } from '@announceit/types';
import { TIER_LIMITS } from '@announceit/types';
import { ROLE_CAPABILITIES } from './matrix.js';

export { ROLE_CAPABILITIES } from './matrix.js';
export { ROLE_PRESENTATION, rolePresentationLabel } from './rolePresentation.js';
export type { RolePresentation } from './rolePresentation.js';

/**
 * Returns whether `role` is granted `capability`.
 *
 * @param role - The collaborator's role on the widget.
 * @param capability - The capability being checked.
 * @returns `true` if the role may perform the action.
 */
export function can(role: Role, capability: Capability): boolean {
  return ROLE_CAPABILITIES[role].has(capability);
}

/** Returns all capabilities granted to a role (defensive copy). */
export function capabilitiesFor(role: Role): Capability[] {
  return [...ROLE_CAPABILITIES[role]];
}

/**
 * Result of validating an ownership transfer.
 *
 * Ownership rules (`plans/features/auth.md`): each widget has exactly one
 * owner; assigning the owner role transfers ownership; the previous owner
 * becomes an editor; explicit confirmation is required.
 */
export interface OwnershipTransferResult {
  readonly allowed: boolean;
  readonly reason?: string;
  /** Role the previous owner should hold after a successful transfer. */
  readonly previousOwnerNewRole: Extract<Role, 'editor'>;
}

/**
 * Validates an ownership transfer request.
 *
 * @param actorRole - Role of the user initiating the transfer.
 * @param targetIsCurrentOwner - Whether the target user is already the owner.
 * @param confirmed - Whether the actor explicitly confirmed the transfer.
 */
export function evaluateOwnershipTransfer(
  actorRole: Role,
  targetIsCurrentOwner: boolean,
  confirmed: boolean,
): OwnershipTransferResult {
  const base = { previousOwnerNewRole: 'editor' as const };

  if (!can(actorRole, 'ownership.transfer')) {
    return { ...base, allowed: false, reason: 'Only the owner can transfer ownership.' };
  }
  if (targetIsCurrentOwner) {
    return { ...base, allowed: false, reason: 'Target is already the owner.' };
  }
  if (!confirmed) {
    return { ...base, allowed: false, reason: 'Ownership transfer requires confirmation.' };
  }
  return { ...base, allowed: true };
}

/**
 * Whether another collaborator can be added to a widget without exceeding the
 * tier's collaborator limit. The owner is NOT counted toward the limit.
 *
 * @param tier - The owner's subscription tier.
 * @param currentCollaboratorCount - Current non-owner collaborators (accepted + pending).
 */
export function canAddCollaborator(tier: Tier, currentCollaboratorCount: number): boolean {
  const limit = TIER_LIMITS[tier].maxCollaborators;
  if (limit === null) return true; // unlimited
  return currentCollaboratorCount < limit;
}

/**
 * Whether the account can create another widget under its tier cap.
 *
 * @param tier - The account's subscription tier.
 * @param currentWidgetCount - Number of widgets the account currently owns.
 */
export function canCreateWidget(tier: Tier, currentWidgetCount: number): boolean {
  return currentWidgetCount < TIER_LIMITS[tier].maxWidgets;
}
