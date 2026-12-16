/**
 * Code-mode workbench tools: selector reference/insertion, compiled-CSS
 * inspection, and host-affecting CSS warning. The controls stay collapsed by
 * default so Monaco owns nearly all keyboard-constrained mobile space.
 */
import { useState } from 'react';
import type { WidgetConfig, WidgetType } from '@announceit/types';
import { buildEffectiveCss, TOKEN_DEFS } from '@announceit/widget-renderer';
import { hostCssRiskSummary } from './cssValidation.js';

export interface CodeToolsProps {
  readonly config: WidgetConfig;
  readonly widgetType: WidgetType;
  readonly onInsert: (text: string) => void;
}

const SELECTOR_REFERENCE = [
  ['.announceit-widget', 'widget root'],
  ['.announceit-widget .announceit-feed', 'feed container'],
  ['.announceit-widget .announceit-feed-item', 'announcement card'],
  ['.announceit-widget .announceit-entry', 'Blog/FAQ disclosure'],
  ['.announceit-widget .announceit-entry summary', 'Blog/FAQ heading'],
  ['.announceit-widget .announceit-callout', 'Callout card'],
  ['.announceit-widget .announceit-browse-button', 'previous/next buttons'],
  ['.announceit-widget .announceit-dot', 'carousel dots'],
  ['.announceit-widget .announceit-message', 'empty/status message'],
] as const;

function snippetFor(selector: string): string {
  return `${selector} {\n  \n}\n`;
}

/** Collapsible reference and inspection tools shown beside Monaco. */
export function CodeTools({ config, widgetType, onInsert }: CodeToolsProps) {
  const [referenceOpen, setReferenceOpen] = useState(false);
  const hostWarning = hostCssRiskSummary(config.customCss);
  const compiledCss = buildEffectiveCss(config, widgetType);

  return (
    <div className="border-b border-border bg-surface">
      {hostWarning ? (
        <div className="flex items-start gap-2 border-b border-warning px-3 py-2" role="status">
          <span className="font-semibold text-warning" aria-hidden="true">
            ⚠
          </span>
          <p className="m-0 text-micro text-muted">{hostWarning}</p>
        </div>
      ) : null}
      <details
        open={referenceOpen}
        onToggle={(event) => setReferenceOpen(event.currentTarget.open)}
      >
        <summary className="cursor-pointer px-3 py-2 text-caption font-semibold text-foreground">
          CSS reference and compiled output
        </summary>
        <div className="grid gap-3 border-t border-border p-3">
          <section aria-label="Selector reference">
            <h3 className="m-0 text-micro font-semibold tracking-wider text-muted uppercase">
              Insert selector
            </h3>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {SELECTOR_REFERENCE.map(([selector, label]) => (
                <button
                  key={selector}
                  type="button"
                  className="
                    cursor-pointer rounded-full border border-border bg-canvas px-2 py-1 text-left
                    font-mono text-micro text-foreground transition-feedback
                    hover:border-primary
                    focus-visible:outline-2 focus-visible:outline-offset-1
                    focus-visible:outline-primary
                  "
                  title={`${label} — insert at cursor`}
                  onClick={() => onInsert(snippetFor(selector))}
                >
                  {selector}
                </button>
              ))}
            </div>
          </section>

          <section aria-label="Design token variables">
            <h3 className="m-0 text-micro font-semibold tracking-wider text-muted uppercase">
              Design token variables
            </h3>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {TOKEN_DEFS.map((token) => (
                <button
                  key={token.cssVar}
                  type="button"
                  className="
                    cursor-pointer rounded-full border border-border bg-canvas px-2 py-1 font-mono
                    text-micro text-foreground transition-feedback
                    hover:border-primary
                    focus-visible:outline-2 focus-visible:outline-offset-1
                    focus-visible:outline-primary
                  "
                  title={`${token.label} — insert at cursor`}
                  onClick={() => onInsert(`var(${token.cssVar})`)}
                >
                  {token.cssVar}
                </button>
              ))}
            </div>
          </section>

          <details>
            <summary className="cursor-pointer text-caption font-semibold text-foreground">
              View compiled CSS
            </summary>
            <pre
              className="
                mt-2 max-h-64 overflow-auto rounded-control border border-border bg-canvas p-2
                font-mono text-micro whitespace-pre-wrap text-foreground
              "
              aria-label="Compiled CSS"
            >
              {compiledCss}
            </pre>
          </details>
        </div>
      </details>
    </div>
  );
}
