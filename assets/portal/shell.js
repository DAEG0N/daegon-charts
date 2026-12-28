/* Daegon portal module: Portal shell: layout, skeletons, metadata, sidebar, images, credits and aggregates.
   Classic script, loaded in order after chart-app.js; top-level names are
   shared across portal modules. See assets/portal/README.md. */
'use strict';
function ensureShell(){
  weeklyEl=document.querySelector('.layout');
  if(weeklyEl&&!weeklyEl.id)weeklyEl.id='weeklyView';
  if(!portalEl){
    portalEl=document.createElement('div');
    portalEl.id='portalPage';
    portalEl.className='portal-page';
    const page=document.querySelector('.page');
    page.insertBefore(portalEl,weeklyEl);
  }
  const head=document.querySelector('.header-inner');
  if(head&&!document.getElementById('portalTopNav')){
    navEl=document.createElement('nav');
    navEl.id='portalTopNav';
    navEl.className='portal-topnav';
    navEl.innerHTML=[
      ['DAEGON 100','/chart/daegon-100'],['CHART BEAT','/chart-beat'],['YEAR-END CHARTS','/year-end'],
      ['DECADE-END','/decade-end'],['GREATEST OF ALL TIME','/goat'],['STATS','/stats'],
      ['AWARDS','/awards'],["#1'S",'/number-ones'],['ABOUT','/about']
    ].map(([l,p])=>'<a href="'+appHref(p)+'"'+(isStaticRoute(p)?'':' data-portal-link="'+p+'"')+'>'+l+'</a>').join('');
    const theme=document.getElementById('themeToggle');
    head.insertBefore(navEl,theme);
    const brand=document.querySelector('.brand');
    if(brand){
      brand.style.cursor='pointer';
      brand.setAttribute('role','link');
      brand.setAttribute('tabindex','0');
      brand.onclick=()=>go('/');
      brand.setAttribute('aria-label','Daegon Charts home');brand.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();go('/')}};
    }
    const mobileBtn=document.createElement('button');
    mobileBtn.id='portalMenuToggle';
    mobileBtn.className='portal-menu-toggle';
    mobileBtn.setAttribute('aria-label','Menu');
    mobileBtn.setAttribute('aria-controls','portalMobileMenu');
    mobileBtn.innerHTML='<span class="portal-hamb"><span></span><span></span><span></span></span>';
    const mobileMenu=document.createElement('div');
    mobileMenu.id='portalMobileMenu';
    mobileMenu.className='portal-mobile-drawer';
    mobileMenu.innerHTML=
      '<form class="dc-drawer-search" role="search" action="'+appHref('/search')+'" method="get"><label class="dc-drawer-search-label" for="dcDrawerSearch">Search</label>'+
      '<div class="dc-drawer-search-row"><input id="dcDrawerSearch" name="q" type="search" placeholder="Artists, songs and albums" autocomplete="off" autocapitalize="off" enterkeyhint="search">'+
      '<button type="submit" aria-label="Search"><i class="fas fa-search" aria-hidden="true"></i></button></div>'+
      '<div class="dc-drawer-search-results" id="dcDrawerSearchResults" hidden></div></form>'+
      [
      ['DAEGON 100','/chart/daegon-100'],['CHART BEAT','/chart-beat'],['YEAR-END CHARTS','/year-end'],
      ['DECADE-END','/decade-end'],['GREATEST OF ALL TIME','/goat'],['STATS','/stats'],
      ['AWARDS','/awards'],["#1'S",'/number-ones'],['ABOUT','/about']
    ].map(([l,p])=>'<a href="'+appHref(p)+'"'+(isStaticRoute(p)?'':' data-portal-link="'+p+'"')+'>'+l+'</a>').join('')+
      '<div class="dc-drawer-social">'+
      [['Instagram','https://www.instagram.com/daegoncharts','fab fa-instagram'],
       ['Twitter','https://twitter.com/daegoncharts','fab fa-twitter'],
       ['YouTube','https://www.youtube.com/@daegoncharts','fab fa-youtube']]
      .map(([name,url,icon])=>'<a href="'+url+'" target="_blank" rel="noopener" aria-label="Daegon Charts on '+name+'"><i class="'+icon+'" aria-hidden="true"></i><span>@daegoncharts</span></a>').join('')+'</div>';
    const drawerSearchForm=mobileMenu.querySelector('.dc-drawer-search');
    const drawerSearchInput=mobileMenu.querySelector('#dcDrawerSearch');
    const drawerSearchResults=mobileMenu.querySelector('#dcDrawerSearchResults');
    drawerSearchForm.addEventListener('submit',e=>{
      e.preventDefault();
      const q=drawerSearchInput.value.trim();
      closePortalMenu();
      go('/search'+(q?'?q='+encodeURIComponent(q):''));
    });
    // Suggestions while typing, from the current-year static data the home
    // already loads, so the drawer stays light. Submitting opens the full
    // archive search. Tapping a suggestion goes straight to its page.
    let drawerCatalogPromise=null,drawerSearchTimer=null;
    const loadDrawerCatalog=()=>{
      // Static partial data directly: weekly pages run the legacy profile,
      // where loadWeekly would go back to the spreadsheet for suggestions.
      if(!drawerCatalogPromise)drawerCatalogPromise=Promise.allSettled([
        loadStaticWeekly('songs',{partial:true}),loadStaticWeekly('albums',{partial:true}),loadStaticWeekly('artists',{partial:true})
      ]).then(results=>{
        const [songs,albums,artists]=results.map(r=>r.status==='fulfilled'?r.value:{dates:[],entriesByDate:{}});
        const artistItems=aggregateCatalog(artists,'artist').map(x=>({...x,kind:'artist'}));
        const knownArtists=new Set(artistItems.map(x=>creditNorm(x.name)));
        for(const [key,x] of aggregateFeaturedArtists(songs)){
          if(!knownArtists.has(key))artistItems.push({...x,kind:'artist'});
        }
        return [
          ...aggregateCatalog(songs,'song').map(x=>({...x,kind:'song'})),
          ...aggregateCatalog(albums,'album').map(x=>({...x,kind:'album'})),
          ...artistItems
        ];
      }).catch(()=>{drawerCatalogPromise=null;return []});
      return drawerCatalogPromise;
    };
    const drawDrawerSuggestions=async()=>{
      const q=creditNorm(drawerSearchInput.value);
      if(q.length<2){drawerSearchResults.hidden=true;drawerSearchResults.innerHTML='';return}
      const all=await loadDrawerCatalog();
      if(creditNorm(drawerSearchInput.value)!==q)return;
      const hits=all
        .filter(x=>creditNorm(x.name+' '+(x.artist||'')).includes(q))
        .sort((a,b)=>(creditNorm(b.name).startsWith(q)-creditNorm(a.name).startsWith(q))||b.weeks-a.weeks||a.peak-b.peak)
        .slice(0,6);
      drawerSearchResults.innerHTML=hits.map(x=>{
        const p=entityPath(x,x.kind);
        return '<a href="'+appHref(p)+'" data-portal-link="'+p+'"><span>'+esc(portalEntityName(x,x.kind))+'</span>'+
          '<small>'+labelFor(x.kind)+(x.kind!=='artist'?' · '+esc(portalArtist(x.artist||'')):'')+'</small></a>';
      }).join('')+(hits.length
        ? '<button type="submit" class="dc-drawer-search-all">See all results</button>'
        : '<div class="dc-drawer-search-none">No matches this year. Tap search for the full archive.</div>');
      drawerSearchResults.hidden=false;
    };
    drawerSearchInput.addEventListener('input',()=>{
      clearTimeout(drawerSearchTimer);
      drawerSearchTimer=setTimeout(drawDrawerSuggestions,180);
    });
    mobileBtn.setAttribute('aria-expanded','false');
    mobileMenu.setAttribute('aria-hidden','true');
    mobileMenu.style.display='none';
    if('inert' in mobileMenu)mobileMenu.inert=true;
    mobileBtn.onclick=()=>{
      if(mobileMenu.classList.contains('open'))closePortalMenu();
      else openPortalMenu();
    };
    mobileMenu.addEventListener('click',e=>{
      // Only link taps navigate or close the drawer. Taps on the search
      // field, its button or anywhere else must leave the menu open,
      // otherwise the field can never take focus or open the keyboard.
      const link=e.target.closest('a');
      if(!link)return;
      if(!link.dataset.portalLink||isStaticRoute(link.dataset.portalLink)){closePortalMenu();return}
      e.preventDefault();
      e.stopPropagation();
      closePortalMenu();
      go(link.dataset.portalLink);
    });
    head.insertBefore(mobileBtn,theme);
    const searchBtn=document.createElement('button');
    searchBtn.id='portalSearchBtn';
    searchBtn.className='portal-search-btn';
    searchBtn.setAttribute('aria-label','Search');
    searchBtn.innerHTML='<i class="fas fa-search" aria-hidden="true"></i>';
    searchBtn.onclick=()=>go('/search');
    head.insertBefore(searchBtn,theme);
    document.querySelector('.site-header').appendChild(mobileMenu);
  }
}

