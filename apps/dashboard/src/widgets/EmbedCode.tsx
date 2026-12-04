/**
 * Read-only embed-snippet display with a copy-to-clipboard action (WP-07).
 * Shared by the creation wizard's final step and the widget Settings tab.
 */
import { useCallback, useState } from 'react';
import { Button, Textarea } from '@announceit/ui';
import { buildEmbedSnippet } from './embed.js';

export interface EmbedCodeProps {
  readonly widgetId: string;
}

export function EmbedCode({ widgetId }: EmbedCodeProps) {
  const snippet = buildEmbedSnippet(widgetId);
  const [copied, setCopied] = useState(false);

  const copy = useCallback(async () => {
    try {
      await navigator.clipboard?.writeText(snippet);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard may be unavailable (e.g. insecure context); the textarea below
      // still lets the user select and copy manually.
      setCopied(false);
    }
  }, [snippet]);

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
        <Button variant="secondary" onClick={copy}>
          {copied ? 'Copied!' : 'Copy embed code'}
        </Button>
        <span className="text-caption text-muted">
          Paste this where the widget should appear on your site.
        </span>
      </div>
    </div>
  );
}
