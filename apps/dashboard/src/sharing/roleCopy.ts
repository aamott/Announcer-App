/**
 * Customer-facing collaboration role copy (plan:share-dialog).
 *
 * The copy itself lives ONCE in `@announceit/permissions` (rolePresentation.ts)
 * so the dashboard and the email templates never fork it; this module re-exports
 * it under the dashboard's established names and adds the picker ordering,
 * which is dashboard-specific UX. Keep in lockstep with
 * `plans/ui-overhaul/08-sharing.md`.
 */
import { ROLE_PRESENTATION, rolePresentationLabel } from '@announceit/permissions';
import type { RolePresentation } from '@announceit/permissions';
import type { AssignableCollaboratorRole, Role } from '@announceit/types';

export type RoleCopy = RolePresentation;

export const COLLABORATOR_ROLE_COPY: Record<Role, RoleCopy> = ROLE_PRESENTATION;

/**
 * Invitation/assignment order. The safest role that completes the most common
 * job is first and is the default; broader access is a deliberate upgrade.
 */
export const ASSIGNABLE_ROLE_PICKER_ORDER: readonly AssignableCollaboratorRole[] = [
  'announcement_manager',
  'editor',
  'viewer',
];

export function collaboratorRoleLabel(role: Role): string {
  return rolePresentationLabel(role);
}