function setMode(portal){
  ensureShell();
  document.body.classList.toggle('portal-mode',!!portal);
  document.body.classList.add('global-site-shell');
  document.body.classList.add('global-bars-weekly');
  document.body.classList.add('global-header-canonical');

  // Keep Weekly branding untouched, but mirror the daegoncharts header on portal routes.
  const brand=document.querySelector('.brand');
  if(brand){
    brand.innerHTML='<span class="brand-mark" aria-hidden="true">D</span><span class="brand-word">aegon charts</span>';
  }

  if(portal){
    weeklyEl.classList.add('route-hidden');
    weeklyEl.setAttribute('hidden','');
    weeklyEl.style.setProperty('display','none','important');
    portalEl.classList.add('active');
    portalEl.removeAttribute('hidden');
  }else{
    weeklyEl.classList.remove('route-hidden');
    weeklyEl.removeAttribute('hidden');
    weeklyEl.style.removeProperty('display');
    portalEl.classList.remove('active');
    portalEl.setAttribute('hidden','');
  }
}
function portalSkeleton(title='Loading',kind=''){
  const isArtist=kind==='artist'||/artist/i.test(title);
  const cards=Array.from({length:7},(_,i)=>'<div class="portal-sk-card">'+
    '<div class="portal-sk-rank sk"></div>'+
    '<div class="portal-sk-art sk '+(isArtist?'circle':'')+'"></div>'+
    '<div class="portal-sk-copy"><div class="portal-sk-title sk"></div><div class="portal-sk-sub sk"></div></div>'+
    '<div class="portal-sk-action sk"></div>'+
  '</div>').join('');
  return '<div class="portal-skeleton-wrap" aria-hidden="true">'+
    '<div class="portal-sk-heading sk"></div>'+
    '<div class="portal-sk-control sk"></div>'+
    '<div class="portal-sk-list">'+cards+'</div>'+
  '</div>';
}
function loading(title='Loading',kind=''){
  setMode(true);
  portalEl.innerHTML=portalSkeleton(title,kind);
}
function routeSkeletonMeta(parts){
  const p=parts||[];
  const first=p[0]||'';
  const second=p[1]||'';
  let kind='';
  if(first==='artist'||first==='artists')kind='artist';
  else if(first==='album'||first==='albums')kind='album';
  else if(first==='song'||first==='songs')kind='song';
  else if(first==='decade-end'){
    if(second==='artists')kind='artist';
    else if(second==='albums')kind='album';
    else if(second==='songs')kind='song';
  }else if(first==='goat'){
    if(/artist/i.test(second))kind='artist';
    else if(/album/i.test(second))kind='album';
    else if(second)kind='song';
  }else if(first==='year-end'){
    if(/artist/i.test(second))kind='artist';
    else if(/album/i.test(second))kind='album';
    else if(second)kind='song';
  }
  const title=
    first==='decade-end'?'Decade-End Charts':
    first==='year-end'?'Year-End Charts':
    first==='goat'?'Greatest of All Time':
    first==='artist'||first==='artists'?'Artists':
    first==='album'||first==='albums'?'Albums':
    first==='song'||first==='songs'?'Songs':
    first==='number-ones'?'Number Ones':
    first==='chart-beat'?'Chart Beat':
    first==='stats'?'Stats':
    first==='search'?'Search':
    first==='chart-battle'?'Chart Battle':
    first==='awards'?'Awards':
    'Daegon Charts';
  return {title,kind};
}
function setMeta(title,desc,path,exactTitle=false){
  document.title=exactTitle?title:title+' | Daegon Charts';
  const d=document.querySelector('meta[name="description"]');if(d)d.content=desc;
  let robots=document.querySelector('meta[name="robots"]');
  if(!robots){robots=document.createElement('meta');robots.name='robots';document.head.appendChild(robots)}
  const noindexPaths=new Set(['/search','/chart-battle','/awards']);
  robots.content=noindexPaths.has(path)?'noindex,follow':'index,follow,max-image-preview:large';
  const c=document.querySelector('link[rel="canonical"]');if(c)c.href='https://daegoncharts.com.br'+path;
  const u=document.querySelector('meta[property="og:url"]');if(u)u.content='https://daegoncharts.com.br'+path;
  const t=document.querySelector('meta[property="og:title"]');if(t)t.content=document.title;
  const od=document.querySelector('meta[property="og:description"]');if(od)od.content=desc;
}
function sideHtml(){
  return '<aside class="ref-home-side">'+
    '<div class="ref-side-section"><div class="ref-side-title">Search Artists</div><div class="ref-side-search"><input id="refSideSearch" placeholder="Search Artists"><i class="fas fa-chevron-down"></i></div><div id="refSideResults" class="ref-side-results"></div></div>'+
    '<div class="ref-side-section"><div class="ref-side-title">Weekly Charts</div><div class="ref-side-links">'+
      ['songs','albums','artists','radioSongs','topStreamingAlbums','topAlbumSales','streamingSongs','digitalSongsSales','topMusicVideos'].map(id=>'<a href="'+appHref(chartPath(id))+'">'+esc(charts[id].title)+'</a>').join('')+
    '</div></div>'+
    '<div class="ref-side-section"><button class="ref-side-toggle" data-side-toggle="goat"><span>Greatest of All Time</span><i class="fas fa-chevron-down"></i></button><div class="ref-side-links ref-side-collapsible" data-side-panel="goat">'+
      '<a href="'+appHref('/goat/songs')+'" data-portal-link="/goat/songs">Songs</a><a href="'+appHref('/goat/artists')+'" data-portal-link="/goat/artists">Artists</a><a href="'+appHref('/goat/albums')+'" data-portal-link="/goat/albums">Albums</a>'+
    '</div></div>'+
    '<div class="ref-side-section"><button class="ref-side-toggle" data-side-toggle="yec"><span>Year-End Charts</span><i class="fas fa-chevron-down"></i></button><div class="ref-side-links ref-side-collapsible" data-side-panel="yec">'+
      '<a href="'+appHref('/year-end/songs')+'" data-portal-link="/year-end/songs">Daegon 100</a><a href="'+appHref('/year-end/artists')+'" data-portal-link="/year-end/artists">Top Artists</a><a href="'+appHref('/year-end/albums')+'" data-portal-link="/year-end/albums">Top 100 Albums</a>'+
    '</div></div>'+
    '<a href="'+appHref('/stats')+'" data-portal-link="/stats" class="ref-side-section ref-side-stat"><div class="ref-side-title">Stats</div></a>'+
  '</aside>';
}
function shellHtml(main,withSidebar=false){
  return withSidebar
    ? '<div class="portal-shell ref-home-shell">'+sideHtml()+'<div class="portal-main">'+main+'</div></div>'
    : '<div class="portal-main ref-standalone">'+main+'</div>';
}
function bindHomeSidebar(){
  const search=document.getElementById('refSideSearch'),results=document.getElementById('refSideResults');
  if(search&&results){
    let catalogPromise=null;
    const draw=async()=>{
      const q=search.value.trim().toLowerCase();
      if(!q){results.innerHTML='';return}
      if(!catalogPromise)catalogPromise=Promise.all([loadWeekly('songs'),loadWeekly('albums'),loadWeekly('artists')]).then(([songs,albums,artists])=>[
        ...aggregateCatalog(artists,'artist').map(x=>({...x,kind:'artist'})),
        ...aggregateCatalog(songs,'song').map(x=>({...x,kind:'song'})),
        ...aggregateCatalog(albums,'album').map(x=>({...x,kind:'album'}))
      ]);
      const all=await catalogPromise;
      if(search.value.trim().toLowerCase()!==q)return;
      const items=all.filter(x=>(x.name+' '+(x.artist||'')).toLowerCase().includes(q)).slice(0,8);
      results.innerHTML=items.map(x=>'<a href="'+appHref(entityPath(x,x.kind))+'" data-portal-link="'+entityPath(x,x.kind)+'">'+esc(portalText(x.name))+'<small>'+labelFor(x.kind)+(x.kind!=='artist'?' · '+esc(portalText(x.artist||'')):'')+'</small></a>').join('')||'<div class="dc-side-noresults">No results.</div>';
      bindLinks();
    };
    search.oninput=draw;
  }
  portalEl.querySelectorAll('[data-side-toggle]').forEach(btn=>{
    const key=btn.dataset.sideToggle,p=portalEl.querySelector('[data-side-panel="'+key+'"]');
    btn.setAttribute('aria-expanded',String(!!p?.classList.contains('open')));
    btn.onclick=()=>{
      const i=btn.querySelector('i');
      p.classList.toggle('open');i.className='fas fa-chevron-'+(p.classList.contains('open')?'up':'down');
      i.setAttribute('aria-hidden','true');btn.setAttribute('aria-expanded',String(p.classList.contains('open')));
    };
  });
}

