/**
 * Mapping helpers between snake_case database rows and camelCase domain types.
 * Feature work packages extend this module with typed data-access functions.
 */
import type { Announcement, Widget, WidgetConfig, WidgetStatus } from '@announceit/types';

/** Shape of a `widgets` row as returned by Supabase. */
export interface WidgetRow {
  id: string;
  owner_id: string;
  type: 'announcement';
  name: string;
  config: WidgetConfig;
  /**
   * Lifecycle columns. Typed optional so rows/fixtures serialized before the
   * lifecycle migration still map cleanly: they describe pre-lifecycle
   * widgets, which the backfill guarantees were 'active' and never deleted.
   */
  status?: WidgetStatus;
  deleted_at?: string | null;
  first_served_at?: string | null;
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
    // Pre-lifecycle rows are definitionally active + live (the migration
    // backfills exactly these values), so these defaults are backwards safe.
    status: row.status ?? 'active',
    deletedAt: row.deleted_at ?? null,
    firstServedAt: row.first_served_at ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export interface AnnouncementRow {
  id: string;
  agent_connection_name?: string | null;
  agent_revision?: string | null;
  widget_id: string;
  title: string;
  content: string;
  published: boolean;
  /**
   * Scheduling window columns. Typed optional so rows/fixtures serialized
   * before migration 0010 still map cleanly: they describe pre-scheduling
   * announcements, whose absent windows are definitionally NULL (unbounded).
   */
  starts_at?: string | null;
  ends_at?: string | null;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export function mapAnnouncement(row: AnnouncementRow): Announcement {
  return {
    id: row.id,
    widgetId: row.widget_id,
    ...(row.agent_connection_name ? { agentConnectionName: row.agent_connection_name } : {}),
    ...(row.agent_revision ? { revision: row.agent_revision } : {}),
    title: row.title,
    content: row.content,
    published: row.published,
    // Pre-scheduling rows are definitionally unbounded (migration 0010 adds
    // the columns as NULL), so these defaults are backwards safe.
    startsAt: row.starts_at ?? null,
    endsAt: row.ends_at ?? null,
    sortOrder: row.sort_order,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}
