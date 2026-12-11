/**
 * Shared copy-to-clipboard hook for a widget's embed snippet (UI-C).
 *
 * Centralizes the copy behavior used by the widget card kebab, the widget
 * page, and the settings Install section so the logic and "Copied!" feedback
 * stay consistent and are not duplicated across surfaces. Successful copies are
 * also recorded in browser-local onboarding progress; there is deliberately no
 * backend click schema.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { writeTextToClipboard } from './clipboard.js';
import { buildEmbedSnippet } from './embed.js';
import { markEmbedCopied } from './useEmbedProgress.js';

export interface CopyEmbedState {
  /** True for a short window after a successful copy (drives "Copied!"). */
  readonly copied: boolean;
  /**
   * Copies the embed snippet and resolves only after a successful write.
   * Intended for CopyButton, which needs failure to prevent copied feedback.
   */
  readonly copyAction: () => Promise<void>;
  /** Copies the embed snippet, failing quietly when the clipboard is unavailable. */
  readonly copy: () => Promise<void>;
}

/**
 * Returns copy state + actions for the given widget's embed snippet.
 *
 * @param widgetId - The widget whose embed snippet should be copied.
 */
export function useCopyEmbed(widgetId: string): CopyEmbedState {
  const [copied, setCopied] = useState(false);
  const resetTimeoutRef = useRef<number | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (resetTimeoutRef.current !== null) {
        window.clearTimeout(resetTimeoutRef.current);
      }
    };
  }, []);

  const copyAction = useCallback(async () => {
    await writeTextToClipboard(buildEmbedSnippet(widgetId));
    markEmbedCopied(widgetId);
    if (resetTimeoutRef.current !== null) {
      window.clearTimeout(resetTimeoutRef.current);
    }
    if (!mountedRef.current) return;
    setCopied(true);
    // Repeated copies restart the feedback window rather than letting an
    // earlier timeout clear the newer copy's confirmation.
    resetTimeoutRef.current = window.setTimeout(() => {
      resetTimeoutRef.current = null;
      if (mountedRef.current) setCopied(false);
    }, 2000);
  }, [widgetId]);

  const copy = useCallback(async () => {
    try {
      await copyAction();
    } catch {
      // Clipboard may be unavailable (e.g. insecure context); fail quietly — the
      // Settings tab exposes the full, selectable embed snippet as a fallback.
      if (mountedRef.current) setCopied(false);
    }
  }, [copyAction]);

  return { copied, copyAction, copy };
}
