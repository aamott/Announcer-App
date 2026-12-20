/** Per-token visual controls for the Designer (colors, sizes, font family). */
import { useEffect, useId, useRef, useState } from 'react';
import { Input, Select, cn } from '@announceit/ui';
import type { TokenDef } from './themes.js';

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
export function normalizeColorInput(raw: string): string | null {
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

export function parsePxLength(value: string): number | null {
  const match = /^(-?\d+(?:\.\d+)?)px$/i.exec(value.trim());
  if (!match) return null;
  const parsed = Number(match[1]);
  return Number.isFinite(parsed) ? parsed : null;
}

export function normalizeCssLength(raw: string): string | null {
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

export interface TokenControlProps {
  readonly def: TokenDef;
  readonly value: string;
  readonly overridden: boolean;
  readonly onSetToken: (key: string, value: string) => void;
  readonly onResetToken: (key: string) => void;
}

/** Color token row: always-available picker swatch, loose hex input, override reset. */
export function ColorTokenControl({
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
export function SizeTokenControl({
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
export function FontFamilyControl({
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
