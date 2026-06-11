/**
 * Mapping helpers between snake_case database rows and camelCase domain types.
 * Feature work packages extend this module with typed data-access functions.
 */
import type { Announcement, Widget, WidgetConfig } from '@announceit/types';

/** Shape of a `widgets` row as returned by Supabase. */
export interface WidgetRow {
  id: string;
  owner_id: string;
  type: 'announcement';
  name: string;
  config: WidgetConfig;
  created_at: string;
  updated_at: string;
}

export function mapWidget(row: WidgetRow): Widget {
  return {
    id: row.id,
    ownerId: row.owner_id,
    type: row.type,
    name: row.name,
    config: row.config,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export interface AnnouncementRow {
  id: string;
  widget_id: string;
  title: string;
  content: string;
  published: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export function mapAnnouncement(row: AnnouncementRow): Announcement {
  return {
    id: row.id,
    widgetId: row.widget_id,
    title: row.title,
    content: row.content,
    published: row.published,
    sortOrder: row.sort_order,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}
