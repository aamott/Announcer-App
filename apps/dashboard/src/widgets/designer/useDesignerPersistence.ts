import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import type { WidgetConfig, WidgetType } from '@announceit/types';
import type { WidgetDesignPatch } from './config.js';
import { downloadLocalDesign, readLocalDesign } from './downloadPreview.js';
import type { DesignerState } from './useDesignerState.js';

export type SaveWidgetDesign = (
  patch: WidgetDesignPatch,
  reviewed?: WidgetConfig,
) => Promise<WidgetConfig>;

interface DesignerPersistenceOptions {
  readonly widgetId: string;
  readonly widgetType: WidgetType;
  readonly active: boolean;
  readonly canEdit: boolean;
  readonly designer: DesignerState;
  readonly persist: SaveWidgetDesign;
}

function messageOf(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

/** Coordinates saves and file operations for one widget's draft. */
export function useDesignerPersistence({
  widgetId,
  widgetType,
  active,
  canEdit,
  designer,
  persist,
}: DesignerPersistenceOptions) {
  const { draft, cssText, saved, dirty, patch, commit, reset, applyReviewedStyles } = designer;
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [reviewed, setReviewed] = useState<WidgetConfig | null>(null);
  // The ref closes the gap before React disables the visible Save button.
  const savePending = useRef(false);
  const importAttempt = useRef<symbol | null>(null);
  const latestDraft = useRef(draft);
  useLayoutEffect(() => {
    latestDraft.current = draft;
  }, [draft]);
  const identity = { id: widgetId, type: widgetType, config: saved };

  const save = useCallback(async () => {
    if (!canEdit || savePending.current || !dirty) return;
    const submitted = { draft, cssText };
    savePending.current = true;
    importAttempt.current = null;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      // Reviewed files require the exact saved baseline; the route implements
      // that check with the existing one-shot compare-and-swap.
      const config = reviewed ? await persist(patch, reviewed) : await persist(patch);
      commit(config, submitted);
      setReviewed(null);
      setNotice(active ? 'Saved. Your live embed now uses this design.' : 'Widget design saved.');
    } catch (saveError) {
      setError(messageOf(saveError, 'Failed to save changes.'));
    } finally {
      savePending.current = false;
      setSaving(false);
    }
  }, [active, canEdit, commit, cssText, dirty, draft, patch, persist, reviewed]);

  async function download(): Promise<void> {
    setError(null);
    try {
      await downloadLocalDesign(identity);
    } catch (downloadError) {
      setError(messageOf(downloadError, 'Could not download the local preview.'));
    }
  }

  async function importPreview(file: File): Promise<boolean> {
    if (!canEdit || dirty || savePending.current) return false;
    const attempt = Symbol();
    importAttempt.current = attempt;
    setError(null);
    try {
      const styles = await readLocalDesign(file, identity);
      if (importAttempt.current !== attempt) return false;
      if (latestDraft.current !== draft) {
        throw new Error(
          'The draft changed while importing. Save or discard those edits and try again.',
        );
      }
      applyReviewedStyles(styles);
      setReviewed(saved);
      return true;
    } catch (importError) {
      if (importAttempt.current === attempt) {
        setError(messageOf(importError, 'Could not import the local preview.'));
      }
      return false;
    }
  }

  function discard(): void {
    if (savePending.current) return;
    importAttempt.current = null;
    reset();
    setReviewed(null);
    setError(null);
    setNotice(null);
  }

  return {
    save,
    download,
    importPreview,
    discard,
    saving,
    error,
    notice,
    reviewing: reviewed !== null,
  };
}
