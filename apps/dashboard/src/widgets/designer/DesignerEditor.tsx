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
import type { WidgetConfig, WidgetType } from '@announceit/types';
import { Button } from '@announceit/ui';
import { useCopyEmbed } from '../useCopyEmbed.js';
import { THEMES, TOKEN_DEFS, resolveTokens, type TokenGroup } from './themes.js';
import styles from './DesignerEditor.module.css';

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
}

type EditorTab = 'basics' | 'theme' | TokenGroup;

const TABS: ReadonlyArray<{ id: EditorTab; label: string }> = [
  { id: 'basics', label: 'Basics' },
  { id: 'theme', label: 'Theme' },
  { id: 'colors', label: 'Colors' },
  { id: 'typography', label: 'Typography' },
  { id: 'layout', label: 'Layout' },
];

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
}: DesignerEditorProps) {
  const [tab, setTab] = useState<EditorTab>('basics');
  const baseId = useId();
  const tokens = resolveTokens(config);
  const { copied, copy } = useCopyEmbed(widgetId);
  const nameInvalid = name.trim().length === 0;

  return (
    <div className={styles.editor}>
      <div className={styles.tabs} role="tablist" aria-label="Design options">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            id={`${baseId}-tab-${t.id}`}
            aria-selected={tab === t.id}
            aria-controls={`${baseId}-panel-${t.id}`}
            className={tab === t.id ? `${styles.tab} ${styles.tabActive}` : styles.tab}
            onClick={() => setTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div
        className={styles.panel}
        role="tabpanel"
        id={`${baseId}-panel-${tab}`}
        aria-labelledby={`${baseId}-tab-${tab}`}
      >
        {tab === 'basics' ? (
          <div className={styles.fields}>
            <div className={styles.field}>
              <label htmlFor={`${baseId}-name`} className={styles.label}>
                Widget name
              </label>
              <input
                id={`${baseId}-name`}
                type="text"
                className={styles.textInput}
                value={name}
                aria-invalid={nameInvalid}
                onChange={(e) => onNameChange(e.target.value)}
              />
              {nameInvalid ? (
                <span role="alert" className={styles.error}>
                  Widget name is required.
                </span>
              ) : null}
            </div>

            <div className={styles.field}>
              <span className={styles.label}>Widget type</span>
              <p className={styles.readonly}>{widgetType}</p>
            </div>

            <div className={styles.field}>
              <span className={styles.label}>Embed</span>
              <div>
                <Button variant="secondary" onClick={() => void copy()}>
                  {copied ? 'Copied!' : 'Copy embed code'}
                </Button>
              </div>
            </div>

            <div className={styles.field}>
              <label htmlFor={`${baseId}-maxItems`} className={styles.label}>
                Max announcements
              </label>
              <input
                id={`${baseId}-maxItems`}
                type="number"
                min={1}
                step={1}
                className={styles.textInput}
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
              <span className={styles.helper}>Leave blank for no limit.</span>
            </div>
          </div>
        ) : tab === 'theme' ? (
          <fieldset className={styles.fieldset}>
            <legend className={styles.legend}>Theme</legend>
            <div className={styles.themeGrid}>
              {THEMES.map((theme) => (
                <label
                  key={theme.id}
                  className={
                    config.themeId === theme.id
                      ? `${styles.themeCard} ${styles.themeCardActive}`
                      : styles.themeCard
                  }
                >
                  <input
                    type="radio"
                    name={`${baseId}-theme`}
                    className={styles.themeRadio}
                    value={theme.id}
                    checked={config.themeId === theme.id}
                    onChange={() => onSelectTheme(theme.id)}
                  />
                  <span className={styles.themeName}>{theme.label}</span>
                  <span className={styles.themeDesc}>{theme.description}</span>
                </label>
              ))}
            </div>
          </fieldset>
        ) : (
          <div className={styles.fields}>
            {TOKEN_DEFS.filter((def) => def.group === tab).map((def) => {
              const value = tokens[def.key] ?? '';
              const fieldId = `${baseId}-${def.key}`;
              return (
                <div key={def.key} className={styles.field}>
                  <label htmlFor={fieldId} className={styles.label}>
                    {def.label}
                  </label>
                  <div className={styles.inputRow}>
                    {def.kind === 'color' && isHexColor(value) ? (
                      <input
                        type="color"
                        aria-label={`${def.label} colour picker`}
                        className={styles.colorSwatch}
                        value={value}
                        onChange={(e) => onSetToken(def.key, e.target.value)}
                      />
                    ) : null}
                    <input
                      id={fieldId}
                      type="text"
                      className={styles.textInput}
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
