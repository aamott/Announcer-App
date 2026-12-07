/**
 * Customer-facing collaboration role copy (plan:share-dialog).
 *
 * Internal enum names stay unchanged in code and API payloads; these labels and
 * capability/exclusion sentences are the only copy shown at role-choice points.
 * Keep this module in lockstep with `plans/ui-overhaul/08-sharing.md`.
 */
import type { AssignableCollaboratorRole, Role } from '@announceit/types';

export interface RoleCopy {
  readonly label: string;
  readonly description: string;
}

export const COLLABORATOR_ROLE_COPY: Record<Role, RoleCopy> = {
  owner: {
    label: 'Widget owner',
    description: 'Full control of this widget, including people and ownership transfer.',
  },
  announcement_manager: {
    label: 'Can manage announcements',
    description:
      'Can create, edit, and delete announcements. Cannot change design, settings, or people.',
  },
  editor: {
    label: 'Can edit widget',
    description:
      'Can edit announcements, design, and widget settings. Cannot manage people or transfer ownership.',
  },
  viewer: {
    label: 'Can view only',
    description: 'Can view widget content and analytics. Cannot change anything.',
  },
};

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
  return COLLABORATOR_ROLE_COPY[role].label;
}
