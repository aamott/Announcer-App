/**
 * Preview-only preferences for the routed designer.
 *
 * Page context is a design-evaluation preference, never widget design data, so
 * it persists in localStorage rather than `widgets.config`. Keys are scoped by
 * user id because the spec calls the preference per-user; storage failures fail
 * open to the in-memory default (light page) without blocking designing.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';

/** Supported simulated page contexts behind the widget preview. */
export type PreviewPageContext = 'light' | 'dark' | 'checkerboard' | 'custom';

export interface PreviewPreferences {
  readonly context: PreviewPageContext;
  /** Hex color used when `context` is `custom`. */
  readonly customColor: string;
}

export const DEFAULT_PREVIEW_PREFERENCES: PreviewPreferences = {
  context: 'light',
  customColor: '#ffffff',
};

const STORAGE_KEY_PREFIX = 'announceit.designer.preview-preferences';
const CONTEXTS = new Set<PreviewPageContext>(['light', 'dark', 'checkerboard', 'custom']);

function storageKey(userId: string | null): string {
  return `${STORAGE_KEY_PREFIX}:${userId ?? 'anonymous'}`;
}

function localStorageOrNull(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}

function normalizeHex(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim().toLowerCase();
  return /^#[0-9a-f]{6}$/.test(trimmed) ? trimmed : null;
}

/** Reads and validates persisted preferences, falling back field-by-field. */
export function readPreviewPreferences(storageKeyValue: string): PreviewPreferences {
  const storage = localStorageOrNull();
  if (!storage) return DEFAULT_PREVIEW_PREFERENCES;
  try {
    const raw = storage.getItem(storageKeyValue);
    if (!raw) return DEFAULT_PREVIEW_PREFERENCES;
    const parsed = JSON.parse(raw) as Partial<PreviewPreferences>;
    const context =
      typeof parsed.context === 'string' && CONTEXTS.has(parsed.context as PreviewPageContext)
        ? (parsed.context as PreviewPageContext)
        : DEFAULT_PREVIEW_PREFERENCES.context;
    return {
      context,
      customColor: normalizeHex(parsed.customColor) ?? DEFAULT_PREVIEW_PREFERENCES.customColor,
    };
  } catch (error) {
    console.warn('Unable to read designer preview preferences.', error);
    return DEFAULT_PREVIEW_PREFERENCES;
  }
}

function persistPreviewPreferences(storageKeyValue: string, preferences: PreviewPreferences): void {
  const storage = localStorageOrNull();
  if (!storage) return;
  try {
    storage.setItem(storageKeyValue, JSON.stringify(preferences));
  } catch (error) {
    // Private-mode/storage-denied environments keep the in-memory preference.
    console.warn('Unable to save designer preview preferences.', error);
  }
}

export interface UsePreviewPreferencesResult extends PreviewPreferences {
  readonly setContext: (context: PreviewPageContext) => void;
  readonly setCustomColor: (color: string) => void;
}

/**
 * Loads and persists the current user's preview-context preference.
 *
 * @param userId - Authenticated user id, or `null` before session resolution.
 */
export function usePreviewPreferences(userId: string | null): UsePreviewPreferencesResult {
  const key = useMemo(() => storageKey(userId), [userId]);
  const [preferences, setPreferences] = useState<PreviewPreferences>(() =>
    readPreviewPreferences(key),
  );

  // The user id is normally stable for the lifetime of the page, but re-read if
  // the session resolves after first paint so a stored user preference wins.
  useEffect(() => {
    setPreferences(readPreviewPreferences(key));
  }, [key]);

  const update = useCallback(
    (partial: Partial<PreviewPreferences>) => {
      setPreferences((previous) => {
        const next = { ...previous, ...partial };
        persistPreviewPreferences(key, next);
        return next;
      });
    },
    [key],
  );

  const setContext = useCallback((context: PreviewPageContext) => update({ context }), [update]);
  const setCustomColor = useCallback(
    (customColor: string) => {
      const normalized = normalizeHex(customColor);
      if (normalized) update({ customColor: normalized });
    },
    [update],
  );

  return { ...preferences, setContext, setCustomColor };
}