// Chart Beat uses only Deezer for artist photography; never the site's Apple Music resolver.
function chartBeatDeezerImage(artist,context='article'){
  const name=String(artist||'').trim();
  if(!name)return '';
  return '<div class="beat-deezer-image beat-deezer-'+context+'" data-beat-deezer-artist="'+escAttr(name)+'" aria-label="'+escAttr(name)+'"><i class="fas fa-user" aria-hidden="true"></i></div>';
}
async function hydrateChartBeatDeezer(root=portalEl){
  const nodes=[...(root?.querySelectorAll('[data-beat-deezer-artist]')||[])];
  const imageFn=window.DaegonDeezerArtist;
  if(!nodes.length||typeof imageFn!=='function')return;
  const names=[...new Set(nodes.map(node=>node.dataset.beatDeezerArtist).filter(Boolean))];
  await Promise.all(names.map(async name=>{
    let url='';
    try{url=await imageFn(name)}catch{}
    if(!/^https:\/\//i.test(url))return;
    for(const node of nodes){
      if(node.dataset.beatDeezerArtist!==name||!node.isConnected)continue;
      const img=document.createElement('img');
      img.src=url;img.alt=name;img.loading='lazy';img.decoding='async';
      node.replaceChildren(img);
      node.classList.add('beat-deezer-loaded');
    }
  }));
}
function hydratePortalImages(){
  for(const node of portalEl.querySelectorAll('[data-portal-image]')){
    const kind=node.dataset.kind,name=node.dataset.name,artist=node.dataset.artist||name;
    const artwork=window.DaegonArtwork||{observe:(el,fn)=>fn(),resolve:(entry,cfg,resolver)=>resolver(entry,cfg)};
    artwork.observe(node,async()=>{
      const cfg={kind,id:node.dataset.chart||undefined};
      const entry={name,artist,album:node.dataset.album||''};
      const url=await artwork.resolve(entry,cfg,resolveImage);
      if(url&&node.isConnected)node.innerHTML='<img class="dc-art-reveal" src="'+escAttr(url)+'" alt="" loading="lazy" decoding="async" style="width:100%;height:100%;object-fit:cover">';
    });
  }
}

function thumb(e,kind,size=54){
  return '<div data-portal-image data-kind="'+kind+'" data-name="'+escAttr(e.name)+'" data-artist="'+escAttr(e.artist||e.name)+'" style="width:'+size+'px;height:'+size+'px;background:var(--muted);display:flex;align-items:center;justify-content:center;flex-shrink:0"><i class="fas '+iconFor(kind)+'" style="opacity:.28"></i></div>';
}
function portalText(value){return typeof smartDisplayCase==='function'?smartDisplayCase(value):String(value??'')}
function portalArtist(value){return typeof displayArtist==='function'?displayArtist(value):portalText(value)}
const appleArtistCreditCatalogCache=new Map();
function creditNorm(v){
  return String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
}
function creditBaseTitle(v){
  return typeof artworkSearchTitle==='function'?artworkSearchTitle('song',v):String(v||'')
    .replace(/\s*[\(\[]\s*(?:with|feat\.?|ft\.?|featuring)\b[^\)\]]*[\)\]]/gi,'')
    .replace(/\s+/g,' ').trim();
}
async function loadAppleArtistCreditCatalog(artist){
  // Temporarily disable public Supabase enrichment while archive is suspended.
  if(typeof PUBLIC_HISTORICAL_SUPABASE_ENABLED!=='undefined'&&!PUBLIC_HISTORICAL_SUPABASE_ENABLED)return [];
  const key=creditNorm(artist);
  if(appleArtistCreditCatalogCache.has(key))return appleArtistCreditCatalogCache.get(key);
  const job=(async()=>{
    try{
      const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),16000);
      const r=await fetch(SUPABASE_URL+'/functions/v1/apple-song-credits',{
        method:'POST',
        headers:{
          'Content-Type':'application/json',
          'apikey':SUPABASE_ANON_JWT,
          'Authorization':'Bearer '+SUPABASE_ANON_JWT
        },
        body:JSON.stringify({mode:'artist',artist}),
        signal:ctrl.signal
      });
      clearTimeout(timer);
      if(!r.ok)return [];
      const d=await r.json();
      return Array.isArray(d?.items)?d.items:[];
    }catch{return []}
  })();
  appleArtistCreditCatalogCache.set(key,job);
  return job;
}
function appleCreditDateOkay(releaseDate,chartDate){
  if(!releaseDate||!chartDate)return true;
  const r=new Date(releaseDate).getTime(),c=new Date(chartDate+'T00:00:00Z').getTime();
  if(!Number.isFinite(r)||!Number.isFinite(c))return true;
  return r<=c+370*86400000;
}
function appleCreditForEntry(entry,targetArtist,catalog,chartDate=''){
  const target=creditNorm(targetArtist),title=creditNorm(creditBaseTitle(entry?.name||'')),primary=creditNorm(entry?.artist||'');
  if(!title||!target)return null;
  const matches=(catalog||[]).filter(x=>{
    const xt=creditNorm(creditBaseTitle(x.title||x.appleTrackName||''));
    if(xt!==title)return false;
    if(!appleCreditDateOkay(x.releaseDate,chartDate))return false;
    const xp=creditNorm(x.primaryArtist||'');
    const collabs=(x.collaborators||[]).map(creditNorm);
    const targetParticipates=xp===target||collabs.includes(target);
    if(!targetParticipates)return false;
    return !xp||xp===primary;
  });
  return matches[0]||null;
}
function joinCreditNames(names){
  const list=(names||[]).filter(Boolean);
  if(list.length<2)return list.join('');
  return list.slice(0,-1).join(', ')+' & '+list[list.length-1];
}
function formatArtistCredit(name){
  const names=typeof creditedArtists==='function'?creditedArtists(name):[String(name||'').trim()].filter(Boolean);
  return names.length?joinCreditNames(names.map(portalArtist)):portalArtist(name);
}
function appleCreditText(primary,credit){
  const collabs=Array.isArray(credit?.collaborators)?credit.collaborators.filter(Boolean):[];
  if(!collabs.length)return formatArtistCredit(primary);
  if(String(credit?.joiner||'').trim()==='&')return joinCreditNames([...creditedArtists(primary),...collabs.flatMap(x=>creditedArtists(x))].map(portalArtist));
  return formatArtistCredit(primary)+' feat. '+joinCreditNames(collabs.flatMap(x=>creditedArtists(x)).map(portalArtist));
}
function appleCreditHtml(primary,credit){
  const collabs=Array.isArray(credit?.collaborators)?credit.collaborators.filter(Boolean):[];
  if(!collabs.length)return artistLink(primary);
  if(String(credit?.joiner||'').trim()==='&')return joinCreditNames([...creditedArtists(primary),...collabs.flatMap(x=>creditedArtists(x))].map(x=>artistLink(x)));
  return artistLink(primary)+' feat. '+joinCreditNames(collabs.flatMap(x=>creditedArtists(x)).map(x=>artistLink(x)));
}
function portalEntityName(e,kind,text){
  const value=text??e.name;
  return kind==='artist'?portalArtist(value):(typeof displayTitle==='function'?displayTitle(value):portalText(value));
}
function entityLink(e,kind,text){
  if(kind==='artist'&&text===undefined)return artistLink(e.name||e.artist||'');
  const p=entityPath(e,kind);
  return '<a class="portal-link" href="'+appHref(p)+'" data-portal-link="'+p+'">'+esc(portalEntityName(e,kind,text))+'</a>';
}
function artistLink(name,text){
  const artist=String(name||'').trim();
  if(!artist)return '';
  const one=value=>{
    const p='/artist/'+slugify(value);
    return '<a class="portal-link portal-artist-link" href="'+appHref(p)+'" data-portal-link="'+p+'">'+esc(portalArtist(value))+'</a>';
  };
  if(text!==undefined){
    const p='/artist/'+slugify(artist);
    return '<a class="portal-link portal-artist-link" href="'+appHref(p)+'" data-portal-link="'+p+'">'+esc(text)+'</a>';
  }
  // Composite credits (duets, co-leads, cast albums) link each credited
  // artist to their own page; protected group names stay one entity.
  const names=typeof creditedArtists==='function'?creditedArtists(artist):[artist];
  if(names.length<2)return one(artist);
  return joinCreditNames(names.map(one));
}
// Featured credits live in the song title in the archive data, in a few
// real formats: "(feat. X)", "[feat. X]", "(ft. X)", "(featuring X)",
// "(with X)", trailing "featuring X" and "; feat. X". Multiple names are
// separated by commas, "&" or "and", with a nested ", feat." possible
// inside a "(with ...)" segment. A small protection list keeps stage
// names that contain those separators intact.
const CREDIT_PROTECTED_NAMES=['Christine and the Queens','Elvira, Mistress of the Dark','Tyler, The Creator','Tyler, the Creator','Secos & Molhados','Selena Gomez & the Scene','Macklemore & Ryan Lewis','Jorge & Mateus','Maiara & Maraisa','Zé Neto & Cristiano','Chitãozinho & Xororó','Simon & Garfunkel','Mumford & Sons','Years & Years','Jesse & Joy','Thaeme & Thiago','Maria Cecília & Rodolfo','João Bosco & Vinícius','Chico Science & Nação Zumbi','Francisco, el Hombre','Earth, Wind & Fire','Pasek & Paul','Bob Marley & The Wailers','Francis and the Lights','Nick Cave & the Bad Seeds','Tegan and Sara','The Mamas & the Papas','Tones and I','Olly Alexander (Years & Years)'];
const featuredTitleCache=new Map();
function splitCreditNames(segment){
  let text=String(segment||'').replace(/,?\s*\bfeat\.?\s+/gi,', ');
  const saved=[];
  for(const name of CREDIT_PROTECTED_NAMES){
    const at=text.toLowerCase().indexOf(name.toLowerCase());
    if(at>=0){saved.push(text.slice(at,at+name.length));text=text.slice(0,at)+'\u0001'+(saved.length-1)+'\u0002'+text.slice(at+name.length)}
  }
  return text.split(/\s*(?:,|&|\band\b)\s*/i)
    .map(part=>part.replace(/\u0001(\d+)\u0002/g,(m,i)=>saved[Number(i)]).trim().replace(/\.+$/,'').trim())
    .filter(part=>part&&creditNorm(part));
}
function featuredArtistsFromTitle(title){
  const raw=String(title||'');
  if(featuredTitleCache.has(raw))return featuredTitleCache.get(raw);
  const segments=[];
  for(const m of raw.matchAll(/[\(\[]\s*(?:feat\.?|ft\.?|featuring|with)\s+([^\)\]]+)[\)\]]/gi))segments.push(m[1]);
  if(!segments.length){
    const trailing=raw.match(/\bfeaturing\s+(.+)$/i)||raw.match(/;\s*feat\.?\s+(.+)$/i);
    if(trailing)segments.push(trailing[1]);
  }
  const seen=new Set(),names=[];
  for(const segment of segments)for(const name of splitCreditNames(segment)){
    const key=creditNorm(name);
    if(!seen.has(key)){seen.add(key);names.push(name)}
  }
  featuredTitleCache.set(raw,names);
  return names;
}
function creditedArtists(artist){
  const raw=String(artist||'').trim();
  if(!raw)return [];
  const names=splitCreditNames(raw);
  return names.length?names:[raw];
}
function countedCreditNames(entry){
  // The platform album credit (Various Artists, cast, official release
  // credit) is also the counting credit for Artist 50 and aggregates,
  // decision of 2026-12-26. No separate preserved lead.
  return creditedArtists(entry?.artist);
}
function isMainCredit(entry,artistName){
  const target=creditNorm(artistName);
  return !!target&&countedCreditNames(entry).some(name=>creditNorm(name)===target);
}
function entryCreditRoles(entry,kind){
  const roles=[],seen=new Set();
  if(kind==='artist'){
    // Artist 50 entries can carry a composite credit; each credited artist
    // counts on their own, protected group names stay one entity.
    for(const name of creditedArtists(entry?.name||entry?.artist)){
      const key=creditNorm(name);if(!key||seen.has(key))continue;seen.add(key);roles.push({name,role:'lead'});
    }
    return roles;
  }
  for(const name of countedCreditNames(entry)){
    const key=creditNorm(name);if(!key||seen.has(key))continue;seen.add(key);roles.push({name,role:'lead'});
  }
  if(kind==='song')for(const name of featuredArtistsFromTitle(entry?.name)){
    const key=creditNorm(name);if(!key||seen.has(key))continue;seen.add(key);roles.push({name,role:'featured'});
  }
  return roles;
}
function isFeaturedOn(entry,artistName){
  const target=creditNorm(artistName);
  return !!target&&featuredArtistsFromTitle(entry?.name).some(name=>creditNorm(name)===target);
}
// Every artist credited as featured on the Daegon 100, keyed by normalized
// name, so artists without lead credits still get a page, a catalog card
// and a search result. Built from the already cached weekly data.
function aggregateFeaturedArtists(songsData){
  const map=new Map();
  for(const date of songsData?.dates||[])for(const e of songsData.entriesByDate[date]||[]){
    for(const name of [...featuredArtistsFromTitle(e.name),...creditedArtists(e.artist).slice(1)]){
      const key=creditNorm(name);
      if(!key||key===creditNorm(e.artist))continue;
      let x=map.get(key);
      if(!x){x={name,artist:name,peak:e.position,weeks:0,weeksAt1:0,first:date,last:date,lastEntry:e,featuredOnly:true,titles:new Set()};map.set(key,x)}
      x.weeks++;x.peak=Math.min(x.peak,e.position);if(e.position===1)x.weeksAt1++;x.last=date;x.lastEntry=e;x.titles.add(itemKey(e));
    }
  }
  return map;
}
function refThumb(e,kind,period=false,chartId=''){
  const round=kind==='artist'?' period-deezer-square':'';
  const video=chartId==='topMusicVideos'?' video-thumb':'';
  const chart=chartId?' data-chart="'+escAttr(chartId)+'"':'';
  return '<div class="ref-thumb'+round+video+'" data-portal-image data-kind="'+kind+'"'+chart+' data-name="'+escAttr(e.name)+'" data-artist="'+escAttr(e.artist||e.name)+'"><i class="fas '+(chartId==='topMusicVideos'?'fa-play':iconFor(kind))+'"></i></div>';
}
function refHero(word,title,sub){
  return '<div class="ref-hero"><div class="ref-hero-bg">'+esc(word)+'</div><h1>'+esc(title)+'</h1><p>'+esc(sub)+'</p></div>';
}

