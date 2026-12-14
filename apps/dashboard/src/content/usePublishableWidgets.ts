/**
 * Cross-widget "where can I publish?" composition for top-level surfaces
 * (Content hub, Overview) where no single widget scope exists.
 *
 * A widget is publishable when the account's server-resolved role on THAT
 * widget grants `announcement.create` — never a global or accidental role.
 * The roles come from the shared batched account loader, so this hook adds no
 * requests beyond the one bounded account query. It fails closed: while roles
 * load or fail, nothing is publishable. RLS remains the real guard; this only
 * keeps entry points honest.
 */
import { useMemo } from 'react';
import { isFeedWidgetType, type FeedWidgetType, type Widget } from '@announceit/types';
import { can } from '@announceit/permissions';
import { useAccountWidgetRoles, type WidgetRoleStatus } from '../auth/WidgetRoleContext.js';

export interface PublishableWidgetsState {
  /** Widgets the user may publish announcements to. Empty until roles resolve. */
  readonly publishable: Array<Widget & { type: FeedWidgetType }>;
  /** True once roles are ready AND at least one widget is publishable. */
  readonly canPublishAnywhere: boolean;
  /** Resolution status so callers can distinguish loading from genuinely denied. */
  readonly rolesStatus: WidgetRoleStatus;
}

export function usePublishableWidgets(widgets: readonly Widget[]): PublishableWidgetsState {
  const { roles, status } = useAccountWidgetRoles();

  const publishable = useMemo(() => {
    if (!roles) return [];
    return widgets.filter((w): w is Widget & { type: FeedWidgetType } => {
      const role = roles.get(w.id);
      return isFeedWidgetType(w.type) && role !== undefined && can(role, 'announcement.create');
    });
  }, [widgets, roles]);

  return {
    publishable,
    canPublishAnywhere: status === 'ready' && publishable.length > 0,
    rolesStatus: status,
  };
}
