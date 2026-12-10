/**
 * Collaborator collection view assembly.
 *
 * This boundary owns the synthetic owner row plus batched user hydration so
 * collection responses stay O(1) in PostgREST subrequests rather than scaling
 * with collaborator count.
 */
import type { CollaboratorView, CollaboratorsResponse } from '@announceit/types';
import { TIER_LIMITS } from '@announceit/types';
import { canAddCollaborator } from '@announceit/permissions';
import type { CollaboratorStore, WidgetRecord } from './collaboratorsStore.js';

/** Persistence surface needed to render collaborator collections. */
export type CollaboratorViewStore = Pick<
  CollaboratorStore,
  'listCollaborators' | 'getOwnerTier' | 'getUsersByIds'
>;

/**
 * Builds the {@link CollaboratorsResponse} for a widget: a synthetic owner row
 * first, then collaborators (accepted + pending), plus tier-limit context.
 */
export async function buildCollaboratorsResponse(
  store: CollaboratorViewStore,
  widget: WidgetRecord,
): Promise<CollaboratorsResponse> {
  const [rows, tier] = await Promise.all([
    store.listCollaborators(widget.id),
    store.getOwnerTier(widget.ownerId),
  ]);
  const users = await store.getUsersByIds([widget.ownerId, ...rows.map((row) => row.userId)]);
  const usersById = new Map(users.map((user) => [user.id, user]));
  const owner = usersById.get(widget.ownerId);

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

  const collaboratorViews: CollaboratorView[] = rows.map((row) => {
    const user = usersById.get(row.userId);
    return {
      userId: row.userId,
      email: user?.email ?? '',
      displayName: user?.displayName ?? null,
      role: row.role,
      accepted: row.accepted,
      invitedAt: row.invitedAt,
      acceptedAt: row.acceptedAt,
      isOwner: false,
    };
  });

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