function aggregateCatalog(data,kind){
  const m=new Map();
  for(const d of data.dates){
    for(const e of data.entriesByDate[d]||[]){
      const key=kind==='artist'?String(e.name).toLowerCase():itemKey(e);
      let x=m.get(key);
      if(!x){x={name:e.name,artist:e.artist,peak:e.position,weeks:0,weeksAt1:0,first:d,last:d,lastEntry:e};m.set(key,x)}
      x.weeks++;x.peak=Math.min(x.peak,e.position);if(e.position===1)x.weeksAt1++;x.last=d;x.lastEntry=e;
    }
  }
  return [...m.values()].sort((a,b)=>b.weeks-a.weeks||a.peak-b.peak||a.name.localeCompare(b.name));
}
function aggregatePeriod(data,chartId,predicate){
  const kind=charts[chartId].kind,m=new Map();
  for(const d of data.dates){
    if(!predicate(d))continue;
    for(const e of data.entriesByDate[d]||[]){
      const key=kind==='artist'?String(e.name).toLowerCase():itemKey(e);
      let x=m.get(key);
      if(!x){x={name:e.name,artist:e.artist,score:0,weeks:0,peak:e.position,weeksAt1:0,lastEntry:e};m.set(key,x)}
      x.score+=rankPoints(e.position,chartId);x.weeks++;x.peak=Math.min(x.peak,e.position);if(e.position===1)x.weeksAt1++;x.lastEntry=e;
    }
  }
  return [...m.values()].sort((a,b)=>b.score-a.score||b.weeks-a.weeks||a.peak-b.peak);
}
function aggregateDecadePeriod(data,chartId,predicate){
  const kind=charts[chartId].kind;
  const metricField=(chartId==='songs'||chartId==='artists')?'points':chartId==='topMusicVideos'?'streams':'units';
  const m=new Map();
  for(const d of data.dates){
    if(!predicate(d))continue;
    for(const e of data.entriesByDate[d]||[]){
      const key=kind==='artist'?String(e.name).toLowerCase():itemKey(e);
      let x=m.get(key);
      if(!x){
        x={name:e.name,artist:e.artist,score:0,totalMetric:0,weeks:0,peak:e.position,weeksAt1:0,lastEntry:e,metricField};
        m.set(key,x);
      }
      const value=metricNumber(e[metricField]??0);
      x.score+=value;
      x.totalMetric+=value;
      x.weeks++;
      x.peak=Math.min(x.peak,e.position);
      if(e.position===1)x.weeksAt1++;
      x.lastEntry=e;
    }
  }
  return [...m.values()].sort((a,b)=>b.totalMetric-a.totalMetric||b.weeks-a.weeks||a.peak-b.peak);
}
function latestEntry(data){const d=data.dates[data.dates.length-1]||'';return {date:d,entries:data.entriesByDate[d]||[]}}

