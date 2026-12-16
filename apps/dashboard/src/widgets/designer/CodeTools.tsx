/**
 * Inspect generated styles or add overrides without copying the whole theme.
 */
import { useState } from 'react';
import type { WidgetConfig, WidgetType } from '@announceit/types';
import { cn } from '@announceit/ui';
import {
  buildEffectiveCss,
  buildWidgetCssSections,
  resolveTokens,
  TOKEN_DEFS,
} from '@announceit/widget-renderer';
import { hostCssRiskSummary } from './cssValidation.js';
import { SegmentedRadioGroup } from './SegmentedRadioGroup.js';

export interface CodeToolsProps {
  readonly config: WidgetConfig;
  readonly widgetType: WidgetType;
  readonly onInsert: (text: string) => void;
  readonly onEdit: (text: string) => void;
  readonly onEditToken: (key: string, value: string) => void;
  readonly panel: 'current' | 'overrides';
  readonly onPanelChange: (panel: 'current' | 'overrides') => void;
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

/** Split the renderer's built-in CSS at complete blocks, including grouped rules. */
function layoutRules(css: string): string[] {
  const rules: string[] = [];
  let start = 0;
  let depth = 0;
  for (let index = 0; index < css.length; index += 1) {
    if (css[index] === '{') depth += 1;
    if (css[index] !== '}') continue;
    depth -= 1;
    if (depth !== 0) continue;
    rules.push(css.slice(start, index + 1).trim());
    start = index + 1;
  }
  return rules;
}

/** Current CSS and the insertion reference used by the Overrides pane. */
export function CodeTools({
  config,
  widgetType,
  onInsert,
  onEdit,
  onEditToken,
  panel,
  onPanelChange,
}: CodeToolsProps) {
  const [referenceOpen, setReferenceOpen] = useState(false);
  const hostWarning = hostCssRiskSummary(config.customCss);
  const sections = buildWidgetCssSections(config, widgetType);
  const tokens = resolveTokens(config);

  return (
    <div
      className={cn(
        'border-b border-border bg-surface',
        panel === 'current' && 'flex min-h-0 flex-1 flex-col',
      )}
    >
      {hostWarning ? (
        <div className="flex items-start gap-2 border-b border-warning px-3 py-2" role="status">
          <span className="font-semibold text-warning" aria-hidden="true">
            ⚠
          </span>
          <p className="m-0 text-micro text-muted">{hostWarning}</p>
        </div>
      ) : null}
      <div className="border-b border-border p-2">
        <SegmentedRadioGroup
          ariaLabel="CSS view"
          value={panel}
          onChange={onPanelChange}
          compact
          options={[
            { value: 'current', label: 'Current styles' },
            { value: 'overrides', label: 'Overrides' },
          ]}
        />
      </div>
      {panel === 'current' ? (
        <div className="min-h-0 flex-1 overflow-auto p-3">
          <section aria-label="Resolved theme tokens">
            <h3 className="text-caption font-semibold">Resolved theme tokens</h3>
            {TOKEN_DEFS.map((token) => (
              <div key={token.key} className="flex items-center justify-between gap-2 py-1">
                <span className="font-mono text-micro">
                  {token.cssVar}: {tokens[token.key]}
                </span>
                <button
                  type="button"
                  className="cursor-pointer text-micro font-semibold text-primary underline"
                  aria-label={`Edit override for ${token.label}`}
                  onClick={() => onEditToken(token.key, tokens[token.key] ?? '')}
                >
                  Edit override
                </button>
              </div>
            ))}
          </section>
          <section aria-label="Built-in layout rules">
            <h3 className="mt-3 text-caption font-semibold">Built-in layout rules</h3>
            {layoutRules(sections.layout).map((rule) => (
              <div key={rule} className="border-b border-border py-2">
                <pre className="overflow-auto font-mono text-micro whitespace-pre-wrap">{rule}</pre>
                <button
                  type="button"
                  className="cursor-pointer text-micro font-semibold text-primary underline"
                  aria-label={`Edit override for ${rule.slice(0, rule.indexOf('{')).trim()}`}
                  onClick={() => onEdit(`${rule}\n`)}
                >
                  Edit override
                </button>
              </div>
            ))}
          </section>
          <section aria-label="Applied custom CSS">
            <h3 className="mt-3 text-caption font-semibold">Applied custom CSS</h3>
            <pre className="overflow-auto whitespace-pre-wrap">
              {sections.custom || 'No custom CSS applied.'}
            </pre>
            {config.customCss && config.customCss.trim() !== sections.custom.trim() ? (
              <p>
                Rendered CSS may differ from your saved source because it is sanitized. Edit the
                source in Overrides.
              </p>
            ) : null}
          </section>
        </div>
      ) : null}
      {panel === 'overrides' && (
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
                {buildEffectiveCss(config, widgetType)}
              </pre>
            </details>
          </div>
        </details>
      )}
    </div>
  );
}
