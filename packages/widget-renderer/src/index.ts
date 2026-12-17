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
  resolveWidgetPresentation,
  type PublicAnnouncement,
  type WidgetConfig,
  type WidgetType,
} from '@announceit/types';
import { sanitizeCustomCss } from './sanitize-css.js';

export { CUSTOM_CSS_MAX_LENGTH, sanitizeCustomCss } from './sanitize-css.js';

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

/**
 * Layout/browsing CSS shared by the server-rendered embed and previews. It
 * remains token-driven and scoped below `.announceit-widget`; behavior is
 * progressive enhancement supplied by `WIDGET_BROWSING_SCRIPT` or the loader.
 */
const INLINE_PRESET_CSS: Partial<Record<ThemeId, string>> = {
  'announcement-strip': `
.announceit-widget { padding: 0; }
.announceit-widget [data-announceit-browsing="arrows-dots"] {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--aw-gap);
}
.announceit-widget[data-layout="one-at-a-time"] .announceit-feed { flex: 1 1 14rem; min-width: 0; }
.announceit-widget[data-layout="one-at-a-time"] .announceit-browse-controls { margin-top: 0; }
`.trim(),
  'sidebar-card': `
.announceit-widget { padding: 0; }
.announceit-widget article { overflow-wrap: anywhere; }
`.trim(),
  'match-site': '.announceit-widget { padding: 0; }',
};

const BROWSING_LAYOUT_CSS = `
.announceit-widget .announceit-feed-item[hidden] { display: none; }
.announceit-widget .announceit-browse-controls {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  margin-top: var(--aw-gap);
}
.announceit-widget .announceit-browse-button {
  appearance: none;
  border: 1px solid var(--aw-border);
  border-radius: var(--aw-radius);
  background: var(--aw-bg);
  color: var(--aw-accent);
  cursor: pointer;
  font: inherit;
  font-weight: 700;
  min-width: 32px;
  min-height: 32px;
  padding: 2px 8px;
}
.announceit-widget .announceit-browse-button:focus-visible,
.announceit-widget .announceit-dot:focus-visible {
  outline: 2px solid var(--aw-accent);
  outline-offset: 2px;
}
.announceit-widget .announceit-dots {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
}
.announceit-widget .announceit-dot {
  appearance: none;
  border: 1px solid var(--aw-border);
  border-radius: 999px;
  background: var(--aw-bg);
  cursor: pointer;
  height: 10px;
  padding: 0;
  width: 10px;
}
.announceit-widget .announceit-dot[aria-current="true"] {
  background: var(--aw-accent);
  border-color: var(--aw-accent);
}
.announceit-widget[data-layout="card-row"] .announceit-row-controls {
  display: flex;
  justify-content: flex-end;
  gap: 6px;
  margin-bottom: 6px;
}
.announceit-widget[data-layout="card-row"] .announceit-row-controls .announceit-browse-controls {
  margin-top: 0;
}
.announceit-widget[data-layout="card-row"] .announceit-feed {
  display: flex;
  flex-direction: row;
  gap: 0;
  overflow-x: auto;
  overscroll-behavior-x: contain;
  padding-bottom: 4px;
  scroll-snap-type: x mandatory;
}
.announceit-widget[data-layout="card-row"] .announceit-feed:focus-visible {
  outline: 2px solid var(--aw-accent);
  outline-offset: 2px;
}
.announceit-widget[data-layout="card-row"] .announceit-feed-item {
  background: transparent;
  border: 0;
  flex: 0 0 var(--aw-row-item-width, 100%);
  min-width: 0;
  padding: 0 var(--aw-gap) 0 0;
  scroll-snap-align: start;
}
.announceit-widget[data-layout="card-row"] .announceit-card-inner {
  background: var(--aw-bg);
  border: 1px solid var(--aw-border);
  border-radius: var(--aw-radius);
  height: 100%;
  padding: var(--aw-padding);
}
`.trim();

/**
 * Progressive enhancement source shared verbatim by the embed loader and the
 * sandboxed designer preview. It contains no user input. Keep it ES5-flavored
 * because it is interpolated into the public embed loader rather than bundled.
 */
