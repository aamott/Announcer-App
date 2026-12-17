/**
 * Canonical editing state for the routed Widget Designer.
 *
 * A single source of truth — the draft {@link WidgetConfig} — backs BOTH the
 * visual token controls and the Code editor (Monaco), keeping them in sync:
 *
 *   - Editing a token regenerates the managed CSS text (Design -> Code) while
 *     preserving the user's custom CSS.
 *   - Editing the CSS text re-parses it into tokens + custom CSS (Code -> Design)
 *     without rewriting the text the user is typing (no cursor jumps).
 *   - Both feed the live preview from the same draft.
 *
 * The designer owns presentation fields (layout, browsing, and item counts).
 * Operational Settings fields (`restrictedMessage`, allowed domains, lifecycle)
 * are carried through the config document but expose no editing mutations here.
 * Legacy `maxItems` remains read-only migration input rather than a control. The sync transforms themselves
 * live in the pure {@link composeCss} / {@link decomposeCss} functions.
 */
import { useCallback, useMemo, useState } from 'react';
import { resolveIncludeUpTo, type WidgetConfig } from '@announceit/types';
import { composeCss, decomposeCss, replaceManagedTokens } from './codeSync.js';
import { getDesignPatch, type WidgetDesignPatch } from './config.js';

/** Imperative surface returned by {@link useDesignerState}. */
export interface DesignerState {
  /** The in-progress configuration (themeId, token overrides, custom CSS). */
  readonly draft: WidgetConfig;
  /** CSS text shown in the Monaco editor (managed token block + custom CSS). */
  readonly cssText: string;
  /** The last-saved config the draft is compared against. */
  readonly saved: WidgetConfig;
  /** True when the draft differs from the last-saved config. */
  readonly dirty: boolean;
  /** Selects a theme (token overrides are preserved as a cascade on top). */
  readonly setThemeId: (themeId: string, layout?: string) => void;
  /** Updates type-aware placement/layout/count/browsing presentation fields. */
  readonly setPresentation: (patch: Partial<WidgetConfig>) => void;
  /** Sets a single token override and regenerates the CSS text. */
  readonly setToken: (key: string, value: string) => void;
  /** Removes one token override, returning it to the active theme default. */
  readonly resetToken: (key: string) => void;
  /** Removes every token override while preserving theme selection and custom CSS. */
  readonly resetTokens: () => void;
  /** Replaces the CSS text and re-derives tokens + custom CSS from it. */
  readonly setCssText: (text: string) => void;
  /** Reverts the draft (and both editors) to the last-saved config. */
  readonly reset: () => void;
  /** Marks the current draft as saved (call after a successful persist). */
  readonly commit: (config: WidgetConfig) => void;
  /** Only the changed design fields, with normalized CSS. */
  readonly patch: WidgetDesignPatch;
}

/**
 * Creates the Designer's editing state seeded from `initial`.
 *
 * @param initial - The widget's currently-saved {@link WidgetConfig}.
 */
function editingState(draft: WidgetConfig) {
  return { draft, cssText: composeCss(draft.tokens, draft.customCss) };
}

export function useDesignerState(initial: WidgetConfig): DesignerState {
  const [saved, setSaved] = useState<WidgetConfig>(initial);
  const [{ draft, cssText }, setEditing] = useState(() => editingState(initial));

  const setThemeId = useCallback((themeId: string, layout?: string) => {
    setEditing((prev) => ({
      ...prev,
      draft: { ...prev.draft, themeId, ...(layout && { layout }) },
    }));
  }, []);

  const setPresentation = useCallback((patch: Partial<WidgetConfig>) => {
    setEditing((prev) => {
      const draft = { ...prev.draft, ...patch };
      // Materialize the legacy count only when the user edits presentation.
      return {
        ...prev,
        draft: { ...draft, includeUpTo: patch.includeUpTo ?? resolveIncludeUpTo(draft) },
      };
    });
  }, []);

  /**
   * Applies one token-map mutation and regenerates the managed block from the
   * same draft snapshot. The custom CSS outside the sentinel block is never
   * rewritten by visual-control edits.
   */
  const mutateTokens = useCallback(
    (mutate: (tokens: Record<string, string>) => Record<string, string>) => {
      setEditing((prev) => {
        const tokens = mutate({ ...prev.draft.tokens });
        const cssText = replaceManagedTokens(prev.cssText, tokens);
        return { draft: { ...prev.draft, tokens }, cssText };
      });
    },
    [],
  );

  const setToken = useCallback(
    (key: string, value: string) => {
      mutateTokens((tokens) => ({ ...tokens, [key]: value }));
    },
    [mutateTokens],
  );

  const resetToken = useCallback(
    (key: string) => {
      mutateTokens((tokens) => {
        delete tokens[key];
        return tokens;
      });
    },
    [mutateTokens],
  );

  const resetTokens = useCallback(() => {
    mutateTokens(() => ({}));
  }, [mutateTokens]);

  const setCssText = useCallback((text: string) => {
    // Code -> Design: recover tokens + custom CSS without rewriting `text`.
    const { tokens, customCss } = decomposeCss(text);
    setEditing((prev) => ({ draft: { ...prev.draft, tokens, customCss }, cssText: text }));
  }, []);

  const reset = useCallback(() => {
    setEditing(editingState(saved));
  }, [saved]);

  const commit = useCallback((config: WidgetConfig) => {
    setSaved(config);
    setEditing(editingState(config));
  }, []);

  const patch = useMemo(() => getDesignPatch(saved, draft), [saved, draft]);

  return {
    draft,
    cssText,
    saved,
    dirty: Object.keys(patch).length > 0,
    setThemeId,
    setPresentation,
    setToken,
    resetToken,
    resetTokens,
    setCssText,
    reset,
    commit,
    patch,
  };
}
