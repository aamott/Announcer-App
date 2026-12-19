/**
 * Typed announcement data-access for the dashboard (WP-08).
 *
 * All announcement CRUD goes through the browser Supabase client; Row Level
 * Security (migrations 0001/0002) is the authoritative authorization layer. The
 * `announcements_write` policy already restricts writes to
 * owner/editor/announcement_manager and reads to any widget member, so a denied
 * write surfaces here as a Supabase error rather than silently succeeding. These
 * helpers never use the billing API worker (that is reserved for Stripe secrets).
 *
 * The functions are pure data-access (they take an explicit `SupabaseClient`),
 * which keeps them framework-agnostic and unit-testable with a fake client. This
 * mirrors the WP-07 widget data-access in `widgets.ts`.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Announcement } from '@announceit/types';
import { mapAnnouncement, type AnnouncementRow } from './mappers.js';

/** Table + column list reused by every query so the row shape stays in sync. */
const ANNOUNCEMENTS_TABLE = 'announcements';
const ANNOUNCEMENT_COLUMNS =
  'id, widget_id, title, content, published, starts_at, ends_at, sort_order, created_at, updated_at, agent_connection_name, agent_revision';

/** Fields required to create an announcement. */
export interface CreateAnnouncementInput {
  /** Owning widget; RLS requires the caller to hold a writing role on it. */
  readonly widgetId: string;
  readonly title: string;
  readonly content: string;
  /** Defaults to the DB default (`true`) when omitted. No drafts in Phase 1. */
  readonly published?: boolean;
  /**
   * Optional scheduling window start (ISO-8601). `null`/omitted = started.
   * When both bounds are set the end must be after the start — the database
   * CHECK constraint rejects inverted windows.
   */
  readonly startsAt?: string | null;
  /** Optional scheduling window end (ISO-8601). `null`/omitted = no automatic end. */
  readonly endsAt?: string | null;
  /** Manual feed ordering; lower sorts first. Defaults to the DB default (0). */
  readonly sortOrder?: number;
}

/**
 * Partial update for an announcement. Only provided fields are written; the
 * `updated_at` column is always refreshed. For the nullable scheduling window
 * fields, `null` CLEARS the bound while omitting the key leaves it untouched.
 */
export interface UpdateAnnouncementInput {
  readonly title?: string;
  readonly content?: string;
  readonly published?: boolean;
  readonly startsAt?: string | null;
  readonly endsAt?: string | null;
  readonly sortOrder?: number;
}

/**
 * Throws a descriptive error when a Supabase call fails.
 *
 * @param error - The `{ message }` error returned by supabase-js, if any.
 * @param action - Human-readable description used in the thrown message.
 */
function assertNoError(error: { message: string } | null, action: string): void {
  if (error) {
    throw new Error(`Failed to ${action}: ${error.message}`);
  }
}

/**
 * Lists announcements visible to the current user, optionally scoped to a single
 * widget. Visibility (cross-tenant isolation) is enforced by RLS, not this query.
 *
 * Ordering matches the runtime feed: manual `sort_order` ascending, then newest
 * first — deterministic for both the cross-widget hub and a single widget's tab.
 *
 * @param client - Supabase client running with the caller's session.
 * @param widgetId - When provided, restricts results to that widget.
 */
export async function listAnnouncements(
  client: SupabaseClient,
  widgetId?: string,
): Promise<Announcement[]> {
  let query = client.from(ANNOUNCEMENTS_TABLE).select(ANNOUNCEMENT_COLUMNS);
  if (widgetId) {
    query = query.eq('widget_id', widgetId);
  }
  const { data, error } = await query
    .order('sort_order', { ascending: true })
    .order('created_at', { ascending: false });
  assertNoError(error, 'load announcements');
  return ((data ?? []) as AnnouncementRow[]).map(mapAnnouncement);
}

/** Fetches a single announcement by id, or `null` when not found / not permitted. */
export async function getAnnouncement(
  client: SupabaseClient,
  id: string,
): Promise<Announcement | null> {
  const { data, error } = await client
    .from(ANNOUNCEMENTS_TABLE)
    .select(ANNOUNCEMENT_COLUMNS)
    .eq('id', id)
    .maybeSingle();
  assertNoError(error, 'load announcement');
  return data ? mapAnnouncement(data as AnnouncementRow) : null;
}

/** Copies provided optional announcement fields into snake_case DB columns. */
function assignAnnouncementFields(
  row: Record<string, unknown>,
  fields: UpdateAnnouncementInput,
): void {
  if (fields.title !== undefined) row['title'] = fields.title;
  if (fields.content !== undefined) row['content'] = fields.content;
  if (fields.published !== undefined) row['published'] = fields.published;
  if (fields.startsAt !== undefined) row['starts_at'] = fields.startsAt;
  if (fields.endsAt !== undefined) row['ends_at'] = fields.endsAt;
  if (fields.sortOrder !== undefined) row['sort_order'] = fields.sortOrder;
}

/** Persists a new announcement row and returns the created announcement. */
export async function createAnnouncement(
  client: SupabaseClient,
  input: CreateAnnouncementInput,
): Promise<Announcement> {
  // Build the row with only the columns we set; the DB fills `published`/
  // `sort_order` defaults when those optional fields are omitted.
  const row: Record<string, unknown> = { widget_id: input.widgetId };
  assignAnnouncementFields(row, input);

  const { data, error } = await client
    .from(ANNOUNCEMENTS_TABLE)
    .insert(row)
    .select(ANNOUNCEMENT_COLUMNS)
    .single();
  assertNoError(error, 'create announcement');
  return mapAnnouncement(data as AnnouncementRow);
}

/**
 * Applies a partial update to an announcement and returns the updated row.
 *
 * @param client - Supabase client.
 * @param id - Id of the announcement to update.
 * @param patch - Fields to change; omitted fields are left untouched.
 */
export async function updateAnnouncement(
  client: SupabaseClient,
  id: string,
  patch: UpdateAnnouncementInput,
  expectedRevision?: string | null,
): Promise<Announcement> {
  const row: Record<string, unknown> = { updated_at: new Date().toISOString() };
  assignAnnouncementFields(row, patch);

  let query = client.from(ANNOUNCEMENTS_TABLE).update(row).eq('id', id);
  if (expectedRevision === null) query = query.is('agent_revision', null);
  if (typeof expectedRevision === 'string') query = query.eq('agent_revision', expectedRevision);
  const { data, error } = await query.select(ANNOUNCEMENT_COLUMNS).maybeSingle();
  assertNoError(error, 'update announcement');
  if (!data) throw new AnnouncementConflictError();
  return mapAnnouncement(data as AnnouncementRow);
}

export class AnnouncementConflictError extends Error {
  constructor() {
    super('This entry changed or is unavailable. Reopen it to review the latest version.');
    this.name = 'AnnouncementConflictError';
  }
}

/** Permanently deletes an announcement. */
export async function deleteAnnouncement(client: SupabaseClient, id: string): Promise<void> {
  const { error } = await client.from(ANNOUNCEMENTS_TABLE).delete().eq('id', id);
  assertNoError(error, 'delete announcement');
}
