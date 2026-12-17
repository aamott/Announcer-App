/**
 * Canonical, environment-neutral rendering contract for public widgets.
 *
 * This package intentionally deals only in strings and typed data. Browser code
 * decides how to insert the trusted server-rendered output, while the dashboard
 * can put the same output into a sandboxed iframe.
 */
import type { PublicAnnouncement, WidgetConfig, WidgetType } from '@announceit/types';
import { buildWidgetMarkup, escapeHtml } from './markup.js';
import { sanitizeCustomCss } from './sanitize-css.js';
import { resolveTokens, themeById, TOKEN_DEFS, type ThemeId } from './themes.js';

export {
  buildAnnouncementFeedMarkup,
  buildCalloutMarkup,
  buildWidgetMarkup,
  escapeHtml,
} from './markup.js';
export type { FeedMarkupOptions } from './markup.js';
export { CUSTOM_CSS_MAX_LENGTH, sanitizeCustomCss } from './sanitize-css.js';
export {
  CSS_VAR_BY_TOKEN,
  isSafeTokenValue,
  resolveTokens,
  THEMES,
  themeById,
  TOKEN_BY_CSS_VAR,
  TOKEN_DEFS,
} from './themes.js';
export type { ThemeDef, ThemeId, TokenDef, TokenGroup, TokenKind } from './themes.js';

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
