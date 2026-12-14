/**
 * Role -> capability matrix.
 *
 * Source of truth: `plans/features/auth.md` and
 * `plans/phase-1-ui-nav.md` (permissions-aware UI).
 *
 * This matrix is the single definition consumed by:
 *   - the dashboard UI (to hide/disable controls), and
 *   - server-side checks (mirrored by Supabase RLS).
 *
 * The client is never trusted as the source of truth; RLS must enforce the same
 * rules independently (see `supabase/migrations`).
 */
import type { Capability, Role } from '@announceit/types';

/** Capabilities granted to each role. */
export const ROLE_CAPABILITIES: Record<Role, ReadonlySet<Capability>> = {
  viewer: new Set<Capability>(['widget.view', 'analytics.view', 'announcement.view']),

  announcement_manager: new Set<Capability>([
    'widget.view',
    'analytics.view',
    'announcement.view',
    'announcement.create',
    'announcement.edit',
    'announcement.delete',
    'widget.content.edit',
  ]),

  editor: new Set<Capability>([
    'widget.view',
    'analytics.view',
    'announcement.view',
    'announcement.create',
    'announcement.edit',
    'announcement.delete',
    'widget.content.edit',
    'widget.config.edit',
    'widget.design.edit',
    'widget.clone',
  ]),

  owner: new Set<Capability>([
    'widget.view',
    'analytics.view',
    'announcement.view',
    'announcement.create',
    'announcement.edit',
    'announcement.delete',
    'widget.content.edit',
    'widget.config.edit',
    'widget.design.edit',
    'widget.clone',
    'widget.delete',
    'collaborator.manage',
    'ownership.transfer',
    'billing.manage',
  ]),
};
