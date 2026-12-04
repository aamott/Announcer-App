/**
 * Built-in themes and design-token metadata for the Widget Designer (WP-16).
 *
 * This module is PURE (no React, no DOM) so the token model, theme defaults,
 * and the CSS each theme produces can be unit-tested in isolation and reused by
 * the preview renderer and the code<->config sync layer.
 *
 * Scope note: the embedded widget RUNTIME (worker side, WP-12) owns applying
 * `WidgetConfig` to live traffic. The themes here are the dashboard's faithful
 * client-side approximation used only for the editing preview; both consume the
 * same typed {@link WidgetConfig}, which is the durable contract.
 */
import type { WidgetConfig } from '@announceit/types';

/** Stable identifier for a built-in theme. */
export type ThemeId = 'default' | 'minimal' | 'midnight' | 'card';

/** How a token is edited in the Designer UI. */
export type TokenKind = 'color' | 'text' | 'size';

/** Which Designer tab a token is grouped under. */
export type TokenGroup = 'colors' | 'typography' | 'layout';

/**
 * A single editable design token.
 *
 * `cssVar` is the custom property the preview/runtime CSS reads, so the token
 * value flows straight into the generated stylesheet (see {@link codeSync}).
 */
export interface TokenDef {
  readonly key: string;
  readonly label: string;
  readonly cssVar: string;
  readonly kind: TokenKind;
  readonly group: TokenGroup;
}

/**
 * The complete, ordered set of tokens the Designer can edit.
 *
 * `WidgetConfig.tokens` is an open `Record<string, string>` of OVERRIDES; any
 * key absent from the config falls back to the active theme's default value
 * (see {@link resolveTokens}). Keeping the catalogue here keeps the editor, the
 * preview, and the code view in agreement on which keys are meaningful.
 */
export const TOKEN_DEFS: readonly TokenDef[] = [
  {
    key: 'backgroundColor',
    label: 'Background',
    cssVar: '--aw-bg',
    kind: 'color',
    group: 'colors',
  },
  { key: 'textColor', label: 'Text', cssVar: '--aw-text', kind: 'color', group: 'colors' },
  { key: 'accentColor', label: 'Accent', cssVar: '--aw-accent', kind: 'color', group: 'colors' },
  { key: 'borderColor', label: 'Border', cssVar: '--aw-border', kind: 'color', group: 'colors' },
  {
    key: 'fontFamily',
    label: 'Font family',
    cssVar: '--aw-font',
    kind: 'text',
    group: 'typography',
  },
  {
    key: 'fontSize',
    label: 'Base font size',
    cssVar: '--aw-font-size',
    kind: 'size',
    group: 'typography',
  },
  {
    key: 'titleSize',
    label: 'Title size',
    cssVar: '--aw-title-size',
    kind: 'size',
    group: 'typography',
  },
  {
    key: 'cornerRadius',
    label: 'Corner radius',
    cssVar: '--aw-radius',
    kind: 'size',
    group: 'layout',
  },
  { key: 'itemSpacing', label: 'Item spacing', cssVar: '--aw-gap', kind: 'size', group: 'layout' },
  { key: 'padding', label: 'Item padding', cssVar: '--aw-padding', kind: 'size', group: 'layout' },
] as const;

/** Lookup of token key -> css variable, derived once from {@link TOKEN_DEFS}. */
export const CSS_VAR_BY_TOKEN: Readonly<Record<string, string>> = Object.fromEntries(
  TOKEN_DEFS.map((t) => [t.key, t.cssVar]),
);

/** Reverse lookup of css variable -> token key, used when parsing edited CSS. */
export const TOKEN_BY_CSS_VAR: Readonly<Record<string, string>> = Object.fromEntries(
  TOKEN_DEFS.map((t) => [t.cssVar, t.key]),
);

/** A built-in theme: a label plus default values for every editable token. */
export interface ThemeDef {
  readonly id: ThemeId;
  readonly label: string;
  readonly description: string;
  readonly tokens: Readonly<Record<string, string>>;
}

const SANS = "system-ui, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

/** The built-in theme catalogue. Each theme supplies a full token baseline. */
export const THEMES: readonly ThemeDef[] = [
  {
    id: 'default',
    label: 'Default',
    description: 'Clean, neutral cards on a light surface.',
    tokens: {
      backgroundColor: '#ffffff',
      textColor: '#1b1f24',
      accentColor: '#3b5bdb',
      borderColor: '#e2e5ea',
      fontFamily: SANS,
      fontSize: '15px',
      titleSize: '18px',
      cornerRadius: '8px',
      itemSpacing: '12px',
      padding: '16px',
    },
  },
  {
    id: 'minimal',
    label: 'Minimal',
    description: 'Borderless, typographic, no rounded corners.',
    tokens: {
      backgroundColor: '#ffffff',
      textColor: '#111418',
      accentColor: '#111418',
      borderColor: 'transparent',
      fontFamily: SANS,
      fontSize: '15px',
      titleSize: '17px',
      cornerRadius: '0px',
      itemSpacing: '20px',
      padding: '0px',
    },
  },
  {
    id: 'midnight',
    label: 'Midnight',
    description: 'High-contrast dark theme.',
    tokens: {
      backgroundColor: '#14171c',
      textColor: '#eef1f5',
      accentColor: '#5c7cfa',
      borderColor: '#2b313b',
      fontFamily: SANS,
      fontSize: '15px',
      titleSize: '18px',
      cornerRadius: '10px',
      itemSpacing: '12px',
      padding: '16px',
    },
  },
  {
    id: 'card',
    label: 'Card',
    description: 'Elevated cards with generous padding.',
    tokens: {
      backgroundColor: '#f7f8fa',
      textColor: '#1b1f24',
      accentColor: '#2f9e44',
      borderColor: '#d0d5dd',
      fontFamily: SANS,
      fontSize: '15px',
      titleSize: '19px',
      cornerRadius: '14px',
      itemSpacing: '16px',
      padding: '20px',
    },
  },
] as const;

const DEFAULT_THEME: ThemeId = 'default';

/** The default theme definition; the guaranteed fallback for {@link themeById}. */
const DEFAULT_THEME_DEF: ThemeDef = THEMES.find((t) => t.id === DEFAULT_THEME) ?? THEMES[0]!;

/** Returns the theme definition for `id`, falling back to the default theme. */
export function themeById(id: string): ThemeDef {
  return THEMES.find((t) => t.id === id) ?? DEFAULT_THEME_DEF;
}

/**
 * Resolves the EFFECTIVE token values for a config: the active theme's defaults
 * with the config's per-key overrides layered on top.
 *
 * @param config - The widget configuration being edited/rendered.
 * @returns A complete token map (every {@link TOKEN_DEFS} key present).
 */
export function resolveTokens(config: WidgetConfig): Record<string, string> {
  const theme = themeById(config.themeId);
  return { ...theme.tokens, ...config.tokens };
}

/** Returns the default {@link ThemeId} used by brand-new widgets. */
export function defaultThemeId(): ThemeId {
  return DEFAULT_THEME;
}
