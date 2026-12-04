/**
 * Local draft persistence for the announcement editor (mobile quick-publish
 * safety).
 *
 * The editor keeps its field values in component state, so an accidental close
 * (overlay tap, navigation, dropped mobile browser tab) used to silently lose
 * the draft. These helpers persist the in-progress values to `localStorage`
 * under a key scoped to the editing context (per-widget, per-announcement) so
 * the draft can be restored — and explicitly discarded — on the next open.
 *
 * Scoping note: keys are namespaced per widget + per edit target, but NOT per
 * user. `localStorage` is per-browser; two different users sharing one browser
 * profile and one widget could see each other's unsaved draft. That is an
 * accepted Phase 1 trade-off — the draft never crosses widgets, and server-side
 * content always stays behind RLS.
 *
 * All storage access is defensive: private-mode/full-storage failures degrade
 * to a no-op rather than breaking the editor.
 */

/** The editable snapshot persisted as a draft. */
export interface AnnouncementDraftSnapshot {
  readonly title: string;
  readonly content: string;
  readonly published: boolean;
  readonly sortOrder: number;
  readonly widgetId: string;
}

/** A persisted draft plus the timestamp it was last written. */
export interface StoredAnnouncementDraft extends AnnouncementDraftSnapshot {
  readonly savedAt: number;
}

/** Key prefix for every announcement-editor draft. */
export const DRAFT_KEY_PREFIX = 'announceit:announcement-draft:v1';

/**
 * Small stable string hash (djb2) used to distinguish edit targets when the
 * editor only knows an announcement by its initial values, not its id.
 *
 * @param input - The string to hash.
 * @returns A short base-36 hash string.
 */
export function hashString(input: string): string {
  let hash = 5381;
  for (let i = 0; i < input.length; i += 1) {
    hash = ((hash << 5) + hash + input.charCodeAt(i)) | 0;
  }
  return (hash >>> 0).toString(36);
}

/** True when two snapshots carry identical field values. */
export function snapshotsEqual(
  a: AnnouncementDraftSnapshot,
  b: AnnouncementDraftSnapshot,
): boolean {
  return (
    a.title === b.title &&
    a.content === b.content &&
    a.published === b.published &&
    a.sortOrder === b.sortOrder &&
    a.widgetId === b.widgetId
  );
}

function storage(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null; // storage access itself can throw in hardened browsers
  }
}

/**
 * Loads the draft for a key, or `null` when absent/corrupt/unavailable.
 *
 * @param key - The full storage key.
 */
export function loadDraft(key: string): StoredAnnouncementDraft | null {
  const store = storage();
  if (!store) return null;
  try {
    const raw = store.getItem(key);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return null;
    const candidate = parsed as Partial<StoredAnnouncementDraft>;
    if (typeof candidate.title !== 'string' || typeof candidate.content !== 'string') {
      return null;
    }
    return {
      title: candidate.title,
      content: candidate.content,
      published: candidate.published !== false,
      sortOrder: typeof candidate.sortOrder === 'number' ? candidate.sortOrder : 0,
      widgetId: typeof candidate.widgetId === 'string' ? candidate.widgetId : '',
      savedAt: typeof candidate.savedAt === 'number' ? candidate.savedAt : 0,
    };
  } catch {
    return null; // corrupt JSON or storage failure — treat as no draft
  }
}

/**
 * Persists a draft snapshot. Failures are swallowed (drafting is best-effort).
 *
 * @param key - The full storage key.
 * @param snapshot - The current field values.
 */
export function saveDraft(key: string, snapshot: AnnouncementDraftSnapshot): void {
  const store = storage();
  if (!store) return;
  try {
    const record: StoredAnnouncementDraft = { ...snapshot, savedAt: Date.now() };
    store.setItem(key, JSON.stringify(record));
  } catch {
    // Quota/private-mode failure: the editor still works, just without drafts.
  }
}

/**
 * Removes the draft for a key (after a successful save or explicit discard).
 *
 * @param key - The full storage key.
 */
export function clearDraft(key: string): void {
  const store = storage();
  if (!store) return;
  try {
    store.removeItem(key);
  } catch {
    // Best-effort cleanup; a stale draft is a nuisance, not a failure.
  }
}
