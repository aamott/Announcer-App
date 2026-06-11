/**
 * Role -> capability matrix.
 *
 * Source of truth: `plan docs/02_AUTH_AND_PERMISSIONS.MD` and the
 * "Phase 1 Permissions-Aware UI" section of `plan docs/PHASE_1_UI_PLAN.md`.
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
  ]),

  editor: new Set<Capability>([
    'widget.view',
    'analytics.view',
    'announcement.view',
    'announcement.create',
    'announcement.edit',
    'announcement.delete',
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
    'widget.config.edit',
    'widget.design.edit',
    'widget.clone',
    'widget.delete',
    'collaborator.manage',
    'ownership.transfer',
    'billing.manage',
  ]),
};
