/**
 * Canonical, environment-neutral rendering contract for public widgets.
 *
 * This package intentionally deals only in strings and typed data. Browser code
 * decides how to insert the trusted server-rendered output, while the dashboard
 * can put the same output into a sandboxed iframe.
 */
import {
  FEED_CONTENT,
  safeCalloutUrl,
  type PublicAnnouncement,
  type WidgetConfig,
  type WidgetType,
} from '@announceit/types';
import { sanitizeCustomCss } from './sanitize-css.js';

export { CUSTOM_CSS_MAX_LENGTH, sanitizeCustomCss } from './sanitize-css.js';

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
): ThemeDef {
  return { id, label, description, tokens: { ...DEFAULT_TOKENS, ...overrides } };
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

/**
 * Escapes text for both HTML text and attribute contexts. Legacy rows may
 * carry null/undefined/non-string values despite the typed contract, so the
 * input is defensively coerced rather than trusted.
 */
export function escapeHtml(value: unknown): string {
  const text = typeof value === 'string' ? value : String(value ?? '');
  return text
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
.announceit-widget article {
  border: 1px solid var(--aw-border);
  border-radius: var(--aw-radius);
  padding: var(--aw-padding);
  background: var(--aw-bg);
}
.announceit-widget h3 {
  margin: 0 0 6px;
  font-size: var(--aw-title-size);
  color: var(--aw-accent);
}
.announceit-widget article p,
.announceit-widget .announceit-message {
  margin: 0;
  line-height: 1.5;
}
`.trim();

const CALLOUT_LAYOUT_CSS = `
.announceit-widget .announceit-callout { overflow-wrap: anywhere; }
.announceit-widget .announceit-callout p { white-space: pre-wrap; }
.announceit-widget .announceit-callout a { display: inline-block; margin-top: 6px; color: var(--aw-accent); text-decoration: underline; }
`.trim();

const DISCLOSURE_LAYOUT_CSS = `
.announceit-widget .announceit-entry {
  border: 1px solid var(--aw-border);
  border-radius: var(--aw-radius);
  overflow-wrap: anywhere;
}
.announceit-widget .announceit-entry summary {
  cursor: pointer;
  padding: var(--aw-padding);
  font-size: var(--aw-title-size);
  color: var(--aw-accent);
}
.announceit-widget .announceit-entry p {
  margin: 0;
  padding: 0 var(--aw-padding) var(--aw-padding);
  line-height: 1.5;
  white-space: pre-wrap;
}
`.trim();

const TYPE_LAYOUT_CSS: Record<WidgetType, string> = {
  announcement: '',
  callout: CALLOUT_LAYOUT_CSS,
  blog: DISCLOSURE_LAYOUT_CSS,
  faq: DISCLOSURE_LAYOUT_CSS,
};

/**
 * Builds the effective CSS: resolved tokens, base layout, then sanitized custom
 * CSS. Sanitizing at this canonical boundary keeps runtime and dashboard
 * previews on the same fail-closed rendering contract.
 */
export function buildEffectiveCss(config: WidgetConfig, type: WidgetType = 'announcement'): string {
  const tokens = resolveTokens(config);
  // flatMap narrows each token value to a string exactly once; missing or
  // non-string values simply contribute no declaration. TOKEN_DEFS order is
  // preserved so the emitted custom-properties block stays deterministic.
  const variables = TOKEN_DEFS.flatMap((def) => {
    const value = tokens[def.key];
    return typeof value === 'string' ? [`  ${def.cssVar}: ${value};`] : [];
  }).join('\n');
  const customCss = sanitizeCustomCss(config.customCss) ?? '';
  return [
    `.announceit-widget {\n${variables}\n}`,
    BASE_LAYOUT_CSS,
    TYPE_LAYOUT_CSS[type],
    customCss,
  ]
    .filter((part) => part.length > 0)
    .join('\n\n');
}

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
  const state = announcements.length === 0 ? 'empty' : 'content';
  const contents =
    state === 'empty'
      ? `<p class="announceit-message" role="status">${escapeHtml(options.emptyMessage ?? 'No announcements yet.')}</p>`
      : `<div class="announceit-feed" role="feed" aria-label="${feedLabel}">${items}</div>`;

  return `<section class="announceit-widget announceit-theme-${themeId}" data-announceit-state="${state}" aria-busy="false" role="region" aria-label="${feedLabel}">${contents}</section>`;
}

/** Produces the same escaped Callout markup for the designer and its embed. */
export function buildCalloutMarkup(config: WidgetConfig): string {
  const content = config.callout;
  if (!content) return '';
  const url = safeCalloutUrl(content.linkUrl);
  const heading = content.heading ? `<h3>${escapeHtml(content.heading)}</h3>` : '';
  const body = content.body ? `<p>${escapeHtml(content.body)}</p>` : '';
  const link =
    url && content.linkLabel
      ? `<a href="${escapeHtml(url)}">${escapeHtml(content.linkLabel)}</a>`
      : '';
  if (!heading && !body && !link) return '';
  return `<section class="announceit-widget announceit-theme-${themeById(config.themeId).id}" aria-label="Callout"><article class="announceit-callout">${heading}${body}${link}</article></section>`;
}

/** Shared by public embeds, designer previews, and the unsaved content preview. */
export function buildWidgetMarkup(
  type: WidgetType,
  config: WidgetConfig,
  entries: readonly Pick<PublicAnnouncement, 'title' | 'content'>[],
  options: FeedMarkupOptions & { readonly openEntries?: boolean } = {},
): string {
  if (type === 'callout') return buildCalloutMarkup(config);
  if (type === 'announcement') return buildAnnouncementFeedMarkup(config, entries, options);

  const { list, item } = FEED_CONTENT[type];
  const contents =
    entries.length === 0
      ? `<p class="announceit-message" role="status">No ${item}s published yet.</p>`
      : `<div class="announceit-feed">${entries
          .map(
            ({ title, content }) =>
              `<details class="announceit-entry"${options.openEntries ? ' open' : ''}><summary>${escapeHtml(title)}</summary><p>${escapeHtml(content)}</p></details>`,
          )
          .join('')}</div>`;
  return `<section class="announceit-widget announceit-theme-${themeById(config.themeId).id}" aria-label="${list}">${contents}</section>`;
}
