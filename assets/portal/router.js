/* Daegon portal module: Route dispatch, navigation handling and portal boot. Must load last among portal modules.
   Classic script, loaded in order after chart-app.js; top-level names are
   shared across portal modules. See assets/portal/README.md. */
'use strict';
function renderNotFound(){
  setMode(true);portalEl.innerHTML='<div class="portal-hero"><div class="portal-kicker">404</div><h1 class="portal-title">Page not found</h1><p class="portal-subtitle">This archive page does not exist.</p><button class="portal-btn" id="home404" style="margin-top:14px">Go home</button></div>';document.getElementById('home404').onclick=()=>go('/');
}
function bindLinks(){
  portalEl.querySelectorAll('[data-portal-link]').forEach(a=>{a.onclick=e=>{if(e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey||isStaticRoute(a.dataset.portalLink))return;e.preventDefault();go(a.dataset.portalLink)}});
  portalEl.querySelectorAll('[data-go]').forEach(x=>x.onclick=()=>go(x.dataset.go));
}
async function renderRoute(){
  const stamp=++routeEpoch,motion=window.DaegonMotion||{begin:()=>0,reveal:()=>{},finish:()=>{}},progress=motion.begin();
  // Only a fresh navigation (go() or a direct entity load) forces the top.
  // Back/forward keeps the browser's own scroll restoration for the list.
  const forceTop=pendingRouteScrollTop;pendingRouteScrollTop=false;
  closePortalMenu();
  ensureShell();
  const p=routeParts();
  const skeleton=routeSkeletonMeta(p);
  loading(skeleton.title,skeleton.kind);
  try{
    if(!p.length&&new URLSearchParams(location.search).get('experience')==='2026'){history.replaceState({},'',appHref('/year-end/2026'));await renderYearEndExperience()}
    else if(!p.length){await renderHome()}
    else if(p[0]==='songs')await renderCatalog('song');
    else if(p[0]==='albums')await renderCatalog('album');
    else if(p[0]==='artists')await renderCatalog('artist');
    else if(p[0]==='song'&&p[1])await renderDetail('song',p[1]);
    else if(p[0]==='album'&&p[1])await renderDetail('album',p[1]);
    else if(p[0]==='artist'&&p[1])await renderDetail('artist',p[1]);
    else if(p[0]==='number-ones')await renderNumberOnes();
    else if(p[0]==='stats')await renderStats();
    else if(p[0]==='year-end'){if(p[1]==='2026')await renderYearEndExperience();else if(p[1])await renderPeriod('year',({songs:'yearEndSongs',albums:'yearEndAlbums',artists:'yearEndArtists'}[p[1]]||p[1]));else await renderYearEndIndex()}
    else if(p[0]==='decade-end'){if(p[1])await renderPeriod('decade',p[1]);else await renderDecadeIndex()}
    else if(p[0]==='goat'){if(p[1])await renderGoat(({songs:'goatSongs',albums:'goatAlbums',artists:'goatArtists',radio:'goatRadio'}[p[1]]||p[1]));else await renderGoatIndex()}
    else if(p[0]==='chart-beat')await renderChartBeat();
    else if(p[0]==='awards')await renderAwards();
    else if(p[0]==='chart-battle')await renderBattle();
    else if(p[0]==='search')await renderSearch();
    else renderNotFound();
    if(stamp!==routeEpoch)return;
    bindLinks();motion.reveal(portalEl);
    if(forceTop){
      scrollPageTop();
      requestAnimationFrame(()=>{if(stamp===routeEpoch)scrollPageTop()});
      if(['song','album','artist'].includes(p[0])){
        const heading=portalEl.querySelector('h1');
        if(heading){heading.setAttribute('tabindex','-1');heading.focus({preventScroll:true})}
      }
    }
  }catch(err){
    if(stamp!==routeEpoch)return;
    console.error(err);
    setMode(true);portalEl.innerHTML='<div class="portal-hero"><div class="portal-kicker">Error</div><h1 class="portal-title">This page did not load</h1><p class="portal-subtitle">'+esc(err?.message||'Unknown error')+'</p><button class="portal-btn" id="retryPortal" style="margin-top:14px">Try again</button></div>';document.getElementById('retryPortal').onclick=renderRoute;
  }finally{motion.finish(progress)}
}
function activateWeeklyIfNeeded(){
  if(cleanPath().startsWith('/chart/')){
    pendingRouteScrollTop=false;
    ++routeEpoch;
    setMode(false);
    const route=parseRoute();
    loadChart(route.id,route.date,{routeMode:'replace',scroll:false});
    return true;
  }
  return false;
}
function closeMenuOnNavigationIntent(e){
  const a=e.target.closest('a[href]');
  if(!a)return;
  const href=a.getAttribute('href')||'';
  if(!href||href.startsWith('#')||href.startsWith('javascript:'))return;
  closePortalMenu();
}
function onDocumentClick(e){
  if(e.defaultPrevented||e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
  const a=e.target.closest('a');
  if(!a)return;
  const href=a.getAttribute('href')||'';
  if(!href.startsWith('/')&&!href.startsWith(basePrefix()+'/'))return;
  const raw=basePrefix()&&href.startsWith(basePrefix())?href.slice(basePrefix().length):href;
  closePortalMenu();
  if(isStaticRoute(raw))return;
  if(raw.startsWith('/chart/')){
    e.preventDefault();
    history.pushState({},'',appHref(raw));
    scrollPageTop();
    activateWeeklyIfNeeded();
    return;
  }
  const first=raw.split('/').filter(Boolean)[0]||'';
  if(PORTAL_ROUTES.has(first)){e.preventDefault();go(raw)}
}

window.DaegonPortal={handles:isHandled,route:renderRoute,go,activateWeeklyIfNeeded};
ensureShell();
try{
  const savedRoute=sessionStorage.getItem('dc_route');
  if(savedRoute){
    sessionStorage.removeItem('dc_route');
    const prefix=basePrefix();
    const normalized=prefix&&savedRoute.startsWith(prefix)?savedRoute.slice(prefix.length):savedRoute;
    history.replaceState({},'',appHref(normalized||'/'));
  }
}catch{}
document.addEventListener('click',closeMenuOnNavigationIntent,true);
document.addEventListener('click',onDocumentClick);
window.addEventListener('popstate',()=>{closePortalMenu();pendingRouteScrollTop=false;if(!activateWeeklyIfNeeded())renderRoute()});
window.addEventListener('pageshow',closePortalMenu);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)closePortalMenu()});
// A direct load or refresh of an individual page also starts at the hero,
// even if the browser restored a deep scroll position for the URL.
if(['song','album','artist'].includes(routeParts()[0]))pendingRouteScrollTop=true;
if(!activateWeeklyIfNeeded())renderRoute();
