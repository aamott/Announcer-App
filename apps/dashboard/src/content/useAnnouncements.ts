/**
 * React hooks for loading and mutating announcements in the dashboard (WP-08).
 *
 * `useAnnouncements` loads the list (optionally scoped to one widget) and exposes
 * a reload helper, mirroring WP-07's `useWidgets`. `useAnnouncementActions`
 * centralizes create/update/delete so both the Content hub and the widget-detail
 * Content tab share one mutation path (busy/error/success feedback included).
 */
import { useCallback, useEffect, useState } from 'react';
import type { Announcement } from '@announceit/types';
import type { CreateAnnouncementInput, UpdateAnnouncementInput } from '@announceit/api-client';
import {
  createAnnouncement,
  deleteAnnouncement,
  listAnnouncements,
  updateAnnouncement,
} from './announcementsApi.js';

function messageOf(e: unknown, fallback: string): string {
  return e instanceof Error ? e.message : fallback;
}

export interface AnnouncementsListState {
  readonly announcements: Announcement[];
  readonly loading: boolean;
  readonly error: string | null;
  readonly reload: () => void;
}

/**
 * Loads announcements visible to the current user.
 *
 * @param widgetId - When provided, restricts the list to that widget. Passing
 *   `undefined` loads every announcement the user can see (the Content hub).
 */
export function useAnnouncements(widgetId?: string): AnnouncementsListState {
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(() => {
    setLoading(true);
    setError(null);
    // Defer into the promise chain so a synchronous "not configured" throw from
    // the data layer becomes an error state instead of crashing the render.
    Promise.resolve()
      .then(() => listAnnouncements(widgetId))
      .then(setAnnouncements)
      .catch((e: unknown) => setError(messageOf(e, 'Failed to load announcements')))
      .finally(() => setLoading(false));
  }, [widgetId]);

  useEffect(() => {
    reload();
  }, [reload]);

  return { announcements, loading, error, reload };
}

export interface AnnouncementActions {
  /** True while any create/update/delete is in flight. */
  readonly busy: boolean;
  readonly error: string | null;
  readonly notice: string | null;
  /** Clears the transient error/notice feedback. */
  readonly clear: () => void;
  /** Creates an announcement; resolves `true` on success, `false` on failure. */
  readonly create: (input: CreateAnnouncementInput) => Promise<boolean>;
  /** Updates an announcement; resolves `true` on success, `false` on failure. */
  readonly update: (id: string, patch: UpdateAnnouncementInput) => Promise<boolean>;
  /** Deletes an announcement; resolves `true` on success, `false` on failure. */
  readonly remove: (announcement: Announcement) => Promise<boolean>;
}

/**
 * Encapsulates announcement mutations with shared busy/error/success feedback.
 *
 * @param onChange - Called after any successful mutation (e.g. to reload the list).
 * @returns Action callbacks plus transient feedback state. Each action returns a
 *   boolean so callers can, for example, close a dialog only on success.
 */
export function useAnnouncementActions(onChange: () => void): AnnouncementActions {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const clear = useCallback(() => {
    setError(null);
    setNotice(null);
  }, []);

  /**
   * Runs a mutation with unified feedback handling.
   *
   * @param op - The async mutation to execute.
   * @param success - Success message shown on completion.
   * @param fallback - Error message used when the thrown error has no message.
   */
  const run = useCallback(
    async (op: () => Promise<unknown>, success: string, fallback: string): Promise<boolean> => {
      setBusy(true);
      setError(null);
      setNotice(null);
      try {
        await op();
        setNotice(success);
        onChange();
        return true;
      } catch (e) {
        setError(messageOf(e, fallback));
        return false;
      } finally {
        setBusy(false);
      }
    },
    [onChange],
  );

  const create = useCallback(
    (input: CreateAnnouncementInput) =>
      run(
        () => createAnnouncement(input),
        'Announcement created.',
        'Failed to create announcement.',
      ),
    [run],
  );

  const update = useCallback(
    (id: string, patch: UpdateAnnouncementInput) =>
      run(
        () => updateAnnouncement(id, patch),
        'Announcement saved.',
        'Failed to save announcement.',
      ),
    [run],
  );

  const remove = useCallback(
    (announcement: Announcement) =>
      run(
        () => deleteAnnouncement(announcement.id),
        `Deleted “${announcement.title}”.`,
        'Failed to delete announcement.',
      ),
    [run],
  );

  return { busy, error, notice, clear, create, update, remove };
}
