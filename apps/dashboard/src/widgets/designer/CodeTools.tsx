/**
 * Inspect generated styles or add overrides without copying the whole theme.
 */
import { useRef, useState } from 'react';
import type { WidgetConfig, WidgetType } from '@announceit/types';
import { Button, cn, Select } from '@announceit/ui';
import { buildWidgetCssSections, resolveTokens, TOKEN_DEFS } from '@announceit/widget-renderer';
import { hostCssRiskSummary } from './cssValidation.js';
import { SegmentedRadioGroup } from './SegmentedRadioGroup.js';
import { cssBlocks } from './cssOverrides.js';
import { previewPartId, previewParts, type PreviewPartId } from './previewInspection.js';

export interface CodeToolsProps {
  readonly config: WidgetConfig;
  readonly widgetType: WidgetType;
  readonly onInsert: (text: string) => void;
  readonly onEdit: (prelude: string, rule: string) => void;
  readonly onEditToken: (key: string, value: string) => void;
  readonly panel: 'current' | 'overrides';
  readonly onPanelChange: (panel: 'current' | 'overrides') => void;
  readonly hidden?: boolean;
  readonly inspection: {
    readonly active: boolean;
    readonly part: PreviewPartId | undefined;
    readonly onActiveChange: (active: boolean) => void;
    readonly onPartChange: (part: PreviewPartId | undefined) => void;
  };
}

const TOKEN_USES: Readonly<Record<string, string>> = {
  backgroundColor: 'Background of the widget and its cards.',
  textColor: 'Default text color.',
  accentColor: 'Headings, links, and navigation accents.',
  borderColor: 'Borders around cards and browsing controls.',
  fontFamily: 'Font used by the widget text.',
  fontSize: 'Default text size.',
  titleSize: 'Size of widget headings.',
  cornerRadius: 'Roundness of card and button corners.',
  itemSpacing: 'Space between feed items.',
  padding: 'Space inside cards and expandable entries.',
};

/** Current CSS and the insertion reference used by the Overrides pane. */
export function CodeTools({
  config,
  widgetType,
  onInsert,
  onEdit,
  onEditToken,
  panel,
  onPanelChange,
  hidden,
  inspection,
}: CodeToolsProps) {
  const help = useRef<HTMLDetailsElement>(null);
  const parts = previewParts(widgetType);
  const selectedPart = parts.find(({ id }) => id === inspection.part);
  const [selectedVariable, setSelectedVariable] = useState('');
  const selectedToken = TOKEN_DEFS.find(({ cssVar }) => cssVar === selectedVariable);
  const hostWarning = hostCssRiskSummary(config.customCss);
  const sections = panel === 'current' ? buildWidgetCssSections(config, widgetType) : null;
  const tokens = resolveTokens(config);

  function editInspectedPart() {
    if (!selectedPart) return;
    if (help.current) help.current.open = false;
    inspection.onActiveChange(false);
    const { selector } = selectedPart;
    onEdit(selector, `${selector} {\n  /* Add styles here */\n}`);
  }

  return (
    <div
      hidden={hidden}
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
      <div className="flex items-center justify-between gap-2 border-b border-border p-2">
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
        <details
          ref={help}
          className="relative shrink-0"
          onToggle={(event) => {
            if (!event.currentTarget.open && inspection.active) inspection.onActiveChange(false);
          }}
        >
          <summary
            aria-label="CSS help"
            className="
              flex size-8 cursor-pointer list-none items-center justify-center rounded-full border
              border-border bg-canvas text-caption font-semibold text-muted
              hover:text-foreground
              focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary
            "
          >
            <span aria-hidden="true">?</span>
          </summary>
          <div
            className="
              absolute top-full right-0 z-10 mt-1 grid max-h-60 w-64 gap-2 overflow-y-auto
              rounded-control border border-border bg-surface p-3 text-caption text-muted
              shadow-card
            "
          >
            <h3 className="font-semibold text-foreground">CSS help</h3>
            <Button
              variant="secondary"
              className="px-2 py-1 text-caption"
              aria-pressed={inspection.active}
              onClick={() => inspection.onActiveChange(!inspection.active)}
            >
              {inspection.active ? 'Stop inspecting' : 'Inspect preview'}
            </Button>
            {inspection.active ? (
              <>
                <p>Tap a part of the preview or choose one here.</p>
                <Select
                  aria-label="Widget part"
                  value={inspection.part ?? ''}
                  onChange={(event) =>
                    inspection.onPartChange(previewPartId(event.target.value, widgetType))
                  }
                >
                  <option value="">Select a widget part</option>
                  {parts.map(({ id, label }) => (
                    <option key={id} value={id}>
                      {label}
                    </option>
                  ))}
                </Select>
                {selectedPart && (
                  <div className="grid gap-2" aria-live="polite">
                    <code className="wrap-break-word text-foreground">{selectedPart.selector}</code>
                    <span className="wrap-break-word">
                      Tokens: {selectedPart.tokens.join(', ')}
                    </span>
                    <Button
                      variant="secondary"
                      className="px-2 py-1 text-caption"
                      onClick={editInspectedPart}
                    >
                      Edit {selectedPart.label.toLowerCase()} CSS
                    </Button>
                  </div>
                )}
              </>
            ) : (
              <>
                <p>
                  <strong>Current styles</strong> shows the rules used by the widget. Choose{' '}
                  <strong>Edit override</strong> to change one.
                </p>
                <p>
                  In <strong>Overrides</strong>, select a design token to see what it controls.
                  Insert it to use its value in your CSS.
                </p>
              </>
            )}
          </div>
        </details>
      </div>
      {sections ? (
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
            {cssBlocks(sections.layout).map(({ prelude, offset, end }) => (
              <div key={offset} className="border-b border-border py-2">
                <pre className="overflow-auto font-mono text-micro whitespace-pre-wrap">
                  {sections.layout.slice(offset, end)}
                </pre>
                <button
                  type="button"
                  className="cursor-pointer text-micro font-semibold text-primary underline"
                  aria-label={`Edit override for ${prelude}`}
                  onClick={() => onEdit(prelude, sections.layout.slice(offset, end))}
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
      ) : (
        <div className="grid gap-1 px-2 py-1.5">
          <div className="flex items-center gap-2">
            <Select
              aria-label="Design token variables"
              className="min-w-0 flex-1 text-caption"
              value={selectedVariable}
              onChange={(event) => setSelectedVariable(event.currentTarget.value)}
            >
              <option value="">Design token variables</option>
              {TOKEN_DEFS.map(({ cssVar, label }) => (
                <option key={cssVar} value={cssVar}>
                  {label} ({cssVar})
                </option>
              ))}
            </Select>
            <Button
              variant="secondary"
              className="shrink-0 px-3 py-1.5 text-caption"
              disabled={!selectedToken}
              onClick={() => selectedToken && onInsert(`var(${selectedToken.cssVar})`)}
            >
              Insert
            </Button>
          </div>
          {selectedToken && (
            <p className="flex items-start justify-between gap-2 text-micro text-muted">
              <span>{TOKEN_USES[selectedToken.key]}</span>
              <code
                className="min-w-0 text-right wrap-break-word text-foreground"
                aria-label="Resolved theme value"
              >
                {tokens[selectedToken.key]}
              </code>
            </p>
          )}
        </div>
      )}
    </div>
  );
}