function editorialBlock(title,paragraphs,links=[]){
  return '<section class="editorial-block">'+
    '<div class="editorial-kicker">About this section</div>'+
    '<h2>'+esc(title)+'</h2>'+
    paragraphs.map(p=>'<p>'+p+'</p>').join('')+
    (links.length?'<div class="editorial-links">'+links.map(x=>'<a href="'+appHref(x[0])+'">'+esc(x[1])+' <i class="fas fa-arrow-right"></i></a>').join('')+'</div>':'')+
  '</section>';
}

function catalogEditorial(kind){
  if(kind==='song')return editorialBlock(
    'Explore every song in the Daegon chart archive',
    [
      'This directory brings together songs that have appeared on the Daegon 100 across the project’s weekly history. It is designed as an index into the archive rather than a popularity list: each entry links to its own chart history, peak position and week-by-week run.',
      'The archive preserves the same title and artist identity rules used by the weekly chart so historical runs stay connected instead of being split across spelling variants or duplicated credits.'
    ],
    [['/methodology','How the rankings are built'],['/chart/daegon-100','Open the current Daegon 100']]
  );
  if(kind==='album')return editorialBlock(
    'Explore the Daegon Albums archive',
    [
      'This directory collects albums that have charted in Top 100 Albums. Each album page links its historical performance back to the weekly archive, including peak, weeks charted and available charting tracks.',
      'Album rankings are kept separate from song performance so catalog titles are not automatically boosted simply because an artist has a successful single. The project methodology explains how album performance and historical continuity are handled.'
    ],
    [['/methodology','Read the album methodology'],['/chart/daegon-albums-100','Open the current albums chart']]
  );
  return editorialBlock(
    'Explore artists across the Daegon archive',
    [
      'The artist directory indexes performers who have appeared in Artist 50. Artist pages consolidate weekly chart history and connect an artist to charting songs and albums, making the directory a navigation layer for the wider archive.',
      'Artist credits are normalized so the archive follows the project’s main-artist rules and avoids splitting the same performer across aliases, capitalization differences or secondary featuring credits.'
    ],
    [['/methodology','Read the crediting methodology'],['/chart/daegon-artists-50','Open the current artists chart']]
  );
}

