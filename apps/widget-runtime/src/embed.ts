/**
 * Embed loader script served at /embed/:id.js. The user pastes a single
 * <script> tag; this fetches the widget payload, applies theme + custom CSS,
 * and renders the announcement feed. LocalStorage (default 30s) only provides
 * instant first paint; correctness + billing dedup come from the browser HTTP
 * cache — the payload is served `Cache-Control: private, max-age=<ttl>`, so a
 * repeat load within the TTL is satisfied locally and never reaches the
 * runtime (hence is not billable), while the unconditional fetch below stays
 * cache-aware and free of any forgeable "cache hit" signalling. Custom CSS
 * is sanitized server-side before serving; see `sanitize-css.ts` for the
 * trusted-collaborator threat model.
 *
 * SPINE STUB: minimal, dependency-free renderer. WP-12/WP-16 expand theming.
 */
export function embedScript(widgetId: string, origin: string): string {
  return `(function(){
  var WIDGET_ID=${JSON.stringify(widgetId)};
  var ORIGIN=${JSON.stringify(origin)};
  var CACHE_KEY='announceit:'+WIDGET_ID;
  function render(data, mount){
    if(data && data.restricted){ mount.textContent=data.message; return; }
    if(!data || !data.announcements){ return; }
    if(data.config && data.config.customCss){
      var style=document.createElement('style');
      style.textContent=data.config.customCss; document.head.appendChild(style);
    }
    var list=document.createElement('div');
    list.className='announceit-feed announceit-theme-'+(data.config&&data.config.themeId||'default');
    data.announcements.forEach(function(a){
      var item=document.createElement('article');
      var h=document.createElement('h3'); h.textContent=a.title;
      var p=document.createElement('p'); p.textContent=a.content;
      item.appendChild(h); item.appendChild(p); list.appendChild(item);
    });
    mount.innerHTML=''; mount.appendChild(list);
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
  if(!mount){ return; }
  var cached=fromCache();
  if(cached){ render(cached, mount); }
  fetch(ORIGIN+'/widget/'+WIDGET_ID).then(function(r){return r.json();}).then(function(data){
    render(data, mount); toCache(data, (data&&data.cacheTtlSeconds)||30);
  }).catch(function(){});
})();`;
}
