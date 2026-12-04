/**
 * Browser-local copy/install progress for onboarding.
 *
 * There is intentionally no backend schema for these clicks. Persistence is a
 * convenience on the current device only; serve verification still comes from
 * `Widget.firstServedAt` in the checklist derivation.
 */
import { useCallback, useState } from 'react';

const STORAGE_KEY = 'announceit:onboarding-embed-progress:v1';

export interface EmbedProgress {
  readonly copiedWidgetIds: readonly string[];
  readonly installedWidgetIds: readonly string[];
}

const EMPTY_PROGRESS: EmbedProgress = {
  copiedWidgetIds: [],
  installedWidgetIds: [],
};

function stringArray(value: unknown): readonly string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string')
    : [];
}

/** Reads and validates stored progress, falling back to empty progress when absent/corrupt. */
export function readEmbedProgress(storage?: Pick<Storage, 'getItem'> | null): EmbedProgress {
  try {
    const source = storage === undefined ? window.localStorage : storage;
    const raw = source?.getItem(STORAGE_KEY);
    if (!raw) return EMPTY_PROGRESS;
    const parsed = JSON.parse(raw) as Partial<EmbedProgress>;
    return {
      copiedWidgetIds: stringArray(parsed.copiedWidgetIds),
      installedWidgetIds: stringArray(parsed.installedWidgetIds),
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
    // The in-memory state still works for this session; storage may be unavailable
    // in private or embedded browsing contexts.
    console.warn('Unable to save onboarding embed progress.', error);
  }
}

function addId(ids: readonly string[], id: string): readonly string[] {
  return ids.includes(id) ? ids : [...ids, id];
}

/** Exposes browser-local copied/installed marks with small idempotent update actions. */
export function useEmbedProgress() {
  const [progress, setProgress] = useState<EmbedProgress>(() => readEmbedProgress());

  const mark = useCallback((field: keyof EmbedProgress, widgetId: string) => {
    setProgress((current) => {
      const next = { ...current, [field]: addId(current[field], widgetId) };
      if (next[field] !== current[field]) persist(next);
      return next;
    });
  }, []);

  const markCopied = useCallback((widgetId: string) => mark('copiedWidgetIds', widgetId), [mark]);
  const markInstalled = useCallback(
    (widgetId: string) => mark('installedWidgetIds', widgetId),
    [mark],
  );

  return { ...progress, markCopied, markInstalled };
}
