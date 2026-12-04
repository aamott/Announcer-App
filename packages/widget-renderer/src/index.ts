/**
 * Canonical, environment-neutral rendering contract for announcement widgets.
 *
 * This package intentionally deals only in strings and typed data. Browser code
 * decides how to insert the trusted server-rendered output, while the dashboard
 * can put the same output into a sandboxed iframe.
 */
import type { PublicAnnouncement, WidgetConfig } from '@announceit/types';

/** Stable identifier for a built-in theme. */
export type ThemeId = 'default' | 'minimal' | 'midnight' | 'card';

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

/** Lookup used by the code editor when it serializes token overrides. */
export const CSS_VAR_BY_TOKEN: Readonly<Record<string, string>> = Object.fromEntries(
  TOKEN_DEFS.map((token) => [token.key, token.cssVar]),
);

/** Reverse token lookup used by the code editor when it parses CSS. */
export const TOKEN_BY_CSS_VAR: Readonly<Record<string, string>> = Object.fromEntries(
  TOKEN_DEFS.map((token) => [token.cssVar, token.key]),
);

/** A built-in theme and its complete token baseline. */
export interface ThemeDef {
  readonly id: ThemeId;
  readonly label: string;
  readonly description: string;
  readonly tokens: Readonly<Record<string, string>>;
}

const SANS = "system-ui, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";
const DEFAULT_THEME: ThemeId = 'default';

/** Built-in theme catalogue. Each theme supplies every renderer token. */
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

const DEFAULT_THEME_DEF = THEMES.find((theme) => theme.id === DEFAULT_THEME) ?? THEMES[0]!;

/** Returns a theme, falling back to the durable default for unknown ids. */
export function themeById(id: string): ThemeDef {
  return THEMES.find((theme) => theme.id === id) ?? DEFAULT_THEME_DEF;
}

/** Returns the theme id used for brand-new widgets. */
export function defaultThemeId(): ThemeId {
  return DEFAULT_THEME;
}

/** Resolves theme defaults with the config's token overrides. */
export function resolveTokens(config: WidgetConfig): Record<string, string> {
  return { ...themeById(config.themeId).tokens, ...config.tokens };
}

/** Escapes text for both HTML text and attribute contexts. */
export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Theme-neutral feed CSS. It is scoped below `.announceit-widget` so default
 * renderer output does not affect the host page; collaborator custom CSS stays
 * deliberately powerful and is sanitised by the worker before reaching here.
 */
export const BASE_LAYOUT_CSS = `
.announceit-widget,
.announceit-widget *,
.announceit-widget *::before,
.announceit-widget *::after { box-sizing: border-box; }
.announceit-widget {
  background: var(--aw-bg);
  color: var(--aw-text);
  font-family: var(--aw-font);
  font-size: var(--aw-font-size);
  padding: 16px;
}
.announceit-widget .announceit-feed {
  display: flex;
  flex-direction: column;
  gap: var(--aw-gap);
}
.announceit-widget .announceit-feed article {
  border: 1px solid var(--aw-border);
  border-radius: var(--aw-radius);
  padding: var(--aw-padding);
  background: var(--aw-bg);
}
.announceit-widget .announceit-feed h3 {
  margin: 0 0 6px;
  font-size: var(--aw-title-size);
  color: var(--aw-accent);
}
.announceit-widget .announceit-feed p,
.announceit-widget .announceit-message {
  margin: 0;
  line-height: 1.5;
}
`.trim();

/** Builds the effective CSS: resolved tokens, base layout, then custom CSS. */
export function buildEffectiveCss(config: WidgetConfig): string {
  const variables = Object.entries(resolveTokens(config))
    .map(([key, value]) => {
      const cssVar = CSS_VAR_BY_TOKEN[key];
      return cssVar ? `  ${cssVar}: ${value};` : null;
    })
    .filter((line): line is string => line !== null)
    .join('\n');
  const customCss = (config.customCss ?? '').trim();
  return [`.announceit-widget {\n${variables}\n}`, BASE_LAYOUT_CSS, customCss]
    .filter((part) => part.length > 0)
    .join('\n\n');
}

/** Render states recognized by the server payload and the small embed loader. */
export type WidgetRenderState = 'content' | 'empty' | 'loading' | 'error' | 'restricted';

/** Options for trusted announcement feed markup. */
export interface FeedMarkupOptions {
  readonly feedLabel?: string;
  readonly emptyMessage?: string;
}

/**
 * Builds trusted announcement markup. User-authored announcement fields are
 * escaped here, once, before either a preview iframe or host-page embed sees
 * them. The selected theme is normalized to a catalogued id.
 */
export function buildAnnouncementFeedMarkup(
  config: WidgetConfig,
  announcements: readonly Pick<PublicAnnouncement, 'title' | 'content'>[],
  options: FeedMarkupOptions = {},
): string {
  const themeId = themeById(config.themeId).id;
  const feedLabel = escapeHtml(options.feedLabel ?? 'Announcements');
  // `role="feed"` articles carry their position so assistive technology can
  // announce "2 of 5" while moving through the list.
  const items = announcements
    .map(
      (announcement, index) =>
        `<article aria-posinset="${index + 1}" aria-setsize="${announcements.length}">` +
        `<h3>${escapeHtml(announcement.title)}</h3><p>${escapeHtml(announcement.content)}</p></article>`,
    )
    .join('');
  const state: WidgetRenderState = announcements.length === 0 ? 'empty' : 'content';
  const contents =
    state === 'empty'
      ? `<p class="announceit-message" role="status">${escapeHtml(options.emptyMessage ?? 'No announcements yet.')}</p>`
      : `<div class="announceit-feed" role="feed" aria-label="${feedLabel}">${items}</div>`;

  return `<section class="announceit-widget announceit-theme-${themeId}" data-announceit-state="${state}" aria-busy="false" role="region" aria-label="${feedLabel}">${contents}</section>`;
}
