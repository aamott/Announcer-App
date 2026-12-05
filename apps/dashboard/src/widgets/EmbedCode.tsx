/**
 * Read-only embed-snippet display with a copy-to-clipboard action (WP-07).
 * Shared by the creation wizard's final step, onboarding, and the widget Settings tab.
 *
 * Copying goes through the single shared copy path (`useCopyEmbed`), so every
 * copy action records browser-local onboarding progress consistently — no
 * per-surface `onCopied` threading is needed.
 */
import { CopyButton, Textarea } from '@announceit/ui';
import { buildEmbedSnippet } from './embed.js';
import { useCopyEmbed } from './useCopyEmbed.js';

export interface EmbedCodeProps {
  readonly widgetId: string;
}

export function EmbedCode({ widgetId }: EmbedCodeProps) {
  const snippet = buildEmbedSnippet(widgetId);
  const { copyAction } = useCopyEmbed(widgetId);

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
        <CopyButton text={snippet} copyAction={copyAction} copiedLabel="Copied!">
          Copy embed code
        </CopyButton>
        <span className="text-caption text-muted">
          Paste this where the widget should appear on your site.
        </span>
      </div>
    </div>
  );
}
