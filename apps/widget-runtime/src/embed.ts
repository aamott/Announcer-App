/**
 * Embed loader script served at /embed/:id.js. The user pastes a single
 * <script> tag; this fetches trusted, server-rendered CSS + markup and mounts
 * it. LocalStorage (default 30s) only provides
 * instant first paint; correctness + billing dedup come from the browser HTTP
 * cache — the payload is served `Cache-Control: private, max-age=<ttl>`, so a
 * repeat load within the TTL is satisfied locally and never reaches the
 * runtime (hence is not billable), while the unconditional fetch below stays
 * cache-aware and free of any forgeable "cache hit" signalling. Custom CSS
 * is sanitized server-side before serving; see `sanitize-css.ts` for the
 * trusted-collaborator threat model.
 */
export type EmbedMountState = 'loading' | 'content' | 'empty' | 'error' | 'restricted';

/** Narrow unknown JSON before deciding which visitor state to display. */
function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

/**
 * Maps a runtime response to the machine-readable mount state. Kept outside
 * the generated script so each response edge case is unit-testable.
 */
export function resolveEmbedMountState(response: unknown): EmbedMountState {
  if (!isObject(response)) return 'error';
  if (response.restricted === true) return 'restricted';
  if (!isObject(response.rendered)) return 'error';
  if (response.rendered.state === 'empty') return 'empty';
  return response.rendered.state === 'content' ? 'content' : 'error';
}

export function embedScript(widgetId: string, origin: string): string {
  return `(function(){
  var WIDGET_ID=${JSON.stringify(widgetId)};
  var ORIGIN=${JSON.stringify(origin)};
  var CACHE_KEY='announceit:'+WIDGET_ID;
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
    if(!data || !Array.isArray(data.announcements)){ status(mount, 'error', 'Unable to load announcements.', 'alert'); return; }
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
    setState(mount, data.announcements.length ? 'content' : 'empty', false);
    mount.replaceChildren(list);
  }
  function render(data, mount){
    if(data && data.restricted){
      setState(mount, 'restricted', false);
      // Restricted widgets are intentionally invisible unless their owner has
      // explicitly configured visitor-facing copy.
      if(typeof data.message==='string' && data.message.trim()){
        status(mount, 'restricted', data.message.trim(), 'status');
      }else{
        mount.replaceChildren();
      }
      return;
    }
    if(!hasRendered(data)){ renderLegacy(data, mount); return; }
    // CSS is textContent rather than HTML so even a literal </style> in custom
    // CSS cannot escape this element. Markup was escaped by the worker.
    var style=document.createElement('style');
    style.textContent=data.rendered.css;
    var container=document.createElement('div');
    container.innerHTML=data.rendered.markup;
    setState(mount, data.rendered.state, false);
    mount.replaceChildren(style);
    while(container.firstChild){ mount.appendChild(container.firstChild); }
  }
  function fromCache(){
    try{ var raw=localStorage.getItem(CACHE_KEY); if(!raw) return null;
      var c=JSON.parse(raw); if(Date.now()>c.exp) return null; return c.data;
    }catch(e){ return null; }
  }
  function toCache(data, ttl){
    try{ localStorage.setItem(CACHE_KEY, JSON.stringify({exp:Date.now()+ttl*1000,data:data})); }catch(e){}
  }
  var mount=document.querySelector('[data-announceit="'+WIDGET_ID+'"]')||document.getElementById('announceit-'+WIDGET_ID);
  if(!mount){
    console.warn('[AnnounceIt] Mount not found for widget '+WIDGET_ID+'. Add data-announceit="'+WIDGET_ID+'" to an element.');
    return;
  }
  setState(mount, 'loading', true);
  status(mount, 'loading', 'Loading announcements…', 'status', true);
  var cached=fromCache();
  if(cached){ render(cached, mount); }
  fetch(ORIGIN+'/widget/'+WIDGET_ID).then(function(r){
    if(!r.ok){ throw new Error('Widget payload request failed: '+r.status); }
    return r.json();
  }).then(function(data){
    render(data, mount); toCache(data, (data&&data.cacheTtlSeconds)||30);
  }).catch(function(error){
    console.warn('[AnnounceIt] Could not load widget '+WIDGET_ID+'.', error);
    status(mount, 'error', 'Unable to load announcements.', 'alert');
  });
})();`;
}
