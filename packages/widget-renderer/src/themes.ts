import type { WidgetConfig, WidgetType } from '@announceit/types';

/** Stable identifier for a built-in theme. */
export type ThemeId =
  | 'default'
  | 'minimal'
  | 'midnight'
  | 'card'
  | 'announcement-strip'
  | 'sidebar-card'
  | 'match-site';

/** How a design token is edited in the dashboard. */
export type TokenKind = 'color' | 'text' | 'size';

/** The dashboard group in which a design token is presented. */
export type TokenGroup = 'colors' | 'typography' | 'layout';

/** Metadata for one editable design token. */
export interface TokenDef {
  readonly key: string;
  readonly label: string;
  readonly cssVar: string;
  readonly kind: TokenKind;
  readonly group: TokenGroup;
}

/** Ordered token catalogue shared by the designer and live runtime. */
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

/**
 * Lookup used by the code editor when it serializes token overrides.
 *
 * Built on a null-prototype object so inherited `Object.prototype` keys
 * (e.g. `constructor`, `toString`, `hasOwnProperty`) can never be mistaken
 * for real tokens when lookups use arbitrary user-supplied keys.
 */
export const CSS_VAR_BY_TOKEN: Readonly<Record<string, string>> = Object.assign(
  Object.create(null) as Record<string, string>,
  Object.fromEntries(TOKEN_DEFS.map((token) => [token.key, token.cssVar])),
);

/** Reverse token lookup used by the code editor when it parses CSS. */
export const TOKEN_BY_CSS_VAR: Readonly<Record<string, string>> = Object.assign(
  Object.create(null) as Record<string, string>,
  Object.fromEntries(TOKEN_DEFS.map((token) => [token.cssVar, token.key])),
);

/** A built-in theme and its complete token baseline. */
export interface ThemeDef {
  readonly id: ThemeId;
  readonly label: string;
  readonly description: string;
  readonly tokens: Readonly<Record<string, string>>;
  readonly preset?: { readonly type: WidgetType; readonly layout: string };
}

const SANS = "system-ui, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";
const DEFAULT_THEME: ThemeId = 'default';

/**
 * Default token baseline shared by the catalogue. Themes below declare only
 * their deliberate deviations, keeping the visual differences easy to audit;
 * every public ThemeDef is still expanded to a complete token map.
 */
const DEFAULT_TOKENS: Readonly<Record<string, string>> = {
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
};

function defineTheme(
  id: ThemeId,
  label: string,
  description: string,
  overrides: Readonly<Record<string, string>>,
  preset?: ThemeDef['preset'],
): ThemeDef {
  return {
    id,
    label,
    description,
    tokens: { ...DEFAULT_TOKENS, ...overrides },
    ...(preset && { preset }),
  };
}

/** Built-in theme catalogue. Each theme supplies every renderer token. */
export const THEMES: readonly ThemeDef[] = [
  defineTheme('default', 'Default', 'Clean, neutral cards on a light surface.', {}),
  defineTheme('minimal', 'Minimal', 'Borderless, typographic, no rounded corners.', {
    textColor: '#111418',
    accentColor: '#111418',
    borderColor: 'transparent',
    titleSize: '17px',
    cornerRadius: '0px',
    itemSpacing: '20px',
    padding: '0px',
  }),
  defineTheme('midnight', 'Midnight', 'High-contrast dark theme.', {
    backgroundColor: '#14171c',
    textColor: '#eef1f5',
    accentColor: '#5c7cfa',
    borderColor: '#2b313b',
    cornerRadius: '10px',
  }),
  defineTheme('card', 'Card', 'Elevated cards with generous padding.', {
    backgroundColor: '#f7f8fa',
    accentColor: '#2f9e44',
    borderColor: '#d0d5dd',
    titleSize: '19px',
    cornerRadius: '14px',
    itemSpacing: '16px',
    padding: '20px',
  }),
  defineTheme(
    'announcement-strip',
    'Announcement strip',
    'Under site navigation. Shows one announcement at a time.',
    { titleSize: '16px', cornerRadius: '4px', itemSpacing: '6px', padding: '8px' },
    { type: 'announcement', layout: 'one-at-a-time' },
  ),
  defineTheme('sidebar-card', 'Sidebar card', 'Compact cards for narrow columns.', {
    fontSize: '14px',
    titleSize: '16px',
    itemSpacing: '6px',
    padding: '8px',
  }),
  defineTheme('match-site', 'Match site', 'Inherits the surrounding text color and font.', {
    backgroundColor: 'transparent',
    textColor: 'inherit',
    fontFamily: 'inherit',
    accentColor: 'var(--announceit-accent, currentColor)',
    borderColor: 'transparent',
    padding: '0px',
  }),
] as const;

const DEFAULT_THEME_DEF = THEMES.find((theme) => theme.id === DEFAULT_THEME) ?? THEMES[0]!;

/** Returns a theme, falling back to the durable default for unknown ids. */
export function themeById(id: string): ThemeDef {
  return THEMES.find((theme) => theme.id === id) ?? DEFAULT_THEME_DEF;
}

/**
 * Conservative token-injection guard. Token overrides are simple color, text,
 * or size values — never arbitrary CSS — so any value that could break out of
 * the declaration, open a block, smuggle in an external resource or script
 * protocol, or hide behind escapes/control characters is dropped entirely.
 * Function and protocol names are matched case-insensitively because CSS
 * treats them as case-insensitive.
 */
const UNSAFE_TOKEN_VALUE =
  /[;{}\\@]|\/\*|\*\/|url\(|image-set\(|expression\(|javascript:|data:|vbscript:/i;

/** True when a string contains a C0/DEL control character. */
function hasControlCharacter(value: string): boolean {
  for (const char of value) {
    const code = char.charCodeAt(0);
    if (code < 0x20 || code === 0x7f) return true;
  }
  return false;
}

/** True when a token override is a plain scalar value with no CSS breakout vectors. */
export function isSafeTokenValue(value: string): boolean {
  return !UNSAFE_TOKEN_VALUE.test(value) && !hasControlCharacter(value);
}

/**
 * Resolves theme defaults with the config's token overrides. Unsafe override
 * values (see {@link UNSAFE_TOKEN_VALUE}) are dropped so the theme default is
 * used instead; the guard applies only to collaborator-supplied overrides,
 * never to trusted built-in theme tokens.
 */
export function resolveTokens(config: WidgetConfig): Record<string, string> {
  const safeOverrides = Object.fromEntries(
    Object.entries(config.tokens ?? {}).filter(
      ([, value]) => typeof value === 'string' && isSafeTokenValue(value),
    ),
  );
  return { ...themeById(config.themeId).tokens, ...safeOverrides };
}
