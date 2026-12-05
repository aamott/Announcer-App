/**
 * Presentational list of {@link AnnouncementCard}s (WP-08), shared by the
 * Content hub and the widget-detail Content tab.
 *
 * The hub passes `widgetInfo` to surface each announcement's owning widget (name
 * + link); the widget tab omits it because the widget context is already known.
 */
import type { Announcement } from '@announceit/types';
import { WidgetRoleProvider } from '../auth/WidgetRoleContext.js';
import { AnnouncementCard } from './AnnouncementCard.js';

export interface AnnouncementListProps {
  readonly announcements: readonly Announcement[];
  readonly onEdit: (announcement: Announcement) => void;
  readonly onDelete: (announcement: Announcement) => void;
  readonly busy?: boolean;
  /** Resolves the owning widget's display info (hub only). */
  readonly widgetInfo?: (widgetId: string) => { name: string; href: string } | undefined;
}

export function AnnouncementList({
  announcements,
  onEdit,
  onDelete,
  busy = false,
  widgetInfo,
}: AnnouncementListProps) {
  return (
    <ul className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
      {announcements.map((announcement) => {
        const info = widgetInfo?.(announcement.widgetId);
        return (
          <li key={announcement.id}>
            {/*
             * Every row is scoped to its OWN widget's role. In the cross-widget
             * hub this is what keeps an owner row's Edit/Delete controls from
             * leaking onto a viewer-only row (or vice versa). The providers all
             * share the batched account-level role loader, so a full list still
             * costs one bounded account query — no per-row fanout. Inside the
             * widget detail tab this re-resolves the same widget id, preserving
             * fail-closed behavior.
             */}
            <WidgetRoleProvider widgetId={announcement.widgetId}>
              <AnnouncementCard
                announcement={announcement}
                widgetName={info?.name}
                widgetHref={info?.href}
                onEdit={onEdit}
                onDelete={onDelete}
                busy={busy}
              />
            </WidgetRoleProvider>
          </li>
        );
      })}
    </ul>
  );
}
