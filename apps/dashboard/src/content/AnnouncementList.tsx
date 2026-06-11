/**
 * Presentational list of {@link AnnouncementCard}s (WP-08), shared by the
 * Content hub and the widget-detail Content tab.
 *
 * The hub passes `widgetInfo` to surface each announcement's owning widget (name
 * + link); the widget tab omits it because the widget context is already known.
 */
import type { Announcement } from '@announceit/types';
import { AnnouncementCard } from './AnnouncementCard.js';
import styles from './AnnouncementList.module.css';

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
    <ul className={styles.list}>
      {announcements.map((announcement) => {
        const info = widgetInfo?.(announcement.widgetId);
        return (
          <li key={announcement.id} className={styles.item}>
            <AnnouncementCard
              announcement={announcement}
              widgetName={info?.name}
              widgetHref={info?.href}
              onEdit={onEdit}
              onDelete={onDelete}
              busy={busy}
            />
          </li>
        );
      })}
    </ul>
  );
}
