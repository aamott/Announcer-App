/**
 * Collaboration roles for a widget.
 *
 * Source of truth: `plans/features/auth.md`.
 * Each widget has exactly one `owner`. All other collaborators hold one of the
 * remaining roles. Authorization is enforced server-side (RLS + worker); these
 * types only describe the shape used by the shared permission engine and UI.
 */
export const ROLES = ['owner', 'editor', 'announcement_manager', 'viewer'] as const;

export type Role = (typeof ROLES)[number];

/**
 * Capabilities that a role may be granted. The permissions engine in
 * `@announceit/permissions` maps `Role` -> `Set<Capability>`.
 */
export const CAPABILITIES = [
  // Read
  'widget.view',
  'analytics.view',
  'announcement.view',
  // Announcement management
  'announcement.create',
  'announcement.edit',
  'announcement.delete',
  'widget.content.edit',
  // Widget configuration / design
  'widget.config.edit',
  'widget.design.edit',
  // Lifecycle
  'widget.delete',
  'widget.clone',
  // Collaboration
  'collaborator.manage',
  'ownership.transfer',
  // Billing
  'billing.manage',
] as const;

export type Capability = (typeof CAPABILITIES)[number];
