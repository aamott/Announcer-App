import { RENDERED_WIDGET_PAYLOAD_VERSION } from '@announceit/types';
import { WIDGET_BROWSING_SCRIPT } from '@announceit/widget-renderer';
import { CACHE_EXPIRY_HEADER, MAX_CACHE_TTL_SECONDS } from './responses.js';

/**
 * Embed loader script served at /embed/:id.js. The user pastes a single
 * <script> tag; this fetches trusted, server-rendered CSS + markup and mounts
 * it. LocalStorage (default 30s) only provides
 * instant first paint; correctness + billing dedup come from the browser HTTP
 * cache — the payload is served `Cache-Control: private, max-age=<ttl>`, so a
 * repeat load within the TTL is satisfied locally and never reaches the
 * runtime (hence is not billable), while the unconditional fetch below stays
 * cache-aware and free of any forgeable "cache hit" signalling. Custom CSS
 * is sanitized by the shared renderer before serving; see the widget-renderer
 * sanitizer for the trusted-collaborator threat model.
 */
/**
 * Builds the embed loader script. Visitor-facing states are machine-readable
 * via `data-announceit-state` on the mount: loading, content, empty, error,
 * restricted, unavailable. Behavior is unit-tested by executing the generated script in
 * jsdom (see `embed.test.ts`) rather than by mirroring the decision logic in
 * a parallel implementation that could drift.
 */
