/**
 * Customer-facing role presentation copy (plan:share-dialog).
 *
 * SINGLE SOURCE for role labels, capability/exclusion sentences, and power-path
 * warnings. Both the dashboard (role pickers, sharing sheets) and the email
 * templates (`@announceit/email`) consume this module so the copy never forks.
 * Internal enum names stay unchanged in code and API payloads; these strings
 * are the only copy shown at role-choice points. Keep in lockstep with
 * `plans/ui-overhaul/08-sharing.md` and the capability semantics of
 * {@link ROLE_CAPABILITIES} in `./matrix.ts` — when the matrix changes, this
 * copy must move with it.
 *
 * NOTE: the sentences are deliberately plain-language summaries, not
 * exhaustive capability lists — e.g. the editor summary does not enumerate
 * every grant (announcement create/delete, widget clone). Capability
 * precision belongs in the matrix; this copy is the customer-facing gist.
 */
import type { Role } from '@announceit/types';

/** Plain-language presentation of one role for customers. */
export interface RolePresentation {
  /** Plain role name used when referring to the role in prose ("Editor"). */
  readonly name: string;
  /**
   * Action-language label shown at role-choice points
   * ("Can manage announcements"). The choice IS the copy.
   */
  readonly label: string;
  /**
   * Capability sentence plus exactly one exclusion, per the RoleBasedInvite
   * pattern ("Can create, edit, and delete announcements. Cannot change
   * design, settings, or people.").
   */
  readonly description: string;
  /**
   * Optional power-path warning surfaced when the role grants a sensitive
   * capability — e.g. the editor's custom-CSS path (`widget.design.edit`
   * covers the designer's custom CSS, a trusted-collaborator feature that can
   * change how the widget looks on the owner's site).
   */
  readonly warning?: string;
}

/**
 * Role presentation keyed by role. Mirrors {@link ROLE_CAPABILITIES}:
 *
 * - viewer: read-only (`*.view` only) — "Cannot change anything."
 * - announcement_manager: + announcement create/edit/delete, no design,
 *   settings, or people capabilities.
 * - editor: + widget config/design/clone, still no `collaborator.manage` or
 *   `ownership.transfer`; `widget.design.edit` carries the custom-CSS warning.
 * - owner: everything, including people and ownership transfer.
 */
export const ROLE_PRESENTATION: Record<Role, RolePresentation> = {
  owner: {
    name: 'Owner',
    label: 'Widget owner',
    description: 'Full control of this widget, including people and ownership transfer.',
  },
  announcement_manager: {
    name: 'Announcement Manager',
    label: 'Can manage announcements',
    description:
      'Can create, edit, and delete announcements. Cannot change design, settings, or people.',
  },
  editor: {
    name: 'Editor',
    label: 'Can edit widget',
    description:
      'Can edit announcements, design, and widget settings. Cannot manage people or transfer ownership.',
    warning:
      'Editors can write custom CSS — code that changes how the widget looks on the site it is embedded in.',
  },
  viewer: {
    name: 'Viewer',
    label: 'Can view only',
    description: 'Can view widget content and analytics. Cannot change anything.',
  },
};

/** Returns the action-language label for a role ("Can manage announcements"). */
export function rolePresentationLabel(role: Role): string {
  return ROLE_PRESENTATION[role].label;
}
