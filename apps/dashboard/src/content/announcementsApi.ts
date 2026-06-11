/**
 * Dashboard-side announcement service (WP-08).
 *
 * Thin wrapper that resolves the browser Supabase client and delegates to the
 * typed data-access helpers in `@announceit/api-client`. CRUD runs with the
 * caller's anon session; RLS is the authoritative authorization layer. The API
 * worker is reserved for Stripe secret operations and is intentionally NOT used
 * for announcement CRUD. Mirrors the WP-07 `widgetsApi` pattern.
 */
import type { Announcement } from '@announceit/types';
import {
  createAnnouncement as createAnnouncementRow,
  deleteAnnouncement as deleteAnnouncementRow,
  getAnnouncement as getAnnouncementRow,
  listAnnouncements as listAnnouncementRows,
  updateAnnouncement as updateAnnouncementRow,
  type CreateAnnouncementInput,
  type UpdateAnnouncementInput,
} from '@announceit/api-client';
import { getDashboardSupabase } from '../auth/supabaseClient.js';

/** Error thrown when the dashboard has no configured Supabase client. */
export class AnnouncementsUnavailableError extends Error {
  constructor() {
    super(
      'Announcement storage is not configured. Set VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY.',
    );
    this.name = 'AnnouncementsUnavailableError';
  }
}

/** Returns the configured client or throws a user-actionable error. */
function requireClient() {
  const client = getDashboardSupabase();
  if (!client) throw new AnnouncementsUnavailableError();
  return client;
}

export function listAnnouncements(widgetId?: string): Promise<Announcement[]> {
  return listAnnouncementRows(requireClient(), widgetId);
}

export function getAnnouncement(id: string): Promise<Announcement | null> {
  return getAnnouncementRow(requireClient(), id);
}

export function createAnnouncement(input: CreateAnnouncementInput): Promise<Announcement> {
  return createAnnouncementRow(requireClient(), input);
}

export function updateAnnouncement(
  id: string,
  patch: UpdateAnnouncementInput,
): Promise<Announcement> {
  return updateAnnouncementRow(requireClient(), id, patch);
}

export function deleteAnnouncement(id: string): Promise<void> {
  return deleteAnnouncementRow(requireClient(), id);
}
