/**
 * Designer editor (WP-16): the scrollable, tabbed token customiser in the bottom
 * pane. The Basics tab edits widget-level basics (name, read-only type, embed
 * entry point); Theme/Colors/Typography/Layout edit typed {@link WidgetConfig}
 * fields. The tab strip is compact and scrolls sideways on overflow (mobile).
 *
 * Every control edits the EFFECTIVE token value (theme default + override); a
 * change is pushed up as a token override via `onSetToken`, which keeps the
 * Code editor and preview in sync through the shared draft.
 */
import { useId, useState } from 'react';
import { cva } from 'class-variance-authority';
import type { WidgetConfig, WidgetType } from '@announceit/types';
import { cn, Button, Input } from '@announceit/ui';
import { useCopyEmbed } from '../useCopyEmbed.js';
import { THEMES, TOKEN_DEFS, resolveTokens, type TokenGroup } from './themes.js';

export interface DesignerEditorProps {
  readonly config: WidgetConfig;
  readonly onSelectTheme: (themeId: string) => void;
  readonly onSetToken: (key: string, value: string) => void;
  /** Current widget-name draft (Basics tab). */
  readonly name: string;
  /** Pushes a name edit up to the dialog's draft state. */
  readonly onNameChange: (name: string) => void;
  /** Read-only widget type shown on the Basics tab. */
  readonly widgetType: WidgetType;
  /** Widget id, used for the Basics copy-embed entry point. */
  readonly widgetId: string;
  /** Sets the per-widget feed cap (`null` = unbounded). Basics tab. */
  readonly onSetMaxItems: (value: number | null) => void;
  /** Sets owner-approved public copy for the spending-cap state. */
  readonly onSetRestrictedMessage: (value: string | null) => void;
}

type EditorTab = 'basics' | 'theme' | TokenGroup;

const TABS: ReadonlyArray<{ id: EditorTab; label: string }> = [
  { id: 'basics', label: 'Basics' },
  { id: 'theme', label: 'Theme' },
  { id: 'colors', label: 'Colors' },
  { id: 'typography', label: 'Typography' },
  { id: 'layout', label: 'Layout' },
];

/** Compact tab in the editor's tab strip; `active` is explicit React state. */
const tabVariants = cva(
  `
    shrink-0 cursor-pointer rounded-control px-3 py-1 text-caption whitespace-nowrap text-muted
    hover:text-foreground
    focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary
  `,
  {
    variants: {
      active: {
        true: 'bg-canvas text-primary',
        false: '',
      },
    },
    defaultVariants: {
      active: false,
    },
  },
);

/**
 * Clickable theme card (the radio input inside is visually hidden but remains
 * keyboard-focusable, so the card shows a focus-within outline).
 */
const themeCardVariants = cva(
  `
    flex cursor-pointer flex-col gap-0.5 rounded-control border border-border bg-canvas p-3
    focus-within:outline-2 focus-within:outline-offset-1 focus-within:outline-primary
  `,
  {
    variants: {
      active: {
        true: 'border-primary-solid ring-1 ring-primary',
        false: '',
      },
    },
    defaultVariants: {
      active: false,
    },
  },
);

/** Small field label shared by every editor control. */
const labelClasses = 'text-caption font-semibold';

/** True when a CSS color string is a `#rrggbb` value editable by `<input type=color>`. */
function isHexColor(value: string): boolean {
  return /^#[0-9a-fA-F]{6}$/.test(value);
}

