/**
 * Visual design controls for the routed Widget Designer.
 *
 * Progressive disclosure is the organizing principle: the visual theme gallery,
 * colors, and corner radius are visible first (the high-frequency customization
 * path); typography and spacing are explicit disclosures; custom CSS is a
 * clearly-labelled power path rather than another token tab. The panel is
 * presentation-first — name, restricted message, approved websites, and embed
 * setup live in Settings/Overview surfaces outside the designer.
 *
 * Token edits write OVERRIDES into the shared draft. Resetting a token removes
 * that override, so the active theme default cascades back in both the preview
 * and the generated CSS block.
 */
import { useEffect, useId, useRef, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type { WidgetConfig, WidgetType } from '@announceit/types';
import { cn, Input, Select } from '@announceit/ui';
import { THEMES, TOKEN_DEFS, resolveTokens, themeById, type TokenDef } from './themes.js';
import { CodeIcon } from './icons.js';
import { PresentationControls } from './PresentationControls.js';

export interface DesignerEditorProps {
  readonly config: WidgetConfig;
  readonly widgetId: string;
  readonly widgetType: WidgetType;
  readonly onSelectTheme: (themeId: string) => void;
  readonly onSetToken: (key: string, value: string) => void;
  readonly onResetToken: (key: string) => void;
  readonly onResetTokens: () => void;
  readonly onOpenCode: () => void;
  readonly onPresentationChange: (patch: Partial<WidgetConfig>) => void;
}

const SANS_STACK = "system-ui, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";
const SERIF_STACK = "Georgia, 'Times New Roman', Times, serif";
const MONO_STACK = 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
const ROUNDED_STACK = 'ui-rounded, system-ui, -apple-system, sans-serif';

const FONT_OPTIONS = [
  { label: 'System default', value: SANS_STACK },
  { label: 'Serif', value: SERIF_STACK },
  { label: 'Mono', value: MONO_STACK },
  { label: 'Rounded', value: ROUNDED_STACK },
  { label: 'Match my site', value: 'inherit' },
] as const;

const SIZE_RANGES: Readonly<Record<string, { min: number; max: number }>> = {
  cornerRadius: { min: 0, max: 24 },
  itemSpacing: { min: 0, max: 48 },
  padding: { min: 0, max: 48 },
  fontSize: { min: 12, max: 24 },
  titleSize: { min: 12, max: 24 },
};

function hasOverride(config: WidgetConfig, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(config.tokens, key);
}

function overrideCount(config: WidgetConfig, keys: readonly string[]): number {
  return keys.filter((key) => hasOverride(config, key)).length;
}

function allOverrideCount(config: WidgetConfig): number {
  return overrideCount(
    config,
    TOKEN_DEFS.map((token) => token.key),
  );
}

/**
 * Keeps a text control editable while the canonical token value changes.
 * External updates synchronize only while the control is not focused, avoiding
 * cursor jumps when typing `12` normalizes to `12px` in the draft.
 */
function useTextDraft(value: string) {
  const [text, setText] = useState(value);
  const focusedRef = useRef(false);

  useEffect(() => {
    if (!focusedRef.current) setText(value);
  }, [value]);

  return {
    text,
    setText,
    inputProps: {
      onFocus: () => {
        focusedRef.current = true;
      },
      onBlur: () => {
        focusedRef.current = false;
      },
    },
  };
}

/** Normalizes loose hex input; `transparent` remains an intentional embed color. */
function normalizeColorInput(raw: string): string | null {
  const value = raw.trim().toLowerCase();
  if (value === 'transparent') return 'transparent';
  const match = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/.exec(value);
  if (!match) return null;
  const hex = match[1] ?? '';
  if (hex.length === 3) {
    return `#${hex
      .split('')
      .map((char) => `${char}${char}`)
      .join('')}`;
  }
  return `#${hex}`;
}

function parsePxLength(value: string): number | null {
  const match = /^(-?\d+(?:\.\d+)?)px$/i.exec(value.trim());
  if (!match) return null;
  const parsed = Number(match[1]);
  return Number.isFinite(parsed) ? parsed : null;
}

function normalizeCssLength(raw: string): string | null {
  const value = raw.trim();
  if (!value) return null;
  if (/^-?\d+(?:\.\d+)?$/.test(value)) return `${value}px`;
  return value;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function OverrideDot() {
  return (
    <>
      <span
        className="ml-1 inline-block size-1.5 rounded-full bg-primary align-middle"
        title="Customized — overrides the theme default"
        aria-hidden="true"
      />
      <span className="sr-only"> (customized)</span>
    </>
  );
}

function ResetTokenButton({
  label,
  onReset,
}: {
  readonly label: string;
  readonly onReset: () => void;
}) {
  return (
    <button
      type="button"
      className="
        flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-control text-caption
        text-muted transition-feedback
        hover:bg-canvas hover:text-danger
        focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary
      "
      title={`Reset ${label} to theme default`}
      aria-label={`Reset ${label} to theme default`}
      onClick={onReset}
    >
      ✕
    </button>
  );
}

function ResetPlaceholder() {
  return <span className="size-7 shrink-0" aria-hidden="true" />;
}

/** Pure-CSS theme miniature rendered from the theme's real token values. */
function ThemeMiniature({ theme }: { readonly theme: (typeof THEMES)[number] }) {
  const tokens = theme.tokens;
  const shellStyle: CSSProperties = {
    background: tokens.backgroundColor,
    fontFamily: tokens.fontFamily,
    padding: '7px',
  };
  const cardStyle: CSSProperties = {
    background: tokens.backgroundColor,
    border: `1px solid ${tokens.borderColor}`,
    borderRadius: tokens.cornerRadius,
    padding: '5px 6px',
  };
  const titleStyle: CSSProperties = {
    color: tokens.accentColor,
    fontSize: '8px',
    fontWeight: 700,
    lineHeight: 1.2,
  };
  const lineStyle: CSSProperties = {
    background: tokens.textColor,
    borderRadius: '2px',
    height: '3px',
    opacity: 0.35,
  };

  return (
    <span className="pointer-events-none block h-18 overflow-hidden rounded-control">
      <span className="block size-full" style={shellStyle}>
        <span className="block" style={cardStyle}>
          <span className="block" style={titleStyle}>
            Holiday sale
          </span>
          <span className="mt-1 block w-11/12" style={lineStyle} />
          <span className="mt-0.5 block w-2/3" style={lineStyle} />
        </span>
      </span>
    </span>
  );
}

function ThemeGallery({
  config,
  onSelectTheme,
  onResetTokens,
}: Pick<DesignerEditorProps, 'config' | 'onSelectTheme' | 'onResetTokens'>) {
  const baseId = useId();
  const activeTheme = themeById(config.themeId);
  const count = allOverrideCount(config);

  return (
    <section aria-label="Theme">
      <div className="flex items-center justify-between gap-2">
        <h2 className="m-0 text-caption font-semibold text-foreground">Theme</h2>
        <span className="text-micro text-muted">arrow keys move</span>
      </div>
      <div
        className="
          mt-2 flex snap-x gap-2 overflow-x-auto pb-1
          lg:grid lg:grid-cols-2 lg:overflow-visible lg:pb-0
        "
      >
        {THEMES.map((theme) => {
          const selected = config.themeId === theme.id;
          return (
            <label
              key={theme.id}
              className={cn(
                `
                  relative block w-36 shrink-0 cursor-pointer snap-start rounded-card border-2
                  border-border bg-canvas p-1 text-left transition-feedback
                  focus-within:outline-2 focus-within:outline-offset-1 focus-within:outline-primary
                  hover:border-primary
                  lg:w-auto
                `,
                selected ? 'border-primary-solid ring-1 ring-primary' : '',
              )}
            >
              <input
                type="radio"
                className="sr-only"
                name={`${baseId}-theme`}
                value={theme.id}
                aria-label={theme.label}
                checked={selected}
                onChange={() => onSelectTheme(theme.id)}
              />
              {selected ? (
                <span
                  className="
                    absolute top-2 right-2 z-10 flex size-5 items-center justify-center rounded-full
                    bg-primary text-micro font-bold text-primary-contrast
                  "
                  aria-hidden="true"
                >
                  ✓
                </span>
              ) : null}
              <ThemeMiniature theme={theme} />
              <span className="mt-1 block px-0.5 text-caption font-semibold text-foreground">
                {theme.label}
              </span>
              <span className="block truncate px-0.5 pb-0.5 text-micro text-muted">
                {theme.description}
              </span>
            </label>
          );
        })}
      </div>
      {count > 0 ? (
        <div
          className="
            mt-2 flex items-center gap-2 rounded-control border border-border bg-canvas px-2.5
            py-1.5 text-micro text-muted
          "
        >
          <span className="size-1.5 shrink-0 rounded-full bg-primary" aria-hidden="true" />
          <span>
            <strong className="font-semibold text-foreground">
              {count} {count === 1 ? 'customization' : 'customizations'}
            </strong>{' '}
            applied over the {activeTheme.label} base
          </span>
          <button
            type="button"
            className="
              ml-auto shrink-0 cursor-pointer font-semibold whitespace-nowrap text-primary underline
              underline-offset-2
            "
            onClick={onResetTokens}
          >
            Reset all
          </button>
        </div>
      ) : null}
    </section>
  );
}

interface TokenControlProps {
  readonly def: TokenDef;
  readonly value: string;
  readonly overridden: boolean;
  readonly onSetToken: (key: string, value: string) => void;
  readonly onResetToken: (key: string) => void;
}

/** Color token row: always-available picker swatch, loose hex input, override reset. */
function ColorTokenControl({
  def,
  value,
  overridden,
  onSetToken,
  onResetToken,
}: TokenControlProps) {
  const labelId = useId();
  const draft = useTextDraft(value);
  const normalized = normalizeColorInput(draft.text);
  // Existing valid CSS colors outside the hex subset (notably Minimal's
  // `transparent` border, or a power-user value authored in Code mode) are not
  // errors merely because they are outside the simple input's editing subset.
  const valid = normalized !== null || draft.text === value;
  const pickerValue = normalized && normalized !== 'transparent' ? normalized : '#ffffff';

  return (
    <div className="py-1.5">
      <div className="flex flex-wrap items-center gap-2">
        <span id={labelId} className="w-20 shrink-0 text-caption text-foreground">
          {def.label}
          {overridden ? <OverrideDot /> : null}
        </span>
        <label
          className="
            relative size-8 shrink-0 cursor-pointer overflow-hidden rounded-control border
            border-border shadow-card bg-checkerboard
            focus-within:outline-2 focus-within:outline-offset-1 focus-within:outline-primary
          "
          title={`Open ${def.label} color picker`}
        >
          <span
            className="absolute inset-0 rounded-control"
            style={{ background: value }}
            aria-hidden="true"
          />
          <input
            type="color"
            className="absolute inset-0 size-full cursor-pointer opacity-0"
            aria-label={`Pick ${def.label} color`}
            value={pickerValue}
            onChange={(event) => onSetToken(def.key, event.target.value)}
          />
        </label>
        <Input
          type="text"
          aria-labelledby={labelId}
          aria-invalid={!valid}
          spellCheck={false}
          className={cn(
            'h-8 w-24 px-2 font-mono text-micro',
            valid ? '' : 'border-danger text-danger',
          )}
          value={draft.text}
          {...draft.inputProps}
          onChange={(event) => {
            const next = event.target.value;
            draft.setText(next);
            const color = normalizeColorInput(next);
            if (color !== null) onSetToken(def.key, color);
          }}
        />
        {overridden ? (
          <ResetTokenButton label={def.label} onReset={() => onResetToken(def.key)} />
        ) : (
          <ResetPlaceholder />
        )}
      </div>
      {!valid ? (
        <span role="alert" className="mt-1 block text-micro text-danger">
          Use #rgb, #rrggbb, or transparent. The invalid text is not applied.
        </span>
      ) : null}
    </div>
  );
}

/** Size token control: sane-range slider plus a precise CSS-length input. */
function SizeTokenControl({
  def,
  value,
  themeDefault,
  overridden,
  onSetToken,
  onResetToken,
}: TokenControlProps & { readonly themeDefault: string }) {
  const range = SIZE_RANGES[def.key] ?? { min: 0, max: 48 };
  const draft = useTextDraft(value);
  const pxValue = parsePxLength(value);
  const sliderValue = clamp(pxValue ?? range.min, range.min, range.max);

  return (
    <div className="py-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-caption text-foreground">
          {def.label}
          {overridden ? <OverrideDot /> : null}
        </span>
        {overridden ? (
          <ResetTokenButton label={def.label} onReset={() => onResetToken(def.key)} />
        ) : (
          <ResetPlaceholder />
        )}
      </div>
      <div className="mt-1 flex items-center gap-2">
        <input
          type="range"
          min={range.min}
          max={range.max}
          value={sliderValue}
          className="h-1.5 flex-1 cursor-pointer accent-primary"
          aria-label={`${def.label} slider`}
          onChange={(event) => onSetToken(def.key, `${event.target.value}px`)}
        />
        <Input
          type="text"
          inputMode="decimal"
          aria-label={`${def.label} value`}
          className="h-8 w-14 px-1 text-center font-mono text-micro"
          value={draft.text}
          {...draft.inputProps}
          onChange={(event) => {
            const next = event.target.value;
            draft.setText(next);
            const length = normalizeCssLength(next);
            if (length !== null) onSetToken(def.key, length);
          }}
        />
        <span className="text-micro text-muted">px</span>
      </div>
      <div className="mt-0.5 flex justify-between gap-2 text-micro text-muted">
        <span>{range.min}</span>
        <span>theme default: {themeDefault}</span>
        <span>{range.max}</span>
      </div>
    </div>
  );
}

/** Curated font-family select; arbitrary stacks remain available in Code mode. */
function FontFamilyControl({
  def,
  value,
  overridden,
  onSetToken,
  onResetToken,
}: TokenControlProps) {
  const known = FONT_OPTIONS.some((option) => option.value === value);
  return (
    <div className="grid gap-1 py-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-caption text-foreground">
          {def.label}
          {overridden ? <OverrideDot /> : null}
        </span>
        {overridden ? (
          <ResetTokenButton label={def.label} onReset={() => onResetToken(def.key)} />
        ) : (
          <ResetPlaceholder />
        )}
      </div>
      <Select
        aria-label="Font family"
        value={value}
        className="h-9"
        onChange={(event) => onSetToken(def.key, event.target.value)}
      >
        {FONT_OPTIONS.map((option) => (
          <option key={option.label} value={option.value}>
            {option.label}
          </option>
        ))}
        {!known ? <option value={value}>Custom value from CSS</option> : null}
      </Select>
      <span className="text-micro text-muted">
        “Match my site” inherits the host page font in the real embed.
      </span>
    </div>
  );
}

function requiredTokenDef(key: string): TokenDef {
  const def = TOKEN_DEFS.find((token) => token.key === key);
  if (!def) throw new Error(`Unknown designer token: ${key}`);
  return def;
}

function countForGroup(config: WidgetConfig, group: TokenDef['group']): number {
  return overrideCount(
    config,
    TOKEN_DEFS.filter((token) => token.group === group).map((token) => token.key),
  );
}

function Disclosure({
  title,
  count,
  children,
}: {
  readonly title: string;
  readonly count: number;
  readonly children: ReactNode;
}) {
  return (
    <details className="mt-2 rounded-card border border-border bg-canvas px-3 py-2.5">
      <summary className="cursor-pointer list-none text-caption font-semibold text-foreground">
        <span className="mr-1 text-muted" aria-hidden="true">
          ▸
        </span>
        {title} <span className="ml-1 text-micro font-normal text-muted">({count})</span>
      </summary>
      <div className="grid gap-2 pt-2">{children}</div>
    </details>
  );
}

/** Visual design panel shown in Design mode. */
export function DesignerEditor({
  config,
  widgetId,
  widgetType,
  onSelectTheme,
  onSetToken,
  onResetToken,
  onResetTokens,
  onOpenCode,
  onPresentationChange,
}: DesignerEditorProps) {
  const tokens = resolveTokens(config);
  const theme = themeById(config.themeId);
  const colorDefs = TOKEN_DEFS.filter((def) => def.group === 'colors');
  const typographyDefs = TOKEN_DEFS.filter((def) => def.group === 'typography');
  const spacingDefs = TOKEN_DEFS.filter(
    (def) => def.group === 'layout' && def.key !== 'cornerRadius',
  );
  const cornerRadiusDef = requiredTokenDef('cornerRadius');
  const fontFamilyDef = requiredTokenDef('fontFamily');

  function controlProps(def: TokenDef): TokenControlProps {
    return {
      def,
      value: tokens[def.key] ?? '',
      overridden: hasOverride(config, def.key),
      onSetToken,
      onResetToken,
    };
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto p-4">
        <PresentationControls
          config={config}
          widgetType={widgetType}
          onPresentationChange={onPresentationChange}
        />

        <div className="mt-6 border-t border-border pt-4">
          <h2 className="m-0 text-caption font-semibold text-foreground">4 · Style</h2>
        </div>
        <div className="mt-3">
          <ThemeGallery
            config={config}
            onSelectTheme={onSelectTheme}
            onResetTokens={onResetTokens}
          />
        </div>

        <section className="mt-5" aria-label="Colors">
          <h2 className="m-0 flex items-center gap-1 text-caption font-semibold text-foreground">
            Colors
            {countForGroup(config, 'colors') > 0 ? (
              <span
                className="
                  ml-1 rounded-full bg-primary px-1.5 py-0.5 text-micro font-bold
                  text-primary-contrast
                "
              >
                {countForGroup(config, 'colors')}
              </span>
            ) : null}
          </h2>
          <div className="mt-1">
            {colorDefs.map((def) => (
              <ColorTokenControl key={def.key} {...controlProps(def)} />
            ))}
          </div>
        </section>

        <section className="mt-4" aria-label="Shape">
          <h2 className="m-0 text-caption font-semibold text-foreground">Shape</h2>
          <SizeTokenControl
            {...controlProps(cornerRadiusDef)}
            themeDefault={theme.tokens[cornerRadiusDef.key] ?? ''}
          />
        </section>

        <Disclosure title="Fine-tune typography" count={typographyDefs.length}>
          <FontFamilyControl {...controlProps(fontFamilyDef)} />
          {typographyDefs
            .filter((def) => def.kind === 'size')
            .map((def) => (
              <SizeTokenControl
                key={def.key}
                {...controlProps(def)}
                themeDefault={theme.tokens[def.key] ?? ''}
              />
            ))}
        </Disclosure>

        <Disclosure title="Layout & spacing" count={spacingDefs.length}>
          {spacingDefs.map((def) => (
            <SizeTokenControl
              key={def.key}
              {...controlProps(def)}
              themeDefault={theme.tokens[def.key] ?? ''}
            />
          ))}
        </Disclosure>

        <button
          type="button"
          className="
            mt-5 flex w-full cursor-pointer items-center justify-center gap-2 rounded-card border
            border-border bg-canvas px-3 py-2.5 text-caption font-semibold text-foreground
            transition-feedback
            hover:border-primary
            focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary
          "
          onClick={onOpenCode}
        >
          <CodeIcon className="size-4" />
          Custom CSS — power path
        </button>
        <p className="mt-2 text-center text-micro text-muted">
          Name, restricted message, install, and approved websites live in{' '}
          <Link
            className="font-semibold text-primary underline underline-offset-2"
            to={`/widgets/${widgetId}/settings`}
          >
            widget Settings
          </Link>{' '}
          — the designer is design-only.
        </p>
      </div>
    </div>
  );
}
