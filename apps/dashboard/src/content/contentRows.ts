/**
 * Shared row model for the cross-widget Content hub
 * (`plan:overview-content-refresh`). One pure builder turns announcements +
 * widgets + the batched account role map + billing facts into display-ready
 * rows, so the desktop table and the phone cards never fork role gating or
 * widget-health logic. Role gating is advisory UX only — RLS is the real
 * guard — and fails closed while roles are unresolved.
 */
import type { Announcement, Role, Widget } from '@announceit/types';
import { can } from '@announceit/permissions';

export type WidgetHealth = 'verified' | 'not-embedded' | 'cap-restricted' | 'inactive';

export interface ContentRow {
  readonly announcement: Announcement;
  readonly widgetId: string;
  readonly widgetName: string;
  /** Role-aware row capabilities (advisory; hide-never-disable). */
  readonly canEdit: boolean;
  readonly canDelete: boolean;
  /** Widget-health marker shown under the widget cell. */
  readonly health: WidgetHealth;
}

/** Human-facing widget-health subline copy, per the content mockups. */
export const WIDGET_HEALTH_LABELS: Record<WidgetHealth, string> = {
  verified: 'verified',
  'not-embedded': 'not embedded',
  'cap-restricted': '⚠ cap restricted',
  inactive: 'not active',
};

export interface BuildContentRowsInput {
  readonly announcements: readonly Announcement[];
  readonly widgets: readonly Widget[];
  /** Batched account role map; `null` fails closed (nothing is editable). */
  readonly roles: ReadonlyMap<string, Role> | null;
  /** Account-level cap enforcement (owner billing); fails open when false. */
  readonly billableUsageBlocked: boolean;
}

/** Widget-health marker for a row: cap restriction outranks embed status. */
function healthOf(
  active: boolean,
  billableUsageBlocked: boolean,
  firstServedAt: Widget['firstServedAt'] | undefined,
): WidgetHealth {
  if (!active) return 'inactive';
  if (billableUsageBlocked) return 'cap-restricted';
  if (firstServedAt == null) return 'not-embedded';
  return 'verified';
}

export function buildContentRows(input: BuildContentRowsInput): ContentRow[] {
  const widgetsById = new Map(input.widgets.map((widget) => [widget.id, widget]));
  return input.announcements.map((announcement) => {
    const widget = widgetsById.get(announcement.widgetId);
    const role = input.roles?.get(announcement.widgetId) ?? null;
    const active = widget?.status === 'active';
    const health = healthOf(active, input.billableUsageBlocked, widget?.firstServedAt);
    return {
      announcement,
      widgetId: announcement.widgetId,
      widgetName: widget?.name ?? 'Unknown widget',
      canEdit: role !== null && can(role, 'announcement.edit'),
      canDelete: role !== null && can(role, 'announcement.delete'),
      health,
    };
  });
}
