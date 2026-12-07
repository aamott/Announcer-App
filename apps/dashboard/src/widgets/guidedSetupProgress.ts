/**
 * Browser-local guided-setup progress.
 *
 * There is no server-side setup-progress schema. Persisting the selected
 * platform and first setup-start time on this device is enough to make exit and
 * re-entry resumable; verification itself always comes from `firstServedAt`.
 */
import { isSetupPlatformId, type SetupPlatformId } from './guidedSetupPlatforms.js';

const STORAGE_KEY = 'announceit:guided-widget-setup:v1';

export interface GuidedSetupProgress {
  readonly platformId: SetupPlatformId;
  /** ISO timestamp for the first time this device entered install-and-verify. */
  readonly startedAt: string;
}

type StoredProgress = Record<string, GuidedSetupProgress>;

function readStore(storage: Pick<Storage, 'getItem'> | null): StoredProgress {
  try {
    const raw = storage?.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, Partial<GuidedSetupProgress>>;
    const result: StoredProgress = {};
    for (const [widgetId, value] of Object.entries(parsed)) {
      if (
        isSetupPlatformId(value.platformId) &&
        typeof value.startedAt === 'string' &&
        !Number.isNaN(Date.parse(value.startedAt))
      ) {
        result[widgetId] = { platformId: value.platformId, startedAt: value.startedAt };
      }
    }
    return result;
  } catch (error) {
    console.warn('Unable to read guided setup progress.', error);
    return {};
  }
}

function writeStore(storage: Pick<Storage, 'setItem'> | null, progress: StoredProgress): void {
  try {
    storage?.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch (error) {
    // Private-mode/storage-denied environments keep in-memory state for this mount.
    console.warn('Unable to save guided setup progress.', error);
  }
}

function defaultStorage(): Pick<Storage, 'getItem' | 'setItem'> | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/** Reads resumable progress for one widget, or null when setup has not started here. */
export function readGuidedSetupProgress(
  widgetId: string,
  storage?: Pick<Storage, 'getItem'> | null,
): GuidedSetupProgress | null {
  return readStore(storage === undefined ? defaultStorage() : storage)[widgetId] ?? null;
}

/**
 * Records the platform choice. Stored progress lets leaving and re-entering
 * resume at the furthest verification state; changing platforms starts a new
 * attempt clock while re-selecting the same platform preserves it.
 */
export function selectGuidedSetupPlatform(
  widgetId: string,
  platformId: SetupPlatformId,
  now: Date = new Date(),
  storage?: Pick<Storage, 'getItem' | 'setItem'> | null,
): GuidedSetupProgress {
  const targetStorage = storage === undefined ? defaultStorage() : storage;
  const store = readStore(targetStorage);
  const existing = store[widgetId];
  const progress = {
    platformId,
    // Re-selecting the SAME platform preserves the original attempt clock (so
    // exit/re-enter never resets escalation); switching platforms starts a new
    // install attempt because the paste surface and troubleshooting changed.
    startedAt: existing?.platformId === platformId ? existing.startedAt : now.toISOString(),
  };
  writeStore(targetStorage, { ...store, [widgetId]: progress });
  return progress;
}
