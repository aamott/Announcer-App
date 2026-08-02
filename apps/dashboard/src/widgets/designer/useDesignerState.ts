/**
 * Canonical editing state for the Widget Designer (WP-16).
 *
 * A single source of truth — the draft {@link WidgetConfig} — backs BOTH the
 * Designer (token controls) and the Code editor (Monaco), keeping them in sync:
 *
 *   - Editing a token regenerates the managed CSS text (Design -> Code) while
 *     preserving the user's custom CSS.
 *   - Editing the CSS text re-parses it into tokens + custom CSS (Code -> Design)
 *     without rewriting the text the user is typing (no cursor jumps).
 *   - Both feed the live preview from the same draft (no server calls).
 *
 * The sync transforms themselves live in the pure {@link composeCss} /
 * {@link decomposeCss} functions; this hook only wires them to React state.
 */
import { useCallback, useMemo, useState } from 'react';
import type { WidgetConfig } from '@announceit/types';
import { composeCss, decomposeCss } from './codeSync.js';
import { configsEqual, normalizeConfig } from './config.js';

/** Imperative surface returned by {@link useDesignerState}. */
export interface DesignerState {
  /** The in-progress configuration (themeId, token overrides, custom CSS/HTML). */
  readonly draft: WidgetConfig;
  /** CSS text shown in the Monaco editor (managed token block + custom CSS). */
  readonly cssText: string;
  /** Custom HTML text shown in the Monaco HTML editor. */
  readonly htmlText: string;
  /** The last-saved config the draft is compared against. */
  readonly saved: WidgetConfig;
  /** True when the draft differs from the last-saved config. */
  readonly dirty: boolean;
  /** Selects a theme (token overrides are preserved as a cascade on top). */
  readonly setThemeId: (themeId: string) => void;
  /** Sets the per-widget feed cap (`null` = unbounded). */
  readonly setMaxItems: (value: number | null) => void;
  /** Sets a single token override and regenerates the CSS text. */
  readonly setToken: (key: string, value: string) => void;
  /** Replaces the CSS text and re-derives tokens + custom CSS from it. */
  readonly setCssText: (text: string) => void;
  /** Replaces the custom HTML text. */
  readonly setHtmlText: (text: string) => void;
  /** Reverts the draft (and both editors) to the last-saved config. */
  readonly reset: () => void;
  /** Marks the current draft as saved (call after a successful persist). */
  readonly commit: (config: WidgetConfig) => void;
  /** The normalised config to persist (empty CSS/HTML collapsed to null). */
  readonly toPersisted: () => WidgetConfig;
}

/**
 * Creates the Designer's editing state seeded from `initial`.
 *
 * @param initial - The widget's currently-saved {@link WidgetConfig}.
 */
export function useDesignerState(initial: WidgetConfig): DesignerState {
  const [saved, setSaved] = useState<WidgetConfig>(initial);
  const [draft, setDraft] = useState<WidgetConfig>(initial);
  const [cssText, setCssTextRaw] = useState<string>(() =>
    composeCss(initial.tokens, initial.customCss),
  );
  const [htmlText, setHtmlTextRaw] = useState<string>(initial.customHtml ?? '');

  const setThemeId = useCallback((themeId: string) => {
    setDraft((prev) => ({ ...prev, themeId }));
  }, []);

  const setMaxItems = useCallback((value: number | null) => {
    setDraft((prev) => ({ ...prev, maxItems: value }));
  }, []);

  const setToken = useCallback((key: string, value: string) => {
    setDraft((prev) => {
      const tokens = { ...prev.tokens, [key]: value };
      // Design -> Code: regenerate the managed block, keep custom CSS intact.
      setCssTextRaw(composeCss(tokens, prev.customCss));
      return { ...prev, tokens };
    });
  }, []);

  const setCssText = useCallback((text: string) => {
    setCssTextRaw(text);
    // Code -> Design: recover tokens + custom CSS without rewriting `text`.
    const { tokens, customCss } = decomposeCss(text);
    setDraft((prev) => ({ ...prev, tokens, customCss }));
  }, []);

  const setHtmlText = useCallback((text: string) => {
    setHtmlTextRaw(text);
    setDraft((prev) => ({ ...prev, customHtml: text.trim().length > 0 ? text : null }));
  }, []);

  const reset = useCallback(() => {
    setDraft(saved);
    setCssTextRaw(composeCss(saved.tokens, saved.customCss));
    setHtmlTextRaw(saved.customHtml ?? '');
  }, [saved]);

  const commit = useCallback((config: WidgetConfig) => {
    setSaved(config);
    setDraft(config);
    setCssTextRaw(composeCss(config.tokens, config.customCss));
    setHtmlTextRaw(config.customHtml ?? '');
  }, []);

  const toPersisted = useCallback(() => normalizeConfig(draft), [draft]);

  const dirty = useMemo(() => !configsEqual(normalizeConfig(draft), normalizeConfig(saved)), [
    draft,
    saved,
  ]);

  return {
    draft,
    cssText,
    htmlText,
    saved,
    dirty,
    setThemeId,
    setMaxItems,
    setToken,
    setCssText,
    setHtmlText,
    reset,
    commit,
    toPersisted,
  };
}
