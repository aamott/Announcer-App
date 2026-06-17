/**
 * Shared copy-to-clipboard hook for a widget's embed snippet (UI-C).
 *
 * Centralizes the copy behavior used by the widget card kebab, the widget
 * detail header, and the widget Overview tab so the logic and "Copied!" feedback
 * stay consistent and are not duplicated across surfaces. The full, selectable
 * snippet remains available on the Settings tab as a no-clipboard fallback.
 */
import { useCallback, useState } from 'react';
import { buildEmbedSnippet } from './embed.js';

export interface CopyEmbedState {
  /** True for a short window after a successful copy (drives "Copied!"). */
  readonly copied: boolean;
  /** Copies the widget's embed snippet to the clipboard. */
  readonly copy: () => Promise<void>;
}

/**
 * Returns copy state + a `copy` action for the given widget's embed snippet.
 *
 * @param widgetId - The widget whose embed snippet should be copied.
 */
export function useCopyEmbed(widgetId: string): CopyEmbedState {
  const [copied, setCopied] = useState(false);

  const copy = useCallback(async () => {
    try {
      await navigator.clipboard?.writeText(buildEmbedSnippet(widgetId));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard may be unavailable (e.g. insecure context); fail quietly — the
      // Settings tab exposes the full, selectable embed snippet as a fallback.
      setCopied(false);
    }
  }, [widgetId]);

  return { copied, copy };
}
