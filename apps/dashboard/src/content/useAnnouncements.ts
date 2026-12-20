/**
 * React hooks for loading and mutating announcements in the dashboard (WP-08).
 *
 * `useAnnouncements` loads the list (optionally scoped to one widget) and exposes
 * a reload helper, mirroring WP-07's `useWidgets`. `useAnnouncementActions`
 * centralizes create/update/delete so both the Content hub and the widget-detail
 * Content tab share one mutation path (busy/error/success feedback included).
 */
import { createElement, useCallback, useEffect, useState, type ReactNode } from 'react';
import { isWithinScheduleWindow, type Announcement, type FeedWidgetType } from '@announceit/types';
import {
  AnnouncementConflictError,
  type CreateAnnouncementInput,
  type UpdateAnnouncementInput,
} from '@announceit/api-client';
import { widgetRuntimeOrigin } from '../widgets/embed.js';
import {
  createAnnouncement,
  deleteAnnouncement,
  listAnnouncements,
  updateAnnouncement,
} from './announcementsApi.js';

/**
 * Builds the success confirmation for a create/update: the message plus a
 * "View live" link to the widget's public runtime payload, opening in a new
 * tab. Rendered inside the pages' existing success `StatusMessage` — the
 * notice is a node (not a bare string) so no page changes are needed.
 *
 * @param message - The base confirmation message.
 * @param widgetId - The owning widget; when absent the plain message is used.
 */
function publishNotice(message: string, widgetId: string | undefined): ReactNode {
  if (!widgetId) return message;
  const href = `${widgetRuntimeOrigin()}/widget/${widgetId}`;
  return createElement(
    'span',
    null,
    `${message} `,
    createElement(
      'a',
      {
        href,
        target: '_blank',
        rel: 'noreferrer',
        className: 'font-semibold underline',
      },
      'View live',
    ),
  );
}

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
export function useAnnouncements(widgetId?: string, enabled = true): AnnouncementsListState {
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(() => {
    if (!enabled) return;
    setLoading(true);
    setError(null);
    // Defer into the promise chain so a synchronous "not configured" throw from
    // the data layer becomes an error state instead of crashing the render.
    Promise.resolve()
      .then(() => listAnnouncements(widgetId))
      .then(setAnnouncements)
      .catch((e: unknown) => setError(messageOf(e, 'Failed to load announcements')))
      .finally(() => setLoading(false));
  }, [enabled, widgetId]);

  useEffect(() => {
    reload();
  }, [reload]);

  return { announcements, loading, error, reload };
}

export interface AnnouncementActions {
  /** True while any create/update/delete is in flight. */
  readonly busy: boolean;
  readonly error: string | null;
  /** Success feedback; a node so confirmations can include a live-view link. */
  readonly notice: ReactNode;
  /** Clears the transient error/notice feedback. */
  readonly clear: () => void;
  /** Creates an announcement; resolves `true` on success, `false` on failure. */
  readonly create: (input: CreateAnnouncementInput, type?: FeedWidgetType) => Promise<boolean>;
  /** Updates an announcement; resolves `true` on success, `false` on failure. */
  readonly update: (
    announcement: Announcement,
    patch: UpdateAnnouncementInput,
    type?: FeedWidgetType,
  ) => Promise<boolean>;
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
  const [notice, setNotice] = useState<ReactNode>(null);

  const clear = useCallback(() => {
    setError(null);
    setNotice(null);
  }, []);

  /**
   * Runs a mutation with unified feedback handling.
   *
   * @param op - The async mutation to execute.
   * @param success - Builds the success notice from the mutation result.
   * @param fallback - Error message used when the thrown error has no message.
   */
  const run = useCallback(
    async <T>(
      op: () => Promise<T>,
      success: (result: T) => ReactNode,
      fallback: string,
    ): Promise<boolean> => {
      setBusy(true);
      setError(null);
      setNotice(null);
      try {
        const result = await op();
        setNotice(success(result));
        onChange();
        return true;
      } catch (e) {
        setError(messageOf(e, fallback));
        if (e instanceof AnnouncementConflictError) onChange();
        return false;
      } finally {
        setBusy(false);
      }
    },
    [onChange],
  );

  const create = useCallback(
    (input: CreateAnnouncementInput, type: FeedWidgetType = 'announcement') =>
      run(
        () => createAnnouncement(input),
        (created) =>
          type === 'announcement'
            ? publishNotice('Announcement published.', created.widgetId)
            : feedSaveNotice(created),
        'Failed to create announcement.',
      ),
    [run],
  );

  const update = useCallback(
    (
      announcement: Announcement,
      patch: UpdateAnnouncementInput,
      type: FeedWidgetType = 'announcement',
    ) =>
      run(
        () => updateAnnouncement(announcement.id, patch, announcement.revision ?? null),
        (saved) =>
          type === 'announcement'
            ? publishNotice('Announcement saved.', saved.widgetId)
            : feedSaveNotice(saved),
        'Failed to save announcement.',
      ),
    [run],
  );

  const remove = useCallback(
    (announcement: Announcement) =>
      run(
        () => deleteAnnouncement(announcement.id),
        () => `Deleted “${announcement.title}”.`,
        'Failed to delete announcement.',
      ),
    [run],
  );

  return { busy, error, notice, clear, create, update, remove };
}

function feedSaveNotice(entry: Announcement): ReactNode {
  if (!entry.published) return 'Draft saved.';
  const live = isWithinScheduleWindow(entry.startsAt, entry.endsAt, Date.now());
  return publishNotice('Entry saved.', live ? entry.widgetId : undefined);
}
