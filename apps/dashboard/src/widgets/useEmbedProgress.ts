/**
 * Browser-local copy progress for onboarding.
 *
 * There is intentionally no backend schema for copy clicks. Persistence is a
 * convenience on the current device only; install/verification facts still
 * come from `Widget.firstServedAt` in the checklist derivation.
 *
 * The write path is a plain read-modify-write storage function — most surfaces
 * only record progress and never read it, so they must not pay for React state.
 * Writes dispatch a window event so the one reading consumer
 * (`useEmbedProgress`, used by the onboarding checklist) can re-read storage
 * and re-render. `storage` events do not fire within the document that wrote,
 * hence the custom event.
 */
import { useEffect, useState } from 'react';

const STORAGE_KEY = 'announceit:onboarding-embed-progress:v1';

/** Window event dispatched after every progress write so readers can refresh. */
const PROGRESS_CHANGED_EVENT = 'announceit:embed-progress-changed';

export interface EmbedProgress {
  readonly copiedWidgetIds: readonly string[];
}

const EMPTY_PROGRESS: EmbedProgress = {
  copiedWidgetIds: [],
};

function stringArray(value: unknown): readonly string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string')
    : [];
}

/**
 * Reads and validates stored progress, falling back to empty progress when
 * absent/corrupt. Historical `installedWidgetIds` entries (self-reported
 * progress, retired with the checklist redesign) are ignored rather than
 * migrated: they were never install evidence.
 */
function readEmbedProgress(storage?: Pick<Storage, 'getItem'> | null): EmbedProgress {
  try {
    const source = storage === undefined ? window.localStorage : storage;
    const raw = source?.getItem(STORAGE_KEY);
    if (!raw) return EMPTY_PROGRESS;
    const parsed = JSON.parse(raw) as Partial<EmbedProgress>;
    return {
      copiedWidgetIds: stringArray(parsed.copiedWidgetIds),
    };
  } catch (error) {
    console.warn('Unable to read onboarding embed progress.', error);
    return EMPTY_PROGRESS;
  }
}

function persist(progress: EmbedProgress): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch (error) {
    // Storage may be unavailable in private or embedded browsing contexts.
    console.warn('Unable to save onboarding embed progress.', error);
  }
}

/** Records that the embed snippet for `widgetId` was copied on this device. */
export function markEmbedCopied(widgetId: string): void {
  const current = readEmbedProgress();
  if (current.copiedWidgetIds.includes(widgetId)) return;
  persist({ copiedWidgetIds: [...current.copiedWidgetIds, widgetId] });
  window.dispatchEvent(new Event(PROGRESS_CHANGED_EVENT));
}

/**
 * Reactive read access to browser-local embed progress. Only for consumers that
 * actually render the values (the onboarding checklist); writers should use the
 * plain {@link markEmbedCopied} function instead.
 */
export function useEmbedProgress(): EmbedProgress {
  const [progress, setProgress] = useState<EmbedProgress>(() => readEmbedProgress());

  useEffect(() => {
    const refresh = () => setProgress(readEmbedProgress());
    const refreshAfterStorageWrite = (event: StorageEvent) => {
      // `storage` fires in every OTHER same-origin document, complementing the
      // custom event used in the writing document.
      if (event.key === STORAGE_KEY || event.key === null) refresh();
    };
    window.addEventListener(PROGRESS_CHANGED_EVENT, refresh);
    window.addEventListener('storage', refreshAfterStorageWrite);
    return () => {
      window.removeEventListener(PROGRESS_CHANGED_EVENT, refresh);
      window.removeEventListener('storage', refreshAfterStorageWrite);
    };
  }, []);

  return progress;
}
