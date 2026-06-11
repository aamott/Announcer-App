/**
 * Read-only embed-snippet display with a copy-to-clipboard action (WP-07).
 * Shared by the creation wizard's final step and the widget Settings tab.
 */
import { useCallback, useState } from 'react';
import { Button } from '@announceit/ui';
import { buildEmbedSnippet } from './embed.js';
import styles from './EmbedCode.module.css';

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
    <div className={styles.embed}>
      <label className={styles.label} htmlFor={`embed-${widgetId}`}>
        Embed code
      </label>
      <textarea
        id={`embed-${widgetId}`}
        className={styles.code}
        value={snippet}
        readOnly
        rows={3}
        spellCheck={false}
        onFocus={(e) => e.currentTarget.select()}
      />
      <div className={styles.row}>
        <Button variant="secondary" onClick={copy}>
          {copied ? 'Copied!' : 'Copy embed code'}
        </Button>
        <span className={styles.hint}>Paste this where the widget should appear on your site.</span>
      </div>
    </div>
  );
}