export function DesignerEditor({
  config,
  onSelectTheme,
  onSetToken,
  name,
  onNameChange,
  widgetType,
  widgetId,
  onSetMaxItems,
  onSetRestrictedMessage,
}: DesignerEditorProps) {
  const [tab, setTab] = useState<EditorTab>('basics');
  const baseId = useId();
  const tokens = resolveTokens(config);
  const { copied, copy } = useCopyEmbed(widgetId);
  const nameInvalid = name.trim().length === 0;

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div
        className="flex gap-1 overflow-x-auto border-b border-border bg-surface px-2 py-1"
        role="tablist"
        aria-label="Design options"
      >
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            id={`${baseId}-tab-${t.id}`}
            aria-selected={tab === t.id}
            aria-controls={`${baseId}-panel-${t.id}`}
            className={tabVariants({ active: tab === t.id })}
            onClick={() => setTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div
        className="min-h-0 flex-1 overflow-y-auto p-4"
        role="tabpanel"
        id={`${baseId}-panel-${tab}`}
        aria-labelledby={`${baseId}-tab-${tab}`}
      >
        {tab === 'basics' ? (
          <div className="grid max-w-lg gap-4">
            <div className="grid gap-1">
              <label htmlFor={`${baseId}-name`} className={labelClasses}>
                Widget name
              </label>
              <Input
                id={`${baseId}-name`}
                type="text"
                value={name}
                aria-invalid={nameInvalid}
                onChange={(e) => onNameChange(e.target.value)}
              />
              {nameInvalid ? (
                <span role="alert" className="text-caption text-danger">
                  Widget name is required.
                </span>
              ) : null}
            </div>

            <div className="grid gap-1">
              <span className={labelClasses}>Widget type</span>
              <p className="text-muted capitalize">{widgetType}</p>
            </div>

            <div className="grid gap-1">
              <span className={labelClasses}>Embed</span>
              <div>
                <Button variant="secondary" onClick={() => void copy()}>
                  {copied ? 'Copied!' : 'Copy embed code'}
                </Button>
              </div>
            </div>

            <div className="grid gap-1">
              <label htmlFor={`${baseId}-maxItems`} className={labelClasses}>
                Max announcements
              </label>
              <Input
                id={`${baseId}-maxItems`}
                type="number"
                min={1}
                step={1}
                value={config.maxItems ?? ''}
                onChange={(e) => {
                  const v = e.target.value;
                  if (v === '') {
                    onSetMaxItems(null);
                    return;
                  }
                  const n = Number(v);
                  onSetMaxItems(Number.isFinite(n) && n > 0 ? n : null);
                }}
              />
              <span className="text-caption text-muted">Leave blank for no limit.</span>
            </div>

            <div className="grid gap-1">
              <label htmlFor={`${baseId}-restrictedMessage`} className={labelClasses}>
                Restricted-state message
              </label>
              <Input
                id={`${baseId}-restrictedMessage`}
                type="text"
                value={config.restrictedMessage ?? ''}
                onChange={(e) => onSetRestrictedMessage(e.target.value || null)}
              />
              <span className="text-caption text-muted">
                Leave blank to hide the widget when spending is restricted.
              </span>
            </div>
          </div>
        ) : tab === 'theme' ? (
          <fieldset>
            <legend className="mb-3 p-0 text-caption font-semibold text-muted">Theme</legend>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {THEMES.map((theme) => (
                <label
                  key={theme.id}
                  className={themeCardVariants({ active: config.themeId === theme.id })}
                >
                  <input
                    type="radio"
                    name={`${baseId}-theme`}
                    className="sr-only"
                    value={theme.id}
                    checked={config.themeId === theme.id}
                    onChange={() => onSelectTheme(theme.id)}
                  />
                  <span className="font-semibold">{theme.label}</span>
                  <span className="text-caption text-muted">{theme.description}</span>
                </label>
              ))}
            </div>
          </fieldset>
        ) : (
          <div className="grid max-w-lg gap-4">
            {TOKEN_DEFS.filter((def) => def.group === tab).map((def) => {
              const value = tokens[def.key] ?? '';
              const fieldId = `${baseId}-${def.key}`;
              return (
                <div key={def.key} className="grid gap-1">
                  <label htmlFor={fieldId} className={labelClasses}>
                    {def.label}
                  </label>
                  <div className="flex items-center gap-2">
                    {def.kind === 'color' && isHexColor(value) ? (
                      <input
                        type="color"
                        aria-label={`${def.label} colour picker`}
                        className={cn(
                          'size-9 shrink-0 cursor-pointer rounded-control border border-border',
                          'bg-transparent p-0',
                        )}
                        value={value}
                        onChange={(e) => onSetToken(def.key, e.target.value)}
                      />
                    ) : null}
                    <Input
                      id={fieldId}
                      type="text"
                      className="min-w-0 flex-1"
                      value={value}
                      spellCheck={false}
                      onChange={(e) => onSetToken(def.key, e.target.value)}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
