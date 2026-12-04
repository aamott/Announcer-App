/**
 * Read-only embed-snippet display with a copy-to-clipboard action (WP-07).
 * Shared by the creation wizard's final step, onboarding, and the widget Settings tab.
 */
import { useCallback } from 'react';
import { CopyButton, Textarea } from '@announceit/ui';
import { writeTextToClipboard } from './clipboard.js';
import { buildEmbedSnippet } from './embed.js';

export interface EmbedCodeProps {
  readonly widgetId: string;
  /** Called only after the snippet has actually been written to the clipboard. */
  readonly onCopied?: () => void;
}

export function EmbedCode({ widgetId, onCopied }: EmbedCodeProps) {
  const snippet = buildEmbedSnippet(widgetId);

  const copy = useCallback(
    async (text: string) => {
      await writeTextToClipboard(text);
      onCopied?.();
    },
    [onCopied],
  );

  return (
    <div className="flex flex-col gap-2">
      <label className="text-caption font-semibold" htmlFor={`embed-${widgetId}`}>
        Embed code
      </label>
      <Textarea
        id={`embed-${widgetId}`}
        className="resize-y font-mono text-caption"
        value={snippet}
        readOnly
        rows={3}
        spellCheck={false}
        onFocus={(e) => e.currentTarget.select()}
      />
      <div className="flex flex-wrap items-center gap-3">
        <CopyButton text={snippet} copyAction={copy} copiedLabel="Copied!">
          Copy embed code
        </CopyButton>
        <span className="text-caption text-muted">
          Paste this where the widget should appear on your site.
        </span>
      </div>
    </div>
  );
}