export function embedScript(widgetId: string, origin: string): string {
  return `(function(){
  ${WIDGET_BROWSING_SCRIPT}
  var WIDGET_ID=${JSON.stringify(widgetId)};
  var ORIGIN=${JSON.stringify(origin)};
  // Ignore entries written by loaders that renewed the local expiry on HTTP cache hits.
  var CACHE_KEY='announceit:first-paint:'+WIDGET_ID;
  var MAX_CACHE_TTL_MS=${MAX_CACHE_TTL_SECONDS * 1000};
  function setState(mount, state, busy){
    mount.setAttribute('data-announceit-state', state);
    mount.setAttribute('aria-busy', busy ? 'true' : 'false');
    // Reserve one line of content while loading so the first response does not
    // shift adjacent host-page content. Restore the host's inline value after.
    if(state==='loading'){
      if(!mount.hasAttribute('data-announceit-original-min-height')){
        mount.setAttribute('data-announceit-original-min-height', mount.style.minHeight);
      }
      if(!mount.style.minHeight){ mount.style.minHeight='3rem'; }
    }else if(mount.hasAttribute('data-announceit-original-min-height')){
      mount.style.minHeight=mount.getAttribute('data-announceit-original-min-height')||'';
      mount.removeAttribute('data-announceit-original-min-height');
    }
  }
  function status(mount, state, message, role, busy){
    setState(mount, state, Boolean(busy));
    var notice=document.createElement('p');
    notice.className='announceit-message announceit-message--'+state;
    notice.setAttribute('role', role);
    notice.textContent=message;
    mount.replaceChildren(notice);
  }
  function hasRendered(data){
    return data && data.rendered && typeof data.rendered.css==='string' &&
      typeof data.rendered.markup==='string' &&
      (data.rendered.state==='content' || data.rendered.state==='empty');
  }
  function renderLegacy(data, mount){
    if(!data || !Array.isArray(data.announcements)){ status(mount, 'error', 'Unable to load widget.', 'alert'); return; }
    var list=document.createElement('div');
    list.className='announceit-feed announceit-theme-'+(data.config&&data.config.themeId||'default');
    list.setAttribute('role', 'feed');
    list.setAttribute('aria-label', 'Announcements');
    data.announcements.forEach(function(a){
      var item=document.createElement('article');
      var h=document.createElement('h3'); h.textContent=String(a.title||'');
      var p=document.createElement('p'); p.textContent=String(a.content||'');
      item.appendChild(h); item.appendChild(p); list.appendChild(item);
    });
    renderedOnce=true;
    setState(mount, data.announcements.length ? 'content' : 'empty', false);
    mount.replaceChildren(list);
  }
  // Tracks whether any payload has been rendered so a later fetch failure
  // never replaces visible content (or a deliberate restricted-disappear)
  // with a visitor-facing error.
  var renderedOnce=false;
  var lastRendered=null;
  function render(data, mount){
    // Lifecycle-unavailable widgets (draft/archived/deleted) share one typed
    // contract. It is deliberate, not an error: draft renders nothing yet
    // ('empty'); the generic 'unavailable' notice never reveals whether the
    // widget was archived or deleted, nor any billing/internal detail.
    if(data && data.unavailable){
      renderedOnce=true;
      lastRendered=null;
      if(data.state==='unapproved-site'){
        status(mount, 'unavailable', 'This website is not approved to display this widget. Ask the widget owner to approve this website or remove the embed code.', 'status');
      }else if(data.state==='unavailable'){
        status(mount, 'unavailable', 'This content is currently unavailable.', 'status');
      }else{
        // Draft render-nothing is semantically empty. This does not expose any
        // archived-vs-deleted distinction because those states never enter this
        // branch; they use the generic unavailable branch above.
        setState(mount, 'empty', false);
        mount.replaceChildren();
      }
      announceitInitBrowsing(mount);
      return;
    }
    if(data && data.restricted){
      renderedOnce=true;
      lastRendered=null;
      setState(mount, 'restricted', false);
      // Restricted widgets are intentionally invisible unless their owner has
      // explicitly configured visitor-facing copy.
      if(typeof data.message==='string' && data.message.trim()){
        status(mount, 'restricted', data.message.trim(), 'status');
      }else{
        mount.replaceChildren();
      }
      announceitInitBrowsing(mount);
      return;
    }
    if(!hasRendered(data)){ lastRendered=null; renderLegacy(data, mount); return; }
    var next=data.rendered;
    // Keep open native disclosures when a revalidation confirms cached markup.
    if(lastRendered && lastRendered.markup===next.markup && lastRendered.css===next.css && lastRendered.state===next.state){ return; }
    lastRendered=next;
    // CSS is textContent rather than HTML so even a literal </style> in custom
    // CSS cannot escape this element. Markup was escaped by the worker.
    var style=document.createElement('style');
    style.textContent=next.css;
    var container=document.createElement('div');
    container.innerHTML=next.markup;
    renderedOnce=true;
    setState(mount, next.state, false);
    mount.replaceChildren(style);
    while(container.firstChild){ mount.appendChild(container.firstChild); }
    announceitInitBrowsing(mount);
  }
  function fromCache(){
    try{ var raw=localStorage.getItem(CACHE_KEY); if(!raw) return null;
      var c=JSON.parse(raw);
      // Clamp on read: a poisoned entry with a far-future exp must not persist
      // beyond the TTL the server could ever have granted.
      var now=Date.now();
      if(!(Number.isFinite(c.exp) && c.exp>now && c.exp<=now+MAX_CACHE_TTL_MS)) return null;
      return c.data;
    }catch(e){ return null; }
  }
  function toCache(data, expiresAt){
    var now=Date.now();
    var exp=Math.min(expiresAt, now+(data.cacheTtlSeconds??30)*1000);
    if(!Number.isFinite(exp) || exp<=now) return;
    try{ localStorage.setItem(CACHE_KEY, JSON.stringify({exp:exp,data:data})); }catch(e){}
  }
  var mount=document.querySelector('[data-announceit="'+WIDGET_ID+'"]')||document.getElementById('announceit-'+WIDGET_ID);
  if(!mount){
    console.warn('[AnnounceIt] Mount not found for widget '+WIDGET_ID+'. Add data-announceit="'+WIDGET_ID+'" to an element.');
    return;
  }
  status(mount, 'loading', 'Loading widget…', 'status', true);
  var cached=fromCache();
  if(cached){ render(cached, mount); }
  fetch(ORIGIN+'/widget/'+WIDGET_ID+'?v=${RENDERED_WIDGET_PAYLOAD_VERSION}').then(function(r){
    if(!r.ok){ throw new Error('Widget payload request failed: '+r.status); }
    return r.json().then(function(data){
      render(data, mount);
      // An explicit withdrawal supersedes the short first-paint cache.
      if(data && (data.unavailable || data.restricted)){
        try{ localStorage.removeItem(CACHE_KEY); }catch(e){}
      }else if(data && (hasRendered(data) || Array.isArray(data.announcements))){
        toCache(data, Number(r.headers.get('${CACHE_EXPIRY_HEADER}')));
      }
    });
  }).catch(function(error){
    console.warn('[AnnounceIt] Could not load widget '+WIDGET_ID+'.', error);
    // A transient failure must not clobber content a visitor can already see
    // (cache-rendered within its TTL); the error state is only for first loads.
    if(!renderedOnce){ status(mount, 'error', 'Unable to load widget.', 'alert'); }
  });
})();`;
}
