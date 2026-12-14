/**
 * Sharing API calls + a React hook for loading/mutating a widget's collaborators
 * (WP-09).
 *
 * All collaboration mutations go through the authenticated API worker (mirrors
 * the billing UI): the worker holds the service-role key, re-enforces ownership
 * server-side, writes immutable audit logs, and triggers WP-14 emails. The
 * client here is UX only — it never bypasses server authorization.
 */
import { useCallback, useEffect, useState } from 'react';
import type {
  AcceptInviteResponse,
  AssignableCollaboratorRole,
  ChangeCollaboratorRoleRequest,
  CollaboratorsResponse,
  InviteCollaboratorRequest,
  OwnershipTransferView,
  TransferOwnershipRequest,
} from '@announceit/types';
import { api } from '../api/client.js';
import { fetchWidgetMembership, invalidateWidgetRoles } from '../auth/widgetMembershipApi.js';

const base = (widgetId: string) => `/widgets/${encodeURIComponent(widgetId)}`;

/** Lists collaborators (owner-only on the server). */
export function fetchCollaborators(widgetId: string): Promise<CollaboratorsResponse> {
  return api.get<CollaboratorsResponse>(`${base(widgetId)}/collaborators`);
}

/** Returns the current user's membership status for a widget. */
export const fetchMembership = fetchWidgetMembership;

/** Invites a collaborator by email with a role (pending until accepted). */
export function inviteCollaborator(
  widgetId: string,
  email: string,
  role: AssignableCollaboratorRole,
): Promise<CollaboratorsResponse> {
  const body: InviteCollaboratorRequest = { email, role };
  return api.post<CollaboratorsResponse>(`${base(widgetId)}/collaborators`, body);
}

/** Changes a collaborator's role. */
export function changeCollaboratorRole(
  widgetId: string,
  userId: string,
  role: AssignableCollaboratorRole,
): Promise<CollaboratorsResponse> {
  const body: ChangeCollaboratorRoleRequest = { role };
  return api.patch<CollaboratorsResponse>(
    `${base(widgetId)}/collaborators/${encodeURIComponent(userId)}`,
    body,
  );
}

export function manageInvitation(
  widgetId: string,
  invitationId: string,
  action: 'resend' | 'revoke' | 'role',
  role?: AssignableCollaboratorRole,
): Promise<CollaboratorsResponse> {
  const url = `${base(widgetId)}/invitations/${encodeURIComponent(invitationId)}`;
  switch (action) {
    case 'resend':
      return api.post<CollaboratorsResponse>(`${url}/resend`);
    case 'revoke':
      return api.del<CollaboratorsResponse>(url);
    case 'role':
      return api.patch<CollaboratorsResponse>(url, { role });
  }
}

export async function fetchInvitationLink(widgetId: string, invitationId: string): Promise<string> {
  const { url } = await api.get<{ url: string }>(
    `${base(widgetId)}/invitations/${encodeURIComponent(invitationId)}/link`,
  );
  return url;
}

/** Removes a collaborator from a widget. */
export function removeCollaborator(
  widgetId: string,
  userId: string,
): Promise<CollaboratorsResponse> {
  return api.del<CollaboratorsResponse>(
    `${base(widgetId)}/collaborators/${encodeURIComponent(userId)}`,
  );
}

/** Accepts the current user's pending invitation. */
export async function acceptInvite(widgetId: string): Promise<AcceptInviteResponse> {
  const result = await api.post<AcceptInviteResponse>(`${base(widgetId)}/collaborators/accept`);
  invalidateWidgetRoles();
  return result;
}

/** Requests ownership transfer to an existing collaborator. */
export async function transferOwnership(
  widgetId: string,
  newOwnerUserId: string,
): Promise<CollaboratorsResponse | OwnershipTransferView> {
  const body: TransferOwnershipRequest = { newOwnerUserId, confirmed: true };
  const result = await api.post<CollaboratorsResponse | OwnershipTransferView>(
    `${base(widgetId)}/ownership`,
    body,
  );
  if ('collaborators' in result) invalidateWidgetRoles();
  return result;
}

export interface CollaboratorsState {
  readonly data: CollaboratorsResponse | null;
  readonly loading: boolean;
  readonly error: string | null;
  readonly reload: () => void;
  /** Replaces the loaded state after a successful mutation. */
  readonly apply: (next: CollaboratorsResponse) => void;
}

function messageOf(e: unknown, fallback: string): string {
  return e instanceof Error ? e.message : fallback;
}

/** Loads a widget's collaborators on mount and exposes reload/apply helpers. */
export function useCollaborators(widgetId: string): CollaboratorsState {
  const [data, setData] = useState<CollaboratorsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(() => {
    setLoading(true);
    setError(null);
    fetchCollaborators(widgetId)
      .then(setData)
      .catch((e: unknown) => setError(messageOf(e, 'Failed to load collaborators')))
      .finally(() => setLoading(false));
  }, [widgetId]);

  useEffect(() => {
    reload();
  }, [reload]);

  return { data, loading, error, reload, apply: setData };
}