export const WIDGET_BROWSING_SCRIPT = `
function announceitInitBrowsing(root){
  if(!root || !root.querySelectorAll){ return; }
  var timerKey='__announceitBrowsingTimers';
  var timers=root[timerKey]||(root[timerKey]=[]);
  for(var timerIndex=0;timerIndex<timers.length;timerIndex+=1){ clearInterval(timers[timerIndex]); }
  timers.length=0;
  var doc=root.nodeType===9?root:root.ownerDocument;
  var win=doc&&doc.defaultView;
  var reducedMotion=Boolean(win&&win.matchMedia&&win.matchMedia('(prefers-reduced-motion: reduce)').matches);
  function each(list,callback){ Array.prototype.forEach.call(list,callback); }
  function pauseable(container,start,stop){
    container.addEventListener('mouseenter',stop);
    container.addEventListener('mouseleave',start);
    container.addEventListener('focusin',stop);
    container.addEventListener('focusout',function(){
      (root.defaultView||win||window).setTimeout(function(){
        if(!container.contains(doc.activeElement)){ start(); }
      },0);
    });
  }
  each(root.querySelectorAll('[data-announceit-accordion="single"]'),function(group){
    each(group.querySelectorAll('details'),function(detail){
      detail.addEventListener('toggle',function(){
        if(!detail.open){ return; }
        each(group.querySelectorAll('details[open]'),function(other){
          if(other!==detail){ other.open=false; }
        });
      });
    });
  });
  each(root.querySelectorAll('[data-announceit-browsing]'),function(container){
    var mode=container.getAttribute('data-announceit-browsing');
    var items=container.querySelectorAll('.announceit-feed-item');
    if(items.length===0){ return; }
    var rotating=container.getAttribute('data-auto-rotate')==='true'&&!reducedMotion&&items.length>1;
    var interval=Math.max(2,parseInt(container.getAttribute('data-rotate-seconds')||'6',10)||6)*1000;
    if(mode==='arrows-dots'){
      var current=0;
      each(items,function(item,index){ if(!item.hidden){ current=index; } });
      var dots=container.querySelectorAll('[data-announceit-slide]');
      function show(index){
        current=(index+items.length)%items.length;
        each(items,function(item,itemIndex){ item.hidden=itemIndex!==current; });
        each(dots,function(dot,dotIndex){ dot.setAttribute('aria-current',dotIndex===current?'true':'false'); });
      }
      function step(delta){ show(current+delta); }
      each(container.querySelectorAll('[data-announceit-action]'),function(button){
        button.addEventListener('click',function(){
          var action=button.getAttribute('data-announceit-action');
          if(action==='previous'){ step(-1); }
          if(action==='next'){ step(1); }
        });
      });
      each(dots,function(dot,index){
        dot.addEventListener('click',function(){ show(index); });
      });
      if(rotating){
        var rotateTimer=null;
        var startRotate=function(){
          if(rotateTimer!==null){ return; }
          rotateTimer=(root.defaultView||win||window).setInterval(function(){ step(1); },interval);
          timers.push(rotateTimer);
        };
        var stopRotate=function(){
          if(rotateTimer!==null){ clearInterval(rotateTimer); rotateTimer=null; }
        };
        pauseable(container,startRotate,stopRotate);
        startRotate();
      }
    }
    if(mode==='scroll'){
      var scroller=container.querySelector('.announceit-card-scroller');
      if(scroller){
        var scrollStep=function(direction){
          var amount=Math.max(80,scroller.clientWidth*0.85)*direction;
          scroller.scrollLeft+=amount;
        };
        each(container.querySelectorAll('[data-announceit-action]'),function(button){
          button.addEventListener('click',function(){
            var action=button.getAttribute('data-announceit-action');
            if(action==='previous'){ scrollStep(-1); }
            if(action==='next'){ scrollStep(1); }
          });
        });
        if(rotating){
          var rowTimer=null;
          var startRow=function(){
            if(rowTimer!==null){ return; }
            rowTimer=(root.defaultView||win||window).setInterval(function(){
              var nearEnd=scroller.scrollLeft+scroller.clientWidth>=scroller.scrollWidth-8;
              if(nearEnd){ scroller.scrollLeft=0; }else{ scrollStep(1); }
            },interval);
            timers.push(rowTimer);
          };
          var stopRow=function(){
            if(rowTimer!==null){ clearInterval(rowTimer); rowTimer=null; }
          };
          pauseable(container,startRow,stopRow);
          startRow();
        }
      }
    }
  });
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
.announceit-widget[data-layout="featured-list"] .announceit-entry:first-child {
  border-width: 2px;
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
export function buildWidgetCssSections(config: WidgetConfig, type: WidgetType) {
  const tokens = resolveTokens(config);
  // flatMap narrows each token value to a string exactly once; missing or
  // non-string values simply contribute no declaration. TOKEN_DEFS order is
  // preserved so the emitted custom-properties block stays deterministic.
  const variables = TOKEN_DEFS.flatMap((def) => {
    const value = tokens[def.key];
    return typeof value === 'string' ? [`  ${def.cssVar}: ${value};`] : [];
  }).join('\n');
  return {
    tokens: `.announceit-widget {\n${variables}\n}`,
    layout: [
      BASE_LAYOUT_CSS,
      BROWSING_LAYOUT_CSS,
      TYPE_LAYOUT_CSS[type],
      INLINE_PRESET_CSS[themeById(config.themeId).id],
    ]
      .filter(Boolean)
      .join('\n\n'),
    custom: sanitizeCustomCss(config.customCss) ?? '',
  };
}

export function buildEffectiveCss(config: WidgetConfig, type: WidgetType = 'announcement'): string {
  return Object.values(buildWidgetCssSections(config, type)).filter(Boolean).join('\n\n');
}

/** Options for trusted announcement feed markup. */
export interface FeedMarkupOptions {
  readonly feedLabel?: string;
  readonly emptyMessage?: string;
}

function browseButton(action: 'previous' | 'next', label: string, glyph: string): string {
  return `<button type="button" class="announceit-browse-button" data-announceit-action="${action}" aria-label="${escapeHtml(label)}">${glyph}</button>`;
}

/**
 * Width calculation for horizontal card rows. Card-row spacing is padding
 * inside each fixed-width slot, so simple percentage arithmetic remains exact
 * without relying on newer calc multiplication/division support.
 */
function cardRowItemWidth(visibleAtOnce: number): string {
  const visible = Math.max(1, Math.floor(visibleAtOnce));
  return `${100 / visible}%`;
}

/**
 * Builds trusted announcement markup. User-authored announcement fields are
 * escaped here, once, before either a preview iframe or host-page embed sees
 * them. Layout and count inputs are normalized because widget config is a
 * browser-writable JSONB document and must remain untrusted at render time.
 */
export function buildAnnouncementFeedMarkup(
  config: WidgetConfig,
  announcements: readonly Pick<PublicAnnouncement, 'title' | 'content'>[],
  options: FeedMarkupOptions = {},
): string {
  const themeId = themeById(config.themeId).id;
  const feedLabel = escapeHtml(options.feedLabel ?? 'Announcements');
  const presentation = resolveWidgetPresentation(config, 'announcement');
  const layout = presentation.layout;
  const includedAnnouncements = announcements.slice(0, presentation.includeUpTo);
  const items = includedAnnouncements
    .map((announcement, index) => {
      const hidden = layout === 'one-at-a-time' && index > 0 ? ' hidden' : '';
      const body =
        `<h3>${escapeHtml(announcement.title)}</h3>` + `<p>${escapeHtml(announcement.content)}</p>`;
      const contents =
        layout === 'card-row' ? `<div class="announceit-card-inner">${body}</div>` : body;
      return (
        `<article class="announceit-feed-item" aria-posinset="${index + 1}" aria-setsize="${includedAnnouncements.length}"${hidden}>` +
        `${contents}</article>`
      );
    })
    .join('');
  const state = includedAnnouncements.length === 0 ? 'empty' : 'content';
  const empty = `<p class="announceit-message" role="status">${escapeHtml(options.emptyMessage ?? 'No announcements yet.')}</p>`;
  const supportsRotationAttributes = layout === 'one-at-a-time' || layout === 'card-row';
  const autoRotateValue = presentation.autoRotate ? 'true' : 'false';
  const rotateAttributes = supportsRotationAttributes
    ? ` data-auto-rotate="${autoRotateValue}" data-rotate-seconds="${presentation.autoRotateSeconds}"`
    : '';

  let contents = empty;
  if (state !== 'empty') {
    if (layout === 'one-at-a-time') {
      const controls =
        includedAnnouncements.length > 1
          ? `<div class="announceit-browse-controls" aria-label="Announcement navigation">` +
            browseButton('previous', 'Previous announcement', '‹') +
            `<div class="announceit-dots">${includedAnnouncements
              .map(
                (_, index) =>
                  `<button type="button" class="announceit-dot" data-announceit-slide="${index}" aria-label="Show announcement ${index + 1} of ${includedAnnouncements.length}" aria-current="${index === 0 ? 'true' : 'false'}"></button>`,
              )
              .join('')}</div>` +
            browseButton('next', 'Next announcement', '›') +
            `</div>`
          : '';
      contents =
        `<div data-announceit-browsing="arrows-dots"${rotateAttributes}>` +
        `<div class="announceit-feed" role="feed" aria-label="${feedLabel}">${items}</div>${controls}</div>`;
    } else if (layout === 'card-row') {
      const effectiveVisible = Math.max(
        1,
        Math.min(
          presentation.visibleAtOnce,
          includedAnnouncements.length || presentation.visibleAtOnce,
        ),
      );
      const controls =
        includedAnnouncements.length > effectiveVisible
          ? `<div class="announceit-row-controls"><div class="announceit-browse-controls">` +
            browseButton('previous', 'Scroll announcements backward', '‹') +
            browseButton('next', 'Scroll announcements forward', '›') +
            `</div></div>`
          : '';
      contents =
        `<div data-announceit-browsing="scroll"${rotateAttributes}>${controls}` +
        `<div class="announceit-feed announceit-card-scroller" tabindex="0" role="group" aria-label="${feedLabel} card row">${items}</div></div>`;
    } else {
      contents = `<div class="announceit-feed" role="feed" aria-label="${feedLabel}">${items}</div>`;
    }
  }

  const effectiveVisible = Math.max(
    1,
    Math.min(
      presentation.visibleAtOnce,
      includedAnnouncements.length || presentation.visibleAtOnce,
    ),
  );
  const styleAttribute =
    layout === 'card-row'
      ? ` style="--aw-row-item-width:${escapeHtml(cardRowItemWidth(effectiveVisible))}"`
      : '';
  return `<section class="announceit-widget announceit-theme-${themeId}" data-layout="${layout}"${styleAttribute} data-announceit-state="${state}" aria-busy="false" role="region" aria-label="${feedLabel}">${contents}</section>`;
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
  return `<section class="announceit-widget announceit-theme-${themeById(config.themeId).id}" data-layout="inline-card" aria-label="Callout"><article class="announceit-callout">${heading}${body}${link}</article></section>`;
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
  const presentation = resolveWidgetPresentation(config, type);
  const layout = presentation.layout;
  const singleOpen = layout === 'accordion-single';
  const featured = layout === 'featured-list';
  const accordionAttribute = singleOpen
    ? ' data-announceit-accordion="single"'
    : ' data-announceit-accordion="multi"';
  const includedEntries = entries.slice(0, presentation.includeUpTo);
  const contents =
    includedEntries.length === 0
      ? `<p class="announceit-message" role="status">No ${item}s published yet.</p>`
      : `<div class="announceit-feed"${accordionAttribute}>${includedEntries
          .map(({ title, content }, index) => {
            const open = options.openEntries || (featured && index === 0);
            return `<details class="announceit-entry"${open ? ' open' : ''}><summary>${escapeHtml(title)}</summary><p>${escapeHtml(content)}</p></details>`;
          })
          .join('')}</div>`;
  return `<section class="announceit-widget announceit-theme-${themeById(config.themeId).id}" data-layout="${layout}" aria-label="${list}">${contents}</section>`;
}

/** Canonical payload for a widget with the supplied public content. */
export function buildRenderedWidget(
  type: WidgetType,
  config: WidgetConfig,
  entries: readonly Pick<PublicAnnouncement, 'title' | 'content'>[],
  instanceId?: string,
) {
  const markup = buildWidgetMarkup(type, config, entries);
  const hasContent = type === 'callout' ? markup.length > 0 : entries.length > 0;
  const state = hasContent ? ('content' as const) : ('empty' as const);
  if (instanceId === undefined) return { css: buildEffectiveCss(config, type), markup, state };

  const { tokens, layout, custom } = buildWidgetCssSections(config, type);
  // Generated roots carry the scope marker, so either kind of host mount can
  // use the same CSS. :where keeps the specificity of existing host overrides.
  const selector = `.announceit-widget:where([data-announceit-instance=${JSON.stringify(instanceId)}])`;
  const builtIn = `${tokens}\n\n${layout}`.replaceAll('.announceit-widget', () => selector);
  return {
    css: custom ? `${builtIn}\n\n${custom}` : builtIn,
    markup: markup.replace(
      /^<section /,
      () => `<section data-announceit-instance="${escapeHtml(instanceId)}" `,
    ),
    state,
  };
}
