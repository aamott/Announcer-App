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

/**
 * Editor timing mode — the "When should it show?" radio. Persisted in the
 * draft so a half-entered schedule (mode chosen, date not yet picked) survives
 * an accidental close even though it has no derivable timestamp yet.
 */
export type DraftTiming = 'live' | 'schedule' | 'draft';

/** Editor end mode — the "Ends" radio. */
export type DraftEndsMode = 'manual' | 'auto';

/** The editable snapshot persisted as a draft. */
export interface AnnouncementDraftSnapshot {
  readonly title: string;
  readonly content: string;
  readonly published: boolean;
  readonly sortOrder: number;
  readonly widgetId: string;
  /**
   * Raw scheduling UI state (input values, not ISO instants). Optional because
   * drafts written before scheduling existed carry no such fields — loaders
   * default them and the editor derives timing/endsMode when absent.
   */
  readonly timing?: DraftTiming;
  readonly startInput?: string;
  readonly endsMode?: DraftEndsMode;
  readonly endInput?: string;
}

/** A persisted draft plus the timestamp it was last written. */
export interface StoredAnnouncementDraft extends AnnouncementDraftSnapshot {
  readonly savedAt: number;
}

/** Key prefix for every announcement-editor draft. */
export const DRAFT_KEY_PREFIX = 'announceit:announcement-draft:v1';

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
    a.widgetId === b.widgetId &&
    (a.timing ?? undefined) === (b.timing ?? undefined) &&
    (a.startInput ?? '') === (b.startInput ?? '') &&
    (a.endsMode ?? undefined) === (b.endsMode ?? undefined) &&
    (a.endInput ?? '') === (b.endInput ?? '')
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
    const timing = candidate.timing;
    const endsMode = candidate.endsMode;
    const published = candidate.published !== false;
    return {
      title: candidate.title,
      content: candidate.content,
      published,
      sortOrder: typeof candidate.sortOrder === 'number' ? candidate.sortOrder : 0,
      widgetId: typeof candidate.widgetId === 'string' ? candidate.widgetId : '',
      // Drafts written before scheduling existed carry no timing fields: derive
      // the equivalent mode from the legacy `published` flag so an unchanged
      // restore still matches the baseline and is dropped silently.
      timing:
        timing === 'live' || timing === 'schedule' || timing === 'draft'
          ? timing
          : published
            ? 'live'
            : 'draft',
      startInput: typeof candidate.startInput === 'string' ? candidate.startInput : '',
      endsMode: endsMode === 'manual' || endsMode === 'auto' ? endsMode : 'manual',
      endInput: typeof candidate.endInput === 'string' ? candidate.endInput : '',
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
