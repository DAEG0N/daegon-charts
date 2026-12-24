(function(){
'use strict';

const PORTAL_ROUTES=new Set(['','songs','albums','artists','number-ones','stats','year-end','decade-end','goat','chart-beat','awards','chart-battle','search','song','album','artist']);
// Square Deezer artist photography for missing song/album artwork only.
const deezerArtistRequests=new Map();
let deezerCallbackSerial=0;
window.DaegonDeezerArtist=function(artistName){
  const name=String(artistName||'').trim();
  if(!name)return Promise.resolve('');
  const normalized=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
  const key=normalized(name);
  if(deezerArtistRequests.has(key))return deezerArtistRequests.get(key);
  const promise=new Promise(resolve=>{
    const callback='__daegonDeezer'+(++deezerCallbackSerial);
    const script=document.createElement('script');
    let completed=false;
    const finish=(image)=>{
      if(completed)return;
      completed=true;
      clearTimeout(timer);
      delete window[callback];
      script.remove();
      resolve(image||'');
    };
    const timer=setTimeout(()=>finish(''),7000);
    window[callback]=data=>{
      const artist=(data?.data||[]).find(a=>normalized(a.name)===key);
      const picture=artist?.picture_xl||artist?.picture_big||artist?.picture_medium||'';
      finish(/^https:\/\//i.test(picture)&&!picture.includes('no_picture')?picture:'');
    };
    script.onerror=()=>finish('');
    script.src='https://api.deezer.com/search/artist?q='+encodeURIComponent(name)+'&limit=10&output=jsonp&callback='+callback;
    document.head.appendChild(script);
  });
  deezerArtistRequests.set(key,promise);
  return promise;
};
// Shared artist artwork policy for every portal and weekly route.
const artistSquareStyle=document.createElement('style');
artistSquareStyle.id='global-deezer-artist-square-v1';
artistSquareStyle.textContent=`
html body [data-portal-image][data-kind="artist"],
html body .ref-thumb.ref-thumb-round[data-kind="artist"],
html body .weekly-square-art,
html body .weekly-square-art .artwork-slot,
html body .beat-deezer-image{
 border-radius:0!important;overflow:hidden!important;clip-path:none!important;mask-image:none!important
}
html body [data-portal-image][data-kind="artist"]{background:transparent!important;border:0!important;position:relative!important}
html body [data-portal-image][data-kind="artist"]>img,
html body .weekly-square-art .artwork-slot img,
html body .beat-deezer-image>img{
 position:absolute!important;inset:0!important;width:100%!important;height:100%!important;min-width:0!important;min-height:0!important;max-width:100%!important;max-height:100%!important;transform:none!important;object-fit:cover!important;object-position:center!important;border-radius:0!important;clip-path:none!important
}
html body .weekly-square-art .artwork-slot{position:absolute!important;inset:0!important;width:100%!important;height:100%!important}
html body .beat-deezer-image{position:relative!important}
html body .weekly-square-art::after,html body .weekly-square-art::before{display:none!important;content:none!important}
html body :is(.cover,.m-cover,.orig-top5-art,.ref-first-art,.exact-art,.exact-mobile-art,.ref-beat-art):has(>[data-portal-image][data-kind="artist"]){border-radius:0!important;overflow:hidden!important}
html body :is(.cover,.m-cover):has(>[data-portal-image][data-kind="artist"])::after{display:none!important;content:none!important}
`;
document.head.appendChild(artistSquareStyle);
// Weekly charts and image exports share the classic-script resolver.
if(typeof resolveImage==='function'){
  const releaseResolver=resolveImage;
  resolveImage=async function(e,cfg){
    if(cfg?.kind==='artist')return window.DaegonDeezerArtist(e?.name||e?.artist);
    return releaseResolver(e,cfg);
  };
}
// Verify an actual release artwork before resorting to a Deezer artist portrait.
const appleReleaseRequests=new Map();
window.DaegonAppleReleaseArtwork=function(entry,kind){
  const name=String(entry?.name||'').trim(), artist=String(entry?.artist||'').trim();
  if(!name||!artist||kind==='artist')return Promise.resolve('');
  const norm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
  const key=kind+'|'+norm(name)+'|'+norm(artist)+'|'+norm(entry?.album||'');
  if(appleReleaseRequests.has(key))return appleReleaseRequests.get(key);
  const find=async(title,entity,matchAlbum)=>{
    const r=await fetch('https://itunes.apple.com/search?term='+encodeURIComponent(title+' '+artist)+'&entity='+entity+'&limit=50&country=br');
    if(!r.ok)return '';
    const d=await r.json();
    const match=(d.results||[]).find(x=>{
      const an=norm(x.artistName||'');
      const release=norm(matchAlbum?(x.collectionName||''):(entity==='song'?x.trackName:x.collectionName));
      return an===norm(artist)&&release===norm(title);
    });
    return (match?.artworkUrl100||'').replace(/\d+x\d+bb/,'1200x1200bb');
  };
  const promise=(async()=>{
    try{
      if(kind==='song'){
        const song=await find(name,'song',false);if(song)return song;
        if(entry.album){const album=await find(String(entry.album),'album',true);if(album)return album;}
        return '';
      }
      return await find(name,'album',true);
    }catch{return '';}
  })();
  appleReleaseRequests.set(key,promise);
  return promise;
};
const mainChartIds={song:'songs',album:'albums',artist:'artists'};
const periodLimits={songs:100,albums:100,artists:50};
const PORTAL_SHEET='https://docs.google.com/spreadsheets/d/1t6_7SOlspmNYrXq8PSfJ74frIdrWwQBFITQ3bQmRzeg/gviz/tq?tq=select%20*&tqx=out:csv&gid=';
const officialYearEnd={
  yearEndSongs:{kind:'song',title:'Daegon 100',weeklyId:'songs'},
  yearEndArtists:{kind:'artist',title:'Top Artists',weeklyId:'artists'},
  yearEndAlbums:{kind:'album',title:'Top 100 Albums',weeklyId:'albums'},
  yearEndRadio:{kind:'song',title:'Radio Songs',weeklyId:'radioSongs'},
  yearEndStreamingSongs:{kind:'song',title:'Streaming Songs',weeklyId:'streamingSongs'},
  yearEndTopStreamingAlbums:{kind:'album',title:'Top Streaming Albums',weeklyId:'topStreamingAlbums'},
  yearEndTopAlbumSales:{kind:'album',title:'Top Album Sales',weeklyId:'topAlbumSales'},
  yearEndDigitalSongsSales:{kind:'song',title:'Digital Songs Sales',weeklyId:'digitalSongsSales'},
  yearEndNewArtists:{kind:'artist',title:'Top New Artists',weeklyId:'artists'},
  yecHot100Artists:{kind:'artist',title:'Daegon 100 - Artists',weeklyId:'songs'},
  yecTop100AlbumsArtists:{kind:'artist',title:'Top 100 Albums - Artists',weeklyId:'albums'},
  yecArtist50Female:{kind:'artist',title:'Top Artists - Female',weeklyId:'artists'},
  yecArtist50Male:{kind:'artist',title:'Top Artists - Male',weeklyId:'artists'},
  yecArtist50DuoGroup:{kind:'artist',title:'Top Artists - Duo/Group',weeklyId:'artists'},
  yecRadioSongsArtists:{kind:'artist',title:'Radio Songs - Artists',weeklyId:'radioSongs'},
  yecStreamingArtists:{kind:'artist',title:'Top Streaming Artists',weeklyId:'streamingSongs'},
  yecSalesArtists:{kind:'artist',title:'Top Sales Artists',weeklyId:'digitalSongsSales'}
};
const officialGoat={
  goatSongs:{kind:'song',title:'Greatest Daegon 100 Songs',weeklyId:'songs'},
  goatArtists:{kind:'artist',title:'Greatest Artist 50',weeklyId:'artists'},
  goatAlbums:{kind:'album',title:'Greatest Top 100 Albums',weeklyId:'albums'},
  goatRadio:{kind:'song',title:'Greatest of All Time Radio',weeklyId:'radioSongs'},
  goatDigitalSongsSales:{"kind":"song","title":"Digital Songs Sales","weeklyId":"digitalSongsSales","metric":"sales","metricLabel":"Total Sales"},
  goatStreamingSongs:{"kind":"song","title":"Streaming Songs","weeklyId":"streamingSongs","metric":"streams","metricLabel":"Total Streams"},
  goatTopAlbumSales:{"kind":"album","title":"Top Album Sales","weeklyId":"topAlbumSales","metric":"sales","metricLabel":"Total Sales"},
  goatTopStreamingAlbums:{"kind":"album","title":"Top Streaming Albums","weeklyId":"topStreamingAlbums","metric":"streams","metricLabel":"Total Streams"},
  goatHot100Artists:{"kind":"artist","title":"Daegon 100 - Artists","weeklyId":"songs","metric":"points","metricLabel":"Total Points"},
  goatArtistFemale:{"kind":"artist","title":"Top Artists - Female","weeklyId":"artists","metric":"units","metricLabel":"Total Units","category":"FEMALE"},
  goatArtistMale:{"kind":"artist","title":"Top Artists - Male","weeklyId":"artists","metric":"units","metricLabel":"Total Units","category":"MALE"},
  goatArtistDuoGroup:{"kind":"artist","title":"Top Artists - Duo/Group","weeklyId":"artists","metric":"units","metricLabel":"Total Units","category":"GROUP"},
  goatAlbumsArtists:{"kind":"artist","title":"Top 100 Albums - Artists","weeklyId":"albums","metric":"units","metricLabel":"Total Units"},
  goatRadioArtists:{"kind":"artist","title":"Radio Songs - Artists","weeklyId":"radioSongs","metric":"audience","metricLabel":"Total Audience"},
  goatStreamingArtists:{kind:'artist',title:'Top Streaming Artists',weeklyId:'streamingSongs',combined:'streams',metricLabel:'Total Streams'},
  goatSalesArtists:{kind:'artist',title:'Top Sales Artists',weeklyId:'digitalSongsSales',combined:'sales',metricLabel:'Total Sales'}
};
const exactYearEndIds=['yearEndSongs','yearEndArtists','yearEndAlbums','yearEndRadio','yearEndDigitalSongsSales','yearEndStreamingSongs','yearEndTopAlbumSales','yearEndTopStreamingAlbums','yecHot100Artists','yecArtist50Female','yecArtist50Male','yecArtist50DuoGroup','yearEndNewArtists','yecTop100AlbumsArtists','yecSalesArtists','yecStreamingArtists','yecRadioSongsArtists'];
const goatLastIds=['goatSalesArtists','goatStreamingArtists','goatRadioArtists'];
const exactGoatIds=[...Object.keys(officialGoat).filter(id=>!goatLastIds.includes(id)),...goatLastIds];
let portalEl=null,weeklyEl=null,navEl=null,routeEpoch=0;
const portalState={catalog:null,catalogKind:null,battleKind:'song'};

function basePrefix(){return location.hostname.endsWith('github.io')?'/daegon-charts':''}
function cleanPath(){
  let p=location.pathname;
  const b=basePrefix();
  if(b&&p.startsWith(b))p=p.slice(b.length)||'/';
  return p;
}
function appHref(path){return basePrefix()+(path.startsWith('/')?path:'/'+path)}
function slugify(v){
  return String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
    .replace(/&/g,' and ').replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'');
}
function entitySlug(e,kind){
  if(kind==='artist')return slugify(e.name||e.artist);
  return slugify(e.name)+'--'+slugify(e.artist);
}
function entityPath(e,kind){return '/'+kind+'/'+entitySlug(e,kind)}
function routeParts(){return cleanPath().split('/').filter(Boolean)}
function isHandled(pathname=cleanPath()){
  const p=pathname.split('/').filter(Boolean);
  if(!p.length)return true;
  return PORTAL_ROUTES.has(p[0]) && p[0]!=='chart';
}
function closePortalMenu(){
  const menu=document.getElementById('portalMobileMenu');
  const btn=document.getElementById('portalMenuToggle');
  const globalDrawer=document.getElementById('globalMobileDrawer');
  const globalBtn=document.getElementById('globalMenuToggle');
  if(menu){
    menu.classList.remove('open');
    menu.setAttribute('aria-hidden','true');
    menu.style.display='none';
  }
  if(btn)btn.setAttribute('aria-expanded','false');
  if(globalDrawer){
    globalDrawer.classList.remove('open');
    globalDrawer.setAttribute('aria-hidden','true');
  }
  if(globalBtn)globalBtn.setAttribute('aria-expanded','false');
  document.documentElement.classList.remove('menu-open');
  document.body.classList.remove('menu-open');
  if(document.body.style.overflow==='hidden')document.body.style.removeProperty('overflow');
}
function keepViewportPosition(y){
  const restore=()=>window.scrollTo(0,y);
  restore();
  requestAnimationFrame(()=>{
    restore();
    requestAnimationFrame(restore);
  });
  setTimeout(restore,80);
  setTimeout(restore,180);
}
function scrollPageTop(){window.scrollTo({top:0,left:0,behavior:'auto'});}
function go(path,replace=false){
  closePortalMenu();
  const target=appHref(path);
  history[replace?'replaceState':'pushState']({},'',target);
  scrollPageTop();
  // Weekly charts are rendered by the chart router, not the portal router.
  // Without this branch, the global Daegon 100 link shows the portal 404 until refresh.
  if(activateWeeklyIfNeeded())return;
  renderRoute();
}
function rankPoints(pos,chartId){
  const n=periodLimits[chartId]||100;
  return Math.round(1000*Math.pow(Math.max(0,(n-pos+1))/n,1.5));
}
function fmtNum(n){return Number(n||0).toLocaleString('en-US')}
// Streaming sheet values represent thousands of streams; format only for display.
function fmtYecStreams(n){
  const v=Number(n||0);
  const scale=v>=1000000?1000000:v>=1000?1000:1;
  const suffix=scale===1000000?'B':scale===1000?'M':'K';
  return (v/scale).toLocaleString('en-US',{maximumFractionDigits:3})+suffix;
}
function escAttr(v){return esc(String(v??''))}
function iconFor(kind){return kind==='artist'?'fa-user':kind==='album'?'fa-compact-disc':'fa-music'}
function labelFor(kind){return kind==='artist'?'Artist':kind==='album'?'Album':'Song'}
function chartIdForKind(kind){return mainChartIds[kind]||'songs'}
function pFind(header,names){
  const h=header.map(x=>String(x||'').trim().toLowerCase());
  for(const n of names){const i=h.indexOf(n.toLowerCase());if(i>=0)return i}
  return -1;
}
function pInt(v){
  let x=String(v??'').replace(/[^0-9-]/g,'');
  const n=parseInt(x,10);return Number.isFinite(n)?n:0;
}
async function fetchCsv(url){
  if(typeof fetchRows==='function') return fetchRows(url);
  const res=await fetch(url,{cache:'default'});
  if(!res.ok) throw new Error('CSV '+res.status);
  let text=await res.text();
  if(text.charCodeAt(0)===0xFEFF) text=text.slice(1);
  const parseLine=(line)=>{
    const out=[];let cur='',q=false;
    for(let i=0;i<line.length;i++){
      const ch=line[i];
      if(ch==='"'){
        if(q&&line[i+1]==='"'){cur+='"';i++}
        else q=!q;
      }else if(ch===','&&!q){out.push(cur);cur=''}
      else cur+=ch;
    }
    out.push(cur);
    return out;
  };
  return text.trim().split(/\r?\n/).filter(Boolean).map(parseLine);
}


document.addEventListener('keydown',e=>{
  if(e.key!=='Escape')return;
  const menu=document.getElementById('portalMobileMenu'),btn=document.getElementById('portalMenuToggle');
  const drawer=document.getElementById('globalMobileDrawer'),gbtn=document.getElementById('globalMenuToggle');
  if(menu?.classList.contains('open')){closePortalMenu();btn?.focus()}
  else if(drawer?.classList.contains('open')){closePortalMenu();gbtn?.focus()}
  document.querySelectorAll('.orig-select-menu.open').forEach(m=>m.classList.remove('open'));
});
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
    ].map(([l,p])=>'<a href="'+appHref(p)+'" data-portal-link="'+p+'">'+l+'</a>').join('');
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
    mobileBtn.innerHTML='<span class="portal-hamb"><span></span><span></span><span></span></span>';
    const mobileMenu=document.createElement('div');
    mobileMenu.id='portalMobileMenu';
    mobileMenu.className='portal-mobile-drawer';
    mobileMenu.innerHTML=[
      ['DAEGON 100','/chart/daegon-100'],['CHART BEAT','/chart-beat'],['YEAR-END CHARTS','/year-end'],
      ['DECADE-END','/decade-end'],['GREATEST OF ALL TIME','/goat'],['STATS','/stats'],
      ['AWARDS','/awards'],["#1'S",'/number-ones'],['ABOUT','/about']
    ].map(([l,p])=>'<a href="'+appHref(p)+'" data-portal-link="'+p+'">'+l+'</a>').join('');
    mobileBtn.setAttribute('aria-expanded','false');
    mobileMenu.setAttribute('aria-hidden','true');
    mobileMenu.style.display='none';
    mobileBtn.onclick=()=>{
      const willOpen=!mobileMenu.classList.contains('open');
      if(willOpen){
        mobileMenu.style.display='';
        mobileMenu.setAttribute('aria-hidden','false');
        mobileMenu.classList.add('open');
      }else{
        closePortalMenu();
      }
      mobileBtn.setAttribute('aria-expanded',willOpen?'true':'false');
    };
    mobileMenu.addEventListener('click',e=>{
      const link=e.target.closest('a[data-portal-link]');
      if(!link)return;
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
      ['songs','albums','artists','radioSongs','topStreamingAlbums','topAlbumSales','streamingSongs','digitalSongsSales'].map(id=>'<a href="'+appHref(chartPath(id))+'">'+esc(charts[id].title)+'</a>').join('')+
    '</div></div>'+
    '<div class="ref-side-section"><button class="ref-side-toggle" data-side-toggle="goat"><span>Greatest of All Time</span><i class="fas fa-chevron-down"></i></button><div class="ref-side-links ref-side-collapsible" data-side-panel="goat">'+
      '<a href="'+appHref('/goat/songs')+'" data-portal-link="/goat/songs">Songs</a><a href="'+appHref('/goat/artists')+'" data-portal-link="/goat/artists">Artists</a><a href="'+appHref('/goat/albums')+'" data-portal-link="/goat/albums">Albums</a>'+
    '</div></div>'+
    '<div class="ref-side-section"><button class="ref-side-toggle" data-side-toggle="yec"><span>Year-End Charts</span><i class="fas fa-chevron-down"></i></button><div class="ref-side-links ref-side-collapsible" data-side-panel="yec">'+
      '<a href="'+appHref('/year-end/songs')+'" data-portal-link="/year-end/songs">Daegon 100</a><a href="'+appHref('/year-end/artists')+'" data-portal-link="/year-end/artists">Top Artists</a><a href="'+appHref('/year-end/albums')+'" data-portal-link="/year-end/albums">Top 100 Albums</a>'+
    '</div></div>'+
    '<a href="'+appHref('/stats')+'" data-portal-link="/stats" class="ref-side-section ref-side-stat"><div class="ref-side-title">Stats</div></a>'+
    '<div id="refOnThisWeek"></div>'+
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
    const draw=async()=>{
      const q=search.value.trim().toLowerCase();
      if(!q){results.innerHTML='';return}
      const data=await loadWeekly('artists'),items=aggregateCatalog(data,'artist').filter(x=>x.name.toLowerCase().includes(q)).slice(0,8);
      results.innerHTML=items.map(x=>'<a href="'+appHref(entityPath(x,'artist'))+'" data-portal-link="'+entityPath(x,'artist')+'">'+esc(portalText(x.name))+'</a>').join('');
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
      const cfg={kind};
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
function appleCreditText(primary,credit){
  const collabs=Array.isArray(credit?.collaborators)?credit.collaborators.filter(Boolean):[];
  if(!collabs.length)return portalArtist(primary);
  return portalArtist(primary)+(String(credit?.joiner||' feat. ').trim()==='&'?' & ':' feat. ')+collabs.map(portalArtist).join(String(credit?.joiner||'').trim()==='&'?' & ':', ');
}
function portalEntityName(e,kind,text){
  const value=text??e.name;
  return kind==='artist'?portalArtist(value):(typeof displayTitle==='function'?displayTitle(value):portalText(value));
}
function entityLink(e,kind,text){
  const p=entityPath(e,kind);
  return '<a class="portal-link" href="'+appHref(p)+'" data-portal-link="'+p+'">'+esc(portalEntityName(e,kind,text))+'</a>';
}
function artistLink(name,text){
  const artist=String(name||'').trim();
  if(!artist)return '';
  const p='/artist/'+slugify(artist);
  return '<a class="portal-link portal-artist-link" href="'+appHref(p)+'" data-portal-link="'+p+'">'+esc(text??portalArtist(artist))+'</a>';
}
function refThumb(e,kind,period=false){
  const round=kind==='artist'?' period-deezer-square':'';
  return '<div class="ref-thumb'+round+'" data-portal-image data-kind="'+kind+'" data-name="'+escAttr(e.name)+'" data-artist="'+escAttr(e.artist||e.name)+'"><i class="fas '+iconFor(kind)+'"></i></div>';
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
  const metricField=chartId==='songs'?'points':'units';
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

async function renderHome(){
  const routeStamp=routeEpoch;
  ensureYec2026Style();
  loading('Home');
  // Render flagship charts first. Secondary charts and editorial are independent sections.
  const ids=['songs','albums','artists','radioSongs','topStreamingAlbums','topAlbumSales','streamingSongs','digitalSongsSales'];
  const mainIds=ids.slice(0,3),secondaryIds=ids.slice(3);
  const read=async id=>{try{return await loadWeekly(id)}catch{return {chartId:id,dates:[],entriesByDate:{}}}};
  const primary=await Promise.all(mainIds.map(read));
  if(routeStamp!==routeEpoch)return;
  const byId=Object.fromEntries(mainIds.map((id,i)=>[id,primary[i]]));
  const latest=id=>{const d=byId[id],date=d?.dates[d.dates.length-1]||'';return{date,entries:d?.entriesByDate[date]||[]}};
  const no1s=()=>ids.map(id=>{const l=latest(id);return{id,date:l.date,e:l.entries[0]||null}});
  const artistsData=byId.artists,firstTimers=[];
  for(const d of [...artistsData.dates].reverse()){
    for(const e of artistsData.entriesByDate[d]||[]){
      if(e.diff==='NEW'&&!firstTimers.some(x=>x.name===e.name)){firstTimers.push({...e,date:d});if(firstTimers.length>=4)break}
    }
    if(firstTimers.length>=4)break;
  }
  const songLatest=latest('songs');
  const latestDate=songLatest.date;
  const currentYear=latestDate?Number(latestDate.slice(0,4)):new Date().getFullYear();
  // Only show years with a published edition near the anniversary of this chart week.
  const onWeekByYear=new Map();
  const firstYear=Number(PERIOD_FIRST_WEEK.slice(0,4));
  for(let year=currentYear;year>=firstYear;year--){
    const target=latestDate?new Date(latestDate+'T00:00:00Z'):new Date();
    target.setUTCFullYear(year);
    const items=mainIds.map(id=>{
      const data=byId[id];
      let best='',diff=Infinity;
      for(const date of data.dates){
        if(date<PERIOD_FIRST_WEEK||Number(date.slice(0,4))!==year)continue;
        const distance=Math.abs(new Date(date+'T00:00:00Z')-target);
        if(distance<diff&&distance<=6*86400000&&(data.entriesByDate[date]||[]).length){
          diff=distance;best=date;
        }
      }
      return {id,date:best,e:(data.entriesByDate[best]||[])[0]};
    });
    if(items.some(item=>item.e))onWeekByYear.set(year,items);
  }
  const years=[...onWeekByYear.keys()];

  const topSection=(active='songs')=>{
    const cfg=charts[active],l=latest(active),entries=l.entries.slice(0,5);
    return '<section class="ref-home-section"><div class="ref-section-banner"><span>Top Charts</span><a href="'+appHref(chartPath(active,l.date))+'">View Chart <i class="fas fa-arrow-right"></i></a></div>'+
      '<div class="ref-home-tabs"><button data-home-tab="songs" class="'+(active==='songs'?'active':'')+'">DAEGON 100</button><button data-home-tab="albums" class="'+(active==='albums'?'active':'')+'">TOP 100 ALBUMS</button><button data-home-tab="artists" class="'+(active==='artists'?'active':'')+'">ARTIST 50</button></div>'+
      '<div class="ref-top-grid">'+entries.map(e=>'<div class="ref-top-card"><div class="ref-top-art">'+refThumb(e,cfg.kind)+'<div class="ref-rank-badge">'+e.position+'</div></div><div class="ref-top-copy"><div class="ref-top-title">'+entityLink(e,cfg.kind)+'</div>'+(cfg.kind!=='artist'?'<div class="ref-top-sub">'+artistLink(e.artist)+'</div>':'')+'</div></div>').join('')+'</div></section>';
  };

  const numberOnes=(pending=false)=>'<section class="ref-home-section"><div class="ref-section-banner"><span>No. 1 This Week</span><a href="'+appHref('/number-ones')+'" data-portal-link="/number-ones">View All <i class="fas fa-arrow-right"></i></a></div><div class="ref-home-no1-grid">'+
    no1s().filter(x=>x.e).map(x=>'<div class="ref-home-no1"><div class="ref-home-no1-body">'+refThumb(x.e,charts[x.id].kind)+'<div><div class="ref-no1-chart">'+esc(charts[x.id].title)+'</div><div class="ref-no1-title">'+entityLink(x.e,charts[x.id].kind)+'</div>'+(charts[x.id].kind!=='artist'?'<div class="ref-no1-artist">'+artistLink(x.e.artist)+'</div>':'')+'</div></div><a href="'+appHref(chartPath(x.id,x.date))+'" class="ref-no1-view">View Chart →</a></div>').join('')+
    '</div>'+(pending?'<p class="portal-empty" role="status">Loading more chart leaders…</p>':'')+'</section>';

  const first='<section class="ref-home-section"><div class="ref-section-banner"><span>First-Timers</span><a href="'+appHref('/artists')+'" data-portal-link="/artists">View All <i class="fas fa-arrow-right"></i></a></div><div class="ref-first-grid">'+
    firstTimers.map(e=>'<div class="ref-first-card"><div class="ref-first-chart">'+esc(charts.artists.title)+'</div><div class="ref-first-art">'+refThumb(e,'artist')+'<span>DEBUT</span></div><div class="ref-first-copy"><div class="ref-first-pos">NO. '+e.position+'</div><div class="ref-first-title">'+entityLink(e,'artist')+'</div><a href="'+appHref(chartPath('artists',e.date))+'" class="ref-first-see">See Chart</a></div></div>').join('')+
    '</div></section>';

  // Feature the newest published editorial article from each flagship chart.
  const buildBeat=(publishedBeat)=>{
  const featuredBeat=[
    ['hot100','DAEGON 100','songs'],
    ['top100Albums','TOP 100 ALBUMS','albums'],
    ['artists','ARTIST 50','artists']
  ].map(([blog,label,chartId])=>{
    const posts=publishedBeat?.posts?.[blog];
    const latestChartDate=latest(chartId).date;
    if(!latestChartDate)return null;
    const newest=Array.isArray(posts)?[...posts].filter(p=>p&&p.title&&p.text).sort((a,b)=>beatTimestamp(b.date)-beatTimestamp(a.date))[0]:null;
    const currentDate=latestChartDate.slice(0,10);
    const articleDate=newest?.date?new Date(beatTimestamp(newest.date)).toISOString().slice(0,10):'';
    // Never label an article from a previous edition as the newest Chart Beat story.
    return {blog,label,date:currentDate,post:articleDate===currentDate?newest:null};
  }).filter(Boolean);
  return '<section class="ref-home-section"><div class="ref-section-banner"><span>Chart Beat</span><a href="'+appHref('/chart-beat')+'" data-portal-link="/chart-beat">View All <i class="fas fa-arrow-right"></i></a></div><div class="ref-beat-list">'+
    (featuredBeat.length?featuredBeat.map(({blog,label,date,post})=>{
      if(!post)return '<div class="ref-beat-card ref-beat-pending"><div class="ref-beat-copy"><div class="ref-no1-chart">'+esc(label)+'</div><div class="ref-beat-title">Latest chart edition: '+esc(fmtDate(date))+'</div><div class="ref-beat-deck">Editorial article in preparation. Previous stories remain in the Chart Beat archive.</div></div></div>';
      const target='/chart-beat/'+blog+'?article='+encodeURIComponent(String(post.key));
      const image=chartBeatDeezerImage(post.artist,'home');
      return '<a href="'+appHref(target)+'" data-portal-link="'+escAttr(target)+'" class="ref-beat-card"><div class="ref-beat-art">'+image+'</div><div class="ref-beat-copy"><div class="ref-no1-chart">'+esc(label)+'</div><div class="ref-beat-title">'+esc(post.title)+'</div>'+
        (post.subtitle?'<div class="ref-beat-deck">'+esc(post.subtitle)+'</div>':'')+
        '<div class="ref-beat-date">'+esc(post.date||'')+'</div></div></a>';
    }).join(''):'<p class="portal-empty">No published articles yet.</p>')+'</div></section>';
  };

  const main='<div class="ref-home-hero"><div>CHARTS</div><h1>daegon charts</h1><p>Weekly music charts, year-end rankings & greatest of all time lists</p></div>'+
    editorialBlock(
      'An independent weekly music chart and historical archive',
      [
        'Daegon Charts follows songs, albums and artists week by week, preserving movement, peaks, weeks charted and long-term chart runs in one continuous archive. The main rankings are original Daegon Charts outputs rather than copies of a commercial chart.',
        'Beyond the current week, the site generates year-end and all-time rankings from the underlying weekly history. That means the archive can be explored from several angles while keeping the same underlying chart record.'
      ],
      [['/methodology','Read the methodology'],['/about','About the project']]
    )+
    yec2026Promo('Explore 2026')+
    '<div id="refTopCharts">'+topSection('songs')+'</div><div id="dcHomeLeaders">'+numberOnes(true)+'</div>'+first+'<div id="dcHomeBeat"><section class="ref-home-section"><div class="ref-section-banner"><span>Chart Beat</span><a href="'+appHref('/chart-beat')+'">View All <i class="fas fa-arrow-right"></i></a></div><p class="portal-empty" role="status">Loading articles…</p></section></div>'+
    '<a href="'+appHref('/chart-battle')+'" data-portal-link="/chart-battle" class="ref-battle-float"><span>VS</span><div><small>New Mini-Game!</small><strong>Play Chart Battle 🏆</strong></div></a>';

  if(routeStamp!==routeEpoch)return;
  setMode(true);portalEl.innerHTML=shellHtml(main,true);setMeta('Daegon Charts - Weekly Music Charts & Historical Archive','Weekly music charts, year-end rankings and greatest of all time lists.','/',true);
  bindLinks();hydratePortalImages();bindHomeSidebar();
  const leaders=document.getElementById('dcHomeLeaders'),beatNode=document.getElementById('dcHomeBeat');
  // Let the browser paint the flagship content before starting the remaining history and editorial.
  requestAnimationFrame(()=>requestAnimationFrame(()=>{
    if(routeStamp!==routeEpoch)return;
    Promise.all(secondaryIds.map(read)).then(results=>{
      if(routeStamp!==routeEpoch||!leaders.isConnected)return;
      secondaryIds.forEach((id,i)=>{byId[id]=results[i]});
      leaders.innerHTML=numberOnes();bindLinks();hydratePortalImages();
    }).catch(()=>{if(routeStamp===routeEpoch&&leaders.isConnected)leaders.innerHTML=numberOnes()});
    loadChartBeatBundle().then(bundle=>{
      if(routeStamp!==routeEpoch||!beatNode.isConnected)return;
      beatNode.innerHTML=buildBeat(bundle);bindLinks();hydrateChartBeatDeezer(beatNode);
    }).catch(()=>{
      if(routeStamp===routeEpoch&&beatNode.isConnected)beatNode.innerHTML='<section class="ref-home-section"><div class="ref-section-banner"><span>Chart Beat</span><a href="'+appHref('/chart-beat')+'">View All</a></div><p class="portal-empty">Articles temporarily unavailable.</p></section>';
    });
  }));

  let active='songs';
  const bindTabs=()=>{
    portalEl.querySelectorAll('[data-home-tab]').forEach(btn=>btn.onclick=()=>{
      active=btn.dataset.homeTab;
      document.getElementById('refTopCharts').innerHTML=topSection(active);
      bindLinks();
      hydratePortalImages();
      bindTabs();
    });
  };
  bindTabs();

  const on=document.getElementById('refOnThisWeek');
  if(on){
    if(!years.length)return;
    let selected=years[Math.min(new Date().getDay(),years.length-1)];
    const drawOn=()=>{
      const items=onWeekByYear.get(selected);
      const destination=items.find(item=>item.e);
      on.innerHTML='<div class="ref-side-section ref-on-week"><div class="ref-side-title">On This Week</div><div class="ref-year-scroll">'+years.map(y=>'<button data-on-year="'+y+'" class="'+(y===selected?'active':'')+'">'+y+'</button>').join('')+'</div><div class="ref-on-list">'+items.filter(x=>x.e).map(x=>'<div class="ref-on-item">'+refThumb(x.e,charts[x.id].kind)+'<div><div class="ref-no1-chart">'+esc(charts[x.id].title)+'</div><div class="ref-on-title">'+entityLink(x.e,charts[x.id].kind)+'</div>'+(charts[x.id].kind!=='artist'?'<div class="ref-on-artist">'+artistLink(x.e.artist)+'</div>':'')+'</div></div>').join('')+'</div><a class="ref-on-view" href="'+appHref(chartPath(destination.id,destination.date))+'">View Full Chart <i class="fas fa-arrow-right"></i></a></div>';
      bindLinks();hydratePortalImages();on.querySelectorAll('[data-on-year]').forEach(b=>b.onclick=()=>{selected=Number(b.dataset.onYear);drawOn()});
    };
    drawOn();
  }
}

async function renderCatalog(kind){
  const routeStamp=routeEpoch;
  const id=chartIdForKind(kind);
  loading(labelFor(kind)+'s');
  const data=await loadWeekly(id),items=aggregateCatalog(data,kind).map(x=>({...x,entries:x.weeks,slug:entitySlug(x,kind)}));
  const letters=[...new Set(items.map(x=>(x.name||'').charAt(0).toUpperCase()).filter(Boolean))].sort();
  let selected=letters[0]||'',searchValue=new URLSearchParams(location.search).get('q')||'';

  const title=labelFor(kind)+'s';
  const drawPage=()=>{
    const q=searchValue.trim().toLowerCase();
    const filtered=items.filter(x=>{
      const matchesLetter=q||String(x.name||'').charAt(0).toUpperCase()===selected;
      const hay=(x.name+' '+(x.artist||'')).toLowerCase();
      return matchesLetter&&(!q||hay.includes(q));
    });
    const groups={};
    for(const x of filtered){const l=String(x.name||'').charAt(0).toUpperCase();(groups[l]??=[]).push(x)}
    const lettersHtml=letters.map(l=>'<button class="ref-letter '+(l===selected?'active':'')+'" data-letter="'+escAttr(l)+'">'+esc(l)+'</button>').join('');
    const rows=Object.keys(groups).sort().map(l=>'<section class="ref-alpha-section"><h2>'+esc(l)+'</h2><div class="ref-catalog-grid">'+groups[l].map(x=>
      '<a href="'+appHref(entityPath(x,kind))+'" data-portal-link="'+entityPath(x,kind)+'" class="ref-catalog-card">'+
      refThumb(x,kind)+
      '<div class="ref-catalog-copy"><div class="ref-catalog-title">'+esc(portalText(x.name))+'</div>'+
      '<div class="ref-catalog-sub">'+(kind==='artist'?fmtNum(x.entries)+' entries':artistLink(x.artist)+' · '+fmtNum(x.entries)+' entries')+'</div></div></a>'
    ).join('')+'</div></section>').join('');

    if(routeStamp!==routeEpoch)return;
    portalEl.innerHTML=shellHtml(
      refHero(title.toUpperCase(),title,fmtNum(items.length)+' '+title.toLowerCase()+' tracked across all charts')+
      catalogEditorial(kind)+
      '<div class="ref-catalog-tools"><div class="ref-letters">'+lettersHtml+'</div><div class="ref-search-wrap"><input id="refCatalogSearch" type="search" placeholder="Search '+(kind==='artist'?'artists':kind+'s or artists')+'" value="'+escAttr(searchValue)+'"></div></div>'+
      (filtered.length?rows:'<div class="ref-empty">No '+title.toLowerCase()+' found for that filter.</div>')
    );
    bindLinks();hydratePortalImages();
    portalEl.querySelectorAll('[data-letter]').forEach(btn=>btn.onclick=()=>{selected=btn.dataset.letter;drawPage()});
    const input=document.getElementById('refCatalogSearch');
    if(input)input.oninput=e=>{
      searchValue=e.target.value;
      if(kind==='artist'){
        const u=new URL(location.href);
        if(searchValue)u.searchParams.set('q',searchValue);else u.searchParams.delete('q');
        history.replaceState({},'',u.pathname+u.search);
      }
      drawPage();
      const ni=document.getElementById('refCatalogSearch'); if(ni){ni.focus();ni.setSelectionRange(searchValue.length,searchValue.length)}
    };
  };
  if(routeStamp!==routeEpoch)return;
  setMode(true);setMeta(title,'Every '+labelFor(kind).toLowerCase()+' that has appeared on Daegon Charts.','/'+kind+'s');drawPage();
}

// Individual profiles: lightweight primary paint, independently updated chart components.
const DC_DETAIL_CHARTS={
  songs:{title:'Daegon 100',size:100,metric:'Points',field:'points'},
  albums:{title:'Top 100 Albums',size:100,metric:'Units',field:'units'},
  artists:{title:'Artist 50',size:50,metric:'Units',field:'units'},
  digitalSongsSales:{title:'Digital Songs Sales',size:50,metric:'Sales',field:'sales'},
  streamingSongs:{title:'Streaming Songs',size:50,metric:'Streams',field:'streams'},
  radioSongs:{title:'Radio Songs',size:40,metric:'Audience',field:'audience'},
  topAlbumSales:{title:'Top Album Sales',size:50,metric:'Sales',field:'sales'},
  topStreamingAlbums:{title:'Top Streaming Albums',size:50,metric:'Streams',field:'streams'}
};
function ensureDetailStyle(){
  if(document.getElementById('dc-individual-v4'))return;
  const style=document.createElement('style');style.id='dc-individual-v4';
  style.textContent="/* Profile design: artwork-led, high contrast, responsive, native Daegon identity. */\n.dc-detail-page{--detail-accent:#f47b20;--detail-ink:var(--foreground,#191919);--detail-sub:var(--muted-foreground,#65656b);--detail-line:var(--border,#dedee2);--detail-panel:var(--card,#fff);--detail-wash:var(--muted,#f0f0f0);width:100%;max-width:1120px;margin:0 auto;padding:0 0 42px;display:grid;gap:18px;min-width:0;color:var(--detail-ink);font-variant-numeric:tabular-nums}\n.dc-detail-page *{box-sizing:border-box}\n.dc-detail-page :is(button,a,select){touch-action:manipulation}\n.dc-detail-page :is(button,a,select):focus-visible{outline:2px solid var(--detail-accent);outline-offset:3px}\n.dc-detail-page button{font-family:inherit;cursor:pointer}\n.dc-detail-hero{position:relative;isolation:isolate;overflow:hidden;border-radius:26px;background:#1b1b1d;color:#fff;min-width:0;box-shadow:0 14px 38px #0002}\n.dc-detail-backdrop{position:absolute;inset:0;overflow:hidden;z-index:-2;background:radial-gradient(ellipse at 12% 2%,#6c351b88,transparent 65%),linear-gradient(130deg,#45312d,#19191c 65%)}\n.dc-detail-backdrop img{position:absolute;width:100%;height:100%;object-fit:cover;filter:blur(42px) saturate(.95);transform:scale(1.24);opacity:0;transition:opacity .55s ease}\n.dc-detail-hero.dc-art-ready .dc-detail-backdrop img{opacity:.75}\n.dc-detail-hero::before{content:\"\";position:absolute;z-index:-1;inset:0;background:linear-gradient(90deg,#0d0d12a8 0%,#10101370 42%,#101013d4 100%),linear-gradient(0deg,#101014bc,transparent 72%);pointer-events:none}\n.dc-detail-hero-top{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:16px 22px 0}\n.dc-detail-back,.dc-detail-hero-chart{color:#fff!important;text-decoration:none!important;display:inline-flex;align-items:center;gap:9px;min-height:44px;font-size:12px;font-weight:750}\n.dc-detail-back{padding:0 11px 0 2px}.dc-detail-back i{font-size:15px}\n.dc-detail-hero-chart{padding:0 12px;border:1px solid #ffffff28;border-radius:999px;background:#10101324;white-space:nowrap}\n.dc-detail-hero-chart:hover,.dc-detail-back:hover{color:#ffd7bd!important}\n.dc-detail-hero-grid{display:grid;grid-template-columns:minmax(190px,275px) minmax(0,1fr);gap:clamp(24px,4vw,52px);align-items:center;padding:24px 32px 40px}\n.dc-detail-art{position:relative;aspect-ratio:1;width:100%;min-width:0;overflow:hidden;border-radius:12px;background:linear-gradient(135deg,#64524e,#262629);box-shadow:0 14px 35px #0007;display:flex;align-items:center;justify-content:center}\n.dc-detail-art i{font-size:52px;color:#ffffff60}\n.dc-detail-art-img{position:absolute;inset:0;display:block;width:100%;height:100%;object-fit:cover;opacity:0;transition:opacity .42s ease}\n.dc-detail-art-img.loaded{opacity:1}\n.dc-detail-identity{min-width:0;display:flex;flex-direction:column;align-items:flex-start;gap:10px}\n.dc-detail-eyebrow{font-size:11px;font-weight:800;text-transform:uppercase;letter-spacing:.18em;color:#ffb785;display:flex;align-items:center;gap:8px}\n.dc-detail-eyebrow::before{content:\"\";height:2px;width:20px;background:#ff9e5f;border-radius:2px}\n.dc-detail-title{margin:0!important;color:#fff!important;font-size:clamp(36px,5vw,74px)!important;font-weight:850!important;line-height:.99!important;letter-spacing:-.055em!important;overflow-wrap:anywhere;text-transform:none!important;max-width:100%;text-wrap:balance}\n.dc-detail-title.long{font-size:clamp(32px,4.3vw,58px)!important;line-height:1.03!important;letter-spacing:-.045em!important}\n.dc-detail-credit{font-size:clamp(16px,2vw,22px);font-weight:650;line-height:1.4;color:#f1f0f0}\n.dc-detail-credit a{color:#fff!important;text-decoration:none!important}.dc-detail-credit a:hover{text-decoration:underline!important}\n.dc-detail-release{color:#ffffffb0;font-size:13px;line-height:1.4;overflow-wrap:anywhere}\n.dc-detail-status{display:flex;flex-wrap:wrap;align-items:center;gap:8px;color:#fff;font-size:13px}\n.dc-detail-rank-chip{display:inline-flex;align-items:center;gap:6px;color:#fff!important;background:#ffffff13;border:1px solid #ffffff20;padding:7px 10px;border-radius:999px;text-decoration:none!important;font-weight:700}\n.dc-detail-rank-chip.live{background:#ff7d251c;border-color:#ff9e5f70;color:#ffd4b8!important}\n.dc-detail-rank-chip small{color:inherit;opacity:.85;font-size:11px;font-weight:550}\n.dc-detail-cert{display:flex;align-items:center;gap:12px;color:#fff;margin:3px 0;min-width:0}.dc-detail-cert[hidden]{display:none}\n.dc-detail-disc{width:46px;height:46px;flex:none;border-radius:50%;position:relative;background:repeating-radial-gradient(circle at center,#ffffff13 0 1px,#00000011 2px 3px,transparent 4px 5px),conic-gradient(from 35deg,#bd8428,#ffe6a4,#b07b24,#d7af58,#fff1b5,#bd8428);box-shadow:0 1px 5px #0007,inset 0 0 0 1px #ffffff26}\n.dc-detail-disc::after{content:\"\";position:absolute;width:30%;height:30%;top:35%;left:35%;border-radius:50%;background:radial-gradient(circle,#d5caba 0 15%,#494747 18% 100%);box-shadow:0 0 0 1px #fff4}\n.dc-detail-cert.platinum .dc-detail-disc,.dc-detail-cert.silver .dc-detail-disc{background:repeating-radial-gradient(circle,#ffffff16 0 1px,#00000016 2px 3px,transparent 4px 5px),conic-gradient(from 45deg,#84919c,#f2f7f9,#818996,#d5e0e5,#fff,#84919c)}\n.dc-detail-cert.diamond .dc-detail-disc{background:repeating-radial-gradient(circle,#ffffff20 0 1px,#00000016 2px 3px,transparent 4px 5px),conic-gradient(from 45deg,#85c4de,#e8f8ff,#96afcf,#e6f6ff,#b8e3f8,#85c4de)}\n.dc-detail-cert strong{display:block;font-size:17px;line-height:1.2;font-weight:800}.dc-detail-cert small{display:block;font-size:12px;color:#f4f1eeb5;margin-top:3px}\n.dc-detail-actions{display:flex;align-items:center;flex-wrap:wrap;gap:8px;margin-top:5px}\n.dc-detail-action{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:44px;padding:0 15px;border:1px solid #ffffff35;border-radius:999px;background:#ffffff13;color:#fff;font-weight:700;font-size:13px;transition:transform .16s,background .2s,border-color .2s}\n.dc-detail-action:hover{background:#ffffff25}.dc-detail-action:active{transform:scale(.96)}.dc-detail-action.active{background:#f47b20;border-color:#f47b20;color:#101012}\n.dc-detail-panel{border-radius:20px;border:1px solid var(--detail-line);background:var(--detail-panel);padding:22px;min-width:0;overflow:hidden}\n.dc-detail-panel-head{display:flex;justify-content:space-between;align-items:center;gap:16px;margin-bottom:16px;min-width:0}\n.dc-detail-panel h2{font-size:clamp(20px,2.6vw,26px);line-height:1.15;font-weight:850;letter-spacing:-.045em;text-transform:none!important;margin:0!important;color:var(--detail-ink)}\n.dc-detail-panel-note{margin:5px 0 0;color:var(--detail-sub);font-size:12px;line-height:1.45}\n.dc-detail-highlight-grid{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:12px}\n.dc-detail-highlight{min-width:0;border:1px solid var(--detail-line);border-radius:15px;padding:16px 18px;background:var(--detail-wash);display:flex;flex-direction:column;gap:5px;justify-content:center;min-height:110px;text-decoration:none!important;color:var(--detail-ink)!important}\n.dc-detail-highlight.peak{border-color:#f47b2060;background:linear-gradient(115deg,#f47b2018,transparent 90%),var(--detail-panel)}\n.dc-detail-highlight .dc-detail-metric-label{font-size:12px}\n.dc-detail-highlight strong{font-size:clamp(28px,4vw,45px);letter-spacing:-.06em;line-height:1;overflow-wrap:anywhere;font-weight:850}\n.dc-detail-highlight .dc-detail-date-value{font-size:clamp(22px,3.2vw,35px);letter-spacing:-.045em}\n.dc-detail-highlight.peak strong,.dc-detail-metric.accent strong{color:#c75d10}\nhtml.dark .dc-detail-highlight.peak strong,html.dark .dc-detail-metric.accent strong{color:#ff9f5a}\n.dc-detail-highlight small,.dc-detail-metric small{color:var(--detail-sub);font-size:11px;line-height:1.4;display:block}\n.dc-detail-highlight:hover{border-color:var(--detail-accent)}\n.dc-detail-metrics-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:1px;background:var(--detail-line);border:1px solid var(--detail-line);border-radius:14px;overflow:hidden}\n.dc-detail-metric{background:var(--detail-panel);padding:15px 13px;min-width:0;display:flex;flex-direction:column;gap:6px;min-height:88px;justify-content:center}\n.dc-detail-metric-label{font-size:11px;font-weight:700;color:var(--detail-sub);line-height:1.35}\n.dc-detail-metric strong{font-size:clamp(23px,2.8vw,32px);font-weight:840;line-height:1.05;letter-spacing:-.045em;color:var(--detail-ink);overflow-wrap:anywhere}\n.dc-detail-metric strong.dc-detail-compact-value{font-size:clamp(19px,2.2vw,26px)}\n.dc-detail-totals-grid{grid-template-columns:repeat(auto-fit,minmax(145px,1fr))}\n.dc-detail-totals-grid .dc-detail-metric{min-height:94px}\n.dc-detail-data-note{font-size:11px;color:var(--detail-sub);line-height:1.5;margin:12px 0 0}\n.dc-detail-chart-select{color:var(--detail-ink);border:1px solid var(--detail-line);background:var(--detail-wash);padding:10px 24px 10px 12px;border-radius:10px;font-size:12px;font-weight:700;min-height:44px;max-width:100%;font-family:inherit}\n.dc-detail-chart-select-label{display:flex;flex-direction:column;gap:4px;min-width:0;color:var(--detail-sub);font-size:10px;font-weight:650}\n.dc-detail-chart-top{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 15px}\n.dc-detail-chart-chip{font-size:11px;padding:5px 9px;border-radius:999px;background:var(--detail-wash);border:1px solid var(--detail-line);color:var(--detail-sub);font-weight:650;line-height:1.4}\n.dc-detail-chart-chip b{color:var(--detail-ink);font-weight:850}\n.dc-detail-tabs{display:flex;gap:5px;background:var(--detail-wash);border:1px solid var(--detail-line);border-radius:12px;padding:4px;margin-bottom:16px}\n.dc-detail-tab{min-width:0;flex:1;min-height:41px;border:1px solid transparent;border-radius:9px;white-space:nowrap;padding:8px 6px;font-size:12px;font-weight:750;background:transparent;color:var(--detail-sub);transition:background .17s,color .17s,transform .17s}\n.dc-detail-tab.active{background:var(--detail-panel);border-color:var(--detail-line);color:var(--detail-ink);box-shadow:0 2px 8px #0001}.dc-detail-tab.active::before{content:\"\";display:inline-block;width:6px;height:6px;border-radius:50%;background:var(--detail-accent);margin-right:6px;vertical-align:1px}\n.dc-detail-tab:active{transform:scale(.97)}\n.dc-detail-run-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(62px,1fr));gap:6px;min-width:0}\n.dc-detail-run-cell,.dc-detail-run-gap{display:flex;min-width:0;min-height:59px;align-items:center;justify-content:center;flex-direction:column;gap:4px;border-radius:9px;border:1px solid var(--detail-line);background:var(--detail-wash);color:var(--detail-ink)!important;text-decoration:none!important;padding:8px 3px;text-align:center;line-height:1.1}\n.dc-detail-run-cell strong{font-size:19px;line-height:1;font-weight:850;letter-spacing:-.045em}.dc-detail-run-cell time{font-size:9px;color:var(--detail-sub);font-weight:650;white-space:nowrap}\n.dc-detail-run-cell.rank-top10{border-color:#f47b2050;background:#f47b2015}.dc-detail-run-cell.rank-top10 strong{color:#c65e12}html.dark .dc-detail-run-cell.rank-top10 strong{color:#ffab70}\n.dc-detail-run-cell.rank-no1{background:#ff9b50;border-color:#ff9b50}.dc-detail-run-cell.rank-no1 strong,.dc-detail-run-cell.rank-no1 time{color:#241407!important}\n.dc-detail-run-cell:hover{border-color:var(--detail-accent);transform:translateY(-1px)}\n.dc-detail-run-gap{font-size:9px;color:var(--detail-sub)!important;gap:6px;border-style:dashed}.dc-detail-run-gap b{font-size:10px}\n.dc-detail-run-legend{display:flex;flex-wrap:wrap;align-items:center;gap:12px;margin:12px 0 0;color:var(--detail-sub);font-size:10px;line-height:1.45}\n.dc-detail-run-legend span{display:inline-flex;align-items:center;gap:5px}.dc-detail-run-legend i{height:9px;width:9px;border-radius:2px;background:var(--detail-wash);border:1px solid var(--detail-line)}.dc-detail-run-legend i.no1{background:#ff9b50;border-color:#ff9b50}.dc-detail-run-legend i.top10{background:#f47b202b;border-color:#f47b2088}\n.dc-detail-more{width:100%;margin:15px 0 0;min-height:44px;border-radius:10px;border:1px solid var(--detail-line);color:var(--detail-ink);background:var(--detail-wash);font-size:13px;font-weight:750}.dc-detail-more:hover{border-color:var(--detail-accent)}\n.dc-detail-empty{min-height:100px;padding:22px 12px;text-align:center;color:var(--detail-sub);font-size:13px;display:flex;align-items:center;justify-content:center;flex-direction:column;gap:10px;line-height:1.45}.dc-detail-empty i{color:var(--detail-accent)}\n.dc-detail-graph{min-width:0}.dc-detail-graph svg{width:100%;height:auto;display:block;overflow:visible;color:var(--detail-sub)}\n.dc-detail-graph svg text{font:600 12px system-ui,sans-serif;fill:currentColor}.dc-detail-graph .grid-line{stroke:var(--detail-line);stroke-width:1;stroke-dasharray:3 4}\n.dc-detail-graph .chart-line{stroke:var(--detail-accent);stroke-width:2.8;stroke-linecap:round;stroke-linejoin:round;fill:none;vector-effect:non-scaling-stroke}\n.dc-detail-graph .point{fill:var(--detail-accent);stroke:var(--detail-panel);stroke-width:2}.dc-detail-graph .selected-line{stroke:var(--detail-accent);stroke-dasharray:3 4;opacity:.65}\n.dc-detail-graph-caption{font-size:11px;color:var(--detail-sub);margin:0 0 12px;line-height:1.45}\n.dc-detail-graph-controls{display:grid;grid-template-columns:44px 1fr 44px;align-items:center;gap:8px;margin-top:12px}\n.dc-detail-graph-controls button{height:44px;border:1px solid var(--detail-line);background:var(--detail-wash);border-radius:10px;color:var(--detail-ink)}.dc-detail-graph-controls button:disabled{opacity:.35;cursor:default}\n.dc-detail-graph-readout{display:flex;justify-content:center;align-items:center;gap:10px;text-decoration:none!important;color:var(--detail-ink)!important;border-radius:10px;background:var(--detail-wash);min-width:0;min-height:44px;font-size:12px;font-weight:700;text-align:center}.dc-detail-graph-readout strong{font-size:20px;color:var(--detail-accent)}\n.dc-detail-history{width:100%;border-collapse:collapse;font-size:13px;table-layout:auto}.dc-detail-history th,.dc-detail-history td{text-align:left;border-bottom:1px solid var(--detail-line);padding:13px 8px;vertical-align:middle;white-space:nowrap}.dc-detail-history th{font-size:10px;color:var(--detail-sub);font-weight:750;text-transform:uppercase;letter-spacing:.035em}\n.dc-detail-history td:first-child a{display:flex;align-items:center;gap:6px;text-decoration:none!important;color:var(--detail-ink)!important;font-weight:700}.dc-detail-history td:last-child,.dc-detail-history th:last-child{text-align:right}.dc-detail-history .rank{font-weight:850;font-size:16px}.dc-detail-history .rank.no1{color:#c75d10}html.dark .dc-detail-history .rank.no1{color:#ff9f5a}\n.dc-detail-move.up{color:#198754}.dc-detail-move.down{color:#d94b4b}html.dark .dc-detail-move.up{color:#61c68d}html.dark .dc-detail-move.down{color:#ff9393}\n.dc-detail-track-summary,.dc-detail-artist-summary{grid-template-columns:repeat(3,minmax(0,1fr));margin-bottom:12px}\n.dc-detail-track-list{display:grid;gap:8px}.dc-detail-track-row{display:flex;align-items:center;gap:12px;min-width:0;padding:12px;border:1px solid var(--detail-line);border-radius:12px;background:var(--detail-panel)}\n.dc-detail-track-row .dc-detail-track-copy{flex:1;min-width:0}.dc-detail-track-title{font-size:15px;font-weight:800;color:var(--detail-ink)!important;text-decoration:none!important;line-height:1.3;overflow-wrap:anywhere;display:inline-block}.dc-detail-track-title:hover{color:var(--detail-accent)!important}\n.dc-detail-track-row small,.dc-detail-artist-row small{display:block;font-size:11px;color:var(--detail-sub);line-height:1.4;margin-top:4px;overflow-wrap:anywhere}\n.dc-detail-track-stat{text-align:right;flex:none;min-width:40px;font-size:11px;color:var(--detail-sub)}.dc-detail-track-stat b{display:block;font-size:20px;color:var(--detail-ink);letter-spacing:-.04em;font-weight:850}\n.dc-detail-track-toggle{width:44px;min-height:44px;flex:none;border-radius:9px;border:1px solid var(--detail-line);background:var(--detail-wash);color:var(--detail-ink)}.dc-detail-track-toggle[aria-expanded=\"true\"]{background:#f47b2017;border-color:#f47b2055;color:var(--detail-accent)}\n.dc-detail-track-body{border:1px solid var(--detail-line);border-radius:10px;padding:12px;margin-top:5px}\n.dc-detail-track-art{width:48px;aspect-ratio:1;flex:none;position:relative;background:var(--detail-wash);border-radius:7px;overflow:hidden;display:flex;align-items:center;justify-content:center;color:var(--detail-sub)}.dc-detail-track-art img{display:block;position:absolute;inset:0;width:100%;height:100%;object-fit:cover}\n.dc-detail-artist-row{display:grid;grid-template-columns:48px minmax(0,1fr) 66px 66px;gap:12px;align-items:center;border-bottom:1px solid var(--detail-line);padding:13px 0;color:var(--detail-ink)}.dc-detail-artist-row .dc-detail-track-copy{min-width:0}.dc-detail-artist-row .dc-detail-track-stat{text-align:center}\n.dc-detail-report{display:flex;justify-content:space-between;align-items:center;gap:16px;background:linear-gradient(120deg,#1b1b1d,#3d261d);border:1px solid #ffffff20;border-radius:17px;padding:22px 24px;color:#fff!important;text-decoration:none!important}.dc-detail-report small{display:block;font-size:11px;letter-spacing:.09em;text-transform:uppercase;color:#f4a66f;font-weight:700;margin-bottom:5px}.dc-detail-report strong{font-size:20px;letter-spacing:-.035em}.dc-detail-report span{font-size:13px;font-weight:750;white-space:nowrap}\n@media(max-width:700px){\n .dc-detail-page{gap:12px;padding-bottom:24px}\n .dc-detail-hero{border-radius:20px}.dc-detail-hero-top{padding:9px 13px 0}\n .dc-detail-hero-chart,.dc-detail-back{font-size:11px}.dc-detail-hero-chart{padding:0 9px;min-height:40px}\n .dc-detail-hero-grid{grid-template-columns:minmax(0,1fr);justify-items:center;gap:19px;padding:12px 15px 26px}\n .dc-detail-art{width:min(58vw,220px);border-radius:9px}\n .dc-detail-hero::before{background:linear-gradient(0deg,#101013ef 0%,#101013af 49%,#1010135c 100%)}.dc-detail-backdrop img{filter:blur(30px) saturate(.9)}\n .dc-detail-identity{align-items:center;text-align:center;width:100%;gap:7px}.dc-detail-eyebrow{font-size:10px;letter-spacing:.16em}.dc-detail-eyebrow::before{width:14px}\n .dc-detail-title{font-size:clamp(32px,8.8vw,49px)!important;line-height:1.01!important}.dc-detail-title.long{font-size:clamp(28px,7.7vw,41px)!important;line-height:1.07!important}\n .dc-detail-credit{font-size:17px}.dc-detail-release{font-size:12px}.dc-detail-status,.dc-detail-actions{justify-content:center}.dc-detail-cert{text-align:left}.dc-detail-disc{width:40px;height:40px}.dc-detail-action{min-height:44px;padding:0 14px}\n .dc-detail-panel{border-radius:17px;padding:15px 13px}.dc-detail-panel-head{margin-bottom:13px;gap:10px;align-items:flex-start}.dc-detail-panel h2{font-size:22px}\n .dc-detail-highlight-grid{gap:8px;margin-bottom:8px}.dc-detail-highlight{min-height:94px;padding:12px 10px;border-radius:12px}.dc-detail-highlight strong{font-size:34px}.dc-detail-highlight .dc-detail-date-value{font-size:20px;line-height:1.12;letter-spacing:-.045em}.dc-detail-highlight small{font-size:10px}\n .dc-detail-metrics-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.dc-detail-track-summary,.dc-detail-artist-summary{grid-template-columns:repeat(3,minmax(0,1fr))}\n .dc-detail-metric{padding:12px 10px;min-height:80px;gap:5px}.dc-detail-metric strong{font-size:26px}.dc-detail-metric strong.dc-detail-compact-value{font-size:21px}\n .dc-detail-chart-select{font-size:11px;max-width:155px;min-height:44px;padding:8px 22px 8px 9px}\n .dc-detail-run-grid{grid-template-columns:repeat(auto-fill,minmax(51px,1fr));gap:5px}.dc-detail-run-cell,.dc-detail-run-gap{min-height:54px;padding:7px 2px}.dc-detail-run-cell strong{font-size:18px}.dc-detail-run-cell time{font-size:8px}\n .dc-detail-history th,.dc-detail-history td{padding:11px 4px;font-size:11px}.dc-detail-history th{font-size:9px;letter-spacing:0}.dc-detail-history .rank{font-size:14px}\n .dc-detail-graph svg text{font-size:17px}.dc-detail-graph-readout{font-size:11px;gap:6px}\n .dc-detail-track-row{padding:10px 8px;gap:7px}.dc-detail-track-title{font-size:14px}.dc-detail-track-row small,.dc-detail-artist-row small{font-size:10px}\n .dc-detail-track-stat{min-width:34px;font-size:10px}.dc-detail-track-stat b{font-size:18px}.dc-detail-track-toggle{width:38px}\n .dc-detail-artist-row{grid-template-columns:40px minmax(0,1fr) 41px 43px;gap:8px;padding:12px 0}.dc-detail-artist-row .dc-detail-track-art{width:40px}.dc-detail-artist-row .dc-detail-track-title{font-size:13px}\n .dc-detail-report{border-radius:15px;padding:16px}.dc-detail-report strong{font-size:18px}.dc-detail-report span{font-size:11px}\n}\n@media(max-width:370px){.dc-detail-panel-head{flex-wrap:wrap}.dc-detail-chart-select{max-width:100%}.dc-detail-highlight .dc-detail-date-value{font-size:18px}.dc-detail-artist-row{grid-template-columns:34px minmax(0,1fr) 37px 39px;gap:5px}.dc-detail-artist-row .dc-detail-track-art{width:34px}.dc-detail-report{flex-wrap:wrap}}\n@media(prefers-reduced-motion:reduce){.dc-detail-page *{animation:none!important;transition:none!important;scroll-behavior:auto!important}}\n";
  document.head.appendChild(style);
}
function detailWeekDistance(a,b){return Math.round((Date.parse(a+'T00:00:00Z')-Date.parse(b+'T00:00:00Z'))/604800000)}
function detailRunInfo(data,slug,kind,id){
  const dates=[...(data?.dates||[])].sort(),runs=[];
  for(const date of dates){const e=(data.entriesByDate[date]||[]).find(x=>entitySlug(x,kind)===slug);if(e)runs.push({...e,date})}
  return detailSummarize(runs,id,dates);
}
function detailSummarize(runs,id,dates){
  const sorted=[...runs].sort((a,b)=>a.date.localeCompare(b.date));
  const peak=sorted.length?Math.min(...sorted.map(x=>Number(x.position)||999)):null;
  return {id,runs:sorted,dates:dates||sorted.map(x=>x.date),first:sorted[0],last:sorted.at(-1),peak,peakEntry:sorted.find(x=>Number(x.position)===peak),weeks:sorted.length,
    no1:sorted.filter(x=>Number(x.position)===1).length,top5:sorted.filter(x=>Number(x.position)<=5).length,top10:sorted.filter(x=>Number(x.position)<=10).length};
}
function detailValue(v){const s=String(v??'').trim();return s&&s!=='-'&&s!=='—'&&/\d/.test(s)?metricNumber(s):null}
function detailSum(runs,field){const valid=runs.map(r=>detailValue(r[field])).filter(v=>v!==null);return valid.length?valid.reduce((n,v)=>n+v,0):null}
function detailTotal(runs,totalField,weeklyField){for(let i=runs.length-1;i>=0;i--){const n=detailValue(runs[i][totalField]);if(n!==null)return n}return detailSum(runs,weeklyField)}
function detailNumber(n,streams=false){return n===null||n===undefined?'—':streams?fmtYecStreams(n):fmtNum(n)}
function detailMetric(label,value,note='',accent=false){
  const str=String(value??'—');
  return '<div class="dc-detail-metric'+(accent?' accent':'')+'"><span class="dc-detail-metric-label">'+esc(label)+'</span><strong class="'+(str.length>7?'dc-detail-compact-value':'')+'">'+esc(str)+'</strong>'+(note?'<small>'+esc(note)+'</small>':'')+'</div>';
}
function detailLink(path,label,cls=''){return '<a class="'+escAttr(cls)+'" href="'+appHref(path)+'" data-portal-link="'+escAttr(path)+'">'+label+'</a>'}
function detailStatus(info){
  if(!info.last)return '';
  const active=info.last.date===info.dates.at(-1),path=chartPath(info.id,info.last.date);
  return detailLink(path,'<strong>#'+Number(info.last.position)+'</strong> <small>'+esc(active?'Current position':('Last charted · '+fmtShort(info.last.date)))+'</small> <i class="fas fa-arrow-up-right-from-square" aria-hidden="true"></i>','dc-detail-rank-chip'+(active?' live':''));
}
function detailHero(found,kind,info){
  const title=String(found.name||''),credit=kind==='artist'?'':artistLink(found.artist||'');
  const back=kind==='artist'?'/artists':kind==='album'?'/chart/daegon-albums-100':'/chart/daegon-100';
  const backTitle=kind==='artist'?'All artists':kind==='album'?'Albums chart':'Daegon 100';
  const chartTitle=DC_DETAIL_CHARTS[info.id].title;
  const album=kind==='song'&&found.album&&found.album!=='-'&&found.album!=='—'&&found.album.toLowerCase()!=='single'?'<div class="dc-detail-release">From <strong>'+esc(found.album)+'</strong></div>':'';
  return '<section class="dc-detail-hero"><div class="dc-detail-backdrop" aria-hidden="true"></div>'+
    '<div class="dc-detail-hero-top">'+detailLink(back,'<i class="fas fa-arrow-left" aria-hidden="true"></i> '+esc(backTitle),'dc-detail-back')+
    detailLink(chartPath(info.id,info.dates.at(-1)),esc(chartTitle)+' <i class="fas fa-chevron-right" aria-hidden="true"></i>','dc-detail-hero-chart')+'</div>'+
    '<div class="dc-detail-hero-grid"><div class="dc-detail-art"><i class="fas '+iconFor(kind)+'" aria-hidden="true"></i></div>'+
    '<div class="dc-detail-identity"><div class="dc-detail-eyebrow">'+esc(labelFor(kind))+'</div>'+
    '<h1 class="dc-detail-title'+(title.length>37?' long':'')+'">'+esc(title)+'</h1>'+
    (credit?'<div class="dc-detail-credit">'+credit+'</div>':'')+album+
    '<div class="dc-detail-status">'+detailStatus(info)+'</div>'+
    (kind==='artist'?'':'<div class="dc-detail-cert" data-detail-cert hidden aria-live="polite"><div class="dc-detail-disc" aria-hidden="true"></div><div><strong data-cert-title></strong><small data-cert-units></small></div></div>')+
    '<div class="dc-detail-actions"><button type="button" class="dc-detail-action" data-detail-favorite="'+escAttr(kind+':'+title)+'" aria-pressed="false"><i class="far fa-star" aria-hidden="true"></i><span>Favorite</span></button>'+
    '<button type="button" class="dc-detail-action" data-detail-share><i class="fas fa-share-alt" aria-hidden="true"></i><span>Share</span></button></div></div></div></section>';
}
function detailHydrateHero(page,entry,kind){
  const hero=page.querySelector('.dc-detail-hero'),art=hero?.querySelector('.dc-detail-art'),back=hero?.querySelector('.dc-detail-backdrop');
  if(!art||!back)return;
  const artwork=window.DaegonArtwork;
  const request=artwork?artwork.resolve(entry,{kind},resolveImage):resolveImage(entry,{kind});
  Promise.resolve(request).then(url=>{
    if(!hero.isConnected||!/^https:\/\//i.test(String(url||'')))return;
    const img=new Image();img.alt=kind==='artist'?entry.name:'Artwork for '+entry.name;img.className='dc-detail-art-img';img.decoding='async';img.fetchPriority='high';
    img.onload=()=>{
      if(!hero.isConnected)return;
      img.classList.add('loaded');hero.classList.add('dc-art-ready');
      art.querySelector('i')?.remove();
      const bg=new Image();bg.alt='';bg.setAttribute('aria-hidden','true');bg.decoding='async';bg.src=url;back.appendChild(bg);
    };
    img.onerror=()=>img.remove();img.src=url;art.appendChild(img);
  }).catch(()=>{});
}
function detailBindActions(page,title){
  const fav=page.querySelector('[data-detail-favorite]'),share=page.querySelector('[data-detail-share]');
  if(fav){
    const key='dc:fav:'+fav.dataset.detailFavorite;
    const sync=()=>{let on=false;try{on=localStorage.getItem(key)==='1'}catch{}fav.classList.toggle('active',on);fav.setAttribute('aria-pressed',String(on));fav.innerHTML='<i class="'+(on?'fas':'far')+' fa-star" aria-hidden="true"></i><span>'+(on?'Saved':'Favorite')+'</span>'};
    sync();fav.onclick=()=>{try{localStorage.setItem(key,localStorage.getItem(key)==='1'?'0':'1')}catch{}sync()};
  }
  if(share)share.onclick=async()=>{
    try{
      if(navigator.share){await navigator.share({title,url:location.href});return}
      if(navigator.clipboard?.writeText)await navigator.clipboard.writeText(location.href);
      else{const input=document.createElement('textarea');input.value=location.href;input.style.position='fixed';input.style.opacity='0';document.body.appendChild(input);input.select();const ok=document.execCommand('copy');input.remove();if(!ok)throw Error('Copy unavailable')}
      share.querySelector('span').textContent='Link copied';setTimeout(()=>{if(share.isConnected)share.querySelector('span').textContent='Share'},2200);
    }catch(e){if(e?.name!=='AbortError'){share.querySelector('span').textContent='Try again';setTimeout(()=>{if(share.isConnected)share.querySelector('span').textContent='Share'},2200)}}
  };
}
function detailOverview(info){
  const peak=info.peakEntry,first=info.first;
  const highlight=(label,display,sub,entry,cls='')=>{
    const inner='<span class="dc-detail-metric-label">'+esc(label)+'</span><strong class="'+(cls==='date'?'dc-detail-date-value':'')+'">'+esc(display)+'</strong><small>'+esc(sub)+'</small>';
    return entry?detailLink(chartPath(info.id,entry.date),inner,'dc-detail-highlight '+cls):'<div class="dc-detail-highlight '+cls+'">'+inner+'</div>';
  };
  return '<section class="dc-detail-panel"><div class="dc-detail-panel-head"><div><h2>Chart performance</h2><p class="dc-detail-panel-note">'+esc(DC_DETAIL_CHARTS[info.id].title)+'</p></div></div>'+
    '<div class="dc-detail-highlight-grid">'+highlight('Peak position',info.peak===null?'—':'#'+info.peak,peak?'First reached '+fmtShort(peak.date):'No chart entry',peak,'peak')+
    highlight('Chart debut',first?fmtShort(first.date):'—',first?'Entered at #'+first.position:'No chart entry',first,'date')+'</div>'+
    '<div class="dc-detail-metrics-grid">'+detailMetric('Weeks on chart',fmtNum(info.weeks))+detailMetric('Weeks at No. 1',fmtNum(info.no1),'',info.no1>0)+detailMetric('Weeks in top 5',fmtNum(info.top5))+detailMetric('Weeks in top 10',fmtNum(info.top10))+'</div></section>';
}
function detailSetCert(page,cert,units){
  const box=page.querySelector('[data-detail-cert]');if(!box)return;
  if(!cert){box.hidden=true;return}
  const name=String(cert);box.classList.remove('gold','platinum','diamond','silver');
  box.classList.add(/diamond/i.test(name)?'diamond':/platinum/i.test(name)?'platinum':/silver/i.test(name)?'silver':'gold');
  box.querySelector('[data-cert-title]').textContent=name;
  box.querySelector('[data-cert-units]').textContent=units===null?'Daegon certification':fmtNum(units)+' total units';
  box.hidden=false;
}
function detailTotalsPanel(kind){
  return '<section class="dc-detail-panel"><div class="dc-detail-panel-head"><div><h2>Consumption totals</h2><p class="dc-detail-panel-note">Cumulative figures in the Daegon chart archive</p></div></div><div class="dc-detail-metrics-grid dc-detail-totals-grid" data-detail-totals aria-live="polite">'+detailMetric(kind==='song'?'Total points':'Total units','…','Loading totals')+detailMetric('Sales','…')+detailMetric('Streams','…')+'</div><p class="dc-detail-data-note" data-detail-total-note>Totals reflect available chart records, not global consumption.</p></section>';
}
function detailOfficialTotals(runs,kind){
  const units=detailTotal(runs,'totalUnits','units'),points=kind==='song'?detailSum(runs,'points'):null;
  const reportedCert=[...runs].reverse().map(e=>String(e.certification??'').trim()).find(v=>v&&v!=='-'&&v!=='—'&&v!=='0'&&v.toLowerCase()!=='none');
  let cert='';
  if(kind!=='artist'){
    const calculated=units!==null&&typeof certification==='function'?certification(units,kind):'';
    // Source certifications are often icons (e.g. 💿💿). Translate them into readable tiers.
    if(reportedCert&&/[A-Za-z]/.test(reportedCert))cert=reportedCert;
    else if(reportedCert){
      const diamonds=(reportedCert.match(/💎/gu)||[]).length,discs=(reportedCert.match(/💿/gu)||[]).length;
      cert=calculated||(diamonds?(diamonds>1?diamonds+'x ':'')+'Diamond':discs?(discs>1?discs+'x ':'')+'Platinum':reportedCert.includes('📀')?'Gold':reportedCert.includes('🥈')?'Silver':reportedCert);
    }else cert=calculated;
  }
  return {units,points,cert,sales:detailTotal(runs,'totalSales','sales'),streams:detailTotal(runs,'totalStreams','streams')};
}
function detailEmpty(text,icon='fa-circle-info'){return '<div class="dc-detail-empty"><i class="fas '+icon+'" aria-hidden="true"></i><span>'+esc(text)+'</span></div>'}
function detailRunCells(info,limit){
  const runs=info.runs.slice(-limit),dates=new Set(info.dates||[]);let html='';
  for(let i=0;i<runs.length;i++){
    const r=runs[i];
    if(i){
      const prev=runs[i-1],gap=detailWeekDistance(r.date,prev.date)-1;
      if(gap>0){
        let out=0,missing=0;const start=Date.parse(prev.date+'T00:00:00Z');
        for(let j=1;j<=gap;j++){const d=new Date(start+j*604800000).toISOString().slice(0,10);if(dates.has(d))out++;else missing++}
        if(out)html+='<span class="dc-detail-run-gap" title="'+out+' published week'+(out===1?'':'s')+' outside chart"><b>OUT</b><span>'+out+' wk'+(out===1?'':'s')+'</span></span>';
        if(missing)html+='<span class="dc-detail-run-gap" title="'+missing+' week'+(missing===1?'':'s')+' unavailable in archive"><b>GAP</b><span>'+missing+' wk'+(missing===1?'':'s')+'</span></span>';
      }
    }
    const pos=Number(r.position),cls=pos===1?' rank-no1':pos<=10?' rank-top10':'';
    html+=detailLink(chartPath(info.id,r.date),'<strong>'+pos+'</strong><time datetime="'+escAttr(r.date)+'">'+esc(r.date.slice(8,10)+'/'+r.date.slice(5,7)+'/'+r.date.slice(2,4))+'</time>','dc-detail-run-cell'+cls);
  }
  return '<div class="dc-detail-run-grid">'+html+'</div>';
}
function detailChartLegend(){return '<div class="dc-detail-run-legend"><span><i class="no1"></i>No. 1</span><span><i class="top10"></i>Top 10</span><span><i></i>Charted</span><span>OUT = off chart · GAP = missing archive</span></div>'}
function detailMove(r,i,runs,dates){
  if(!i)return {text:'NEW',cls:''};
  const p=runs[i-1],gap=detailWeekDistance(r.date,p.date);
  if(gap!==1)return {text:dates.has(new Date(Date.parse(r.date+'T00:00:00Z')-604800000).toISOString().slice(0,10))?'RE':'—',cls:''};
  const n=Number(p.position)-Number(r.position);return {text:n>0?'↑ '+n:n<0?'↓ '+Math.abs(n):'—',cls:n>0?' up':n<0?' down':''};
}
function detailHistoryRows(info,limit){
  const def=DC_DETAIL_CHARTS[info.id],dates=new Set(info.dates||[]),rows=info.runs.map((r,i)=>({r,i})).reverse().slice(0,limit);
  return '<table class="dc-detail-history"><thead><tr><th>Chart week</th><th>Rank</th><th>Move</th><th>'+esc(def.metric)+'</th></tr></thead><tbody>'+rows.map(({r,i})=>{
    const move=detailMove(r,i,info.runs,dates),value=info.officialPending?null:detailValue(r[def.field]),streams=['streams','audience'].includes(def.field);
    return '<tr><td>'+detailLink(chartPath(info.id,r.date),esc(fmtShort(r.date))+' <i class="fas fa-chevron-right" aria-hidden="true"></i>')+'</td><td class="rank'+(Number(r.position)===1?' no1':'')+'">#'+Number(r.position)+'</td><td class="dc-detail-move'+move.cls+'">'+esc(move.text)+'</td><td>'+esc(detailNumber(value,streams))+'</td></tr>';
  }).join('')+'</tbody></table>';
}
function detailGraph(info,selected){
  const rows=info.runs,def=DC_DETAIL_CHARTS[info.id],width=680,height=244,left=48,right=16,top=18,bottom=34;
  const start=Date.parse(rows[0].date+'T00:00:00Z'),end=Date.parse(rows.at(-1).date+'T00:00:00Z'),span=Math.max(1,end-start),plotW=width-left-right,plotH=height-top-bottom;
  const X=r=>rows.length===1?left+plotW/2:left+(Date.parse(r.date+'T00:00:00Z')-start)/span*plotW;
  const Y=r=>top+(Number(r.position)-1)/(def.size-1)*plotH;
  const p=rows[Math.max(0,Math.min(rows.length-1,selected))],x=X(p),y=Y(p);
  let path='';rows.forEach((r,i)=>{path+=(i&&detailWeekDistance(r.date,rows[i-1].date)===1?'L':'M')+X(r).toFixed(2)+' '+Y(r).toFixed(2)+' '});
  const ticks=[1,10,...(def.size===100?[25,50,75]:def.size===50?[25]:[20,30]),def.size];
  const labels=[...new Set(ticks)].sort((a,b)=>a-b).map(rank=>{const yy=Y({position:rank});return '<line class="grid-line" x1="'+left+'" x2="'+(width-right)+'" y1="'+yy+'" y2="'+yy+'"/><text x="'+(left-8)+'" y="'+(yy+4)+'" text-anchor="end">#'+rank+'</text>'}).join('');
  const dates='<text x="'+left+'" y="'+(height-6)+'">'+esc(fmtShort(rows[0].date))+'</text>'+(rows.length>1?'<text x="'+(width-right)+'" text-anchor="end" y="'+(height-6)+'">'+esc(fmtShort(rows.at(-1).date))+'</text>':'');
  const singles=rows.map((r,i)=>((!i||detailWeekDistance(r.date,rows[i-1].date)>1)&&(!rows[i+1]||detailWeekDistance(rows[i+1].date,r.date)>1))?'<circle cx="'+X(r)+'" cy="'+Y(r)+'" r="3" fill="var(--detail-accent)"/>':'').join('');
  return '<div class="dc-detail-graph" data-detail-graph><p class="dc-detail-graph-caption">No. 1 is at the top. Gaps indicate weeks outside the chart or unavailable in the archive.</p><svg viewBox="0 0 '+width+' '+height+'" role="img" aria-label="'+escAttr(def.title+' rank over time')+'" data-detail-graph-svg>'+labels+'<path class="chart-line" d="'+path+'"/>'+singles+'<line class="selected-line" x1="'+x+'" x2="'+x+'" y1="'+top+'" y2="'+(height-bottom)+'"/><circle class="point" cx="'+x+'" cy="'+y+'" r="6"/>'+dates+'</svg>'+
    '<div class="dc-detail-graph-controls"><button type="button" data-graph-prev aria-label="Previous chart week" '+(selected===0?'disabled':'')+'><i class="fas fa-chevron-left" aria-hidden="true"></i></button>'+
    detailLink(chartPath(info.id,p.date),'<span>'+esc(fmtShort(p.date))+'</span><strong>#'+p.position+'</strong> <i class="fas fa-arrow-up-right-from-square" aria-hidden="true"></i>','dc-detail-graph-readout')+
    '<button type="button" data-graph-next aria-label="Next chart week" '+(selected===rows.length-1?'disabled':'')+'><i class="fas fa-chevron-right" aria-hidden="true"></i></button></div></div>';
}
function detailTrajectoryPanel(ids){
  return '<section class="dc-detail-panel" data-detail-trajectory><div class="dc-detail-panel-head"><div><h2>Trajectory</h2><p class="dc-detail-panel-note">Explore the weekly chart history</p></div>'+
    (ids.length>1?'<label class="dc-detail-chart-select-label">Chart<select class="dc-detail-chart-select" data-detail-chart-select aria-label="Select chart">'+ids.map(id=>'<option value="'+id+'">'+esc(DC_DETAIL_CHARTS[id].title)+'</option>').join('')+'</select></label>':'')+
    '</div><div class="dc-detail-chart-top" data-detail-run-summary></div><div class="dc-detail-tabs" role="group" aria-label="Chart history view"><button type="button" data-detail-tab="run" class="dc-detail-tab active" aria-pressed="true">Chart run</button><button type="button" data-detail-tab="graph" class="dc-detail-tab" aria-pressed="false">Graph</button><button type="button" data-detail-tab="history" class="dc-detail-tab" aria-pressed="false">History</button></div><div data-detail-run-content aria-live="polite"></div></section>';
}
function detailBindTrajectory(page,ids,lookup,ensure){
  const panel=page.querySelector('[data-detail-trajectory]');let selected=ids[0],tab='run',runLimit=60,historyLimit=16,graphIndex=null;
  const summary=panel.querySelector('[data-detail-run-summary]'),content=panel.querySelector('[data-detail-run-content]');
  const draw=()=>{
    if(!page.isConnected)return;
    const result=lookup(selected),info=result?.info;
    panel.querySelectorAll('[data-detail-tab]').forEach(b=>{const on=b.dataset.detailTab===tab;b.classList.toggle('active',on);b.setAttribute('aria-pressed',String(on))});
    if(!result||result.status==='loading'){summary.innerHTML='';content.innerHTML=detailEmpty('Loading '+DC_DETAIL_CHARTS[selected].title+'…','fa-circle-notch fa-spin');return}
    if(result.status==='error'){summary.innerHTML='';content.innerHTML=detailEmpty('Could not load this chart.')+'<button class="dc-detail-more" type="button" data-detail-retry>Try again</button>';content.querySelector('[data-detail-retry]').onclick=()=>ensure(selected,true);return}
    if(!info?.runs.length){summary.innerHTML='';content.innerHTML=detailEmpty('No archived entries on this chart.');return}
    summary.innerHTML=[['Peak','#'+info.peak],['Weeks',info.weeks],['No. 1',info.no1],['Top 5',info.top5],['Top 10',info.top10]].map(([l,v])=>'<span class="dc-detail-chart-chip">'+l+' <b>'+v+'</b></span>').join('');
    if(tab==='run'){
      content.innerHTML=detailRunCells(info,runLimit)+detailChartLegend()+(info.runs.length>runLimit?'<button type="button" class="dc-detail-more" data-detail-run-more>Show '+Math.min(60,info.runs.length-runLimit)+' earlier weeks ('+Math.min(runLimit,info.runs.length)+' of '+info.runs.length+')</button>':'');
      const b=content.querySelector('[data-detail-run-more]');if(b)b.onclick=()=>{runLimit+=60;draw()};
    }else if(tab==='history'){
      content.innerHTML=detailHistoryRows(info,historyLimit)+(info.runs.length>historyLimit?'<button type="button" class="dc-detail-more" data-detail-history-more>Show older weeks</button>':'');
      const b=content.querySelector('[data-detail-history-more]');if(b)b.onclick=()=>{historyLimit+=16;draw()};
    }else{
      if(graphIndex===null)graphIndex=info.runs.length-1;
      graphIndex=Math.max(0,Math.min(info.runs.length-1,graphIndex));
      content.innerHTML=detailGraph(info,graphIndex);
      content.querySelector('[data-graph-prev]').onclick=()=>{graphIndex--;draw()};
      content.querySelector('[data-graph-next]').onclick=()=>{graphIndex++;draw()};
      content.querySelector('[data-detail-graph-svg]').addEventListener('click',e=>{
        const svg=e.currentTarget,box=svg.getBoundingClientRect(),u=Math.max(0,Math.min(1,((e.clientX-box.left)/Math.max(1,box.width)*680-48)/616));
        const a=Date.parse(info.first.date),b=Date.parse(info.last.date),target=a+(b-a)*u;
        let best=0,delta=Infinity;info.runs.forEach((r,i)=>{const d=Math.abs(Date.parse(r.date)-target);if(d<delta){delta=d;best=i}});graphIndex=best;draw();
      });
    }
    bindLinks();
  };
  panel.querySelectorAll('[data-detail-tab]').forEach(b=>b.onclick=()=>{tab=b.dataset.detailTab;draw()});
  const select=panel.querySelector('[data-detail-chart-select]');if(select)select.onchange=()=>{selected=select.value;runLimit=60;historyLimit=16;graphIndex=null;draw();ensure(selected)};
  draw();return draw;
}
function detailMount(kind,found,info,ids,extra){
  ensureDetailStyle();setMode(true);
  portalEl.innerHTML=shellHtml('<main class="dc-detail-page">'+detailHero(found,kind,info)+detailOverview(info)+detailTotalsPanel(kind)+detailTrajectoryPanel(ids)+(extra||'')+'</main>');
  const page=portalEl.querySelector('.dc-detail-page');
  setMeta(kind==='artist'?found.name+' - chart history':found.name+' - '+(found.artist||''),found.name+' chart history on Daegon Charts.',entityPath(found,kind));
  bindLinks();detailBindActions(page,found.name);detailHydrateHero(page,found,kind);return page;
}
function detailAlbumTracks(data,found){
  const tracks=new Map(),albumKey=slugify(found.name),artistKey=slugify(found.artist);
  for(const date of data.dates||[])for(const e of data.entriesByDate[date]||[]){
    if(!e.album||slugify(e.album)!==albumKey||slugify(e.artist)!==artistKey)continue;
    const k=itemKey(e);let track=tracks.get(k);if(!track){track={...e,runs:[]};tracks.set(k,track)}track.runs.push({...e,date});
  }
  return [...tracks.values()].map(t=>({...t,info:detailSummarize(t.runs,'songs',data.dates)})).sort((a,b)=>a.info.first.date.localeCompare(b.info.first.date)||a.info.peak-b.info.peak||a.name.localeCompare(b.name));
}
function detailDrawAlbumTracks(page,tracks){
  const host=page.querySelector('[data-detail-album-tracks]');if(!host)return;let limit=10;const expanded=new Set(),draw=()=>{
    if(!host.isConnected)return;
    if(!tracks.length){host.innerHTML='<div class="dc-detail-panel-head"><h2>Charted tracks</h2></div>'+detailEmpty('No tracks from this album appear in the Daegon 100 archive.');return}
    host.innerHTML='<div class="dc-detail-panel-head"><div><h2>Charted tracks</h2><p class="dc-detail-panel-note">Songs from this album on the Daegon 100</p></div></div>'+
      '<div class="dc-detail-metrics-grid dc-detail-track-summary">'+detailMetric('Entries',tracks.length)+detailMetric('No. 1 hits',tracks.filter(t=>t.info.peak===1).length)+detailMetric('Top 10 hits',tracks.filter(t=>t.info.peak<=10).length)+'</div><div class="dc-detail-track-list">'+tracks.slice(0,limit).map((t,i)=>{
        const open=expanded.has(i),z=t.info;
        return '<div><div class="dc-detail-track-row"><div class="dc-detail-track-copy">'+detailLink(entityPath(t,'song'),esc(t.name),'dc-detail-track-title')+'<small>Debut '+esc(fmtShort(z.first.date))+' · Peak '+esc(fmtShort(z.peakEntry.date))+(z.no1?' · '+z.no1+' weeks at No. 1':'')+'</small></div>'+
          '<div class="dc-detail-track-stat"><b>#'+z.peak+'</b>Peak</div><div class="dc-detail-track-stat"><b>'+z.weeks+'</b>Weeks</div><button type="button" class="dc-detail-track-toggle" data-track-expand="'+i+'" aria-label="Chart run for '+escAttr(t.name)+'" aria-expanded="'+open+'"><i class="fas fa-chevron-'+(open?'up':'down')+'" aria-hidden="true"></i></button></div>'+
          (open?'<div class="dc-detail-track-body">'+detailRunCells(z,z.runs.length)+detailChartLegend()+'</div>':'')+'</div>';
      }).join('')+'</div>'+(tracks.length>limit?'<button type="button" class="dc-detail-more" data-detail-tracks-more>Show more tracks ('+Math.min(limit,tracks.length)+' of '+tracks.length+')</button>':'');
    host.querySelectorAll('[data-track-expand]').forEach(b=>b.onclick=()=>{const i=Number(b.dataset.trackExpand);expanded.has(i)?expanded.delete(i):expanded.add(i);draw()});
    const more=host.querySelector('[data-detail-tracks-more]');if(more)more.onclick=()=>{limit+=10;draw()};bindLinks();
  };draw();
}
async function renderItemDetailExact(kind,slug,found,primaryData){
  const routeStamp=routeEpoch,ids=kind==='song'?['songs','streamingSongs','digitalSongsSales','radioSongs']:['albums','topStreamingAlbums','topAlbumSales'];
  const primary=detailRunInfo(primaryData,slug,kind,ids[0]);primary.officialPending=true;
  const entry={...found,...primary.last,album:primary.last?.album||found.album||''};
  const results=new Map([[ids[0],{status:'ready',info:primary}]]),jobs=new Map();let official=null,officialDone=false;
  const extra=kind==='album'?'<section class="dc-detail-panel" data-detail-album-tracks><div class="dc-detail-panel-head"><h2>Charted tracks</h2></div>'+detailEmpty('Loading tracks…','fa-circle-notch fa-spin')+'</section>':'';
  const page=detailMount(kind,entry,primary,ids,extra);
  // The published running total is already present in the primary sheet; show the award immediately.
  const rawTotal=primary.runs.some(r=>detailValue(r.totalUnits)!==null);
  if(rawTotal){const initial=detailOfficialTotals(primary.runs,kind);detailSetCert(page,initial.cert,initial.units)}
  const live=()=>routeStamp===routeEpoch&&page.isConnected;
  const pendingValue=(id,field,streams=false)=>{
    const result=results.get(id);if(!result||result.status==='loading')return '…';
    if(result.status!=='ready')return '—';
    return detailNumber(detailSum(result.info.runs,field),streams);
  };
  const updateTotals=()=>{
    if(!live())return;
    const v=official,units=officialDone?detailNumber(v?.units):'…',points=officialDone?detailNumber(v?.points):'…';
    const required=kind==='song'?['streamingSongs','digitalSongsSales','radioSongs']:['topStreamingAlbums','topAlbumSales'];
    const status=required.some(id=>results.get(id)?.status==='error')||officialDone&&!official;
    page.querySelector('[data-detail-totals]').innerHTML=(kind==='song'?detailMetric('Total points',points,'Sum of published weekly points',true):'')+
      detailMetric('Total units',units,'Published cumulative units',kind==='album')+
      detailMetric('Sales',pendingValue(kind==='song'?'digitalSongsSales':'topAlbumSales','sales'),'Charted weeks only')+
      detailMetric('Streams',pendingValue(kind==='song'?'streamingSongs':'topStreamingAlbums','streams',true),'Charted weeks only')+
      (kind==='song'?detailMetric('Radio audience',pendingValue('radioSongs','audience',true),'Sum of weekly audience'):'');
    page.querySelector('[data-detail-total-note]').textContent=status?'Some totals could not be loaded. Select the affected chart in Trajectory to retry.':'Sales, streams and radio audience use the component chart records; totals reflect charted weeks, not global consumption.';
    if(official)detailSetCert(page,official.cert,official.units);
  };
  let refresh=()=>{};
  function ensure(id,retry=false){
    if(results.get(id)?.status==='ready'||jobs.has(id))return jobs.get(id)||Promise.resolve();
    if(results.get(id)?.status==='error'&&!retry)return Promise.resolve();
    results.set(id,{status:'loading'});refresh();updateTotals();
    const job=loadWeekly(id).then(data=>{results.set(id,{status:'ready',info:detailRunInfo(data,slug,kind,id)})}).catch(()=>{results.set(id,{status:'error'})}).finally(()=>{jobs.delete(id);if(live()){refresh();updateTotals()}});
    jobs.set(id,job);return job;
  }
  refresh=detailBindTrajectory(page,ids,id=>results.get(id),ensure);updateTotals();
  requestAnimationFrame(()=>requestAnimationFrame(()=>{
    if(!live())return;
    loadOfficialPeriodWeekly(ids[0]).then(data=>{
      const source=detailRunInfo(data,slug,kind,ids[0]).runs;
      official=detailOfficialTotals(source,kind);
      const byDate=new Map(source.map(r=>[r.date,r]));
      for(const r of primary.runs){const original=byDate.get(r.date);r.points=original?.points??'';r.units=original?.units??''}
      primary.officialPending=false;
    }).catch(()=>{}).finally(()=>{officialDone=true;updateTotals();if(live())refresh()});
    ids.slice(1).forEach(id=>ensure(id));
    if(kind==='album')loadWeekly('songs').then(data=>{if(live())detailDrawAlbumTracks(page,detailAlbumTracks(data,entry))}).catch(()=>{if(live())page.querySelector('[data-detail-album-tracks]').innerHTML='<div class="dc-detail-panel-head"><h2>Charted tracks</h2></div>'+detailEmpty('Could not load track history.')});
  }));
}
async function renderArtistDetailExact(slug,found,primaryData){
  const stamp=routeEpoch,id='artists',artistName=found.name,primary=detailRunInfo(primaryData,slug,'artist',id);primary.officialPending=true;
  const defs=[['songs','song'],['albums','album'],['streamingSongs','song'],['digitalSongsSales','song'],['radioSongs','song'],['topStreamingAlbums','album'],['topAlbumSales','album']];
  const extra='<section class="dc-detail-panel" data-detail-artist-catalog><div class="dc-detail-panel-head"><div><h2>Chart history</h2><p class="dc-detail-panel-note">Songs and albums ranked by their highest position</p></div><label class="dc-detail-chart-select-label">Chart<select class="dc-detail-chart-select" data-artist-select aria-label="Artist catalog chart">'+defs.map(([x])=>'<option value="'+x+'">'+esc(DC_DETAIL_CHARTS[x].title)+'</option>').join('')+'</select></label></div><div data-artist-catalog-body aria-live="polite">'+detailEmpty('Loading chart entries…','fa-circle-notch fa-spin')+'</div></section>'+
    detailLink('/year-end/2026?artist='+encodeURIComponent(artistName),'<div><small>Year in Motion 2026</small><strong>Artist Report 2026</strong></div><span>View report <i class="fas fa-arrow-right" aria-hidden="true"></i></span>','dc-detail-report');
  const page=detailMount('artist',found,primary,[id],extra),live=()=>stamp===routeEpoch&&page.isConnected;
  const refreshTrajectory=detailBindTrajectory(page,[id],()=>({status:'ready',info:primary}),()=>{});
  let active='songs',limit=10;const groups=new Map(),pending=new Map();
  let credits=null,creditJob=null;
  const body=page.querySelector('[data-artist-catalog-body]');
  function build(data,chartId,catalog){
    const kind=defs.find(x=>x[0]===chartId)[1],map=new Map(),target=creditNorm(artistName);
    for(const date of data.dates||[])for(const e of data.entriesByDate[date]||[]){
      const main=creditNorm(e.artist||'')===target,apple=kind==='song'&&catalog?appleCreditForEntry(e,artistName,catalog,date):null;
      const collaborator=!!apple&&!main&&(apple.collaborators||[]).some(n=>creditNorm(n)===target);
      if(!main&&!collaborator)continue;
      const k=itemKey(e);let x=map.get(k);if(!x){x={...e,apple,kind,first:date,peakDate:date,weeks:0,peak:Infinity,no1:0};map.set(k,x)}
      if(!x.apple&&apple)x.apple=apple;
      const p=Number(e.position)||999;x.weeks++;if(p<x.peak){x.peak=p;x.peakDate=date}if(p===1)x.no1++;
    }
    return [...map.values()].sort((a,b)=>a.peak-b.peak||b.weeks-a.weeks||a.name.localeCompare(b.name));
  }
  function draw(){
    if(!live())return;
    const group=groups.get(active);
    if(!group||group.status==='loading'){body.innerHTML=detailEmpty('Loading '+DC_DETAIL_CHARTS[active].title+'…','fa-circle-notch fa-spin');return}
    if(group.status==='error'){body.innerHTML=detailEmpty('Could not load chart history.')+'<button type="button" class="dc-detail-more" data-artist-retry>Try again</button>';body.querySelector('[data-artist-retry]').onclick=()=>ensure(active,true);return}
    const items=group.items;
    body.innerHTML='<div class="dc-detail-metrics-grid dc-detail-artist-summary">'+detailMetric('No. 1 hits',items.filter(x=>x.peak===1).length,'',true)+detailMetric('Charted titles',items.length)+detailMetric('Top 10 hits',items.filter(x=>x.peak<=10).length)+'</div>'+
      (items.length?items.slice(0,limit).map(e=>{
        const kind=e.kind,credit=kind==='song'?appleCreditText(e.artist,e.apple):portalArtist(e.artist);
        return '<div class="dc-detail-artist-row"><div class="dc-detail-track-art" data-portal-image data-kind="'+kind+'" data-name="'+escAttr(e.name)+'" data-artist="'+escAttr(e.artist)+'" data-album="'+escAttr(e.album||'')+'"><i class="fas '+iconFor(kind)+'" aria-hidden="true"></i></div>'+
          '<div class="dc-detail-track-copy">'+detailLink(entityPath(e,kind),esc(e.name),'dc-detail-track-title')+'<small>'+esc(credit)+' · Debut '+esc(fmtShort(e.first))+'<br>Peak '+esc(fmtShort(e.peakDate))+(e.no1?' · '+e.no1+' weeks at No. 1':'')+'</small></div>'+
          '<div class="dc-detail-track-stat"><b>#'+e.peak+'</b>Peak</div><div class="dc-detail-track-stat"><b>'+e.weeks+'</b>Weeks</div></div>';
      }).join(''):detailEmpty('No archived titles on this chart.'))+(items.length>limit?'<button type="button" class="dc-detail-more" data-catalog-more>Show more ('+Math.min(limit,items.length)+' of '+items.length+')</button>':'');
    const more=body.querySelector('[data-catalog-more]');if(more)more.onclick=()=>{limit+=10;draw()};
    bindLinks();hydratePortalImages();
  }
  function ensure(chartId,retry=false){
    if(groups.get(chartId)?.status==='ready'||pending.has(chartId))return pending.get(chartId)||Promise.resolve();
    if(groups.get(chartId)?.status==='error'&&!retry)return Promise.resolve();
    groups.set(chartId,{status:'loading'});draw();
    const job=loadWeekly(chartId).then(data=>{
      groups.set(chartId,{status:'ready',data,items:build(data,chartId,credits)});draw();
      if(defs.find(x=>x[0]===chartId)[1]==='song'&&credits===null){
        if(!creditJob)creditJob=loadAppleArtistCreditCatalog(artistName).then(v=>{credits=v||[];if(credits.length){for(const [key,group] of groups)if(group.status==='ready'&&defs.find(x=>x[0]===key)[1]==='song')group.items=build(group.data,key,credits);draw()}}).catch(()=>{credits=[]});
      }
    }).catch(()=>{groups.set(chartId,{status:'error'});draw()}).finally(()=>pending.delete(chartId));pending.set(chartId,job);return job;
  }
  page.querySelector('[data-artist-select]').onchange=e=>{active=e.target.value;limit=10;draw();ensure(active)};
  requestAnimationFrame(()=>requestAnimationFrame(()=>{
    if(!live())return;
    ensure(active);
    loadOfficialPeriodWeekly('artists').then(data=>{
      if(!live())return;
      const officialRuns=detailRunInfo(data,slug,'artist','artists').runs;
      const v=detailOfficialTotals(officialRuns,'artist');
      const byDate=new Map(officialRuns.map(r=>[r.date,r]));for(const r of primary.runs)r.units=byDate.get(r.date)?.units??'';
      primary.officialPending=false;refreshTrajectory();
      page.querySelector('[data-detail-totals]').innerHTML=detailMetric('Total units',detailNumber(v.units),'Published cumulative units',true)+detailMetric('Total sales',detailNumber(v.sales))+detailMetric('Total streams',detailNumber(v.streams,true));
      page.querySelector('[data-detail-total-note]').textContent='Published cumulative figures on the Artist 50, through the latest archived appearance.';
    }).catch(()=>{if(live())page.querySelector('[data-detail-totals]').innerHTML=detailMetric('Total units','—','Could not load totals')+detailMetric('Sales','—')+detailMetric('Streams','—')});
  }));
}
async function renderDetail(kind,slug){
  const stamp=routeEpoch;loading(labelFor(kind),kind);
  const data=await loadWeekly(chartIdForKind(kind));if(stamp!==routeEpoch)return;
  let found=null;for(let i=data.dates.length-1;i>=0&&!found;i--)found=(data.entriesByDate[data.dates[i]]||[]).find(e=>entitySlug(e,kind)===slug);
  if(!found){renderNotFound();return}
  if(kind==='artist')return renderArtistDetailExact(slug,found,data);
  return renderItemDetailExact(kind,slug,found,data);
}


// Calendar-year YEC; release completed editions only after the local year ends.
function yecEnd(year){return String(year)+'-12-31'}
function yecYear(date){return date.slice(0,4)}
function completedCalendarYec2026(){return Number(new Intl.DateTimeFormat('en',{timeZone:'America/Maceio',year:'numeric'}).format(new Date()))>2026;}
function completedYecYear(year){
  const localDate=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Maceio',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());
  const currentYear=Number(localDate.find(p=>p.type==='year').value);
  if(Number(year)===2026){
    const date=Object.fromEntries(localDate.map(p=>[p.type,p.value]));
    return date.year+'-'+date.month+'-'+date.day>='2026-12-31';
  }
  return Number(year)<currentYear;
}
function yecPeriodLabel(year){
  const first=String(year)+'-01-01';
  return 'Tracking period: '+(first<'2017-06-24'?'2017-06-24':first)+' - '+yecEnd(Number(year));
}
const generatedYecCache=new Map();
const generatedGoatCache=new Map();
function metricNumber(v){return toInt(String(v??'0'))}
async function computeYearEndExact(weeklyId,full=false){
  const cacheKey=weeklyId+'|'+full;
  if(generatedYecCache.has(cacheKey))return generatedYecCache.get(cacheKey);
  const job=(async()=>{
    const chartData=await loadOfficialPeriodWeekly(weeklyId);
    const years={};
    const metricKey=weeklyId==='songs'?'points':(weeklyId==='streamingSongs'||weeklyId==='topStreamingAlbums')?'streams':weeklyId==='radioSongs'?'audience':(weeklyId==='topAlbumSales'||weeklyId==='digitalSongsSales')?'sales':'units';
    
    for(const date of chartData.dates){
      const year=yecYear(date); if(!years[year])years[year]={};
      for(const e of chartData.entriesByDate[date]||[]){
        const key=(e.name+'||'+e.artist).toLowerCase();
        if(!years[year][key])years[year][key]={position:0,name:e.name,artist:e.artist,peak:e.position,weeks:0,weeksAt1:0,chartPerformance:0,totalUnits:0,kind:chartData.kind};
        const x=years[year][key];
        x.weeks++;x.chartPerformance+=goatHistoricalPerformance(e.position,chartData.kind);
        x.peak=Math.min(x.peak||999,e.position||999);
        x.weeksAt1+=(Number(e.position)===1?1:0);
        
        x.totalUnits+=metricNumber(e[metricKey]??e.units??0);
      }
    }
    const entriesByYear={};
    for(const [year,obj] of Object.entries(years)){
      entriesByYear[year]=Object.values(obj)
        .sort((a,b)=>b.totalUnits-a.totalUnits||a.peak-b.peak)
        .slice(0,full?undefined:['topStreamingAlbums','streamingSongs','topAlbumSales','digitalSongsSales'].includes(weeklyId)?50:100)
        .map((e,i)=>({...e,position:i+1}));
    }
    return {years:Object.keys(entriesByYear).sort().reverse(),entriesByYear,kind:chartData.kind,title:charts[weeklyId]?.title||weeklyId};
  })();
  generatedYecCache.set(cacheKey,job);
  try{return await job}catch(err){generatedYecCache.delete(cacheKey);throw err}
}
async function computeArtistAggregateExact(weeklyId,title,metricField,limit=20){
  const chartData=await loadOfficialPeriodWeekly(weeklyId),years={};
  for(const date of chartData.dates){
    const year=yecYear(date);if(!years[year])years[year]={};
    for(const e of chartData.entriesByDate[date]||[]){
      const artist=weeklyId==='artists'?e.name:e.artist;if(!artist)continue;
      const key=artist.toLowerCase();
      if(!years[year][key])years[year][key]={position:0,name:artist,artist,peak:100,weeks:0,weeksAt1:0,totalUnits:0,chartPerformance:0,datesSet:new Set(),entriesSet:new Set(),kind:'artist'};
      const x=years[year][key];x.weeks++;x.datesSet.add(date);x.chartPerformance+=goatHistoricalPerformance(e.position,chartData.kind);x.entriesSet.add(e.name.toLowerCase());x.peak=Math.min(x.peak,e.position||100);x.weeksAt1+=(Number(e.position)===1?1:0);x.totalUnits+=metricNumber(e[metricField]??e.units??0);
    }
  }
  const entriesByYear={};
  for(const [year,obj] of Object.entries(years)){
    entriesByYear[year]=Object.values(obj).sort((a,b)=>b.totalUnits-a.totalUnits||a.peak-b.peak).slice(0,limit).map((e,i)=>({position:i+1,name:e.name,artist:e.artist,peak:e.peak,weeks:e.weeks,uniqueWeeks:e.datesSet.size,chartPerformance:e.chartPerformance,weeksAt1:e.weeksAt1,totalUnits:e.totalUnits,entries:e.entriesSet.size,kind:'artist'}));
  }
  return {years:Object.keys(entriesByYear).sort().reverse(),entriesByYear,kind:'artist',title};
}
// Match the original classification database keys, not the URL slug convention.
function artistMetadataKey(name){
  return String(name||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'');
}
function confirmedArtistCategory(meta,name){
  const key=artistMetadataKey(name);
  if(key==='potyguara-bardo')return null;
  // Restore the original curated chart classifications for these acts.
  if(key==='pabllo-vittar')return 'NON_BINARY';
  if(key==='gloria-groove')return null; // Drag artist; exclude from gendered filters pending editorial classification.
  if(key==='jovem-dionisio')return 'GROUP';
  if(key==='jovuk')return 'MALE';
  if(key==='sandy-junior'||key==='sandy-e-junior'||key==='sandy-and-junior')return 'GROUP';
  const item=meta?.[key];
  return item?.categoryConfirmed===true?item.category:null;
}
let exactArtistMetaPromise=null;
async function loadExactArtistMetadata(){
  if(exactArtistMetaPromise)return exactArtistMetaPromise;
  exactArtistMetaPromise=(async()=>{try{
    const r=await fetch('https://raw.githubusercontent.com/DAEG0N/daegoncharts/main/src/lib/artist-metadata.json',{cache:'no-cache'});
    if(!r.ok)throw new Error('artist metadata '+r.status);return await r.json();
  }catch(err){exactArtistMetaPromise=null;throw new Error('Artist classification database unavailable: '+err.message)}})();
  return exactArtistMetaPromise;
}
async function computeGenderYecExact(category){
  const [base,meta]=await Promise.all([computeTopArtistsYec(false),loadExactArtistMetadata()]);
  const entriesByYear={};
  for(const y of base.years){
    entriesByYear[y]=(base.entriesByYear[y]||[]).filter(e=>{
      // Potyguara Bardo is a non-binary solo artist, not a duo/group or gendered category.
      // Keep the artist in general YEC and New Artists rankings unchanged.
      if(slugify(e.name)==='potyguara-bardo')return false;
      return confirmedArtistCategory(meta,e.name)===category;
    }).slice(0,10).map((e,i)=>({...e,position:i+1}));
  }
  return {years:base.years,entriesByYear,kind:'artist',title:category==='FEMALE'?'Top Artists - Female':category==='MALE'?'Top Artists - Male':'Top Artists - Duo/Group'};
}
const CURATED_NEW_ARTISTS_EXACT={
  "2017":["camila cabello","dua lipa","julia michaels","prettymuch","mgk","niall horan","pabllo vittar","marian hill","zara larsson","harry styles","neiked","louis tomlinson","blackpink","poppy","iza","zayn"],
  "2018":["jão","declan mckenna","duda beat","post malone","cardi b","lil peep","ava max","(g)i-dle","iza","bebe rexha","hayley kiyoko","the aces","gustavo mioto","bazzi","louisa johnson","luísa sonza","khalid","greeicy","lauv"],
  "2019":["billie eilish","lizzo","lil nas x","mc tha","rosalía","kim petras","bad bunny","normani","dinah jane","luísa sonza","blaya","mahmundi","paloma mami","lewis capaldi","davi sabbag"],
  "2020":["doja cat","chloe x halle","conan gray","megan thee stallion","rina sawayama","aminé","summer walker","alma","karol g","dadá boladão","alina baraz","yung beef"],
  "2021":["olivia rodrigo","marina sena","potyguara bardo","phoebe bridgers","don l","clarissa","juliette","nathy peluso","chlöe","lisa","giveon","c. tangana","faye webster","slayyyter","måneskin","day","paloma mami","annikko","chameleo"],
  "2022":["jovem dionisio","tate mcrae","steve lacy","dove cameron","omar apollo","lele pons","elley duhé","gayle","urias","sabrina carpenter","veridiana benassi","latto","newjeans","maria becerra","måneskin","orville peck","flo","liniker","rebelde la serie","pedro sampaio"],
  "2023":["newjeans","bizarrap","gracie abrams","raye","melanie fiona","maria becerra","eslabon armando","la cruz","käärijä","doechii","emilia","clarissa","coi leray","coco jones","jung kook","ice spice"],
  "2024":["chappell roan","beabadoobee","sevdaliza","tyla","addison rae","dasha","benson boone","rosé","caroline polachek","wicked movie cast","flo","magdalena bay","ayra starr","ice spice"],
  "2025":["lola young","pinkpantheress","guitarricadelafuente","katseye","jade","reneé rapp","lucas pretti","sombr","ravyn lenae","cynthia erivo","huntr/x","mariah the scientist","olivia dean","amaarae","laufey","os garotin","rose gray","destin conrad"],
  "2026":["olivia dean","adéla","sienna spiro","michael medrano","jovuk","leigh-anne","jae stephens","ella langley","fred de palma","jessie murph"]
};
async function computeNewArtistsExact(full=false){
  const chartData=await loadOfficialPeriodWeekly('artists');
  const years={};

  for(const date of chartData.dates){
    const year=yecYear(date);
    const entries=chartData.entriesByDate[date]||[];
    if(!years[year])years[year]={};

    const curated=CURATED_NEW_ARTISTS_EXACT[year];
    if(!curated)continue;

    for(const e of entries){
      const name=String(e.name||'').trim();
      const artist=String(e.artist||name).trim();
      const key=(name+'||'+artist).toLowerCase();

      if(!curated.some(c=>c.toLowerCase()===name.toLowerCase()))continue;

      if(!years[year][key]){
        years[year][key]={
          position:0,
          name,
          artist,
          peak:e.position||999,
          weeks:0,
          weeksAt1:0,
          totalUnits:0,chartPerformance:0,
          kind:'artist'
        };
      }

      const entry=years[year][key];
      entry.weeks+=1;entry.chartPerformance+=goatHistoricalPerformance(e.position,'artist');
      if((e.position||999)<entry.peak)entry.peak=e.position;
      entry.weeksAt1+=(Number(e.position)===1?1:0);
      entry.totalUnits+=metricNumber(e.units??0);
    }
  }

  const entriesByYear={};
  for(const [year,items] of Object.entries(years)){
    entriesByYear[year]=Object.values(items)
      .sort((a,b)=>b.totalUnits-a.totalUnits||a.peak-b.peak)
      .slice(0,full?undefined:10)
      .map((e,i)=>({...e,position:i+1}));

  }

  return {
    years:Object.keys(entriesByYear).sort().reverse(),
    entriesByYear,
    kind:'artist',
    title:'Year-End New Artists'
  };
}
// Combined artist charts: sum the published weekly song and album metrics.
const combinedArtistSources={streams:['streamingSongs','topStreamingAlbums'],sales:['digitalSongsSales','topAlbumSales']};
async function combinedArtistPeriods(metric,period='all'){
  const sources=combinedArtistSources[metric];
  const datasets=await Promise.all(sources.map(loadOfficialPeriodWeekly));
  const weekly=new Map();
  for(const data of datasets)for(const date of data.dates){
    if(date<PERIOD_FIRST_WEEK)continue;
    if(!weekly.has(date))weekly.set(date,new Map());
    const group=weekly.get(date);
    for(const e of data.entriesByDate[date]||[]){
      const name=String(e.artist||'').trim();
      if(!name)continue;
      const value=metricNumber(e[metric]);
      if(!(value>0))continue;
      const key=name.toLowerCase();
      if(!group.has(key))group.set(key,{name,artist:name,value:0});
      group.get(key).value+=value;
    }
  }
  const periods=new Map();
  for(const [date,group] of [...weekly].sort((a,b)=>a[0].localeCompare(b[0]))){
    const bucket=period==='year'?yecYear(date):period==='decade'?String(Math.floor(Number(date.slice(0,4))/10)*10):'all';
    if(!periods.has(bucket))periods.set(bucket,new Map());
    const aggregate=periods.get(bucket);
    const ranked=[...group.values()].sort((a,b)=>b.value-a.value||a.name.localeCompare(b.name));
    for(const [i,e] of ranked.entries()){
      const key=e.name.toLowerCase(),pos=i+1;
      if(!aggregate.has(key))aggregate.set(key,{name:e.name,artist:e.name,kind:'artist',peak:pos,weeks:0,weeksAt1:0,totalMetric:0,totalUnits:0,chartPerformance:0,positionPerformance:0});
      const x=aggregate.get(key);
      x.peak=Math.min(x.peak,pos);x.weeks++;if(pos===1)x.weeksAt1++;
      x.totalMetric+=e.value;x.totalUnits+=e.value;x.chartPerformance+=e.value;x.positionPerformance+=goatHistoricalPerformance(pos,'artist');
    }
  }
  return Object.fromEntries([...periods].map(([key,group])=>[key,[...group.values()].sort((a,b)=>b.totalMetric-a.totalMetric||b.weeks-a.weeks||a.peak-b.peak).map((e,i)=>({...e,position:i+1}))]));
}
async function computeTopArtistsYec(limit=true){
  const data=await loadOfficialPeriodWeekly('artists');
  const years=new Map();
  for(const date of data.dates){
    const year=yecYear(date);
    if(!years.has(year))years.set(year,new Map());
    const group=years.get(year);
    for(const e of data.entriesByDate[date]||[]){
      const name=String(e.name||e.artist||'').trim();
      if(!name)continue;
      const units=metricNumber(e.units);
      const key=name.toLowerCase();
      if(!group.has(key))group.set(key,{name,artist:name,totalUnits:0,weeks:0,chartPerformance:0,kind:'artist'});
      const row=group.get(key);row.totalUnits+=units;row.weeks++;row.chartPerformance+=goatHistoricalPerformance(e.position,'artist');
    }
  }
  const entriesByYear=Object.fromEntries([...years].map(([year,group])=>[year,[...group.values()].sort((a,b)=>b.totalUnits-a.totalUnits||a.name.localeCompare(b.name)).slice(0,limit?100:undefined).map((e,i)=>({...e,position:i+1}))]));
  return {years:Object.keys(entriesByYear).sort().reverse(),entriesByYear,kind:'artist',title:'Top Artists'};
}
async function loadYecExact(chartId){
  if(chartId==='yearEndArtists')return computeTopArtistsYec();
  if(chartId==='yecStreamingArtists'||chartId==='yecSalesArtists'){
    const entriesByYear=await combinedArtistPeriods(chartId==='yecStreamingArtists'?'streams':'sales','year');
    return {years:Object.keys(entriesByYear).sort().reverse(),entriesByYear:Object.fromEntries(Object.entries(entriesByYear).map(([y,rows])=>[y,rows.slice(0,20)])),kind:'artist',title:officialYearEnd[chartId].title};
  }
  if(chartId==='yecHot100Artists')return computeArtistAggregateExact('songs','Daegon 100 - Artists','points');
  if(chartId==='yecTop100AlbumsArtists')return computeArtistAggregateExact('albums','Top 100 Albums - Artists','units');
  if(chartId==='yecRadioSongsArtists')return computeArtistAggregateExact('radioSongs','Radio Songs - Artists','audience');
  if(chartId==='yecArtist50Female')return computeGenderYecExact('FEMALE');
  if(chartId==='yecArtist50Male')return computeGenderYecExact('MALE');
  if(chartId==='yecArtist50DuoGroup')return computeGenderYecExact('GROUP');
  if(chartId==='yearEndNewArtists')return computeNewArtistsExact();
  const cfg=officialYearEnd[chartId];if(!cfg)throw new Error('Unknown Year-End chart');
  return computeYearEndExact(cfg.weeklyId);
}
function goatHistoricalPerformance(position,kind){
  const pos=Math.max(1,Number(position)||1);
  if(kind==='song')return Math.max(1,101-pos);
  if(pos>50)return 0;
  return 100*Math.pow(Math.max(0,(51-pos)/50),1.5);
}
// GOAT Songs uses the exact Points column from the weekly Daegon 100 sheet (column Q).
// Do not recalculate points from Sales, Streams, Airplay or chart position.
function daegonSongWeeklyPoints(entry){
  const value=String(entry.points??'').trim();
  return value===''?0:metricNumber(value);
}
// All GOAT charts are based solely on published weekly spreadsheet rows from 24 June 2017 onward.
const PERIOD_FIRST_WEEK='2017-06-24';
const GOAT_SHEET_START=PERIOD_FIRST_WEEK;
const officialPeriodCache=new Map();
async function loadOfficialPeriodWeekly(id){
  if(officialPeriodCache.has(id))return officialPeriodCache.get(id);
  const job=(async()=>{
    const cfg=charts[id];
    const entries=parseSheet(await fetchRows(cfg.url),cfg);
    const dates=Object.keys(entries).filter(d=>d>=PERIOD_FIRST_WEEK).sort();
    return {kind:cfg.kind,dates,entriesByDate:Object.fromEntries(dates.map(d=>[d,entries[d]]))};
  })();
  officialPeriodCache.set(id,job);
  try{return await job}catch(err){officialPeriodCache.delete(id);throw err}
}
async function computeGoatExact(chartId){
  if(generatedGoatCache.has(chartId))return generatedGoatCache.get(chartId);
  const job=(async()=>{
    const cfg=officialGoat[chartId]||officialGoat.goatSongs;
    if(cfg.combined){
      const periods=await combinedArtistPeriods(cfg.combined);
      return {entries:(periods.all||[]).slice(0,20),kind:'artist',title:cfg.title};
    }
    const data=await loadOfficialPeriodWeekly(cfg.weeklyId);
    const aggregated=Object.create(null);
    const meta=cfg.category?await loadExactArtistMetadata():null;
    for(const date of data.dates){
      if(date<GOAT_SHEET_START)continue;
      for(const e of data.entriesByDate[date]||[]){
        const name=cfg.kind==='artist'?(cfg.weeklyId==='artists'?e.name:e.artist):e.name;
        if(!name)continue;
        if(cfg.category&&confirmedArtistCategory(meta,name)!==cfg.category)continue;
        const artist=cfg.kind==='artist'?name:e.artist;
        const key=(name+'||'+artist).toLowerCase();
        if(!aggregated[key])aggregated[key]={
          position:0,name,artist,peak:e.position,weeks:0,weeksAt1:0,
          chartPerformance:0,totalUnits:0,totalStreams:0,totalSales:0,totalAudience:0,totalPoints:0,kind:cfg.kind
        };
        const x=aggregated[key];
        const pos=Number(e.position)||999;
        x.weeks++;
        x.peak=Math.min(x.peak||999,pos||999);
        if(pos===1)x.weeksAt1++;
        const isDaegon100=chartId==='goatSongs';
        const weeklyPoints=isDaegon100?daegonSongWeeklyPoints(e):metricNumber(e.points);
        x.chartPerformance+=cfg.metric?metricNumber(e[cfg.metric]):goatHistoricalPerformance(pos,cfg.kind);
        // GOAT Songs is ranked by accumulated Daegon 100 Points; other GOAT charts are unchanged.
        x.totalUnits+=metricNumber(e.units);
        x.totalStreams+=metricNumber(e.streams);
        x.totalSales+=metricNumber(e.sales);
        x.totalAudience+=metricNumber(e.audience);
        x.totalPoints+=weeklyPoints;
      }
    }
    const entries=Object.values(aggregated)
      .sort((a,b)=>(chartId==='goatSongs'?b.totalPoints-a.totalPoints:b.chartPerformance-a.chartPerformance)||b.weeks-a.weeks||b.weeksAt1-a.weeksAt1||a.peak-b.peak)
      .slice(0,chartId==='goatSongs'?undefined:chartId==='goatRadioArtists'?20:500)
      .map((e,i)=>({...e,position:i+1}));
    return {entries,kind:cfg.kind,title:cfg.title};
  })();
  generatedGoatCache.set(chartId,job);
  try{return await job}catch(err){generatedGoatCache.delete(chartId);throw err}
}

function originalHero(bg,title,subtitle){
  return '<div class="orig-hero"><div class="orig-hero-bg">'+esc(bg)+'</div><h1>'+esc(title)+'</h1><p>'+esc(subtitle)+'</p></div>';
}
function originalTop5(title,entries,kind,path){
  if(!entries||!entries.length)return '';
  return '<section class="orig-top5"><h2>'+esc(title)+'</h2><div class="orig-top5-row">'+entries.slice(0,5).map((e,i)=>
    '<div class="orig-top5-card '+(i===0?'lead':'')+'"><div class="orig-top5-art">'+refThumb(e,kind)+'<div class="orig-rank">'+(e.position||i+1)+'</div></div><div class="orig-top5-title">'+entityLink(e,kind)+'</div>'+(kind!=='artist'?'<div class="orig-top5-artist">'+artistLink(e.artist||'')+'</div>':'')+'</div>'
  ).join('')+'</div><div class="orig-view-wrap"><a class="orig-view" href="'+appHref(path)+'">VIEW CHART</a></div></section>';
}
function originalChartGrid(title,items,base){
  return '<section class="orig-chart-grid-section"><h2>'+esc(title)+'</h2><div class="orig-chart-grid">'+items.map(x=>'<a class="orig-chart-link" href="'+appHref(base+x.id)+'">'+esc(x.title)+'</a>').join('')+'</div></section>';
}
// Desktop period cards share the Weekly chart hierarchy, without a movement column.
function ensurePeriodDesktopStyle(){
  if(document.getElementById('period-desktop-parity'))return;
  const style=document.createElement('style');
  style.id='period-desktop-parity';
  style.textContent=`
@media(min-width:768px){
 body.portal-mode .exact-goat-page .exact-chart-list{width:100%;max-width:896px;margin:0 auto}
 body.portal-mode .exact-goat-page .goat-weekly-card .desktop-row,
 body.portal-mode .exact-goat-page .goat-weekly-card:has(.rank-num.one) .desktop-row{
  display:grid!important;grid-template-columns:64px 96px minmax(0,1fr) auto!important;gap:12px!important;align-items:center!important
 }
 body.portal-mode .exact-goat-page .goat-weekly-card.goat-weekly-first .desktop-row{grid-template-columns:64px 180px minmax(0,1fr) auto!important}
 body.portal-mode .exact-goat-page .goat-weekly-card .goat-weekly-spacer{display:none!important}
 body.portal-mode .exact-goat-page .goat-weekly-card .cover{width:96px!important;height:96px!important;margin:0!important}
 body.portal-mode .exact-goat-page .goat-weekly-card.goat-weekly-first .cover.one{width:180px!important;height:180px!important;margin:0!important}
 body.portal-mode .exact-goat-page .goat-weekly-card .entry{min-width:0!important;overflow-wrap:anywhere}
 body.portal-mode .exact-goat-page .goat-weekly-card .entry-title a,
 body.portal-mode .exact-goat-page .goat-weekly-card .artist a{white-space:normal!important;overflow-wrap:anywhere}
 body.portal-mode .exact-goat-page .goat-weekly-card .right{display:flex!important;align-items:center!important;gap:12px!important;min-width:0!important}
 body.portal-mode .exact-goat-page .goat-weekly-card .metrics{display:flex!important;flex-direction:column!important;align-items:stretch!important;gap:4px!important;min-width:0!important}
 body.portal-mode .exact-goat-page .goat-weekly-card .metrics>.metric-row{display:grid!important;grid-template-columns:max-content minmax(36px,1fr)!important;gap:8px!important;align-items:center!important;text-align:right!important}
 body.portal-mode .exact-goat-page .goat-weekly-card .metric-label{white-space:nowrap!important;font-size:10px!important}
 body.portal-mode .exact-goat-page .goat-weekly-card .metric-v{white-space:nowrap!important;text-align:right!important;font-size:13px!important}
 body.portal-mode .exact-goat-page .goat-weekly-card .mobile-row{display:none!important}
}
@media(min-width:768px) and (max-width:1100px){
 body.portal-mode .exact-goat-page .exact-goat-flex{gap:16px!important}
 body.portal-mode .exact-goat-page .exact-goat-sidebar{width:200px!important;flex-basis:200px!important}
 body.portal-mode .exact-goat-page .goat-weekly-card .desktop-row,
 body.portal-mode .exact-goat-page .goat-weekly-card:has(.rank-num.one) .desktop-row{grid-template-columns:44px 72px minmax(0,1fr) auto!important;gap:8px!important}
 body.portal-mode .exact-goat-page .goat-weekly-card.goat-weekly-first .desktop-row{grid-template-columns:44px 96px minmax(0,1fr) auto!important}
 body.portal-mode .exact-goat-page .goat-weekly-card .rank-wrap,
 body.portal-mode .exact-goat-page .goat-weekly-card .rank-num{width:44px!important;min-width:44px!important}
 body.portal-mode .exact-goat-page .goat-weekly-card .cover{width:72px!important;height:72px!important}
 body.portal-mode .exact-goat-page .goat-weekly-card.goat-weekly-first .cover.one{width:96px!important;height:96px!important}
 body.portal-mode .exact-goat-page .goat-weekly-card .right{gap:6px!important}
}


/* Isolate period cards from the Weekly inline grid and metric-span rules. */
@media(min-width:768px){
 body.portal-mode .exact-goat-page .goat-weekly-card .desktop-row,
 body.portal-mode .exact-goat-page .goat-weekly-card.goat-weekly-first:has(.rank-num.one) .desktop-row{
 display:flex!important;width:100%!important;box-sizing:border-box!important;align-items:center!important;gap:12px!important
 }
 body.portal-mode .exact-goat-page .goat-weekly-card .desktop-row>.rank-wrap,
 body.portal-mode .exact-goat-page .goat-weekly-card .desktop-row>.cover{flex:0 0 auto!important;position:relative!important;transform:none!important}
 body.portal-mode .exact-goat-page .goat-weekly-card .desktop-row>.entry{flex:1 1 0%!important;width:0!important;min-width:0!important;position:relative!important;transform:none!important;margin:0!important}
 body.portal-mode .exact-goat-page .goat-weekly-card .desktop-row>.right{flex:0 0 auto!important;width:auto!important;margin-left:auto!important;justify-content:flex-end!important}
 body.portal-mode .exact-goat-page .goat-weekly-card .metrics{display:flex!important;flex-direction:column!important;align-items:flex-end!important;width:auto!important;min-width:0!important;gap:4px!important}
 body.portal-mode .exact-goat-page .goat-weekly-card .metrics>.metric-row{display:flex!important;flex-direction:row!important;align-items:baseline!important;justify-content:flex-end!important;gap:6px!important;width:auto!important;white-space:nowrap!important}
 body.portal-mode .exact-goat-page .goat-weekly-card .metrics>.metric-row>.metric-label,
 body.portal-mode .exact-goat-page .goat-weekly-card .metrics>.metric-row>.metric-v{display:inline!important;position:static!important;width:auto!important;min-width:0!important;margin:0!important;padding:0!important;transform:none!important;white-space:nowrap!important}
 body.portal-mode .exact-goat-page .goat-weekly-card .desktop-row .actions{flex:0 0 auto!important;width:auto!important;margin:0!important}
}


/* Each visible card element uses the same row center, independent of Weekly metrics. */
body.portal-mode .exact-goat-page .goat-weekly-card .desktop-row>.entry,
body.portal-mode .exact-goat-page .goat-weekly-card .mobile-row>.m-entry{
 align-self:center!important;display:flex!important;flex-direction:column!important;justify-content:center!important;align-items:flex-start!important;text-align:left!important;height:auto!important;min-height:0!important;max-height:none!important;margin:0!important;padding:0!important;transform:none!important
}
@media(max-width:767px){
 body.portal-mode .exact-goat-page .goat-weekly-card .mobile-row{
 display:flex!important;align-items:center!important;justify-content:flex-start!important;height:auto!important;min-height:0!important;max-height:none!important;padding:0!important;margin:0!important;gap:8px!important
 }
 body.portal-mode .exact-goat-page .goat-weekly-card .mobile-row>.m-rank,
 body.portal-mode .exact-goat-page .goat-weekly-card .mobile-row>.m-cover,
 body.portal-mode .exact-goat-page .goat-weekly-card .mobile-row>.m-actions{
 align-self:center!important;position:static!important;inset:auto!important;flex:0 0 auto!important;margin:0!important;transform:none!important
 }
 body.portal-mode .exact-goat-page .goat-weekly-card .mobile-row>.m-rank{
 display:flex!important;align-items:center!important;justify-content:center!important;height:auto!important;min-height:0!important;padding:0!important
 }
 body.portal-mode .exact-goat-page .goat-weekly-card .mobile-row>.m-entry{
 flex:1 1 0%!important;width:0!important;min-width:0!important;max-width:none!important
 }
 body.portal-mode .exact-goat-page .goat-weekly-card .mobile-row>.m-actions{
 display:flex!important;align-items:center!important;justify-content:center!important;height:auto!important;min-height:0!important;padding:0!important
 }
 body.portal-mode .exact-goat-page .goat-weekly-card .mobile-row>.m-entry::before,
 body.portal-mode .exact-goat-page .goat-weekly-card .mobile-row>.m-entry::after{display:none!important;content:none!important}
}

/* Explicitly isolate period rows from inherited weekly card offsets. */
@media(max-width:767px){
 body.portal-mode .exact-goat-page .goat-weekly-card .mobile-row{display:grid!important;grid-template-columns:max-content max-content minmax(0,1fr) max-content!important;grid-template-rows:auto!important;align-items:center!important}
 body.portal-mode .exact-goat-page .goat-weekly-card .mobile-row>.m-rank,
 body.portal-mode .exact-goat-page .goat-weekly-card .mobile-row>.m-cover,
 body.portal-mode .exact-goat-page .goat-weekly-card .mobile-row>.m-entry,
 body.portal-mode .exact-goat-page .goat-weekly-card .mobile-row>.m-actions{grid-row:1!important;align-self:center!important;position:static!important;inset:auto!important;transform:none!important}
 body.portal-mode .exact-goat-page .goat-weekly-card .mobile-row>.m-rank{grid-column:1!important}
 body.portal-mode .exact-goat-page .goat-weekly-card .mobile-row>.m-cover{grid-column:2!important}
 body.portal-mode .exact-goat-page .goat-weekly-card .mobile-row>.m-entry{grid-column:3!important;width:100%!important}
 body.portal-mode .exact-goat-page .goat-weekly-card .mobile-row>.m-actions{grid-column:4!important}
}
/* Number-one artwork occupies the entire square, without the D #1 strip. */
body.portal-mode .exact-goat-page .goat-weekly-card :is(.cover,.m-cover).one{
 display:block!important;padding:0!important;border:0!important;overflow:hidden!important;background:transparent!important;position:relative!important
}
body.portal-mode .exact-goat-page .goat-weekly-card :is(.cover,.m-cover).one::before,
body.portal-mode .exact-goat-page .goat-weekly-card :is(.cover,.m-cover).one::after{display:none!important;content:none!important}
body.portal-mode .exact-goat-page .goat-weekly-card :is(.cover,.m-cover).one>.ref-thumb{
 width:100%!important;height:100%!important;max-width:none!important;max-height:none!important;margin:0!important;position:absolute!important;inset:0!important;flex:none!important
}
body.portal-mode .exact-goat-page .goat-weekly-card :is(.cover,.m-cover).one>.ref-thumb>img{width:100%!important;height:100%!important;object-fit:cover!important}
/* Period artist rankings use square Deezer portraits, never circular masks. */
body.portal-mode .exact-goat-page .goat-weekly-card :is(.cover,.m-cover):has([data-kind="artist"]){
 border-radius:0!important;overflow:hidden!important;background:transparent!important
}
body.portal-mode .exact-goat-page .goat-weekly-card [data-portal-image][data-kind="artist"]{
 border-radius:0!important;width:100%!important;height:100%!important;overflow:hidden!important;border:0!important;margin:0!important;padding:0!important
}
body.portal-mode .exact-goat-page .goat-weekly-card [data-portal-image][data-kind="artist"]>img{
 position:absolute!important;inset:0!important;width:100%!important;height:100%!important;min-width:0!important;min-height:0!important;max-width:100%!important;max-height:100%!important;transform:none!important;object-fit:cover!important;object-position:center!important;border-radius:0!important
}
body.portal-mode .exact-goat-page .goat-weekly-card :is(.cover,.m-cover):has([data-kind="artist"])::after{display:none!important;content:none!important}
`;
  document.head.appendChild(style);
}
function originalYearControls(label,values,selected,onKey){
  const idx=values.indexOf(selected),prev=idx<values.length-1?values[idx+1]:null,next=idx>0?values[idx-1]:null;
  return '<div class="orig-period-control"><div class="orig-period-label">'+esc(label)+'</div><div class="orig-period-row">'+
    '<button class="ref-gold" data-'+onKey+'-prev '+(!prev?'disabled':'')+'><i class="fas fa-chevron-left"></i> Prev</button>'+
    '<div class="orig-select-wrap"><button type="button" class="orig-select-btn" aria-haspopup="true" aria-expanded="false" data-'+onKey+'-toggle>'+esc(selected)+' <i class="fas fa-chevron-down"></i></button><div class="orig-select-menu" data-'+onKey+'-menu>'+values.map(v=>'<button data-'+onKey+'-value="'+escAttr(v)+'" class="'+(v===selected?'active':'')+'">'+esc(v)+'</button>').join('')+'</div></div>'+
    '<button class="ref-gold" data-'+onKey+'-next '+(!next?'disabled':'')+'>Next <i class="fas fa-chevron-right"></i></button>'+
  '</div></div>';
}
const YEC_GENRES=['R&B/Hip-Hop','Latin','Rock & Alternative','Country','K-Pop','Dance/Eletronic'];
const genreWeekly={song:'songs',album:'albums',artist:'artists'};
function genreIdentity(kind,e){
  const norm=x=>String(x||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
  return kind+'|'+norm(e.name)+(kind==='artist'?'':'|'+norm(e.artist));
}
function genreCategories(value){
  const g=String(value||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,''),out=[];
  if(/r\s*&\s*b|rnb|rhythm and blues|soul|hip.hop|\brap\b/.test(g))out.push('R&B/Hip-Hop');
  if(/latin|reggaeton|urbano latino|musica mexicana|regional mexicano|salsa|tropical/.test(g))out.push('Latin');
  if(/\brock\b|metal|punk|alternative|indie/.test(g))out.push('Rock & Alternative');
  if(/country|americana|bluegrass/.test(g))out.push('Country');
  if(/k[\s-]?pop|korean pop/.test(g))out.push('K-Pop');
  if(/dance|electronic|eletronic|electronica|house|techno|trance/.test(g))out.push('Dance/Eletronic');
  return out;
}
let genreMetadataPromise;
function loadGenreMetadata(){
  if(!genreMetadataPromise)genreMetadataPromise=fetch('/data/yec-genre-metadata.json',{cache:'no-cache'}).then(r=>{if(!r.ok)throw Error('Genre metadata unavailable');return r.json()}).catch(e=>{genreMetadataPromise=null;throw e});
  return genreMetadataPromise;
}
const genreYearCache=new Map();
async function genreYearEntries(year,kind,until=''){
  const cacheKey=year+'|'+kind+(until?'|'+until:'');
  if(genreYearCache.has(cacheKey))return genreYearCache.get(cacheKey);
  const job=(async()=>{
    const data=await loadOfficialPeriodWeekly(genreWeekly[kind]),map=new Map();
    for(const date of data.dates){
      if(yecYear(date)!==year||(until&&date>until))continue;
      for(const e of data.entriesByDate[date]||[]){
        if(until&&(!e.name||!(Number(e.position)>0)))continue;
        const key=genreIdentity(kind,e);
        if(!map.has(key))map.set(key,{name:e.name,artist:e.artist,peak:e.position,weeks:0,chartPerformance:0,totalUnits:0,kind,key,releaseKeys:new Set()});
        const x=map.get(key);if(kind==='song'&&e.album)x.releaseKeys.add(genreIdentity('album',{name:e.album,artist:e.artist}));x.weeks++;x.chartPerformance+=goatHistoricalPerformance(e.position,kind);x.peak=Math.min(x.peak,e.position);
        x.totalUnits+=metricNumber(kind==='song'?e.points:e.units);
      }
    }
    return [...map.values()].sort((a,b)=>b.totalUnits-a.totalUnits||a.peak-b.peak||a.name.localeCompare(b.name));
  })();
  genreYearCache.set(cacheKey,job);try{return await job}catch(e){genreYearCache.delete(cacheKey);throw e}
}
const CURATED_YEC_GENRES={'2017':{"R&B/Hip-Hop":{"artist":["ZAYN","mgk","Beyoncé","DJ Khaled","Rihanna","TLC","Bruno Mars","Mapei","Iggy Azalea","The Weeknd"],"album":[["Mind of Mine","ZAYN"],["Bloom","mgk"],["Grateful","DJ Khaled"],["BEYONCÉ","Beyoncé"],["4","Beyoncé"]],"song":[["Bad Things (with Camila Cabello)","mgk"],["It's You","ZAYN"],["Wild Thoughts (feat. Rihanna & Bryson Tiller)","DJ Khaled","Wild Thoughts"],["Like I Would","ZAYN"],["Still Got Time (feat. PARTYNEXTDOOR)","ZAYN"]]},"Latin":{"artist":["Anitta","Rouge","Clarice Falcão","Pabllo Vittar","Manu Gavassi","Luan Santana","RBD","Becky G","Claudia Leitte","Sophia Abrahão"],"album":[["Vai Passar Mal","Pabllo Vittar"],["Blá Blá Blá","Rouge"],["Manu","Manu Gavassi"],["Checkmate","Anitta"],["Monomania","Clarice Falcão"],["Anitta","Anitta"],["C' est La Vie","Rouge"],["Rebelde","RBD"],["Rouge","Rouge"],["Problema Meu","Clarice Falcão"]],"song":[["Reggaetón Lento (Remix)","Little Mix"],["Vai Malandra (feat. Tropkillaz & DJ Yuri Martins)","Anitta"],["Blá Blá Blá","Rouge"],["Nêga","Pabllo Vittar"],["Mayores","Becky G"],["Paradinha","Anitta"],["Corpo Sensual (feat. Mateus Carrilho)","Pabllo Vittar"],["Oitavo Andar","Clarice Falcão"],["Por Favor - Spanglish Version","Fifth Harmony"],["Downtown","Anitta"]]},"Rock & Alternative":{"artist":["Halsey","Marian Hill","Lorde","Harry Styles","Avril Lavigne","The All-American Rejects","fun.","Paramore","Melanie Martinez","Sky Ferreira"],"album":[["hopeless fountain kingdom","Halsey"],["BADLANDS","Halsey"],["Act One (The Complete Collection)","Marian Hill"],["Melodrama","Lorde"],["Harry Styles","Harry Styles"]],"song":[["Heaven in Hiding","Halsey"],["New Americana","Halsey"],["Drive","Halsey"],["Strangers (feat. Lauren Jauregui)","Halsey","Strangers"],["Walls Could Talk","Halsey"]]},"K-Pop":{"artist":["Red Velvet","TWICE","Girls' Generation","GFRIEND","SUNMI","EXID","BTS","TAEYEON","gugudan","f(x)"],"album":[["The Red - The 1st Album","Red Velvet"],["Ice Cream Cake - The 1st Mini Album","Red Velvet"],["The Red Summer - Summer Mini Album","Red Velvet"],["PAGE TWO","TWICE"],["twicetagram","TWICE"],["Russian Roulette - The 3rd Mini Album","Red Velvet"],["THE STORY BEGINS","TWICE"],["Rookie - The 4th Mini Album","Red Velvet"],["TWICEcoaster: LANE 1","TWICE"],["The Velvet - The 2nd Mini Album","Red Velvet"]],"song":[["Ice Cream Cake","Red Velvet"],["CHEER UP","TWICE"],["Red Flavor","Red Velvet"],["Dumb Dumb","Red Velvet"],["LIKEY","TWICE"],["Gashina","SUNMI"],["SIGNAL","TWICE"],["TT","TWICE"],["Zoo","Red Velvet"],["러시안 룰렛 Russian Roulette","Red Velvet"]]},"Dance/Eletronic":{"artist":["Calvin Harris","Lady Gaga","Zara Larsson","Major Lazer","Cashmere Cat","NEIKED","Steve Aoki","Terror Jr","Sigrid","Zedd"],"album":[["Funk Wav Bounces Vol.1","Calvin Harris"],["So Good","Zara Larsson"],["Know No Better","Major Lazer"],["9","Cashmere Cat"],["Bionic","Christina Aguilera"]],"song":[["Feels (feat. Pharrell Williams, Katy Perry & Big Sean)","Calvin Harris"],["Wolves","Selena Gomez"],["Gashina","SUNMI"],["Scared to Be Lonely","Dua Lipa"],["Sexual","NEIKED"]]},"Country":{"artist":[],"album":[],"song":[]}},'2018':{"R&B/Hip-Hop":{"artist":["Cardi B","Michael Jackson","Nicki Minaj","Post Malone","Lil Peep","Rihanna","Beyoncé","IZA","ZAYN","The Weeknd"],"album":[["Invasion of Privacy","Cardi B"],["beerbongs & bentleys","Post Malone","beerbongs"],["Dona de Mim","IZA"],["Mind of Mine","ZAYN"],["Come Over When You're Sober, Pt. 2","Lil Peep","Come over when you’re sober II"],["American Teen","Khalid"],["Thriller","Michael Jackson"],["Starboy","The Weeknd"],["The Writing's on the Wall","Destiny's Child","The Writings"],["Come Over When You're Sober, Pt. 1","Lil Peep","Come over when you’re sober"]],"song":[["Bed","Nicki Minaj","Bed (feat. Ariana Grande)"],["Stay","Post Malone"],["I Like It","Cardi B"],["Bad Things (with Camila Cabello)","mgk","Bad Things"],["Bodak Yellow","Cardi B"]]},"Latin":{"artist":["Jão","Pabllo Vittar","Anitta","ANAVITÓRIA","RBD","Erreway","Rouge","IZA","Gustavo Mioto","DUDA BEAT"],"album":[["LOBOS","Jão"],["Não Para Não","Pabllo Vittar"],["O Tempo É Agora","ANAVITÓRIA"],["Checkmate","Anitta"],["Tiempo","Erreway"],["Celestial","RBD"],["Vai Passar Mal","Pabllo Vittar"],["Solo","Anitta"],["Señales","Erreway"],["Dona de Mim","IZA"]],"song":[["Me Beija Com Raiva","Jão"],["Ainda Te Amo","Jão"],["Seu Crime","Pabllo Vittar"],["Buzina","Pabllo Vittar"],["Problema Seu","Pabllo Vittar"],["Eu Quero Ser Como Você","Jão"],["Boa Menina","Luísa Sonza"],["Veneno","Anitta"],["A Rua","Jão"],["Cecília","ANAVITÓRIA"]]},"Rock & Alternative":{"artist":["Declan McKenna","The Neighbourhood","Lana Del Rey","Halsey","Avril Lavigne","The Aces","Hayley Kiyoko","Bazzi","Troye Sivan","Panic! At The Disco"],"album":[["What Do You Think About the Car?","Declan McKenna"],["The Neighbourhood","The Neighbourhood"],["Born to Die","Lana Del Rey"],["I Love You.","The Neighbourhood"],["When My Heart Felt Volcanic","The Aces"],["Expectations","Hayley Kiyoko"],["Let Go","Avril Lavigne"],["COSMIC","Bazzi"],["Wiped Out!","The Neighbourhood"],["hopeless fountain kingdom","Halsey"]],"song":[["Why Do You Feel So Down?","Declan McKenna"],["Without Me","Halsey"],["Make Me Your Queen","Declan McKenna"],["Mind","Declan McKenna"],["Let It Go",""]]},"K-Pop":{"artist":["BLACKPINK","TWICE","i-dle","Red Velvet","BTS","f(x)","Wonder Girls","SEUNGRI","BIGBANG","EXO"],"album":[["SQUARE UP","BLACKPINK"],["LOVE YOURSELF","BTS"],["4 Walls","f(x)","4 Walls - The 4th Album"],["twicetagram","TWICE"],["SQUARE ONE","BLACKPINK"]],"song":[["DDU-DU DDU-DU","BLACKPINK"],["HANN (Alone)","i-dle","HANN"],["Forever Young","BLACKPINK"],["SEE U LATER","BLACKPINK"],["Why So Lonely","Wonder Girls"]]},"Dance/Eletronic":{"artist":["Lady Gaga","Bebe Rexha","Ava Max","Madonna","Carly Rae Jepsen","Cashmere Cat","grandson","Zara Larsson","DJ Snake","Zedd"],"album":[["The Fame","Lady Gaga"],["ARTPOP","Lady Gaga"],["Born This Way","Lady Gaga"],["E•MO•TION","Carly Rae Jepsen","Emotion"],["9","Cashmere Cat"]],"song":[["Sweet but Psycho","Ava Max"],["Aura","Lady Gaga"],["Taki Taki","DJ Snake","Taki Taki (feat. Selena Gomez, Ozuna & Cardi B)"],["Quit","Cashmere Cat","Quit (feat. Ariana Grande)"],["blood // water","grandson"]]},"Country":{"artist":[],"album":[],"song":[]}},'2019':{"R&B/Hip-Hop":{"artist":["Post Malone","Lizzo","Beyoncé","Rihanna","Cardi B","Nicki Minaj","Michael Jackson","Normani","Dinah Jane","Iggy Azalea"],"album":[["Hollywood's Bleeding","Post Malone"],["Cuz I Love You","Lizzo"],["BEYONCÉ","Beyoncé"],["Invasion of Privacy","Cardi B"],["beerbongs & bentleys","Post Malone"],["Talk That Talk","Rihanna"],["Dinah Jane 1","Dinah Jane"],["Lemonade","Beyoncé"],["I AM... SASHA FIERCE","Beyoncé"],["Para Dias Ruins",""]],"song":[["Truth Hurts","Lizzo"],["Good as Hell","Lizzo"],["A Thousand Bad Times","Post Malone"],["Stay","Post Malone"],["I Like It","Cardi B"],["Money","Cardi B"],["Motivation","Normani"],["Circles","Post Malone"],["Pass Me By","Dinah Jane"],["Bodak Yellow","Cardi B"]]},"Latin":{"artist":["DUDA BEAT","Pabllo Vittar","Anitta","Jão","MC Tha","Legião Urbana","ANAVITÓRIA","Silva","Bad Bunny","Manu Gavassi"],"album":[["Sinto Muito","DUDA BEAT"],["Não Para Não","Pabllo Vittar"],["Rito de Passá","MC Tha"],["ANTI-HERÓI","Jão"],["Solo","Anitta"],["O Tempo É Agora","ANAVITÓRIA"],["X 100PRE","Bad Bunny"],["Kisses","Anitta"],["Júpiter","Silva"],["É Amor Demais",""]],"song":[["Não Perco Meu Tempo","Anitta"],["Seu Crime","Pabllo Vittar"],["Veneno","Anitta"],["Triste Pra Sempre","Jão"],["Meu Anjo",""],["Buzina","Pabllo Vittar"],["Bédi Beat","DUDA BEAT"],["Boa Menina","Luísa Sonza"],["Bixinho","DUDA BEAT"],["Amado",""]]},"Rock & Alternative":{"artist":["Billie Eilish","Lana Del Rey","Halsey","ROSALÍA","Lorde","Melanie Martinez","Charli xcx","The Neighbourhood","Avril Lavigne","Troye Sivan"],"album":[["WHEN WE ALL FALL ASLEEP, WHERE DO WE GO?","Billie Eilish"],["dont smile at me","Billie Eilish"],["El Mal Querer","ROSALÍA"],["Norman Fucking Rockwell!","Lana Del Rey"],["Born to Die","Lana Del Rey"],["Ultraviolence","Lana Del Rey"],["hopeless fountain kingdom","Halsey"],["Melodrama","Lorde"],["Cry Baby","Melanie Martinez"],["Wiped Out!","The Neighbourhood"]],"song":[["bad guy","Billie Eilish"],["Without Me","Halsey"],["i love you","Billie Eilish"],["when the party's over","Billie Eilish"],["Doin' Time","Lana Del Rey"],["bury a friend","Billie Eilish"],["idontwannabeyouanymore","Billie Eilish"],["ilomilo","Billie Eilish"],["ocean eyes","Billie Eilish"],["PIENSO EN TU MIRÁ","ROSALÍA","PIENSO EN TU MIRÁ - Cap.3: Celos"]]},"K-Pop":{"artist":["BLACKPINK","TWICE","Red Velvet","SUNMI","BTS"],"album":[["KILL THIS LOVE","BLACKPINK","KILL THIS LOVE - EP"],["SQUARE UP","BLACKPINK"],["FANCY YOU","TWICE"],["The ReVe Festival","Red Velvet"],["SQUARE TWO","BLACKPINK"]],"song":[["Kill This Love","BLACKPINK"],["Noir","SUNMI"],["As If It's Your Last","BLACKPINK"],["FANCY","TWICE"],["DDU-DU DDU-DU","BLACKPINK"]]},"Dance/Eletronic":{"artist":["Lady Gaga","Britney Spears","Madonna","Ava Max","Kim Petras"],"album":[["The Fame","Lady Gaga"],["Blackout","Britney Spears"],["Confessions on a Dance Floor","Madonna"],["In the Zone","Britney Spears"],["ARTPOP","Lady Gaga"],["Madame X","Madonna"],["Madonna","Madonna"],["Born This Way","Lady Gaga"],["Late Night Feelings","Mark Ronson"],["TURN OFF THE LIGHT","Kim Petras"]],"song":[["Sweet but Psycho","Ava Max"],["How Do You Sleep?","Sam Smith"],["Don't Start Now","Dua Lipa"],["Find U Again","Mark Ronson","Find U Again (feat. Camila Cabello)"],["Blood, Sweat & Tears","Ava Max"]]},"Country":{"artist":[],"album":[],"song":[]}},'2020':{"R&B/Hip-Hop":{"artist":["The Weeknd","Doja Cat","Rihanna","Kanye West","Chloe x Halle","Megan Thee Stallion","Beyoncé","Mariah Carey","Cardi B","Lizzo"],"album":[["After Hours","The Weeknd"],["Hot Pink","Doja Cat"],["Ungodly Hour","Chloe x Halle"],["808s & Heartbreak","Kanye West"],["Beauty Behind the Madness","The Weeknd"],["Starboy","The Weeknd"],["ANTI","Rihanna"],["Cuz I Love You","Lizzo"],["Good News","Megan Thee Stallion"],["Limbo","Aminé"]],"song":[["Streets","Doja Cat"],["Forgive Me","Chloe x Halle"],["Savage Remix","Megan Thee Stallion","Savage (feat. Beyoncé) - Remix","Savage (Remix)","Savage Remix (feat. Beyoncé)"],["Wonder What She Thinks of Me","Chloe x Halle"],["Coldest Winter","Kanye West"],["WAP","Cardi B","WAP (feat. Megan Thee Stallion)"],["Can't Decide","Aminé"],["Desperado","Rihanna"],["Drew Barrymore","SZA"],["Scared to Live","The Weeknd"]]},"Latin":{"artist":["Manu Gavassi","RBD","Pabllo Vittar","Bad Bunny","Mon Laferte","Shakira","Anitta","J Balvin","MC Tha","KAROL G"],"album":[["CUTE BUT (still) PSYCHO","Manu Gavassi"],["EL ÚLTIMO TOUR DEL MUNDO","Bad Bunny"],["Mon Laferte","Mon Laferte","Mon Laferte, Vol. 1","Mon Laferte Vol.1"],["111","Pabllo Vittar"],["Rebelde","RBD"]],"song":[["te assusta","Manu Gavassi"],["UN DÍA (ONE DAY)","J Balvin","UN DÍA"],["Música Secreta","Manu Gavassi"],["Surtada","","Surtada - Remix"],["Tu Falta de Querer","Mon Laferte"]]},"Rock & Alternative":{"artist":["Rina Sawayama","Billie Eilish","ROSALÍA","Lana Del Rey","Halsey","Charli xcx","5 Seconds of Summer","Lorde","Fiona Apple","Tears for Fears"],"album":[["SAWAYAMA","Rina Sawayama"],["folklore","Taylor Swift"],["WHEN WE ALL FALL ASLEEP, WHERE DO WE GO?","Billie Eilish"],["Manic","Halsey"],["Fetch the Bolt Cutters","Fiona Apple"],["CALM","5 Seconds of Summer"],["Charli","Charli xcx"],["Norman Fucking Rockwell!","Lana Del Rey"],["Melodrama","Lorde"],["El Mal Querer","ROSALÍA"]],"song":[["XS","Rina Sawayama"],["Slide Away","Miley Cyrus"],["Dolerme","ROSALÍA"],["Greek God","Conan Gray"],["Mad World","Tears for Fears"]]},"K-Pop":{"artist":["BTS","BLACKPINK","Red Velvet","TWICE","LOONA"],"album":[["MAP OF THE SOUL : 7","BTS"],["THE ALBUM","BLACKPINK"],["LOVE YOURSELF","BTS"],["YOU NEVER WALK ALONE","BTS"],["[+ +]","LOONA"]],"song":[["How You Like That","BLACKPINK"],["Black Swan","BTS"],["Lovesick Girls","BLACKPINK"],["Louder than bombs","BTS"],["Pretty Savage","BLACKPINK"],["Dynamite","BTS"],["My Time","BTS"],["Crazy Over You","BLACKPINK"],["ON","BTS"],["Stylish","LOONA"]]},"Dance/Eletronic":{"artist":["Dua Lipa","Lady Gaga","Madonna","Britney Spears","Jessie Ware"],"album":[["Future Nostalgia","Dua Lipa"],["Chromatica","Lady Gaga"],["Born This Way","Lady Gaga"],["What's Your Pleasure?","Jessie Ware"],["Heaven & Hell","Ava Max"]],"song":[["Don't Start Now","Dua Lipa"],["Physical","Dua Lipa"],["Break My Heart","Dua Lipa"],["Save Your Tears","The Weeknd"],["Rain On Me","Lady Gaga","Rain On Me (with Ariana Grande)"],["Blinding Lights","The Weeknd"],["In Your Eyes","The Weeknd"],["Levitating","Dua Lipa"],["911","Lady Gaga"],["Babylon","Lady Gaga"]]},"Country":{"artist":[],"album":[],"song":[]}},'2021':{"R&B/Hip-Hop":{"artist":["Doja Cat","Karol Conká","The Weeknd","Lil Nas X","Don L","Cardi B","Beyoncé","SZA","Rihanna","Megan Thee Stallion"],"album":[["Planet Her","Doja Cat"],["333","Tinashe"],["Ambulante","Karol Conká"],["Hot Pink","Doja Cat"],["After Hours","The Weeknd"],["MONTERO","Lil Nas X"],["Roteiro Pra Ainouz Vol. 3","Don L"],["Batuk Freak","Karol Conká"],["Ctrl","SZA"],["Aaliyah","Aaliyah"]],"song":[["Need to know","Doja Cat"],["Saudade",""],["WAP","Cardi B"],["Streets","Doja Cat"],["Woman","Doja Cat"],["X",""],["Ain’t shit","Doja Cat"],["Dilúvio",""],["Been like this","Doja Cat"],["Sandália",""]]},"Latin":{"artist":["Luísa Sonza","Pabllo Vittar","Jão","Karol Conká","Duda Beat","Marina Sena","Potyguara Bardo","Anavitória","Don L","Novos Baianos"],"album":[["DOCE 22","Luísa Sonza"],["Batidão Tropical","Pabllo Vittar"],["PIRATA","Jão"],["Simulacre","Potyguara Bardo"],["De Primeira","Marina Sena"],["Te Amo Lá Fora","Duda Beat"],["Ambulante","Karol Conká"],["Acabou Chorare","Novos Baianos"],["COR","Anavitória"],["Roteiro Pra Ainouz Vol. 3","Don L"]],"song":[["Ultra Som",""],["melhor sozinha","Luísa Sonza"],["Saudade",""],["Por Supuesto","Marina Sena"],["A Lua",""],["o conto dos dois mundos",""],["penhasco","Luísa Sonza"],["A menina dança","Novos Baianos"],["Ânsia",""],["Acontece","Jão"]]},"Rock & Alternative":{"artist":["Billie Eilish","Kali Uchis","Lorde","Lana del rey","Fiona Apple","Halsey","Phoebe Bridgers","Willow","Melanie Martinez","The Neighbourhood"],"album":[["Happier Than Ever","Billie Eilish"],["Sin Miedo","Kali Uchis"],["folklore","Taylor Swift"],["Fetch the Bolt Cutters","Fiona Apple"],["dont smile at me","Billie Eilish"],["evermore","Taylor Swift"],["WHEN WE ALL FALL ASLEEP","Billie Eilish"],["Melodrama","Lorde"],["Norman fucking Rockwell","Lana Del Rey"],["Punisher","Phoebe Bridgers"]],"song":[["telepatia","Kali Uchis"],["Rack of his","Fiona Apple"],["Your Power","Billie Eilish"],["//AGUARDIENTE Y LIMÓN %ᵕ‿‿ᵕ%","Kali Uchis"],["cardigan","Taylor Swift"],["lovely","Billie Eilish"],["naive",""],["Green Light","Lorde"],["LA Money",""],["gold rush","Taylor Swift"]]},"K-Pop":{"artist":["BLACKPINK","BTS","LISA"],"album":[["THE ALBUM","BLACKPINK"],["MAP OF THE SOUL : 7","BTS"]],"song":[["Lovesick Girls","BLACKPINK"],["Pretty Savage","BLACKPINK"],["MONEY","LISA"]]},"Dance/Eletronic":{"artist":["Dua Lipa","Lady Gaga","Madonna","Britney Spears","Kylie Minogue"],"album":[["Future Nostalgia","Dua Lipa"],["Chromatica","Lady Gaga"],["The Fame","Lady Gaga"],["Blackout","Britney Spears"],["Oil of every pearls","SOPHIE"]],"song":[["Ultra Som",""],["Levitating","Dua Lipa"],["Don’t Start Now","Dua Lipa"],["Love Again","Dua Lipa"],["Rain on Me","Lady Gaga"],["Break My Heart","Dua Lipa"],["NDA","Billie Eilish"],["Fun tonight","Lady Gaga"],["Replay","Lady Gaga"],["Blinding lights","The Weeknd"]]},"Country":{"artist":[],"album":[],"song":[]}},'2022':{"R&B/Hip-Hop":{"artist":["Doja Cat","Beyoncé","Steve Lacy","The Weeknd","SZA","Lizzo","Rihanna","Nicki Minaj","Lil Nas X","Bruno Mars"],"album":[["Planet Her","Doja Cat"],["RENAISSANCE","Beyoncé"],["Gemini Rights","Steve Lacy"],["Dawn FM","The Weeknd"],["SOS","SZA"],["Special","Lizzo"],["Hot Pink","Doja Cat"],["Montero","Lil Nas X"],["777","Latto"],["After Hours","The Weeknd"]],"song":[["Woman","Doja Cat"],["Buttons","Steve Lacy"],["Vegas","Doja Cat"],["Mercury","Steve Lacy"],["Out of Time","The Weeknd"],["Super Freaky Girl","Nicki Minaj"],["Big Energy","Latto"],["Need to Know","Doja Cat"],["Bad Habit","Steve Lacy"],["I Hate U","SZA"]]},"Latin":{"artist":["Anitta","Jovem Dionisio","Jão","Luísa Sonza","Glória Groove","Bad Bunny","Linn da quebrada","Marina Sena","LUDMILLA","Shakira"],"album":[["PIRATA","Jão"],["Versions of Me","Anitta"],["DOCE 22","Luísa Sonza"],["Acorda, Pedrinho","Jovem Dionisio"],["Lady Leste","Glória Groove"],["Un Verano Sin Ti","Bad Bunny"],["Trava Línguas","Linn da Quebrada"],["De Primeira","Marina Sena"],["Dança Entre Casais",""],["BAILE",""]],"song":[["Envolver","Anitta"],["Por Supuesto","Marina Sena"],["Cê me viu ontem",""],["ACORDA PEDRINHO","Jovem Dionisio"],["Celoso",""],["Acontece","Jão"],["Vermelho","Glória Groove"],["La Buena Vida","Camila Cabello"],["Santo",""],["medrosa",""]]},"Rock & Alternative":{"artist":["Rosalía","Billie Eilish","Omar Apollo","Kate Bush","Paula Cole","Rina Sawayama","Willow","Charli xcx","Lana del rey","Kali Uchis"],"album":[["MOTOMAMI","Rosalía"],["Happier Than Ever","Billie Eilish"],["Ivory","Omar Apollo"],["Hounds of Love","Kate Bush"],["This Fire","Paula Cole"],["Crash","Charli xcx"],["Hold the Girl","Rina Sawayama"],["Sin Miedo","Kali Uchis"],["WHEN WE ALL FALL ASLEEP","Billie Eilish"],["folklore","Taylor Swift"]],"song":[["Running up that hill","Kate Bush"],["Saoko","Rosalía"],["Candy","Rosalía"],["Middle of the night",""],["Where have all the cowboys gone?","Paula Cole"],["Happier than ever","Billie Eilish"],["Despechá","Rosalía"],["En el olvido","Omar Apollo"],["Move Me","Charli xcx"],["Overheated","Billie Eilish"]]},"Country":{"artist":["Nancy Sinatra","Orville Peck","Marília Mendonça"],"album":[["Boots","Nancy Sinatra"],["Batidão Tropical","Pabllo Vittar"],["Bronco","Orville Peck"]],"song":[["Where have all the cowboys gone?","Paula Cole"],["These boots are made for walkin","Nancy Sinatra"],["Cmon Baby, Cry","Orville Peck","C'mon Baby, Cry"]]},"K-Pop":{"artist":["BLACKPINK","NewJeans","BTS"],"album":[["BORN PINK","BLACKPINK"],["NewJeans 1st EP","NewJeans","NewJeans"],["THE ALBUM","BLACKPINK"]],"song":[["Pink Venom","BLACKPINK"],["Shut Down","BLACKPINK"],["Typa Girl","BLACKPINK"]]},"Dance/Eletronic":{"artist":["Beyoncé","Kylie Minogue","Lady Gaga","Dua Lipa","Madonna"],"album":[["RENAISSANCE","Beyoncé"],["Future Nostalgia","Dua Lipa"],["Aphrodite","Kylie Minogue"],["Born this way","Lady Gaga"],["Fever","Kylie Minogue"]],"song":[["Boys Don’t Cry","Anitta"],["BREAK MY SOUL","Beyoncé"],["CUFF IT","Beyoncé"],["All the lovers","Kylie Minogue"],["Fast times","Sabrina Carpenter"],["Te felicito","Shakira"],["ALIEN SUPERSTAR","Beyoncé"],["More More More","Kylie Minogue"],["Play",""],["Lights",""]]}},'2023':{"R&B/Hip-Hop":{"artist":["SZA","Doja Cat","Beyoncé","The Weeknd","Rihanna","Mariah Carey","Post Malone","Flora Matos","Nicki Minaj","Drake"],"album":[["SOS","SZA"],["RENAISSANCE","Beyoncé"],["Scarlet","Doja Cat"],["The Emancipation of Mimi","Mariah Carey"],["ANTI","Rihanna"],["Planet Her","Doja Cat"],["AFRODHIT","IZA"],["Starboy","The Weeknd"],["Pink Friday 2","Nicki Minaj"],["My 21st Century Blues","RAYE"]],"song":[["Kill Bill","SZA"],["Paint the town Red","Doja Cat"],["Snooze","SZA"],["Piloto","Flora Matos"],["Die For You","The Weeknd"],["Nobody Gets Me","SZA"],["Blind","SZA"],["MONACO","Bad Bunny"],["What It Is","Doechii"],["Needed Me","Rihanna"]]},"Latin":{"artist":["Luísa Sonza","Jão","Karol G","Los Hermanos","Marina Sena","Anitta","Bad Bunny","Shakira","Rita Lee","Pabllo Vittar"],"album":[["Escândalo Íntimo","Luísa Sonza"],["SUPER","Jão"],["MAÑANA SERÁ BONITO","KAROL G"],["Vício Inerente","Marina Sena"],["Ventura","Los Hermanos"],["Noitada","Pabllo Vittar"],["DOCE 22","Luísa Sonza"],["Nadie sabe lo que va a pasar mañana","Bad Bunny"],["AFRODHIT","IZA"],["Ligação",""]],"song":[["Sinais","Jão"],["TQG","KAROL G"],["Último Romance","Los Hermanos"],["Principalmente Me Sinto Arrasada",""],["São Paulo, 2015",""],["Shakira: Bzrp Music Sessions, Vol. 53",""],["Luísa Manequim",""],["Pra Ficar Comigo",""],["Chico","Luísa Sonza"],["Me Lambe","Jão"]]},"Rock & Alternative":{"artist":["Olivia Rodrigo","Los Hermanos","Rita Lee","Billie Eilish","Rosalía","Seafret","Legião Urbana","Lana Del Rey","RAYE","Gorillaz"],"album":[["GUTS","Olivia Rodrigo"],["Folklore","Taylor Swift"],["Happier Than Ever","Billie Eilish"],["Evermore","Taylor Swift"],["Tell Me It’s Real","Seafret"],["MOTOMAMI","Rosalía"],["AUSTIN","Post Malone"],["My 21st Century Blues","RAYE"],["Los Hermanos","Los Hermanos"],["Fruto Proibido","Rita Lee"]],"song":[["Vampire","Olivia Rodrigo"],["Love is embarrassing","Olivia Rodrigo"],["Bad idea, right?","Olivia Rodrigo"],["Último romance","Los Hermanos"],["Ballad of a homeschooled girl","Olivia Rodrigo"],["Atlantis","Seafret"],["Escapism","RAYE"],["Where have all the cowboys gone?","Paula Cole"],["All-american bitch","Olivia Rodrigo"],["Get him back!","Olivia Rodrigo"]]},"Country":{"artist":["Taylor Swift","Morgan Wallen","Shania Twain","Carrie Underwood","Kacey Musgraves"],"album":[["Dangerous","Morgan Wallen"],["One thing at a time","Morgan Wallen"],["Come on Over","Shania Twain"],["Speak Now (Taylor’s Version)","Taylor Swift"],["Red (Taylor’s Version)","Taylor Swift"]],"song":[["I wrote the book","Morgan Wallen"],["7 summers","Morgan Wallen"],["Wasted on you","Morgan Wallen"],["Where have all the cowboys gone?","Paula Cole"],["You’re still the one","Shania Twain"]]},"K-Pop":{"artist":["NewJeans","BLACKPINK"],"album":[["NewJeans 2nd EP","NewJeans"],["NewJeans ‘OMG’","NewJeans"]],"song":[["OMG","NewJeans"]]},"Dance/Eletronic":{"artist":["Dua Lipa","Beyoncé","Lady Gaga","Madonna","Kylie Minogue","Carly Rae Jepsen","Troye Sivan","Kim Petras","Jessie Ware"],"album":[["RENAISSANCE","Beyoncé"],["Future Nostalgia","Dua Lipa"],["The Loveliest Time","Carly Rae Jepsen"],["The Fame","Lady Gaga"],["Something to Give Each Other","Troye Sivan"],["Feed the Beast","Kim Petras"],["Trustfall","P!nk"],["Chromatica","Lady Gaga"],["That! Feels Good!","Jessie Ware"],["Born this Way","Lady Gaga"],[".mp3","Emilia"]],"song":[["River","Miley Cyrus"],["Dance the Night","Dua Lipa"],["Shakira: Bzrp Music Sessions",""],["Houdini","Dua Lipa"],["CUFF IT","Beyoncé"],["PROVENZA","KAROL G"],["Rush","Troye Sivan"],["Cha Cha Cha","Käärijä"],["Padam Padam","Kylie Minogue"],["BREAK MY SOUL","Beyoncé"]]}},'2024':{"R&B/Hip-Hop":{"artist":["Beyoncé","SZA","Rihanna","Flora Matos","Mariah Carey","Doja Cat","Tyla","The Weeknd","Megan Thee Stallion","Janet Jackson"],"album":[["SOS","SZA"],["Unapologetic","Rihanna"],["DOPAMINE","Normani"],["RENAISSANCE","Beyoncé"],["TYLA","Tyla"],["Lemonade","Beyoncé"],["Scarlet","Doja Cat"],["The Emancipation of Mimi","Mariah Carey"],["ANTI","Rihanna"],["4","Beyoncé"]],"song":[["Piloto","Flora Matos"],["Kill Bill","SZA"],["Love Drought","Beyoncé"],["Saturn","SZA"],["Paint the town red","Doja Cat"]]},"Latin":{"artist":["Jão","Pabllo Vittar","Luísa Sonza","Anitta","Flora Matos","Anavitória","Marina Sena","Duda Beat","Shakira","Liniker"],"album":[["SUPER","Jão"],["Escândalo Íntimo","Luísa Sonza"],["Batidão Tropical Vol. 2","Pabllo Vittar"],["Funk Generation","Anitta"],["Las Mujeres Ya No Lloran","Shakira"],["PIRATA","Jão"],["Tara e Tal","Duda Beat"],["Vício Inerente","Marina Sena"],["Caju","Liniker"],["LOBOS","Jão"]],"song":[["Piloto","Flora Matos"],["Sinais","Jão"],["Ai Ai Ai Mega Príncipe",""],["Não Vou te Deixar",""],["Gameboy",""],["O Triste é que eu te amo",""],["Iguaria",""],["Pra ficar comigo",""],["Sagrado profano",""],["Fria",""]]},"Rock & Alternative":{"artist":["Olivia Rodrigo","Billie Eilish","Beabadoobee","Sevdaliza","The Beatles","Rita Lee","Willow","Caroline Polachek","Carole King","Los Hermanos"],"album":[["GUTS","Olivia Rodrigo"],["HIT ME HARD AND SOFT","Billie Eilish"],["This is how tomorrow moves","beabadoobee"],["Folklore","Taylor Swift"],["Evermore","Taylor Swift"],["Help!","The Beatles"],["Desire, I want to turn into you","Caroline Polachek"],["Tapestry","Carole King"],["Happier than ever","Billie Eilish"],["But here we are","Foo Fighters"]],"song":[["Vampire","Olivia Rodrigo"],["Alibi","Sevdaliza"],["Casual","Chappell Roan"],["Love is embarrassing","Olivia Rodrigo"],["BIRDS OF A FEATHER","Billie Eilish"],["Take a bite","beabadoobee"],["WILDFLOWER","Billie Eilish"],["Dang","Caroline Polachek"],["My tears ricochet","Taylor Swift"],["Mad woman","Taylor Swift"]]},"Country":{"artist":["Beyoncé","Pabllo Vittar","Dasha","Shania Twain","Morgan Wallen"],"album":[["COWBOY CARTER","Beyoncé"],["Batidão Tropical Vol. 2","Pabllo Vittar"],["What Happens Now?","Dasha"],["Come On Over","Shania Twain"],["Music","Madonna"]],"song":[["TEXAS HOLD EM","Beyoncé","TEXAS HOLD 'EM"],["16 CARRIAGES","Beyoncé"],["ALLIIGATOR TEARS","Beyoncé","ALLIGATOR TEARS"],["Austin","Dasha"],["Pra te esquecer","Pabllo Vittar"]]},"K-Pop":{"artist":["ROSÉ","BLACKPINK","BTS","NewJeans"],"album":[],"song":[]},"Dance/Eletronic":{"artist":["Charli XCX","Dua Lipa","Lady Gaga","Conan Gray","Madonna","Troye Sivan","Sophie Ellis-Bextor","PinkPantheress","Britney Spears","Kylie Minogue"],"album":[["BRAT","Charli XCX"],["Radical Opstimism","Dua Lipa","Radical Optimism"],["RENAISSANCE","Beyoncé"],["Born this way","Lady Gaga"],["The fame","Lady Gaga"],["Chromatica","Lady Gaga"],["Heaven knows","PinkPantheress"],["Future Nostalgia","Dua Lipa"],["96 Months","Calvin Harris"],["Found Heaven","Conan Gray"],["Read My Lips","Sophie Ellis-Bextor"]],"song":[["Yes, and?","Ariana Grande"],["I LUV IT","Camila Cabello"],["Houdini","Dua Lipa"],["Girl, so confusing","Charli XCX"],["Training Season","Dua Lipa"],["Ai Ai Ai Mega Príncipe",""],["HOT TO GO","Chappell Roan"],["Illusion","Dua Lipa"],["Apple","Charli XCX"],["Sympathy is a knife","Charli XCX"]]}},'2025':{"R&B/Hip-Hop":{"artist":["Rihanna","Beyoncé","Doja Cat","SZA","Mariah Carey","Tyla","The Weeknd","Cardi B","Ravyn Lenae","Nicki Minaj"],"album":[["AM I THE DRAMA?","Cardi B"],["SOS","SZA"],["VIE","Doja Cat"],["ANTI","Rihanna"],["Good Girl Gone Bad","Rihanna"],["Bird’s Eye","Ravyn Lenae"],["Tyla","Tyla"],["Hurry Up Tomorrow","The Weeknd"],["FutureSex/LoveSounds","Justin Timberlake"],["Here For It All","Mariah Carey"]],"song":[["Love Me Not","Ravyn Lenae"],["Don’t Cha","The Pussycat Dolls"],["Jealous",""],["Cards",""],["Breakin Dishes","Rihanna","Breakin' Dishes"]]},"Latin":{"artist":["Jão","Marina Sena","Bad Bunny","Gaby Amarantos","Cazuza","Anitta","Legião Urbana","Anavitória","Pabllo Vittar","Luísa Sonza"],"album":[["Coisas Naturais","Marina Sena"],["Debi tirar mas fotos","Bad Bunny","DeBÍ TiRAR MáS FOToS"],["SUPER","Jão"],["Ideologia","Cazuza"],["Tropicoqueta","KAROL G"],["Rock Doido","Gaby Amarantos"],["Esquinas","Anavitória"],["Cara Ideal",""],["Pirata","Jão"],["Funk Generation","Anitta"]],"song":[["Numa Ilha","Marina Sena"],["Desmistificar","Marina Sena"],["Nuevayol","Bad Bunny"],["Supernova",""],["Dtmf","Bad Bunny"],["Lua cheia",""],["Devo me odiar",""],["Voy a llvarte pra pr","Bad Bunny","VOY A LLeVARTE PA PR"],["Tinta 90",""],["Romeo","Anitta"]]},"Rock & Alternative":{"artist":["Lola Young","Billie Eilish","Cazuza","Guitarricadelafuente","Legião Urbana","Marina","Olivia Rodrigo","Rita Lee","Lana del rey","Sombr"],"album":[["This wasn’t meant for you anyway","Lola Young"],["Ideologia","Cazuza"],["HIT ME HARD AND SOFT","Billie Eilish"],["Spanish Leather","Guitarricadelafuente"],["Folklore","Taylor Swift"],["I barely know her","Sombr"],["Heroina",""],["GUTS","Olivia Rodrigo"],["As quatro estações","Legião Urbana"],["FROOT","Marina"]],"song":[["Pipe Dream","Lola Young"],["Wish you were dead","Lola Young"],["Walk on by",""],["BIRDS OF A FEATHER","Billie Eilish"],["Hits Me Like A Rock","CSS"],["WILDFLOWER","Billie Eilish"],["Blues da piedade","Cazuza"],["CHIHIRO","Billie Eilish"],["Há tempos","Legião Urbana"],["Froot","Marina"]]},"Country":{"artist":["Beyoncé","Morgan Wallen","Pabllo Vittar"],"album":[["COWBOY CARTER","Beyoncé"],["I’m the problem","Morgan Wallen"],["Batidão Tropical Vol. 2","Pabllo Vittar"],["Dangerous","Morgan Wallen"],["Red (Taylor’s Version)","Taylor Swift"]],"song":[]},"K-Pop":{"artist":["Jennie","BLACKPINK","Lisa","HUNTR/X","ROSÉ"],"album":[["Ruby","JENNIE"],["Alter Ego","LISA"],["Kpop Demon Hunters",""]],"song":[["Jump","BLACKPINK"],["Like jennie","JENNIE"],["Golden","HUNTR/X"]]},"Dance/Eletronic":{"artist":["Lady Gaga","Charli xcx","Zara Larsson","Gaby Amarantos","PinkPantheress","Dua Lipa","Madonna","Britney Spears","Jade","Demi Lovato"],"album":[["MAYHEM","Lady Gaga"],["BRAT","Charli xcx"],["Fancy That","PinkPantheress"],["Rock Doido","Gaby Amarantos"],["Midnight Sun","Zara Larsson"],["The Fame","Lady Gaga"],["Radical Optimism","Dua Lipa"],["THAT’S SHOWBIZ BABY!","JADE"],["Euphoria",""],["FutureSex/LoveSounds","Justin Timberlake"]],"song":[["Abracadabra","Lady Gaga"],["Midnight Sun","Zara Larsson"],["Sports car","Tate McRae"],["House tour","Sabrina Carpenter"],["Nice to know you","PinkPantheress"],["Sympathy is a knife","Charli xcx"],["Just keep watching","Tate McRae"],["I like it",""],["Apple","Charli xcx"],["Garden of eden","Lady Gaga"]]}},'2026':{"R&B/Hip-Hop":{"artist":["Beyoncé","Rihanna","Michael Jackson","Tyla","FLO","Jhené Aiko","Jack Harlow","Ashanti","Bruno Mars","Leigh-Anne"],"album":[["Thriller","Michael Jackson"],["ANTI","Rihanna"],["B’Day","Beyoncé"],["A*Pop",""],["Westside Whimsy",""],["THERAPY AT THE CLUB",""],["My Ego Told Me To",""],["The Romantic",""],["SOS","SZA"],["THIS MUSIC MAY CONTAIN HOPE.",""]],"song":[["Beat It","Michael Jackson"],["Needed Me","Rihanna"],["Sundown",""],["Teia",""],["Human Nature","Michael Jackson"]],"artistMale":["Michael Jackson","Jack Harlow","Bruno Mars","The Weeknd","Robbie Williams"],"artistFemale":["Beyoncé","Rihanna","Tyla","Jhené Aiko","Ashanti"]},"Latin":{"artist":["Jão","Anitta","Luísa Sonza","Bad Bunny","Marina Sena","Wanessa","Sandy e Júnior","Rita Lee","Gaby Amarantos","Pabllo Vittar"],"album":[["Memórias Póstumas",""],["Brutal Paraíso",""],["Coisas Naturais","Marina Sena"],["Sandy & Junior 2006","","Sandy & Junior"],["EQUILIBRIVM",""],["Debi tirar mas fotos","Bad Bunny","DeBÍ TiRAR MáS FOToS"],["EQUILIBRIVM II",""],["Rock Doido","Gaby Amarantos"],["Escândalo Íntimo","Luísa Sonza"],["Un Verano Sin Ti","Bad Bunny"]],"song":[["Catedral",""],["Aurora",""],["Jetski",""],["Passeios Noturnos",""],["Diferentemente",""],["Jabuticabeira",""],["Coincidências",""],["Replay",""],["Combo da Sorte",""],["Loira Gelada",""]],"artistMale":["Jão","Bad Bunny","Pedro Sampaio","Guilherme Arantes","Jovuk"],"artistFemale":["Anitta","Luísa Sonza","Marina Sena","Wanessa","Rita Lee"]},"Rock & Alternative":{"artist":["Olivia Rodrigo","Lily Allen","Lola Young","Charli xcx","Billie Eilish","Rita Lee","Willow","Heart","Pat Benatar","Lorde"],"album":[["you seem pretty sad",""],["West End Girl","Lily Allen"],["This wasn’t meant for you","Lola Young"],["Music, fashion, film",""],["GUTS","Olivia Rodrigo"],["HIT ME HARD AND SOFT","Billie Eilish"],["Balacobaco","Rita Lee"],["Aqui, Ali, Em Qualquer Lugar",""],["Dreamboat Annie","Heart"],["folklore","Taylor Swift"]],"song":[["stupid song",""],["my way",""],["Pussy Palace","Lily Allen"],["Messy","Lola Young"],["the cure",""],["Madeline",""],["On Wires",""],["drop dead",""],["expectations",""],["Walk on by",""]],"artistMale":["Tame Impala"],"artistFemale":["Olivia Rodrigo","Lily Allen","Lola Young","Charli xcx","Billie Eilish"]},"Country":{"artist":["Nancy Sinatra"],"album":[["Nancy & Lee","Nancy Sinatra"]],"song":[]},"K-Pop":{"artist":["Jennie","BTS"],"album":[["Ruby","JENNIE"],["DEADLINE",""],["ARIRANG","BTS"]],"song":[["like Jennie","JENNIE"],["Dracula",""]],"artistMale":["BTS"],"artistFemale":["Jennie"]},"Dance/Eletronic":{"artist":["Madonna","Slayyyter","Harry Styles","PinkPantheress","KATSEYE","Britney Spears","Zara Larsson","Lady Gaga","Michael Medrano","Jade"],"album":[["WOR$T GIRL IN AMERICA","Slayyyter"],["Kiss All The Time","Harry Styles"],["Fancy That","PinkPantheress"],["CONFESSIONS II","Madonna"],["WILD",""],["THATS SHOWBIZ BABY","JADE","THAT'S SHOWBIZ BABY!"],["Rock Doido","Gaby Amarantos"],["Midnight Sun","Zara Larsson"],["MAYHEM","Lady Gaga"],["Deadbeat",""]],"song":[["Stateside","PinkPantheress"],["DANCE…",""],["Nice to know you","PinkPantheress"],["Love sensation",""],["CANNIBALISM!",""],["GÁS SATION",""],["Midnight Sun","Zara Larsson"],["Fame is a Gun",""],["Are you listening yet?",""],["PINKY UP",""]],"artistMale":["Harry Styles","Michael Medrano","Tame Impala"],"artistFemale":["Madonna","Slayyyter","PinkPantheress","Britney Spears"]}}};
function curatedGenreRows(list,kind,selection){
  const norm=n=>genreIdentity('artist',{name:n}).slice(7);
  const prefix=(a,b)=>a.length>=3&&b.startsWith(a);
  const artistScore=(a,b)=>!a?1:a===b?3:prefix(a,b)||prefix(b,a)?2:0;
  return selection.map((item,i)=>{
    const [name,artist,...aliases]=Array.isArray(item)?item:[item,''];
    const names=[name,...aliases].map(norm).filter(Boolean),credit=kind==='artist'?'':norm(artist);
    const candidates=list.map(e=>{
      const title=norm(e.name),actual=norm(e.artist);
      const exact=names.includes(title),partial=names.some(n=>prefix(n,title)||prefix(title,n));
      const as=artistScore(credit,actual);
      return {e,score:exact?(as?100+as:90):partial?(as?50+as:40):0};
    }).filter(x=>x.score>0).sort((a,b)=>b.score-a.score||b.e.totalUnits-a.e.totalUnits||a.e.peak-b.e.peak||a.e.name.localeCompare(b.e.name));
    // Exact title first; then credited prefix; use the highest year-end metric
    // to resolve multiple versions sharing a prefix, retaining the chart spelling.
    const match=candidates[0]?.e;
    if(!match)return {name,artist:kind==='artist'?name:artist,kind,position:i+1,totalUnits:null};
    return {...match,position:i+1};
  });
}
function genreCards(title,rows,kind,curated=false,metricOverride='',sort='official'){
  const limit=curated?rows.length:rows.length>=10?10:Math.min(5,rows.length);
  return '<section class="orig-top5"><h2>'+esc(title)+' - Top '+limit+'</h2><div class="exact-goat-page"><div class="exact-chart-list">'+rows.slice(0,limit).map((e,i)=>{
    const rank=i+1, metric=metricOverride||(kind==='song'?'TOTAL POINTS':'TOTAL UNITS');
    return '<article class="chart-card goat-weekly-card"><div class="desktop-row"><div class="rank-wrap"><div class="rank-num">'+rank+'</div></div><div class="cover">'+refThumb(e,kind,true)+'</div><div class="entry"><div class="entry-title">'+entityLink(e,kind)+'</div>'+(kind==='artist'?'':'<div class="artist">'+artistLink(e.artist)+'</div>')+'</div><div class="right"><div class="actions"><button class="action details-btn" data-genre-detail aria-label="Toggle details">+</button></div></div></div><div class="mobile-row"><div class="m-rank"><div class="m-rank-num">'+rank+'</div></div><div class="m-cover">'+refThumb(e,kind,true)+'</div><div class="m-entry"><div class="m-title">'+entityLink(e,kind)+'</div>'+(kind==='artist'?'':'<div class="m-artist">'+artistLink(e.artist)+'</div>')+'</div><div class="m-actions"><button class="action details-btn" data-genre-detail aria-label="Toggle details">+</button></div></div><div class="details-panel goat-weekly-details"><div class="details-grid"><div class="detail-box"><span>'+metric+'</span><strong>'+(e.totalUnits==null?'—':metric==='TOTAL STREAMS'?fmtYecStreams(e.totalUnits):fmtNum(e.totalUnits))+'</strong></div>'+(sort==='official'?'':'<div class="detail-box"><span>'+(sort==='weeks'?'Weeks on Chart':'Chart Performance')+'</span><strong>'+fmtNum(sort==='weeks'?(e.uniqueWeeks??e.weeks??0):(e.positionPerformance??e.chartPerformance??0))+'</strong></div>')+'</div></div></article>';
  }).join('')+'</div></div>'+(!limit?'<p>No classified eligible entries yet.</p>':'')+'</section>';
}
async function yecGenreBrowserRows(year,genre,kind,until=''){
  const curated=CURATED_YEC_GENRES[year]?.[genre];
  const [list,meta]=await Promise.all([genreYearEntries(year,kind,until),curated?Promise.resolve(null):loadGenreMetadata()]);
  if(curated){
    let rows=curatedGenreRows(list,kind,curated[kind]);
    if(String(year)==='2024'&&genre==='Dance/Eletronic'&&kind==='album')rows=rows.sort((a,b)=>(b.totalUnits??-Infinity)-(a.totalUnits??-Infinity)||a.position-b.position).slice(0,10).map((e,i)=>({...e,position:i+1}));
    return rows;
  }
  const resolve=e=>{
    const direct=meta.entries?.[e.key]?.genre;if(direct)return direct;
    if(kind!=='song')return '';
    const releases=[...e.releaseKeys],values=releases.map(k=>meta.entries?.[k]?.genre);
    return values.length&&values.every(g=>g&&g===values[0])?values[0]:'';
  };
  const matches=list.filter(e=>genreCategories(resolve(e)).includes(genre));
  return matches.slice(0,matches.length>=10?10:Math.min(5,matches.length));
}
function ensureYecBrowserStyle(){
  if(document.getElementById('yec-browser-style'))return;
  const style=document.createElement('style');style.id='yec-browser-style';
  style.textContent=`
  .yec-browser{margin:36px 0;color:var(--foreground)}
  .yec-browser>h2{margin:0 0 20px;padding:15px 20px;background:var(--accent,#00ef9c);color:#111;font-size:clamp(20px,3vw,32px);font-weight:800;line-height:1.2}
  .yec-browser-select{display:block;max-width:100%;width:min(100%,320px);padding:12px;margin:0 0 22px;background:var(--card);color:var(--foreground);border:1px solid var(--border);font:inherit;border-radius:6px}
  .yec-browser-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:28px 24px;align-items:start}
  .yec-browser-card{display:block;width:100%;min-width:0;text-align:left;border:0;background:none;color:inherit;padding:0;cursor:pointer;font:inherit;text-decoration:none}
  .yec-browser-card:focus-visible{outline:2px solid currentColor;outline-offset:5px;border-radius:0!important}
  .yec-browser-art{position:relative;aspect-ratio:1;margin-bottom:18px;border-radius:0!important;background:var(--muted);isolation:isolate}
  .yec-browser-art .ref-thumb{width:100%!important;height:100%!important;border-radius:0!important;overflow:hidden;display:flex;align-items:center;justify-content:center}
  .yec-browser-art .ref-thumb img{border-radius:0!important;object-fit:contain!important;object-position:center!important;transform:none!important;scale:none!important}
  .yec-browser-arrow{position:absolute;bottom:-9px;left:0;background:var(--accent,#00ef9c);color:#111;width:30px;height:30px;display:grid;place-items:center;font-size:23px;font-weight:600}
  .yec-browser-rank{position:absolute;top:8px;left:8px;background:#111;color:#fff;padding:4px 8px;border-radius:0!important;font-weight:800;font-size:13px}
  .yec-browser-title{display:block;font-weight:750;line-height:1.25;font-size:clamp(14px,1.8vw,20px);overflow-wrap:anywhere}
  .yec-browser-leader{display:block;font-size:13px;opacity:.75;margin-top:5px;overflow-wrap:anywhere}
  .yec-browser-detail{margin-top:24px;scroll-margin-top:100px}
  .yec-browser-detail[hidden]{display:none}
  .yec-browser-back{background:var(--card);color:inherit;border:1px solid var(--border);border-radius:5px;padding:9px 14px;cursor:pointer;font:inherit}
  @media(max-width:900px){.yec-browser-grid{grid-template-columns:repeat(3,minmax(0,1fr));gap:22px 18px}}
  @media(max-width:600px){.yec-browser-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:24px 12px}.yec-browser-art,.yec-browser-art .ref-thumb{border-radius:0!important}}

  .yec-editorial{--yec-space:clamp(16px,3vw,40px)}
  .yec-editorial .yec-feature{padding:var(--yec-space);margin:0 0 22px;background:var(--card);color:var(--foreground);min-width:0;border-radius:0}
  .yec-editorial .yec-feature-song{background:linear-gradient(180deg,color-mix(in srgb,var(--accent) 28%,#141414),#080808 85%);color:#fff;padding-top:clamp(24px,4vw,52px);padding-bottom:clamp(30px,5vw,64px)}
  .yec-feature-kicker{font-size:12px;letter-spacing:.28em;font-weight:800;color:var(--accent);border-bottom:1px solid var(--accent);padding:0 0 12px;margin-bottom:clamp(20px,5vw,60px);text-transform:uppercase}
  .yec-feature-kicker:before{content:'';display:inline-block;width:12px;height:22px;background:var(--accent);vertical-align:middle;margin-right:14px}
  .yec-feature-head{display:flex;align-items:center;justify-content:space-between;gap:12px;margin:0 0 24px}
  .yec-feature-head h2{font-size:clamp(24px,3vw,38px);font-weight:900;line-height:1.05;margin:0;color:inherit;letter-spacing:-.035em}
  .yec-feature-view{color:inherit!important;border:1px solid currentColor;border-radius:0;padding:7px 12px;font-size:11px;font-weight:700;letter-spacing:.12em;white-space:nowrap;text-decoration:none!important}
  .yec-feature-view:hover{background:var(--accent);color:#111!important;border-color:var(--accent)}
  .yec-feature-grid{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:clamp(12px,2vw,24px);align-items:start}
  .yec-feature-card{min-width:0;color:inherit}
  .yec-feature-art{position:relative;aspect-ratio:1;margin-bottom:17px;background:var(--muted);isolation:isolate}
  .yec-editorial .yec-feature-art .ref-thumb{width:100%!important;height:100%!important;aspect-ratio:1!important;border-radius:0!important;overflow:hidden!important;margin:0!important}
  .yec-editorial .yec-feature-art img{width:100%!important;height:100%!important;object-fit:contain!important;object-position:center!important;border-radius:0!important;transform:none!important;scale:none!important}
  .yec-feature-rank{position:absolute;bottom:-8px;left:0;min-width:32px;height:32px;padding:0 8px;display:grid;place-items:center;background:var(--accent);color:#111;font-weight:900;font-size:22px;line-height:1;z-index:2}
  .yec-feature-name{font-size:clamp(14px,1.65vw,20px);font-weight:800;line-height:1.25;overflow-wrap:anywhere}
  .yec-feature-credit{font-size:clamp(12px,1.4vw,17px);line-height:1.3;opacity:.82;margin-top:4px;overflow-wrap:anywhere}
  .yec-feature-name a,.yec-feature-credit a{color:inherit!important}
  .yec-feature-song .yec-feature-head{display:block;grid-area:heading;align-self:start;margin:0}
  .yec-feature-song .yec-feature-head h2{font-size:clamp(30px,5vw,64px);color:var(--accent);text-transform:uppercase;margin:0 0 18px;letter-spacing:-.04em}
  .yec-feature-song .yec-feature-head .yec-feature-view{display:inline-block;color:var(--accent)!important}
  .yec-feature-song .yec-feature-head .yec-feature-view:hover{color:#111!important}
  .yec-editorial .yec-browser{padding:var(--yec-space);margin:0;background:var(--card)}
  .yec-editorial .yec-browser>h2{font-weight:900;letter-spacing:-.02em}
  .yec-editorial .yec-browser-select,.yec-editorial .yec-browser-back{border-radius:0}
  .yec-editorial .yec-browser-rank{background:var(--accent);color:#111}
  @media(max-width:760px){
    .yec-feature-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:22px 14px}
    .yec-feature-song .yec-feature-head{margin-bottom:4px}
    .yec-feature-head{margin-bottom:18px}
    .yec-feature-rank{font-size:18px;height:28px;min-width:28px}
  }

  /* Editorial overview: keep the complete chart within a comfortable reading width. */
  body.portal-mode .orig-page.yec-editorial{width:100%;max-width:1160px!important;margin-inline:auto!important;box-sizing:border-box}
  .yec-editorial .yec-feature,.yec-editorial .yec-browser{box-sizing:border-box;padding-inline:clamp(18px,4.2vw,56px)}
  @media(min-width:761px){
    .yec-editorial .yec-feature-grid{max-width:940px;margin-inline:auto;gap:18px}
    .yec-editorial .yec-feature-head,.yec-editorial .yec-feature-kicker{max-width:940px;margin-inline:auto}
    .yec-editorial .yec-feature-song .yec-feature-head{width:100%;margin:0}
    .yec-editorial .yec-feature-song .yec-feature-head h2{font-size:clamp(28px,3.3vw,46px)}
    .yec-editorial .yec-feature-song{padding-top:36px;padding-bottom:76px}
    .yec-editorial .yec-feature-kicker{margin-bottom:54px}
    .yec-editorial .yec-feature-name{font-size:16px}
    .yec-editorial .yec-feature-credit{font-size:14px}
    .yec-editorial .yec-feature-head h2{font-size:30px}
    .yec-editorial .yec-browser-grid{max-width:940px;margin-inline:auto}
  }
  @media(min-width:1350px){
    body.portal-mode .orig-page.yec-editorial{max-width:1120px!important}
  }

  /* Anchor artwork, not the bottom of variable-length titles. */
  .yec-editorial .yec-feature-card{align-self:start!important;display:flex;flex-direction:column;justify-content:flex-start;min-width:0}
  .yec-editorial .yec-feature-art{flex:none;width:100%;aspect-ratio:1;box-sizing:border-box;margin:0 0 14px}
  .yec-editorial .yec-feature-name,.yec-editorial .yec-feature-credit{position:static;white-space:normal;overflow-wrap:anywhere}
  .yec-editorial .yec-feature-name{margin:0;line-height:1.22}
  .yec-editorial .yec-feature-credit{margin:4px 0 0;line-height:1.25}
  @media(min-width:761px){
    .yec-editorial .yec-feature-song .yec-feature-head{align-self:start!important}
  }

  .yec-editorial .yec-song-overview{display:grid;grid-template-columns:minmax(0,2fr) minmax(0,4fr);gap:20px;max-width:940px;margin-inline:auto;align-items:start}
  .yec-editorial .yec-song-leader,.yec-editorial .yec-song-side{min-width:0}
  .yec-editorial .yec-song-side{display:flex;flex-direction:column;align-items:stretch}
  .yec-editorial .yec-song-side .yec-feature-head{display:block;margin:0;width:100%;max-width:none;flex:none}
  .yec-editorial .yec-song-side .yec-feature-head h2{font-size:clamp(26px,3vw,44px);line-height:1.06}
  .yec-editorial .yec-song-runners{display:grid!important;grid-template-columns:repeat(4,minmax(0,1fr));gap:18px;align-items:start!important;margin-top:clamp(24px,4vw,52px)}
  .yec-editorial .yec-song-runners>.yec-feature-card{align-self:start!important;margin:0!important;min-width:0}
  .yec-editorial .yec-song-runners .yec-feature-art{width:100%;aspect-ratio:1;flex:none;margin:0 0 14px!important}
  .yec-editorial .yec-song-leader .yec-feature-rank{top:12px;left:12px;bottom:auto;height:46px;min-width:46px;font-size:36px}
  @media(min-width:761px){
    /* The heading stays above the runners in a single flex column.
       Its height equals the difference between the square cover sizes. */
    .yec-editorial .yec-song-overview{container-type:inline-size;grid-template-columns:minmax(0,1fr) minmax(0,2fr)}
    .yec-editorial .yec-song-side{display:flex!important;flex-direction:column!important;align-items:stretch!important;gap:0!important}
    .yec-editorial .yec-song-side .yec-feature-head{grid-area:auto!important;align-self:stretch!important;box-sizing:border-box;display:block!important;height:calc((100cqw - 20px)/6 + 13.5px);flex:none!important;margin:0!important;max-width:none}
    .yec-editorial .yec-song-side .yec-feature-head h2{font-size:clamp(22px,3cqw,38px);margin-bottom:12px}
    .yec-editorial .yec-song-runners{width:100%;grid-template-columns:repeat(4,minmax(0,1fr))!important;gap:18px!important;margin:0!important;align-items:start!important}
    .yec-editorial .yec-song-leader .yec-feature-art,.yec-editorial .yec-song-runners .yec-feature-art{margin-bottom:14px!important}
  }
  @media(max-width:760px){
    .yec-editorial .yec-song-overview{grid-template-columns:1fr;gap:24px}
    .yec-editorial .yec-song-leader{max-width:400px;width:100%;justify-self:center}
    .yec-editorial .yec-song-runners{grid-template-columns:repeat(2,minmax(0,1fr));gap:24px 14px;margin-top:24px}
  }

  /* Match Browse artwork to the five-column featured artist grid. */
  .yec-editorial .yec-browser-grid{grid-template-columns:repeat(5,minmax(0,1fr));gap:28px clamp(12px,2vw,24px);align-items:start}
  @media(min-width:761px){.yec-editorial .yec-browser-grid{max-width:940px;gap:28px 18px;margin-inline:auto}}
  @media(max-width:760px){.yec-editorial .yec-browser-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:24px 14px}}
  `;document.head.appendChild(style);
}
function yecEditorialTop5(title,entries,kind,path,year){
  if(!entries?.length)return '';
  const head='<div class="yec-feature-head"><h2>'+esc(title)+'</h2><a class="yec-feature-view" href="'+escAttr(appHref(path))+'" data-portal-link="'+escAttr(path)+'">VIEW CHART</a></div>';
  const cards=entries.slice(0,5).map((e,i)=>'<div class="yec-feature-card"><div class="yec-feature-art">'+refThumb(e,kind,true)+'<span class="yec-feature-rank">'+(i+1)+'</span></div><div class="yec-feature-name">'+entityLink(e,kind)+'</div>'+(kind==='artist'?'':'<div class="yec-feature-credit">'+artistLink(e.artist||'')+'</div>')+'</div>');
  return '<section class="yec-feature yec-feature-'+kind+'">'+(kind==='song'?'<div class="yec-feature-kicker">Year-End Charts '+esc(year)+'</div><div class="yec-song-overview"><div class="yec-song-leader">'+cards[0]+'</div><div class="yec-song-side">'+head+'<div class="yec-song-runners">'+cards.slice(1).join('')+'</div></div></div>':head+'<div class="yec-feature-grid">'+cards.join('')+'</div>')+'</section>';
}
// The 2026 special is a separate, lazy-loaded experience; annual chart routes stay unchanged.
let yec2026Assets=null;
function yec2026Promo(label='Explore 2026'){
  return '<a class="ym-promo" href="'+appHref('/year-end/2026')+'" data-portal-link="/year-end/2026"><div><small>2026 YEAR-END SPECIAL</small><strong>The Year in Motion</strong></div><b>'+esc(label)+' →</b></a>';
}
function ensureYec2026Style(){
  if(document.getElementById('yec-2026-css'))return;
  const css=document.createElement('link');css.id='yec-2026-css';css.rel='stylesheet';css.href=appHref('/year-end/2026/experience.css?v=20261218-7');document.head.appendChild(css);
}
async function renderYearEndExperience(){
  const routeStamp=routeEpoch;
  ensureYec2026Style();
  if(!yec2026Assets)yec2026Assets=new Promise((resolve,reject)=>{
    const css=document.createElement('link');css.rel='stylesheet';css.id='yec-2026-stories-css';css.href=appHref('/year-end/2026/stories.css?v=20261218-7');if(!document.getElementById(css.id))document.head.appendChild(css);
    const load=(file)=>new Promise((ok,fail)=>{const script=document.createElement('script');script.src=appHref('/year-end/2026/'+file+'?v=20261218-7');
      script.onload=ok;script.onerror=()=>{script.remove();fail(new Error('The 2026 experience could not load.'))};document.head.appendChild(script)});
    Promise.all([load('stories.js').catch(()=>null),load('motion.js').catch(()=>null),load('experience.js')]).then(resolve,error=>{yec2026Assets=null;reject(error)});
  });
  await yec2026Assets;
  const isActive=()=>{const p=routeParts();return routeStamp===routeEpoch&&p[0]==='year-end'&&p[1]==='2026'};
  if(!isActive())return;
  if(!window.DaegonYec2026)throw new Error('The 2026 experience did not initialize.');
  await window.DaegonYec2026.render({portalEl,shellHtml,setMode,setMeta,appHref,esc,escAttr,fmtDate,fmtNum,entityPath,chartPath,refThumb,bindLinks,hydratePortalImages,loadOfficialPeriodWeekly,loadYecExact,metricNumber,resolveImage,curatedNewArtists:CURATED_NEW_ARTISTS_EXACT['2026'],genres:YEC_GENRES,loadGenreRows:yecGenreBrowserRows,isActive});
}
async function renderYearEndIndex(){
  const routeStamp=routeEpoch;
  ensureYec2026Style();
  loading('Year-End Charts');
  const [songs,albums,artists]=await Promise.all([
    loadYecExact('yearEndSongs'),
    loadYecExact('yearEndAlbums'),
    loadYecExact('yearEndArtists')
  ]);
  const allYears=songs.years||[];
  const years=allYears.filter(y=>y>='2017'&&completedYecYear(y));
  let selected=new URLSearchParams(location.search).get('year')||(years[0]||'');
  if(!years.includes(selected))selected=years[0]||selected;
  const SONG_CHARTS=[
    {id:'yearEndSongs',title:'Daegon 100'},{id:'yearEndRadio',title:'Radio Songs'},{id:'yearEndDigitalSongsSales',title:'Digital Songs Sales'},{id:'yearEndStreamingSongs',title:'Streaming Songs'}
  ];
  const ALBUM_CHARTS=[
    {id:'yearEndAlbums',title:'Top 100 Albums'},{id:'yearEndTopAlbumSales',title:'Top Album Sales'},{id:'yearEndTopStreamingAlbums',title:'Top Streaming Albums'}
  ];
  const ARTIST_CHARTS=[
    {id:'yearEndArtists',title:'Top Artists'},{id:'yecHot100Artists',title:'Daegon 100 - Artists'},{id:'yecArtist50Female',title:'Top Artists - Female'},{id:'yecArtist50Male',title:'Top Artists - Male'},{id:'yecArtist50DuoGroup',title:'Top Artists - Duo/Group'},{id:'yearEndNewArtists',title:'Top New Artists'},{id:'yecTop100AlbumsArtists',title:'Top 100 Albums - Artists'},{id:'yecSalesArtists',title:'Top Sales Artists'},{id:'yecStreamingArtists',title:'Top Streaming Artists'},{id:'yecRadioSongsArtists',title:'Radio Songs - Artists'}
  ];
  const allCharts=[...SONG_CHARTS,...ALBUM_CHARTS,...ARTIST_CHARTS];
  const groups={
    Overall:['yearEndArtists','yecArtist50DuoGroup','yecArtist50Female','yecArtist50Male','yearEndNewArtists','yearEndSongs','yearEndAlbums'],
    'Daegon 100':['yearEndSongs','yecHot100Artists'],
    'Top 100 Albums':['yearEndAlbums','yecTop100AlbumsArtists'],
    'Artist 50':['yearEndArtists','yecArtist50DuoGroup','yecArtist50Female','yecArtist50Male','yearEndNewArtists'],
    Streaming:['yearEndStreamingSongs','yearEndTopStreamingAlbums','yecStreamingArtists'],
    Sales:['yearEndDigitalSongsSales','yearEndTopAlbumSales','yecSalesArtists'],
    Radio:['yearEndRadio','yecRadioSongsArtists']
  };
  let browserSelected='Overall';
  const browserOptions=[...Object.keys(groups),...YEC_GENRES];
  const chartCache=new Map([['yearEndSongs',Promise.resolve(songs)],['yearEndAlbums',Promise.resolve(albums)],['yearEndArtists',Promise.resolve(artists)]]);
  function chartData(id){if(!chartCache.has(id))chartCache.set(id,loadYecExact(id).catch(e=>{chartCache.delete(id);throw e}));return chartCache.get(id)}
  async function drawBrowser(root,detail,year,category){
    detail.hidden=true;detail.innerHTML='';
    root.innerHTML='<p role="status">Loading chart leaders…</p>';
    const genre=YEC_GENRES.includes(category);
    const kinds=['song','album','artist'];
    const curatedGender=CURATED_YEC_GENRES[year]?.[category];
    const definitions=[['Duo/Group','GROUP','artistGroup'],['Female','FEMALE','artistFemale'],['Male','MALE','artistMale']];
    const limitRows=rows=>rows.slice(0,rows.length>=5?5:rows.length>=3?3:rows.length?1:0).map((e,i)=>({...e,position:i+1}));
    const sortRows=rows=>[...rows].sort((a,b)=>(b.totalUnits??-Infinity)-(a.totalUnits??-Infinity)||a.position-b.position);
    async function splitArtists(title,base,metric,manual=null){
      const meta=await loadExactArtistMetadata();
      const list=manual?await genreYearEntries(year,'artist'):null;
      const slices=definitions.map(([label,classification,key])=>{
        const rows=manual&&Object.prototype.hasOwnProperty.call(manual,key)
          ?curatedGenreRows(list,'artist',manual[key])
          :sortRows(base.filter(e=>confirmedArtistCategory(meta,e.name)===classification));
        return {kind:'artist',title:title+' - '+label,rows:limitRows(rows),metric};
      }).filter(c=>c.rows.length);
      return slices.length>=2?slices:[];
    }
    const excluded=new Set(['yecArtist50DuoGroup','yecArtist50Female','yecArtist50Male']);
    const aggregateDefs={yecHot100Artists:['songs','points','TOTAL POINTS'],yecTop100AlbumsArtists:['albums','units','TOTAL UNITS'],yecRadioSongsArtists:['radioSongs','audience','TOTAL AUDIENCE']};
    async function fullArtistData(id){
      const key='full:'+id;
      if(!chartCache.has(key)){
        let job;
        if(id==='yearEndArtists')job=computeTopArtistsYec(false);
        else if(id==='yecStreamingArtists'||id==='yecSalesArtists')job=combinedArtistPeriods(id==='yecStreamingArtists'?'streams':'sales','year').then(entriesByYear=>({entriesByYear}));
        else {const def=aggregateDefs[id];job=computeArtistAggregateExact(def[0],officialYearEnd[id].title,def[1],undefinedFullLimit);}
        chartCache.set(key,job.catch(e=>{chartCache.delete(key);throw e}));
      }
      return chartCache.get(key);
    }
    const undefinedFullLimit=Infinity;
    async function newGenreArtistCard(){
      const curated=CURATED_YEC_GENRES[year]||{},newCandidates=CURATED_NEW_ARTISTS_EXACT[year]||[];
      const norm=name=>genreIdentity('artist',{name});
      const eligibleKeys=new Set(newCandidates.map(norm));
      const [base,metadata]=await Promise.all([genreYearEntries(year,'artist'),loadGenreMetadata().catch(()=>({entries:{}}))]);
      // Prefer the user's classifications for the selected year (including gender-specific lists).
      // Use verified historical artist genre classifications only when no editorial category exists.
      function artistGenres(e){
        const key=norm(e.name);
        const fromYear=Object.entries(curated).filter(([,v])=>['artist','artistMale','artistFemale','artistGroup'].some(k=>(v[k]||[]).some(n=>norm(Array.isArray(n)?n[0]:n)===key))).map(([g])=>g);
        if(fromYear.length)return fromYear;
        const historical=new Set();
        for(const data of Object.values(CURATED_YEC_GENRES))for(const [g,v] of Object.entries(data)){
          if((v.artist||[]).some(n=>norm(Array.isArray(n)?n[0]:n)===key))historical.add(g);
        }
        if(historical.size)return [...historical];
        const entry=metadata.entries?.[key];
        if(!entry?.genre||entry.source==='unresolved')return [];
        const g=String(entry.genre);
        return genreCategories(g).concat(/alternativo/i.test(g)?['Rock & Alternative']:[]);
      }
      const seen=new Set();
      const matches=base.filter(e=>eligibleKeys.has(norm(e.name))&&e.totalUnits>0&&artistGenres(e).includes(category)).filter(e=>{const k=norm(e.name);if(seen.has(k))return false;seen.add(k);return true});
      const rows=limitRows(sortRows(matches));
      const display=category==='Dance/Eletronic'?'Dance/Electronic':category;
      return [{kind:'artist',title:'Top New '+display+' '+(rows.length===1?'Artist':'Artists'),rows,metric:'TOTAL UNITS'}];
    }
    const cards=await Promise.allSettled(genre?[...kinds.map(async kind=>{
      const title='Top '+category+' '+({song:'Songs',album:'Albums',artist:'Artists'}[kind]);
      const rows=await yecGenreBrowserRows(year,category,kind);
      const card={kind,title,rows};
      if(kind!=='artist'||!rows.length)return [card];
      try{return [card,...await splitArtists(title,rows,'TOTAL UNITS',curatedGender)]}
      catch(e){console.warn('Genre artist subdivisions unavailable',e);return [card]}
    }),newGenreArtistCard()]:(groups[category]||groups.Overall).filter(id=>!excluded.has(id)).map(async id=>{
      const data=await chartData(id);
      const kind=data.kind||officialYearEnd[id].kind,title=allCharts.find(x=>x.id===id)?.title||data.title,rows=data.entriesByYear[year]||[];
      const card={id,kind,title,rows};
      if(kind!=='artist'||id==='yearEndNewArtists'||!rows.length)return [card];
      const metric=aggregateDefs[id]?.[2]||(id==='yecStreamingArtists'?'TOTAL STREAMS':id==='yecSalesArtists'?'TOTAL SALES':'TOTAL UNITS');
      try{const full=await fullArtistData(id);return [card,...await splitArtists(title,full.entriesByYear[year]||[],metric)]}
      catch(e){console.warn('Artist subdivisions unavailable',e);return [card]}
    }));
    if(!root.isConnected||year!==selected||category!==browserSelected)return;
    const entries=cards.filter(x=>x.status==='fulfilled').flatMap(x=>x.value).filter(x=>x.rows.length);
    root.innerHTML=entries.length?'<div class="yec-browser-grid">'+entries.map((c,i)=>{
      const e=c.rows[0],art='<div class="yec-browser-art">'+refThumb(e,c.kind,true)+'<span class="yec-browser-rank">#1</span><span class="yec-browser-arrow" aria-hidden="true">›</span></div>';
      const copy='<span class="yec-browser-title">'+esc(c.title)+'</span><span class="yec-browser-leader">'+esc(e.name)+(c.kind!=='artist'&&e.artist?' · '+esc(e.artist):'')+'</span>';
      if(c.id){const path='/year-end/'+c.id+'?year='+encodeURIComponent(year);return '<a class="yec-browser-card" href="'+escAttr(appHref(path))+'" data-portal-link="'+escAttr(path)+'">'+art+copy+'</a>'}
      return '<button type="button" class="yec-browser-card" data-yec-browser-card="'+i+'" aria-expanded="false">'+art+copy+'</button>';
    }).join('')+'</div>':'<p>No rankings available for this year and category.</p>';
    if(cards.some(x=>x.status==='rejected'))root.insertAdjacentHTML('beforeend','<p role="status">Some charts could not be loaded. Change the category to retry.</p>');
    root.querySelectorAll('[data-yec-browser-card]').forEach(btn=>btn.onclick=()=>{
      const c=entries[Number(btn.dataset.yecBrowserCard)];
      root.querySelectorAll('[data-yec-browser-card]').forEach(b=>b.setAttribute('aria-expanded',String(b===btn)));
      detail.hidden=false;
      let detailSort='official';
      const renderDetail=()=>{
      const metric=c.metric||(c.kind==='song'?'TOTAL POINTS':'TOTAL UNITS');
      const rows=yecSortRows(c.rows,detailSort,c.rows.length);
      detail.innerHTML='<button type="button" class="yec-browser-back">← Back to chart leaders</button>'+yecSortSelect(metric,detailSort,'yecInlineSort')+genreCards(c.title,rows,c.kind,true,metric,detailSort);
      detail.querySelector('#yecInlineSort').onchange=e=>{detailSort=e.target.value;renderDetail()};
      detail.querySelector('.yec-browser-back').onclick=()=>{detail.hidden=true;detail.innerHTML='';btn.setAttribute('aria-expanded','false');btn.focus();btn.scrollIntoView({block:'nearest'})};
      detail.querySelectorAll('[data-genre-detail]').forEach(b=>b.onclick=()=>{const article=b.closest('article'),open=article.querySelector('.details-panel').classList.toggle('open');article.querySelectorAll('[data-genre-detail]').forEach(x=>{x.textContent=open?'−':'+';x.setAttribute('aria-expanded',String(open))})});
      bindLinks();hydratePortalImages();
      };renderDetail();detail.scrollIntoView({block:'start',behavior:'smooth'});
    });
    bindLinks();hydratePortalImages();
  }
  const draw=()=>{
    const main='<div class="orig-page yec-editorial">'+originalHero('YEAR-END CHARTS','Year-End Charts','Annual calendar-year rankings from June 24, 2017 onward')+
      yec2026Promo('Explore 2026')+
      editorialBlock(
        'How the Year-End Charts work',
        [
          'Year-End Charts are calculated from the weekly Daegon archive for the selected calendar year (January 1 through December 31). They reward sustained chart performance across the year rather than simply reproducing one week or importing a separate year-end list.',
          'Songs, albums and artists use the performance metric attached to their weekly chart. Additional artist views - including Female, Male, Duo/Group and New Artists - are filtered from the same underlying history using the project’s artist metadata and curated eligibility rules.'
        ],
        [['/methodology','See the full methodology'],['/stats','Explore chart records']]
      )+
      originalYearControls('Year',years,selected,'year')+
      (selected==='2026'&&!completedCalendarYec2026()?'<p class="orig-period-label">2026 provisional - rankings to date</p>':'')+
      yecEditorialTop5('Daegon 100 Songs',(songs.entriesByYear[selected]||[]).slice(0,5),'song','/year-end/yearEndSongs?year='+encodeURIComponent(selected),selected)+
      yecEditorialTop5('Top 100 Albums',(albums.entriesByYear[selected]||[]).slice(0,5),'album','/year-end/yearEndAlbums?year='+encodeURIComponent(selected),selected)+
      yecEditorialTop5('Top Artists',(artists.entriesByYear[selected]||[]).slice(0,5),'artist','/year-end/yearEndArtists?year='+encodeURIComponent(selected),selected)+
      '<section class="yec-browser"><h2>Browse All Year-End Charts</h2><select class="yec-browser-select" id="yec-browser-select" aria-label="Select chart category">'+browserOptions.map(g=>'<option '+(g===browserSelected?'selected ':'')+'value="'+escAttr(g)+'">'+esc(g==='Dance/Eletronic'?'Dance/Electronic':g)+'</option>').join('')+'</select><div id="yec-browser-grid"></div><div id="yec-browser-detail" class="yec-browser-detail" hidden></div></section>'+
      '<div class="orig-bottom-control">'+originalYearControls('Year',years,selected,'yearbottom')+'</div></div>';
    if(routeStamp!==routeEpoch)return;
    setMode(true);portalEl.innerHTML=shellHtml(main);setMeta('Year-End Charts','The definitive year-end rankings across every chart.','/year-end');
    const change=v=>{selected=v;history.replaceState({},'',appHref('/year-end')+'?year='+encodeURIComponent(v));draw()};
    for(const key of ['year','yearbottom']){
      const toggle=portalEl.querySelector('[data-'+key+'-toggle]'),menu=portalEl.querySelector('[data-'+key+'-menu]');if(toggle&&menu)toggle.onclick=()=>menu.classList.toggle('open');
      portalEl.querySelectorAll('[data-'+key+'-value]').forEach(b=>b.onclick=()=>change(b.dataset[key+'Value']));
      const idx=years.indexOf(selected),prev=idx<years.length-1?years[idx+1]:null,next=idx>0?years[idx-1]:null;
      const pb=portalEl.querySelector('[data-'+key+'-prev]'),nb=portalEl.querySelector('[data-'+key+'-next]');if(pb)pb.onclick=()=>prev&&change(prev);if(nb)nb.onclick=()=>next&&change(next);
    }
    ensurePeriodDesktopStyle();
    ensureYecBrowserStyle();
    const picker=portalEl.querySelector('#yec-browser-select'),grid=portalEl.querySelector('#yec-browser-grid'),detail=portalEl.querySelector('#yec-browser-detail');
    picker.onchange=()=>{browserSelected=picker.value;drawBrowser(grid,detail,selected,browserSelected)};
    drawBrowser(grid,detail,selected,browserSelected);
    bindLinks();hydratePortalImages();
  };
  draw();
}

async function renderDecadeIndex(){
  const routeStamp=routeEpoch;
  loading('Decade-End Charts');
  const ids=['songs','albums','artists'],data=await Promise.all(ids.map(loadOfficialPeriodWeekly));
  const years=[...new Set(data.flatMap(d=>d.dates.map(x=>Number(x.slice(0,4)))))].sort((a,b)=>b-a);
  const decades=[...new Set(years.map(y=>Math.floor(y/10)*10))].sort((a,b)=>b-a).map(x=>String(x));
  let selected=new URLSearchParams(location.search).get('decade')||decades[0]||'2010';
  if(!decades.includes(selected))selected=decades[0]||'2010';
  const aggregate=(d,id)=>aggregateDecadePeriod(d,id,x=>Number(x.slice(0,4))>=Number(selected)&&Number(x.slice(0,4))<Number(selected)+10).slice(0,5).map((x,i)=>({...x,position:i+1}));
  const draw=()=>{
    const main='<div class="orig-page">'+originalHero('DECADE-END CHARTS','Decade-End Charts','The definitive decade-end rankings across every chart')+
      editorialBlock(
        'How the Decade-End Charts work',
        [
          'Decade-End Charts combine the weekly Daegon archive across the selected ten-year period, so the ranking reflects sustained performance throughout the decade rather than one isolated year or a single peak week.',
          'Songs are ranked by accumulated points, while Albums and Artists are ranked by accumulated units. Weeks charted and best peak are used only as secondary tie-breakers when accumulated performance is equal.'
        ],
        [['/methodology','See the full methodology'],['/stats','Explore chart records']]
      )+
      originalYearControls('Decade',decades.map(x=>x+'s'),selected+'s','decade')+
      originalTop5('Daegon 100',aggregate(data[0],'songs'),'song','/decade-end/songs?decade='+selected)+
      originalTop5('Top 100 Albums',aggregate(data[1],'albums'),'album','/decade-end/albums?decade='+selected)+
      originalTop5('Artist 50',aggregate(data[2],'artists'),'artist','/decade-end/artists?decade='+selected)+
      originalChartGrid('Songs',[{id:'songs',title:'Daegon 100'},{id:'radio',title:'Radio Songs'},{id:'digital-songs-sales',title:'Digital Songs Sales'},{id:'streaming-songs',title:'Streaming Songs'}],'/decade-end/')+
      originalChartGrid('Albums',[{id:'albums',title:'Top 100 Albums'},{id:'top-album-sales',title:'Top Album Sales'},{id:'top-streaming-albums',title:'Top Streaming Albums'}],'/decade-end/')+
      originalChartGrid('Artists',[
        {id:'artists',title:'Artist 50'},
        {id:'hot100Artists',title:'Daegon 100 - Artists'},
        {id:'artistFemale',title:'Top Artists - Female'},
        {id:'artistMale',title:'Top Artists - Male'},
        {id:'artistDuoGroup',title:'Top Artists - Duo/Group'},
        {id:'albumsArtists',title:'Top 100 Albums - Artists'},{id:'salesArtists',title:'Top Sales Artists'},{id:'streamingArtists',title:'Top Streaming Artists'},{id:'radioArtists',title:'Radio Songs - Artists'}
      ],'/decade-end/')+
    '</div>';
    if(routeStamp!==routeEpoch)return;
    setMode(true);portalEl.innerHTML=shellHtml(main);setMeta('Decade-End Charts','The definitive decade-end rankings across every chart.','/decade-end');
    const vals=decades.map(x=>x+'s'),sel=selected+'s',idx=vals.indexOf(sel),prev=idx<vals.length-1?vals[idx+1]:null,next=idx>0?vals[idx-1]:null;
    const toggle=portalEl.querySelector('[data-decade-toggle]'),menu=portalEl.querySelector('[data-decade-menu]');
    if(toggle&&menu)toggle.onclick=()=>menu.classList.toggle('open');
    portalEl.querySelectorAll('[data-decade-value]').forEach(b=>b.onclick=()=>{selected=String(b.dataset.decadeValue).replace(/s$/,'');history.replaceState({},'',appHref('/decade-end')+'?decade='+selected);draw()});
    const pb=portalEl.querySelector('[data-decade-prev]'),nb=portalEl.querySelector('[data-decade-next]');
    if(pb)pb.onclick=()=>{if(prev){selected=prev.replace(/s$/,'');draw()}}; if(nb)nb.onclick=()=>{if(next){selected=next.replace(/s$/,'');draw()}};
    bindLinks();hydratePortalImages();
  };
  draw();
}
async function renderGoatIndex(){
  const routeStamp=routeEpoch;
  loading('Greatest of All Time');
  const [songs,albums,artists]=await Promise.all([computeGoatExact('goatSongs'),computeGoatExact('goatAlbums'),computeGoatExact('goatArtists')]);
  const topSongs=[...songs.entries].sort((a,b)=>b.totalPoints-a.totalPoints||b.weeks-a.weeks).slice(0,5).map((e,i)=>({...e,position:i+1}));
  const topAlbums=[...albums.entries].sort((a,b)=>b.chartPerformance-a.chartPerformance||b.weeks-a.weeks).slice(0,5).map((e,i)=>({...e,position:i+1}));
  const topArtists=[...artists.entries].sort((a,b)=>b.chartPerformance-a.chartPerformance||b.weeks-a.weeks).slice(0,5).map((e,i)=>({...e,position:i+1}));
  const allCharts=exactGoatIds.map(id=>({id,title:officialGoat[id].title}));
  const main='<div class="orig-page">'+originalHero('GREATEST OF ALL TIME','Greatest of All Time','All-time rankings from the weekly spreadsheets since June 24, 2017')+
    editorialBlock(
      'What Greatest of All Time means here',
      [
        'All GOAT rankings use only the weekly spreadsheet records from June 24, 2017 onward. Earlier charts and Supabase historical data are not counted.',
        'GOAT Songs defaults to Total Points: the sum of the original Points column from each weekly Daegon 100 appearance since June 24, 2017. Chart Performance is an alternate ranking based on weekly positions (100 for No. 1 through 1 for No. 100).',
        'GOAT Albums, Artists and Radio retain their existing chart-performance methodology. Additional sales, streaming and artist rankings use accumulated weekly metrics from the corresponding charts; artist categories follow the Year-End metadata. Weeks on Chart remains available as a separate longevity view.'
      ],
      [['/methodology','How chart metrics are calculated'],['/number-ones','Browse every No. 1']]
    )+
    originalTop5('Greatest Songs',topSongs,'song','/goat/goatSongs')+
    originalTop5('Greatest Albums',topAlbums,'album','/goat/goatAlbums')+
    originalTop5('Greatest Artists',topArtists,'artist','/goat/goatArtists')+
    originalChartGrid('All Charts',allCharts,'/goat/')+
  '</div>';
  if(routeStamp!==routeEpoch)return;
  setMode(true);portalEl.innerHTML=shellHtml(main);setMeta('Greatest of All Time','The definitive all-time rankings.','/goat');bindLinks();hydratePortalImages();
}

async function renderNumberOnes(){
  const routeStamp=routeEpoch;
  loading("#1's");
  const ids=['songs','albums','artists','radioSongs','topStreamingAlbums','topAlbumSales','streamingSongs','digitalSongsSales'];
  const datasets=await Promise.all(ids.map(async id=>{try{return await loadWeekly(id)}catch{return {chartId:id,dates:[],entriesByDate:{}}}}));
  const allDates=[...new Set(datasets.flatMap(d=>d.dates||[]))].sort().reverse();
  let selected=allDates[0]||'';

  const draw=()=>{
    const idx=allDates.indexOf(selected),prev=idx<allDates.length-1?allDates[idx+1]:null,next=idx>0?allDates[idx-1]:null;
    const cards=datasets.map((data,i)=>{
      const id=ids[i],cfg=charts[id],entry=(data.entriesByDate[selected]||[]).find(e=>e.position===1);
      if(!entry)return '<div class="ref-no1-card"><div class="ref-no1-empty">No data</div></div>';
      return '<div class="ref-no1-card"><div class="ref-no1-body">'+refThumb(entry,cfg.kind)+'<div class="ref-no1-copy"><div class="ref-no1-chart">'+esc(cfg.title)+'</div><div class="ref-no1-title">'+entityLink(entry,cfg.kind)+'</div>'+(cfg.kind!=='artist'?'<div class="ref-no1-artist">'+esc(portalArtist(entry.artist))+'</div>':'')+'</div></div><a class="ref-no1-view" href="'+appHref(chartPath(id,selected))+'">View Chart →</a></div>';
    }).join('');
    if(routeStamp!==routeEpoch)return;
    portalEl.innerHTML=shellHtml(
      refHero("#1'S","#1's","The #1 hit on every chart this week")+
      '<div class="ref-week"><div class="ref-week-label">Week</div><div class="ref-week-controls">'+
      '<button id="refNo1Prev" class="ref-gold" '+(!prev?'disabled':'')+'><i class="fas fa-chevron-left"></i> Prev</button>'+
      '<div class="ref-date-select-wrap"><button id="refNo1DateBtn" class="ref-date-btn">'+fmtDate(selected)+' <i class="fas fa-chevron-down"></i></button><div id="refNo1DateMenu" class="ref-date-menu">'+allDates.map(d=>'<button data-no1-date="'+d+'" class="'+(d===selected?'active':'')+'">'+fmtDate(d)+'</button>').join('')+'</div></div>'+
      '<button id="refNo1Next" class="ref-gold" '+(!next?'disabled':'')+'>Next <i class="fas fa-chevron-right"></i></button></div></div>'+
      '<div class="ref-no1-grid">'+cards+'</div>'
    );
    bindLinks();hydratePortalImages();
    document.getElementById('refNo1Prev').onclick=()=>{if(prev){selected=prev;draw()}};
    document.getElementById('refNo1Next').onclick=()=>{if(next){selected=next;draw()}};
    document.getElementById('refNo1DateBtn').onclick=()=>document.getElementById('refNo1DateMenu').classList.toggle('open');
    portalEl.querySelectorAll('[data-no1-date]').forEach(x=>x.onclick=()=>{selected=x.dataset.no1Date;draw()});
  };
  if(routeStamp!==routeEpoch)return;
  setMode(true);setMeta("#1's","See the #1 hit on every chart for any given week.","/number-ones");draw();
}

function statsDebutMetric(e,chartId){
  // Read the raw spreadsheet metric corresponding to the selected chart.
  const field=chartId==='streamingSongs'||chartId==='topStreamingAlbums'?'streams':
    chartId==='radioSongs'?'audience':
    chartId==='digitalSongsSales'||chartId==='topAlbumSales'?'sales':
    chartId==='songs'?'points':'units';
  const raw=e[field];
  if(raw===null||raw===undefined||String(raw).trim()==='')return 0;
  let normalized=String(raw).trim().replace(/\s/g,'');
  // Sheets store Brazilian thousands as dots (e.g. 935.000 = 935000).
  // A comma is decimal only when it is not a thousands separator.
  if(/^[-+]?\d{1,3}(?:\.\d{3})+(?:,\d+)?$/.test(normalized)){
    normalized=normalized.replace(/\./g,'').replace(',', '.');
  }else if(/^[-+]?\d{1,3}(?:,\d{3})+(?:\.\d+)?$/.test(normalized)){
    normalized=normalized.replace(/,/g,'');
  }else if(normalized.includes(',')){
    normalized=normalized.replace(/\./g,'').replace(',', '.');
  }
  const numeric=Number(normalized);
  return Number.isFinite(numeric)?numeric:0;
}

async function renderStats(){
  const routeStamp=routeEpoch;
  loading('Stats');
  const ids=['songs','streamingSongs','radioSongs','digitalSongsSales','albums','topStreamingAlbums','topAlbumSales','artists'];
  // Stats uses spreadsheet chart rows only, starting with the first active week (2017-06-24).
  // Apply this boundary before calculating any category or cumulative artist totals.
  const STATS_FIRST_WEEK='2017-06-24';
  const loaded=await Promise.all(ids.map(async id=>{
    try{
      // Stats must read only the primary spreadsheet, never secondary Supabase data.
      const cfg=charts[id];
      const spreadsheetRows=await fetchRows(cfg.url);
      const entries=parseSheet(spreadsheetRows,cfg);
      const source={kind:cfg.kind,dates:Object.keys(entries).sort(),entriesByDate:entries};
      const dates=(source.dates||[]).filter(date=>date>=STATS_FIRST_WEEK).sort();
      const entriesByDate={};
      for(const date of dates)entriesByDate[date]=source.entriesByDate?.[date]||[];
      return {id,data:{...source,dates,entriesByDate}};
    }catch{return null}
  }));
  const chartStats={},availableYears=new Set();
  for(const item of loaded){
    if(!item)continue;
    const {id,data}=item,kind=charts[id]?.kind||'song',items=aggregateCatalog(data,kind);
    (data.dates||[]).forEach(d=>availableYears.add(d.slice(0,4)));
    const key=x=>kind==='artist'?String(x.name).toLowerCase():String(x.name).toLowerCase()+'||'+String(x.artist).toLowerCase();
    const simultaneousLimits=[5,10,50], simultaneousTop=new Map(simultaneousLimits.map(limit=>[limit,new Map()]));
    const stats=new Map(),simul=new Map(),artistEntries=new Map(),artistTop=new Map(),artistDebuts=new Map(),changesUp=[],changesDown=[];
    let previous=new Map();
    for(const date of data.dates){
      const current=new Map(),counts=new Map();
      for(const e of data.entriesByDate[date]||[]){
        const k=key(e),pos=Number(e.position),art=kind==='artist'?e.name:e.artist||e.name;
        if(!pos||!e.name)continue;
        current.set(k,pos);
        let s=stats.get(k);
        if(!s){s={name:e.name,artist:e.artist||e.name,firstDate:date,peak:pos,weeks:0,at1:0,top5:0,top10:0,top50:0,debutPosition:pos,debutMetric:statsDebutMetric(e,id)};stats.set(k,s)}
        // Strict weekly streaks: any absence, ineligible rank, or missing calendar week breaks a run.
        // Only the longest continuous run for each entry is retained.
        if(!s.streaks)s.streaks={at1:0,top5:0,top10:0,bestAt1:0,bestTop5:0,bestTop10:0,lastDate:''};
        const streak=s.streaks;
        const consecutive=streak.lastDate&&
          (Date.parse(date+'T00:00:00Z')-Date.parse(streak.lastDate+'T00:00:00Z')===7*86400000);
        if(!consecutive){streak.at1=0;streak.top5=0;streak.top10=0}
        streak.at1=pos===1?streak.at1+1:0;
        streak.top5=pos<=5?streak.top5+1:0;
        streak.top10=pos<=10?streak.top10+1:0;
        streak.bestAt1=Math.max(streak.bestAt1,streak.at1);
        streak.bestTop5=Math.max(streak.bestTop5,streak.top5);
        streak.bestTop10=Math.max(streak.bestTop10,streak.top10);
        streak.lastDate=date;
        s.weeks++;s.peak=Math.min(s.peak,pos);
        if(pos===1)s.at1++;
        if(pos<=5)s.top5++;
        if(pos<=10)s.top10++;
        if(pos<=50)s.top50++;
        if(s.firstDate===date){s.debutPosition=pos;s.debutMetric=statsDebutMetric(e,id)}
        if(!artistEntries.has(art))artistEntries.set(art,new Set());
        artistEntries.get(art).add(e.name);
        if(!artistTop.has(art))artistTop.set(art,{at1:new Set(),top5:new Set(),top10:new Set()});
        if(pos===1)artistTop.get(art).at1.add(e.name);
        if(pos<=5)artistTop.get(art).top5.add(e.name);
        if(pos<=10)artistTop.get(art).top10.add(e.name);
        const newly=String(e.diff||e.dif||'').trim().toUpperCase()==='NEW'||(s.weeks===1&&!previous.has(k));
        if(newly){
          if(!artistDebuts.has(art))artistDebuts.set(art,{at1:new Set(),top5:new Set(),top10:new Set()});
          if(pos===1)artistDebuts.get(art).at1.add(e.name);
          if(pos<=5)artistDebuts.get(art).top5.add(e.name);
          if(pos<=10)artistDebuts.get(art).top10.add(e.name);
        }
        if(previous.has(k)){
          const delta=previous.get(k)-pos;
          if(delta>=5)changesUp.push({name:e.name,artist:e.artist||e.name,peak:s.peak,firstDate:date,value:delta,details:'#'+previous.get(k)+' → #'+pos+' · '+date});
          if(delta<=-5)changesDown.push({name:e.name,artist:e.artist||e.name,peak:s.peak,firstDate:date,value:-delta,details:'#'+previous.get(k)+' → #'+pos+' · '+date});
        }
        if(!counts.has(art))counts.set(art,[]);
        counts.get(art).push({name:e.name,position:pos});
      }
      for(const [art,names] of counts){
        const p=simul.get(art);if(names.length>=2&&(!p||names.length>p.value))simul.set(art,{name:art,artist:art,value:names.length,firstDate:date,details:names.map(x=>x.name).join(', ')});
        for(const limit of simultaneousLimits){
          const eligible=[...new Map(names.filter(x=>x.position>=1&&x.position<=limit).sort((a,b)=>a.position-b.position).map(x=>[x.name.toLowerCase(),x])).values()];
          const records=simultaneousTop.get(limit), prior=records.get(art);
          if(eligible.length>=2&&(!prior||eligible.length>prior.value))records.set(art,{name:art,artist:art,value:eligible.length,firstDate:date,details:eligible.map(x=>'#'+x.position+' '+x.name).join(' · ')});
        }
      }
      previous=current;
    }
    const raw=[...stats.values()];
    const number=(rows,fn,label,icon,title)=>({title,icon,records:rows.map(x=>({...x,value:fn(x)})).filter(x=>Number.isFinite(x.value)&&x.value>0).sort((x,y)=>y.value-x.value).slice(0,1000),metric:x=>x.value,value:x=>label(x.value)});
    const weeks=(field,title,icon)=>number(raw,x=>x[field],v=>v+' weeks',icon,title);
    const artists=(map,field,title,icon,label)=>number([...map].map(([artist,v])=>({name:artist,artist,firstDate:'',n:v})),x=>x.n[field].size,v=>v+' '+label,icon,title);
    const entries=number([...artistEntries].map(([artist,v])=>({name:artist,artist,n:v})),x=>x.n.size,v=>v+' entries','fa-users','Artists with Most Entries');
    // Sum every individual chart entry's weeks for each artist (not unique calendar weeks).
    // Example: three songs charting for 100 weeks each = 300 artist-weeks.
    const artistWeeksMap=new Map();
    for(const entry of raw){
      const name=String(kind==='artist'?entry.name:entry.artist||'').trim();
      if(!name)continue;
      const normalized=name.toLocaleLowerCase();
      if(!artistWeeksMap.has(normalized))artistWeeksMap.set(normalized,{name,artist:name,weeksTotal:0,at1:0,top5:0,top10:0,top50:0,itemCount:0,firstDate:entry.firstDate});
      const group=artistWeeksMap.get(normalized);
      group.weeksTotal+=entry.weeks;
      for(const field of ['at1','top5','top10','top50'])group[field]+=entry[field]||0;
      group.itemCount++;
      if(entry.firstDate&&(!group.firstDate||entry.firstDate<group.firstDate))group.firstDate=entry.firstDate;
    }
    const artistWeeks=number([...artistWeeksMap.values()],x=>x.weeksTotal,v=>v+' weeks','fa-calendar-days','Artists with Most Weeks on Chart');
    artistWeeks.records.forEach(x=>{x.details=x.itemCount+' chart '+(x.itemCount===1?'entry':'entries')+' · summed weeks';});
    // Biggest Debuts: actual debut-week metric, descending, exactly formatted with separators.
    // Do not substitute chart position or extrapolated values for missing spreadsheet data.
    const debuts=number(raw.filter(x=>x.debutMetric>0),x=>x.debutMetric,v=>v.toLocaleString('en-US',{maximumFractionDigits:20}),'fa-rocket','Biggest Debuts');
    debuts.records.forEach(x=>{x.valueLabel=x.debutMetric.toLocaleString('en-US',{maximumFractionDigits:20})});
    const change=(arr,title,icon,prefix)=>number(arr,x=>x.value,v=>prefix+v,icon,title);
    chartStats[id]=[
      debuts,
      weeks('at1','Most Weeks at #1','fa-crown'),
      number(raw,x=>x.streaks?.bestAt1||0,v=>v+' consecutive weeks','fa-link','Most Consecutive Weeks at #1'),
      number(raw,x=>x.streaks?.bestTop5||0,v=>v+' consecutive weeks','fa-link','Most Consecutive Weeks in Top 5'),
      number(raw,x=>x.streaks?.bestTop10||0,v=>v+' consecutive weeks','fa-link','Most Consecutive Weeks in Top 10'),
      weeks('top5','Most Weeks in Top 5','fa-star'),
      weeks('top10','Most Weeks in Top 10','fa-chart-line'),
      weeks('top50','Most Weeks in Top 50','fa-list-ol'),
      weeks('weeks','Most Weeks on Chart','fa-calendar-check'),
      artistWeeks,
      number([...artistWeeksMap.values()],x=>x.at1,v=>v+' weeks','fa-crown','Artists with Most Weeks at #1'),
      number([...artistWeeksMap.values()],x=>x.top5,v=>v+' weeks','fa-star','Artists with Most Weeks in Top 5'),
      number([...artistWeeksMap.values()],x=>x.top10,v=>v+' weeks','fa-chart-line','Artists with Most Weeks in Top 10'),
      number([...artistWeeksMap.values()],x=>x.top50,v=>v+' weeks','fa-list-ol','Artists with Most Weeks in Top 50'),
      number([...simul.values()],x=>x.value,v=>v+' entries','fa-layer-group','Most Simultaneous Entries'),
      ...simultaneousLimits.map(limit=>({...number([...simultaneousTop.get(limit).values()],x=>x.value,v=>v+' entries','fa-layer-group','Most Simultaneous Entries in Top '+limit),artistRecord:true})),
      entries,
      change(changesDown,'Biggest Drops','fa-arrow-down','▼'),
      change(changesUp,'Biggest Gainers','fa-arrow-up','▲'),
      artists(artistTop,'at1',"Artists with Most #1's",'fa-crown',"#1's"),
      artists(artistTop,'top5','Artists with Most Top 5','fa-arrow-up','top 5'),
      artists(artistTop,'top10','Artists with Most Top 10','fa-chart-line','top 10'),
      artists(artistDebuts,'at1','Artists with Most Debuts at #1','fa-rocket','debut #1s'),
      artists(artistDebuts,'top5','Artists with Most Debuts on Top 5','fa-rocket','top 5 debuts'),
      artists(artistDebuts,'top10','Artists with Most Debuts on Top 10','fa-rocket','top 10 debuts')
    ];
    chartStats[id].forEach(c=>c.value=x=>x.valueLabel||String(x.value));

  }
  const present=ids.filter(id=>chartStats[id]);
  if(routeStamp!==routeEpoch)return;
  if(!present.length){portalEl.innerHTML=shellHtml('<div class="orig-stats-page"><h1>Stats</h1><p>Chart data is temporarily unavailable.</p></div>');return}
  let active=present[0],type=0,year='all',search='',artist='all',sort='auto',page=1;
  const PAGE_SIZE=50;
  const years=[...availableYears].sort().reverse();
  const draw=()=>{
    const cats=chartStats[active],cat=cats[type]||cats[0],kind=cat.artistRecord?'artist':charts[active]?.kind||'song';
    const allArtists=[...new Set(cat.records.map(x=>x.artist||x.name).filter(Boolean))].sort((a,b)=>a.localeCompare(b));
    let records=cat.records.filter(x=>{
      const d=String(x.firstDate||x.date||'');
      return (year==='all'||(!d||d.startsWith(year)))&&(artist==='all'||(x.artist||x.name)===artist)&&(!search||String(x.name||'').toLowerCase().includes(search.toLowerCase())||String(x.artist||'').toLowerCase().includes(search.toLowerCase()));
    });
    if(sort==='name-asc')records.sort((a,b)=>String(a.name).localeCompare(String(b.name)));
    else if(sort==='name-desc')records.sort((a,b)=>String(b.name).localeCompare(String(a.name)));
    else if(sort==='value-asc'||sort==='value-desc')records.sort((a,b)=>(cat.metric(a)-cat.metric(b))*(sort==='value-asc'?1:-1));
    const pages=Math.max(1,Math.ceil(records.length/PAGE_SIZE));page=Math.max(1,Math.min(page,pages));
    const summary=cats.map(c=>{const x=c.records[0];return '<div class="orig-summary-card"><div class="orig-summary-head"><span class="orig-summary-icon"><i class="fas '+c.icon+'"></i></span><span>'+esc(c.title)+'</span></div>'+(x?'<div class="orig-summary-name">'+esc(portalText(x.name))+'</div>'+(kind!=='artist'?'<div class="orig-summary-artist">'+artistLink(x.artist||'')+'</div>':'')+'<div class="orig-summary-value">'+esc(c.value(x))+'</div>':'')+'</div>'}).join('');
    const rows=records.slice((page-1)*PAGE_SIZE,page*PAGE_SIZE).map((x,i)=>'<div class="orig-record-row"><div class="orig-record-rank '+(i+(page-1)*PAGE_SIZE<3?'top':'')+'">'+(i+1+(page-1)*PAGE_SIZE)+'</div>'+refThumb(x,kind)+'<div class="orig-record-main"><div class="orig-record-name">'+entityLink(x,kind)+'</div>'+(kind!=='artist'?'<div class="orig-record-artist">'+artistLink(x.artist||'')+'</div>':'')+'</div><div class="orig-record-value">'+esc(cat.value(x))+(x.peak?'<small>Peak #'+x.peak+'</small>':'')+(cat.artistRecord?'<small>'+esc(fmtDate(x.firstDate))+'</small>':'')+'</div></div>').join('');
    const select=(id,options,selected)=>'<select id="'+id+'">'+options.map(o=>'<option value="'+escAttr(String(o[0]))+'" '+(String(o[0])===String(selected)?'selected':'')+'>'+esc(String(o[1]))+'</option>').join('')+'</select>';
    const style='<style id="stats-extended-style">.orig-stats-tools{display:flex;flex-wrap:wrap;gap:10px;align-items:center}.orig-stats-tools select,.orig-stats-tools input{min-width:0;flex:1 1 170px;padding:12px;border:1px solid var(--border,#444);border-radius:8px;background:var(--card,#181818);color:var(--foreground,#fff);font:inherit}.orig-stats-tools input{flex:2 1 220px}.orig-stats-count{margin:18px 0;color:var(--muted-foreground,#999);font-size:13px}.orig-stats-pagination{display:flex;justify-content:center;align-items:center;gap:12px;margin:24px 0}.orig-stats-pagination button{padding:10px 18px;border:1px solid var(--border,#444);background:var(--card,#222);color:inherit;border-radius:8px;cursor:pointer}.orig-stats-pagination button:disabled{opacity:.35;cursor:default}@media(max-width:620px){.orig-stats-tools select,.orig-stats-tools input{flex-basis:calc(50% - 6px)}.orig-record-row{min-width:0}}</style>';
    const main='<div class="orig-stats-page">'+style+originalHero('STATS','Stats','Records, milestones & chart history across every chart')+
      '<section class="orig-stats-tools">'+
      select('origStatsChart',present.map(id=>[id,charts[id]?.title||id]),active)+
      select('origStatsType',cats.map((c,i)=>[i,c.title]),type)+
      select('origStatsYear',[['all','All Years'],...years.map(y=>[y,y])],year)+
      select('origStatsSort',[['auto','Best First'],['value-desc','Highest Value'],['value-asc','Lowest Value'],['name-asc','Name A–Z'],['name-desc','Name Z–A']],sort)+
      '<input id="origStatsSearch" type="search" placeholder="Search by name..." value="'+escAttr(search)+'" aria-label="Search records">'+
      select('origStatsArtist',[['all','All Artists'],...allArtists.map(a=>[a,a])],artist)+'</section>'+

      '<div class="orig-stats-count">'+records.length+' records found</div>'+
      '<section class="orig-record-list">'+(rows||'<p>No records found. Try another filter.</p>')+'</section>'+
      (pages>1?'<div class="orig-stats-pagination"><button id="statsPrev" '+(page===1?'disabled':'')+'>Prev</button><span>Page '+page+' of '+pages+'</span><button id="statsNext" '+(page===pages?'disabled':'')+'>Next</button></div>':'')+
      '</div>';
    if(routeStamp!==routeEpoch)return;
    setMode(true);portalEl.innerHTML=shellHtml(main);setMeta('Stats','Records, milestones & chart history across every chart.','/stats');bindLinks();hydratePortalImages();
    const bind=(id,fn,event='change')=>{const el=document.getElementById(id);if(el)el.addEventListener(event,e=>fn(e.target.value))};
    bind('origStatsChart',v=>{active=v;type=0;year='all';artist='all';page=1;draw()});
    bind('origStatsType',v=>{type=Number(v);artist='all';page=1;draw()});
    bind('origStatsYear',v=>{year=v;page=1;draw()});
    bind('origStatsSort',v=>{sort=v;page=1;draw()});
    bind('origStatsArtist',v=>{artist=v;page=1;draw()});
    const searchEl=document.getElementById('origStatsSearch');
    if(searchEl)searchEl.addEventListener('change',e=>{search=e.target.value;page=1;draw()});
    const prev=document.getElementById('statsPrev'),next=document.getElementById('statsNext');
    if(prev)prev.onclick=()=>{page--;draw()};
    if(next)next.onclick=()=>{page++;draw()};
  };
  draw();
}

async function loadYecAlternativePool(id){
  if(id==='yearEndArtists')return computeTopArtistsYec(false);
  if(id==='yearEndNewArtists')return computeNewArtistsExact(true);
  const categories={yecArtist50Female:'FEMALE',yecArtist50Male:'MALE',yecArtist50DuoGroup:'GROUP'};
  if(categories[id]){
    const [data,meta]=await Promise.all([computeTopArtistsYec(false),loadExactArtistMetadata()]);
    return {...data,entriesByYear:Object.fromEntries(Object.entries(data.entriesByYear).map(([y,rows])=>[y,rows.filter(e=>confirmedArtistCategory(meta,e.name)===categories[id])]))};
  }
  if(id==='yecStreamingArtists'||id==='yecSalesArtists'){
    const entriesByYear=await combinedArtistPeriods(id==='yecStreamingArtists'?'streams':'sales','year');
    return {entriesByYear:Object.fromEntries(Object.entries(entriesByYear).map(([y,rows])=>[y,rows.map(e=>({...e,chartPerformance:e.positionPerformance}))]))};
  }
  const defs={yecHot100Artists:['songs','points'],yecTop100AlbumsArtists:['albums','units'],yecRadioSongsArtists:['radioSongs','audience']};
  if(defs[id])return computeArtistAggregateExact(defs[id][0],officialYearEnd[id].title,defs[id][1],Infinity);
  return computeYearEndExact(officialYearEnd[id].weeklyId,true);
}
function yecSortRows(rows,sort,limit){
  const value=e=>sort==='weeks'?(e.uniqueWeeks??e.weeks??0):(e.positionPerformance??e.chartPerformance??0);
  return (sort==='official'?[...rows]:[...rows].sort((a,b)=>value(b)-value(a)||(b.totalUnits??0)-(a.totalUnits??0)||(a.peak??999)-(b.peak??999))).slice(0,limit).map((e,i)=>({...e,position:i+1}));
}
function yecSortSelect(metric,sort,id){
  return '<label>Sort By <select class="yec-browser-select" id="'+id+'">'+[['official',metric],['weeks','Weeks on Chart'],['chartPerformance','Chart Performance']].map(([k,v])=>'<option value="'+k+'" '+(sort===k?'selected':'')+'>'+esc(v)+'</option>').join('')+'</select></label>';
}
async function renderPeriod(type,chartSeg){
  const routeStamp=routeEpoch;
  ensurePeriodDesktopStyle();
  if(type!=='year')return renderDecadeDetailExact(chartSeg);

  const cfg=officialYearEnd[chartSeg]||officialYearEnd.yearEndSongs;
  loading('Year-End');

  const data=await loadYecExact(chartSeg);
  let sort='official',alternative=null,sortRequest=0;
  const years=(data.years||[]).filter(y=>y>='2017'&&completedYecYear(y));
  let selected=new URLSearchParams(location.search).get('year')||(years[0]||'');
  if(!years.includes(selected))selected=years[0]||selected;

  const kind=data.kind||cfg.kind;
  const path='/year-end/'+chartSeg;
  const pre2017=['yearEndSongs','yearEndArtists','yearEndAlbums','yecHot100Artists','yecArtist50Female','yecArtist50Male','yecArtist50DuoGroup','yearEndNewArtists','yecTop100AlbumsArtists'];
  let mobileExpanded=false;
  const openDetails=new Set();

  const metricLabel=['yearEndSongs','yecHot100Artists'].includes(chartSeg)?'TOTAL POINTS':['yearEndRadio','yecRadioSongsArtists'].includes(chartSeg)?'TOTAL AUDIENCE':['yearEndStreamingSongs','yearEndTopStreamingAlbums','yecStreamingArtists'].includes(chartSeg)?'TOTAL STREAMS':['yearEndDigitalSongsSales','yearEndTopAlbumSales','yecSalesArtists'].includes(chartSeg)?'TOTAL SALES':'TOTAL UNITS';

  const draw=()=>{
    const official=data.entriesByYear[selected]||[];
    const arr=sort==='official'?official:yecSortRows(alternative?.entriesByYear[selected]||[],sort,official.length);
    const visibleIds=exactYearEndIds;

    const desktopCards=arr.map((entry,i)=>{
      const e={...entry,position:entry.position||i+1};
      const key='yec-'+selected+'-'+e.position+'-'+slugify(e.name);
      const isFirst=e.position===1;
      const expanded=openDetails.has(key);
      const mainMetric=metricLabel;
      const mainNumber=metricLabel==='TOTAL STREAMS'?fmtYecStreams(e.totalUnits):fmtNum(e.totalUnits||0);
      const toggler='<button type="button" class="action details-btn" aria-label="Toggle Year-End details" aria-expanded="'+expanded+'" data-yec-detail="'+escAttr(key)+'">'+(expanded?'−':'+')+'</button>';
      return '<article class="chart-card goat-weekly-card '+(isFirst?'goat-weekly-first':'')+'">'+
        '<div class="desktop-row">'+
          '<div class="rank-wrap"><div class="rank-num '+(isFirst?'one':'')+'">'+e.position+'</div></div>'+
          '<div class="cover '+(isFirst?'one':'')+'">'+refThumb(e,kind,true)+'</div>'+
          '<div class="goat-weekly-spacer" aria-hidden="true"></div>'+
          '<div class="entry"><div class="entry-title '+(isFirst?'one':'')+'">'+entityLink(e,kind)+'</div>'+(kind!=='artist'?'<div class="artist '+(isFirst?'one':'')+'">'+artistLink(e.artist||'')+'</div>':'')+'</div>'+
          '<div class="right"><div class="actions">'+toggler+'</div></div>'+
        '</div>'+
        '<div class="mobile-row">'+
          '<div class="m-rank"><div class="m-rank-num">'+e.position+'</div></div>'+
          '<div class="m-cover '+(isFirst?'one':'')+'">'+refThumb(e,kind,true)+'</div>'+
          '<div class="m-entry"><div class="m-title">'+entityLink(e,kind)+'</div>'+(kind!=='artist'?'<div class="m-artist">'+artistLink(e.artist||'')+'</div>':'')+
            '</div>'+
          '<div class="m-actions">'+toggler+'</div>'+
        '</div>'+
        '<div class="details-panel goat-weekly-details '+(expanded?'open':'')+'">'+
          '<div class="details-grid">'+
            (['yearEndArtists','yecArtist50Female','yecArtist50Male','yecArtist50DuoGroup'].includes(chartSeg)?'':'<div class="detail-box"><span>Peak</span><strong>#'+(e.peak||e.position)+'</strong></div><div class="detail-box"><span>Weeks on Chart</span><strong>'+fmtNum(e.weeks)+'</strong></div>')+
            (e.entries!=null?'<div class="detail-box"><span>Entries</span><strong>'+fmtNum(e.entries)+'</strong></div>':'')+
            '<div class="detail-box"><span>'+esc(mainMetric)+'</span><strong>'+esc(mainNumber)+'</strong></div>'+(sort==='official'?'':'<div class="detail-box"><span>'+ (sort==='weeks'?'Weeks on Chart':'Chart Performance')+'</span><strong>'+fmtNum(sort==='weeks'?(e.uniqueWeeks??e.weeks??0):(e.positionPerformance??e.chartPerformance??0))+'</strong></div>')+
          '</div>'+
        '</div>'+
      '</article>';
    }).join('');

    const mobileNav=
      '<div class="exact-mobile-only exact-goat-mobile-nav">'+
        '<a class="exact-goat-mobile-active" href="'+appHref(path)+'?year='+encodeURIComponent(selected)+'">'+esc(cfg.title)+'</a>'+
        '<button type="button" class="exact-mobile-more" data-yec-more>'+(mobileExpanded?'− Less':'+ More Charts')+'</button>'+
        '<div class="exact-mobile-more-list '+(mobileExpanded?'open':'')+'">'+
          visibleIds.filter(id=>id!==chartSeg).map(id=>'<a href="'+appHref('/year-end/'+id)+'?year='+encodeURIComponent(selected)+'">'+esc(officialYearEnd[id]?.title||id)+'</a>').join('')+
        '</div>'+
      '</div>';

    const desktopNav=
      '<div class="exact-desktop-only exact-goat-chart-links">'+
        visibleIds.map(id=>'<a href="'+appHref('/year-end/'+id)+'?year='+encodeURIComponent(selected)+'" class="'+(id===chartSeg?'active':'')+'">'+esc(officialYearEnd[id]?.title||id)+'</a>').join('')+
      '</div>';

    const main=
      '<div class="exact-goat-page"><div class="exact-goat-flex">'+
        '<aside class="exact-goat-sidebar">'+
          '<div class="exact-sidebar-section">'+yecSortSelect(metricLabel.toLowerCase().replace(/\b\w/g,c=>c.toUpperCase()),sort,'yecSort')+'</div>'+
          '<div class="exact-sidebar-section"><div class="exact-sidebar-label">Charts</div>'+mobileNav+desktopNav+'</div>'+
          '<a class="exact-back-card" href="'+appHref('/year-end')+'?year='+encodeURIComponent(selected)+'"><i class="fas fa-arrow-left"></i> All Year-End</a>'+
        '</aside>'+
        '<main class="exact-goat-content">'+
          '<div class="exact-goat-heading"><div class="exact-goat-bg">Year-End Charts</div><h1>'+esc(cfg.title)+'</h1><p>'+arr.length+' items · '+esc(selected)+'</p></div>'+
          originalYearControls('Year',years,selected,'detailperiod')+
          '<div class="exact-chart-list">'+desktopCards+'</div>'+
          (!arr.length?'<div class="exact-empty">'+(selected?'No data for this year.':'Select a year.')+'</div>':'')+
        '</main>'+
      '</div></div>';

    if(routeStamp!==routeEpoch)return;
    setMode(true);
    portalEl.innerHTML=shellHtml(main);
    setMeta('Year-End Charts - '+cfg.title,cfg.title,path);
    bindLinks();
    hydratePortalImages();

    const selector=portalEl.querySelector('#yecSort');
    if(selector)selector.onchange=async()=>{const v=selector.value,request=++sortRequest;try{if(v!=='official'&&!alternative){selector.disabled=true;alternative=await loadYecAlternativePool(chartSeg);}if(request!==sortRequest||!selector.isConnected)return;sort=v;openDetails.clear();draw()}catch(err){if(selector.isConnected){selector.disabled=false;selector.value=sort;console.warn(err)}}};
    const change=v=>{
      selected=v;
      history.replaceState({},'',appHref(path)+'?year='+encodeURIComponent(v));
      mobileExpanded=false;
      draw();
    };

    const toggle=portalEl.querySelector('[data-detailperiod-toggle]');
    const menu=portalEl.querySelector('[data-detailperiod-menu]');
    if(toggle&&menu)toggle.onclick=()=>menu.classList.toggle('open');
    portalEl.querySelectorAll('[data-detailperiod-value]').forEach(b=>b.onclick=()=>change(b.dataset.detailperiodValue));

    const idx=years.indexOf(selected),prev=idx<years.length-1?years[idx+1]:null,next=idx>0?years[idx-1]:null;
    const pb=portalEl.querySelector('[data-detailperiod-prev]'),nb=portalEl.querySelector('[data-detailperiod-next]');
    if(pb)pb.onclick=()=>prev&&change(prev);
    if(nb)nb.onclick=()=>next&&change(next);

    const more=portalEl.querySelector('[data-yec-more]');
    if(more)more.onclick=()=>{mobileExpanded=!mobileExpanded;draw()};

    portalEl.querySelectorAll('[data-yec-detail]').forEach(b=>b.onclick=e=>{
      e.preventDefault();
      e.stopPropagation();
      const key=b.dataset.yecDetail;
      const card=b.closest('.goat-weekly-card');
      const cardTop=card?.getBoundingClientRect().top;
      const details=card?.querySelector('.details-panel');
      const willOpen=!openDetails.has(key);
      if(willOpen)openDetails.add(key);else openDetails.delete(key);
      if(details)details.classList.toggle('open',willOpen);
      card?.querySelectorAll('[data-yec-detail]').forEach(btn=>{btn.textContent=willOpen?'−':'+';btn.setAttribute('aria-expanded',String(willOpen))});
      b.blur();
      if(card&&Number.isFinite(cardTop)){
        const restore=()=>{
          const delta=card.getBoundingClientRect().top-cardTop;
          if(Math.abs(delta)>.5)window.scrollBy(0,delta);
        };
        restore();
        requestAnimationFrame(()=>{restore();requestAnimationFrame(restore)});
      }
    });
  };

  draw();
}


const decadeArtistViews={
  artists:{title:'Artist 50',source:'artists',metric:'units'},
  hot100Artists:{title:'Daegon 100 - Artists',source:'songs',metric:'points'},
  artistFemale:{title:'Top Artists - Female',source:'artists',metric:'units',category:'FEMALE'},
  artistMale:{title:'Top Artists - Male',source:'artists',metric:'units',category:'MALE'},
  artistDuoGroup:{title:'Top Artists - Duo/Group',source:'artists',metric:'units',category:'GROUP'},
  albumsArtists:{title:'Top 100 Albums - Artists',source:'albums',metric:'units'},
  streamingArtists:{title:'Top Streaming Artists',source:'streamingSongs',metric:'streams',combined:true},
  salesArtists:{title:'Top Sales Artists',source:'digitalSongsSales',metric:'sales',combined:true},
  radioArtists:{title:'Radio Songs - Artists',source:'radioSongs',metric:'audience'}
};
async function aggregateDecadeArtists(sourceId,metricField,predicate,category){
  const data=await loadOfficialPeriodWeekly(sourceId);
  const meta=category?await loadExactArtistMetadata():null;
  const m=new Map();
  for(const d of data.dates){
    if(!predicate(d))continue;
    for(const e of data.entriesByDate[d]||[]){
      const artist=sourceId==='artists'?e.name:e.artist;
      if(!artist)continue;
      if(category){
        if(confirmedArtistCategory(meta,artist)!==category)continue;
      }
      const key=String(artist).trim().toLowerCase();
      let x=m.get(key);
      if(!x){
        x={name:artist,artist,score:0,totalMetric:0,weeks:0,peak:Number(e.position)||100,weeksAt1:0,lastEntry:e,kind:'artist'};
        m.set(key,x);
      }
      const value=metricNumber(e[metricField]??0);
      x.score+=value;
      x.totalMetric+=value;
      x.weeks++;
      x.peak=Math.min(x.peak,Number(e.position)||100);
      if(Number(e.position)===1)x.weeksAt1++;
      x.lastEntry=e;
    }
  }
  return [...m.values()].sort((a,b)=>b.totalMetric-a.totalMetric||b.weeks-a.weeks||a.peak-b.peak);
}

async function renderDecadeDetailExact(chartSeg){
  const routeStamp=routeEpoch;
  ensurePeriodDesktopStyle();
  const baseMap={songs:'songs',albums:'albums',radio:'radioSongs','streaming-songs':'streamingSongs','digital-songs-sales':'digitalSongsSales','top-streaming-albums':'topStreamingAlbums','top-album-sales':'topAlbumSales'};
  const artistView=decadeArtistViews[chartSeg]||null;
  const weeklyId=artistView?.source||baseMap[chartSeg]||'songs';
  const data=await loadOfficialPeriodWeekly(weeklyId);
  const combined=artistView?.combined?await combinedArtistPeriods(artistView.metric,'decade'):null;
  const years=combined?Object.keys(combined).map(Number):[...new Set(data.dates.map(d=>Number(d.slice(0,4))))].sort((a,b)=>b-a);
  const decades=[...new Set(years.map(y=>Math.floor(y/10)*10))].sort((a,b)=>b-a).map(String);
  let selected=String(new URLSearchParams(location.search).get('decade')||decades[0]||'2010');
  if(!decades.includes(selected))selected=decades[0]||selected;

  const path='/decade-end/'+chartSeg;
  const kind=artistView?'artist':charts[weeklyId].kind;
  const title=artistView?.title||charts[weeklyId].title;
  const navItems=[
    ['songs','Daegon 100'],
    ['albums','Top 100 Albums'],
    ['radio','Radio Songs'],
    ['streaming-songs','Streaming Songs'],
    ['digital-songs-sales','Digital Songs Sales'],
    ['top-streaming-albums','Top Streaming Albums'],
    ['top-album-sales','Top Album Sales'],
    ['artists','Artist 50'],
    ['hot100Artists','Daegon 100 - Artists'],
    ['artistFemale','Top Artists - Female'],
    ['artistMale','Top Artists - Male'],
    ['artistDuoGroup','Top Artists - Duo/Group'],
    ['albumsArtists','Top 100 Albums - Artists'],
    ['salesArtists','Top Sales Artists'],['streamingArtists','Top Streaming Artists'],['radioArtists','Radio Songs - Artists']
  ];

  const draw=async()=>{
    const pred=d=>Number(d.slice(0,4))>=Number(selected)&&Number(d.slice(0,4))<Number(selected)+10;
    const arr=(combined?(combined[selected]||[]):artistView
      ? await aggregateDecadeArtists(artistView.source,artistView.metric,pred,artistView.category)
      : aggregateDecadePeriod(data,weeklyId,pred)
    ).slice(0,['salesArtists','streamingArtists','radioArtists'].includes(chartSeg)?20:100);
    const values=decades.map(x=>x+'s');
    const selectedLabel=selected+'s';

    const cards=arr.map((entry,i)=>{
      const e={...entry,position:i+1};
      const key='decade-'+chartSeg+'-'+selected+'-'+e.position+'-'+slugify(e.name);
      const isFirst=e.position===1;
      const expanded=false;
      const mainMetric='TOTAL '+(artistView?.metric|| (weeklyId==='songs'?'points':'units')).toUpperCase();
      const mainNumber=fmtNum(e.totalMetric);
      const toggler='<button type="button" class="action details-btn" aria-label="Toggle decade-end details" aria-expanded="'+expanded+'" data-decade-detail="'+escAttr(key)+'">'+(expanded?'−':'+')+'</button>';
      return '<article class="chart-card goat-weekly-card '+(isFirst?'goat-weekly-first':'')+'">'+
        '<div class="desktop-row">'+
          '<div class="rank-wrap"><div class="rank-num '+(isFirst?'one':'')+'">'+e.position+'</div></div>'+
          '<div class="cover '+(isFirst?'one':'')+'">'+refThumb(e,kind,true)+'</div>'+
          '<div class="goat-weekly-spacer" aria-hidden="true"></div>'+
          '<div class="entry"><div class="entry-title '+(isFirst?'one':'')+'">'+entityLink(e,kind)+'</div>'+(kind!=='artist'?'<div class="artist '+(isFirst?'one':'')+'">'+artistLink(e.artist||'')+'</div>':'')+'</div>'+
          '<div class="right"><div class="actions">'+toggler+'</div></div>'+
        '</div>'+
        '<div class="mobile-row">'+
          '<div class="m-rank"><div class="m-rank-num">'+e.position+'</div></div>'+
          '<div class="m-cover '+(isFirst?'one':'')+'">'+refThumb(e,kind,true)+'</div>'+
          '<div class="m-entry"><div class="m-title">'+entityLink(e,kind)+'</div>'+(kind!=='artist'?'<div class="m-artist">'+artistLink(e.artist||'')+'</div>':'')+
            '</div>'+
          '<div class="m-actions">'+toggler+'</div>'+
        '</div>'+
        '<div class="details-panel goat-weekly-details '+(expanded?'open':'')+'">'+
          '<div class="details-grid">'+
            '<div class="detail-box"><span>Peak</span><strong>#'+(e.peak||e.position)+'</strong></div>'+
            '<div class="detail-box"><span>Weeks on Chart</span><strong>'+fmtNum(e.weeks)+'</strong></div>'+
            '<div class="detail-box"><span>Weeks at No. 1</span><strong>'+fmtNum(e.weeksAt1)+'</strong></div>'+
            '<div class="detail-box"><span>'+esc(mainMetric)+'</span><strong>'+esc(mainNumber)+'</strong></div>'+
          '</div>'+
        '</div>'+
      '</article>';
    }).join('');

    const main='<div class="exact-goat-page"><div class="exact-goat-flex">'+
      '<aside class="exact-goat-sidebar">'+
        '<div class="exact-sidebar-section"><div class="exact-sidebar-label">Charts</div><div class="exact-desktop-only exact-goat-chart-links">'+
          navItems.map(([id,label])=>'<a href="'+appHref('/decade-end/'+id)+'?decade='+encodeURIComponent(selected)+'" class="'+(id===chartSeg?'active':'')+'">'+esc(label)+'</a>').join('')+
        '</div><div class="exact-mobile-only exact-goat-mobile-nav"><a class="exact-goat-mobile-active" href="'+appHref(path)+'?decade='+encodeURIComponent(selected)+'">'+esc(title)+'</a><button type="button" class="exact-mobile-more" data-decade-more>+ More Charts</button><div class="exact-mobile-more-list">'+navItems.filter(([id])=>id!==chartSeg).map(([id,label])=>'<a href="'+appHref('/decade-end/'+id)+'?decade='+encodeURIComponent(selected)+'">'+esc(label)+'</a>').join('')+'</div></div></div>'+
        '<a class="exact-back-card" href="'+appHref('/decade-end')+'?decade='+encodeURIComponent(selected)+'"><i class="fas fa-arrow-left"></i> All Decade-End</a>'+
      '</aside>'+
      '<main class="exact-goat-content">'+
        '<div class="exact-goat-heading"><div class="exact-goat-bg">Decade-End</div><h1>'+esc(title)+'</h1><p>'+arr.length+' items · '+esc(selectedLabel)+'</p></div>'+
        originalYearControls('Decade',values,selectedLabel,'decadedetail')+
        '<div class="exact-chart-list">'+cards+'</div>'+
      '</main></div></div>';

    if(routeStamp!==routeEpoch)return;
    setMode(true);
    portalEl.innerHTML=shellHtml(main);
    setMeta('Decade-End - '+title,title+' decade-end rankings for the '+selected+'s.',path);
    bindLinks();
    hydratePortalImages();

    const more=portalEl.querySelector('[data-decade-more]');
    if(more)more.onclick=()=>{
      const expanded=more.nextElementSibling.classList.toggle('open');
      more.textContent=expanded?'− Less':'+ More Charts';
    };
    portalEl.querySelectorAll('[data-decade-detail]').forEach(button=>button.onclick=()=>{
      const card=button.closest('.chart-card');
      const panel=card.querySelector('.details-panel');
      const expanded=panel.classList.toggle('open');
      card.querySelectorAll('[data-decade-detail]').forEach(b=>{
        b.textContent=expanded?'−':'+';
        b.setAttribute('aria-expanded',String(expanded));
      });
    });

    const change=v=>{
      selected=String(v).replace(/s$/,'');
      history.replaceState({},'',appHref(path)+'?decade='+encodeURIComponent(selected));
      draw();
    };
    const toggle=portalEl.querySelector('[data-decadedetail-toggle]');
    const menu=portalEl.querySelector('[data-decadedetail-menu]');
    if(toggle&&menu)toggle.onclick=()=>menu.classList.toggle('open');
    portalEl.querySelectorAll('[data-decadedetail-value]').forEach(b=>b.onclick=()=>change(b.dataset.decadedetailValue));

    const idx=values.indexOf(selectedLabel),prev=idx<values.length-1?values[idx+1]:null,next=idx>0?values[idx-1]:null;
    const pb=portalEl.querySelector('[data-decadedetail-prev]'),nb=portalEl.querySelector('[data-decadedetail-next]');
    if(pb)pb.onclick=()=>prev&&change(prev);
    if(nb)nb.onclick=()=>next&&change(next);
  };

  await draw();
}

async function renderGoat(chartSeg){
  const routeStamp=routeEpoch;
  ensurePeriodDesktopStyle();
  const cfg=officialGoat[chartSeg]||officialGoat.goatSongs;
  loading('Greatest of All Time');

  const data=await computeGoatExact(chartSeg);
  const isRadio=chartSeg==='goatRadio';
  let sort='performance';
  let search='';
  let page=1;
  let mobileExpanded=false;
  const openDetails=new Set();
  const PAGE_SIZE=50;

  const sortOptions=[
    ['performance',cfg.metricLabel||(chartSeg==='goatSongs'?'Total Points':'Chart Performance')],
    ...(chartSeg==='goatSongs'?[['chartPerformance','Chart Performance']]:[]),
    ['weeks','Weeks on Chart'],
    ...(['goatSongs','goatAlbums','goatArtists'].includes(chartSeg)?[['units','Total Units']]:[])
  ];

  const metricValue=e=>{
    if(sort==='performance'){
      const n=Number(chartSeg==='goatSongs'?e.totalPoints:e.chartPerformance)||0;
      return n.toLocaleString('en-US',{maximumFractionDigits:1})+(chartSeg==='goatSongs'?' points':' performance');
    }
    return (e.weeks||0)+' weeks';
  };

  const draw=()=>{
    let sorted=[...data.entries];
    const sorters={
      performance:(a,b)=>chartSeg==='goatSongs'?(b.totalPoints-a.totalPoints||b.weeks-a.weeks||b.weeksAt1-a.weeksAt1||a.peak-b.peak):(b.chartPerformance-a.chartPerformance||b.weeks-a.weeks||b.weeksAt1-a.weeksAt1||a.peak-b.peak),
      chartPerformance:(a,b)=>b.chartPerformance-a.chartPerformance||b.weeks-a.weeks||b.weeksAt1-a.weeksAt1||a.peak-b.peak,
      weeks:(a,b)=>b.weeks-a.weeks||(chartSeg==='goatSongs'?b.totalPoints-a.totalPoints:b.chartPerformance-a.chartPerformance)||b.weeksAt1-a.weeksAt1||a.peak-b.peak,
      units:(a,b)=>b.totalUnits-a.totalUnits||(chartSeg==='goatSongs'?b.totalPoints-a.totalPoints:b.chartPerformance-a.chartPerformance)||b.weeks-a.weeks||a.peak-b.peak
    };
    sorted.sort(sorters[sort]||sorters.performance);
    if(chartSeg==='goatSongs')sorted=sorted.slice(0,500);
    sorted=sorted.map((e,i)=>({...e,position:i+1}));

    let filtered=sorted;
    if(search.trim()){
      const q=search.toLowerCase();
      filtered=sorted.filter(e=>(e.name||'').toLowerCase().includes(q)||(e.artist||'').toLowerCase().includes(q));
    }

    const totalPages=Math.max(1,Math.ceil(filtered.length/PAGE_SIZE));
    page=Math.min(page,totalPages);
    const displayed=filtered.slice((page-1)*PAGE_SIZE,page*PAGE_SIZE);
    const top3=sorted.slice(0,3);
    const podiumOrder=top3.length>=3?[top3[1],top3[0],top3[2]]:top3;

    const desktopNav=
      '<div class="exact-desktop-only exact-goat-chart-links">'+
        exactGoatIds.map(id=>'<a class="'+(id===chartSeg?'active':'')+'" href="'+appHref('/goat/'+id)+'">'+esc(officialGoat[id].title)+'</a>').join('')+
      '</div>';

    const mobileNav=
      '<div class="exact-mobile-only exact-goat-mobile-nav">'+
        '<a class="exact-goat-mobile-active" href="'+appHref('/goat/'+chartSeg)+'">'+esc(cfg.title)+'</a>'+
        '<button type="button" class="exact-mobile-more" data-goat-more>'+(mobileExpanded?'− Less':'+ More Charts')+'</button>'+
        '<div class="exact-mobile-more-list '+(mobileExpanded?'open':'')+'">'+
          exactGoatIds.filter(id=>id!==chartSeg).map(id=>'<a href="'+appHref('/goat/'+id)+'">'+esc(officialGoat[id].title)+'</a>').join('')+
        '</div>'+
      '</div>';

    const cards=displayed.map(e=>{
      const key='goat-'+chartSeg+'-'+e.position+'-'+slugify(e.name);
      const isFirst=e.position===1;
      const expanded=openDetails.has(key);
      const mainMetric=sort==='chartPerformance'?'CHART PERFORMANCE':sort==='units'?'TOTAL UNITS':(sort==='weeks'?'WEEKS ON CHART':(cfg.metricLabel?cfg.metricLabel.toUpperCase():chartSeg==='goatSongs'?'TOTAL POINTS':'CHART PERFORMANCE'));
      const mainNumber=sort==='chartPerformance'?fmtNum(e.chartPerformance):sort==='units'?fmtNum(e.totalUnits):(sort==='weeks'?fmtNum(e.weeks):(chartSeg==='goatSongs'?fmtNum(e.totalPoints):Number(e.chartPerformance||0).toLocaleString('en-US',{maximumFractionDigits:1})));
      const toggler='<button type="button" class="action details-btn" aria-label="Toggle GOAT details" aria-expanded="'+expanded+'" data-goat-detail="'+escAttr(key)+'">'+(expanded?'−':'+')+'</button>';
      return '<article class="chart-card goat-weekly-card '+(isFirst?'goat-weekly-first':'')+'">'+
        '<div class="desktop-row">'+
          '<div class="rank-wrap"><div class="rank-num '+(isFirst?'one':'')+'">'+e.position+'</div></div>'+
          '<div class="cover '+(isFirst?'one':'')+'">'+refThumb(e,data.kind,true)+'</div>'+
          '<div class="goat-weekly-spacer" aria-hidden="true"></div>'+
          '<div class="entry"><div class="entry-title '+(isFirst?'one':'')+'">'+entityLink(e,data.kind)+'</div>'+(data.kind!=='artist'?'<div class="artist '+(isFirst?'one':'')+'">'+artistLink(e.artist||'')+'</div>':'')+'</div>'+
          '<div class="right"><div class="actions">'+toggler+'</div></div>'+
        '</div>'+
        '<div class="mobile-row">'+
          '<div class="m-rank"><div class="m-rank-num">'+e.position+'</div></div>'+
          '<div class="m-cover '+(isFirst?'one':'')+'">'+refThumb(e,data.kind,true)+'</div>'+
          '<div class="m-entry"><div class="m-title">'+entityLink(e,data.kind)+'</div>'+(data.kind!=='artist'?'<div class="m-artist">'+artistLink(e.artist||'')+'</div>':'')+
            '</div>'+
          '<div class="m-actions">'+toggler+'</div>'+
        '</div>'+
        '<div class="details-panel goat-weekly-details '+(expanded?'open':'')+'">'+
          '<div class="details-grid">'+
            '<div class="detail-box"><span>Peak</span><strong>#'+(e.peak||e.position)+'</strong></div>'+
            '<div class="detail-box"><span>Weeks on Chart</span><strong>'+fmtNum(e.weeks)+'</strong></div>'+
            '<div class="detail-box"><span>Weeks at No. 1</span><strong>'+fmtNum(e.weeksAt1)+'</strong></div>'+
            '<div class="detail-box"><span>'+esc(mainMetric)+'</span><strong>'+esc(mainNumber)+'</strong></div>'+(chartSeg==='goatSongs'&&sort!=='chartPerformance'?'<div class="detail-box"><span>Chart Performance</span><strong>'+fmtNum(e.chartPerformance)+'</strong></div>':'')+(chartSeg==='goatSongs'&&sort!=='performance'?'<div class="detail-box"><span>Total Points</span><strong>'+fmtNum(e.totalPoints)+'</strong></div>':'')+
          '</div>'+
        '</div>'+
      '</article>';
    }).join('');

    const main=
      '<div class="exact-goat-page">'+
        '<div class="exact-goat-flex">'+
          '<aside class="exact-goat-sidebar">'+
            '<div class="exact-sidebar-section"><div class="exact-sidebar-label">Sort By</div><select id="exactGoatSort">'+
              sortOptions.map(([k,l])=>'<option value="'+k+'" '+(sort===k?'selected':'')+'>'+esc(l)+'</option>').join('')+
            '</select></div>'+
            '<div class="exact-sidebar-section"><div class="exact-sidebar-label">Charts</div>'+mobileNav+desktopNav+'</div>'+
            '<a class="exact-back-card" href="'+appHref('/goat')+'"><i class="fas fa-arrow-left"></i> All Greatest of All Time</a>'+
          '</aside>'+
          '<main class="exact-goat-content">'+
            '<div class="exact-goat-heading"><div class="exact-goat-bg">Greatest of All Time</div><h1>'+esc(cfg.title)+'</h1><p>'+sorted.length+' greatest of all time · June 24, 2017–present</p></div>'+
            '<div class="exact-goat-search-wrap"><input id="exactGoatSearch" value="'+escAttr(search)+'" placeholder="Search...">'+(search?'<button id="exactGoatClear">×</button>':'')+'</div>'+
            '<div class="exact-results-count">'+filtered.length+' item'+(filtered.length===1?'':'s')+' found'+(search?' matching “'+esc(search)+'”':'')+'</div>'+
            '<div class="exact-chart-list">'+cards+'</div>'+
            (totalPages>1?'<div class="exact-pagination"><button id="exactGoatPrev" '+(page<=1?'disabled':'')+'><i class="fas fa-chevron-left"></i></button><span>Page '+page+' of '+totalPages+'</span><button id="exactGoatNext" '+(page>=totalPages?'disabled':'')+'><i class="fas fa-chevron-right"></i></button></div>':'')+
          '</main>'+
        '</div>'+
      '</div>';

    if(routeStamp!==routeEpoch)return;
    setMode(true);
    portalEl.innerHTML=shellHtml(main);
    setMeta(cfg.title,cfg.title,'/goat/'+chartSeg);
    bindLinks();
    hydratePortalImages();

    const sortEl=document.getElementById('exactGoatSort');
    if(sortEl)sortEl.onchange=e=>{sort=e.target.value;page=1;draw()};

    const searchEl=document.getElementById('exactGoatSearch');
    if(searchEl)searchEl.oninput=e=>{
      search=e.target.value;
      page=1;
      clearTimeout(window.__exactGoatSearchTimer);
      const activeInput=e.target;
      const cursorStart=activeInput.selectionStart;
      const cursorEnd=activeInput.selectionEnd;
      const scrollY=window.scrollY;
      window.__exactGoatSearchTimer=setTimeout(()=>{
        // The GOAT view rebuilds its markup when results change. Restore focus and
        // caret on the newly rendered search input so typing remains uninterrupted.
        if(!activeInput.isConnected)return;
        draw();
        const replacementInput=document.getElementById('exactGoatSearch');
        if(replacementInput){
          replacementInput.focus({preventScroll:true});
          if(cursorStart!==null&&cursorEnd!==null)replacementInput.setSelectionRange(cursorStart,cursorEnd);
        }
        if(Math.abs(window.scrollY-scrollY)>2)window.scrollTo({top:scrollY,behavior:'instant'});
      },180);
    };

    const clear=document.getElementById('exactGoatClear');
    if(clear)clear.onclick=()=>{search='';page=1;draw()};

    const more=portalEl.querySelector('[data-goat-more]');
    if(more)more.onclick=()=>{mobileExpanded=!mobileExpanded;draw()};

    portalEl.querySelectorAll('[data-goat-detail]').forEach(b=>b.onclick=e=>{
      e.preventDefault();
      e.stopPropagation();
      const key=b.dataset.goatDetail;
      const card=b.closest('.goat-weekly-card');
      if(!card)return;
      // Expand the existing row instead of rebuilding the entire GOAT page.
      // Rebuilding loses the reader's scroll anchoring and moves the viewport.
      const willOpen=!openDetails.has(key);
      if(willOpen)openDetails.add(key);else openDetails.delete(key);
      const details=card.querySelector('.goat-weekly-details');
      if(details)details.classList.toggle('open',willOpen);
      card.querySelectorAll('[data-goat-detail]').forEach(button=>{
        button.textContent=willOpen?'−':'+';
        button.setAttribute('aria-expanded',String(willOpen));
      });
    });

    const prev=document.getElementById('exactGoatPrev'),next=document.getElementById('exactGoatNext');
    if(prev)prev.onclick=()=>{if(page>1){page--;draw();window.scrollTo({top:0,behavior:'smooth'})}};
    if(next)next.onclick=()=>{if(page<totalPages){page++;draw();window.scrollTo({top:0,behavior:'smooth'})}};
  };

  draw();
}

const CHART_BEAT_BLOGS={
  hot100:{title:'Daegon 100 Songs',chart:'songs'},
  top100Albums:{title:'Top 100 Albums',chart:'albums'},
  artists:{title:'Artist 50',chart:'artists'},
  radioSongs:{title:'Radio Songs',chart:'radioSongs'},
  streamingSongs:{title:'Streaming Songs',chart:'streamingSongs'},
  digitalSongsSales:{title:'Digital Songs Sales',chart:'digitalSongsSales'},
  topStreamingAlbums:{title:'Top Streaming Albums',chart:'topStreamingAlbums'},
  topAlbumSales:{title:'Top Album Sales',chart:'topAlbumSales'}
};
const chartBeatTabStyle=document.createElement('style');
chartBeatTabStyle.textContent='.beat-ref-tabs{flex-wrap:wrap;gap:8px!important}.beat-ref-tabs a{white-space:nowrap;flex-shrink:0}@media(max-width:700px){.beat-ref-tabs{flex-wrap:nowrap!important;overflow-x:auto;overscroll-behavior-x:contain;scrollbar-width:thin;-webkit-overflow-scrolling:touch;padding-bottom:6px;justify-content:flex-start!important}.beat-ref-tabs a{flex:0 0 auto}}';
document.head.appendChild(chartBeatTabStyle);
// Prepared editorial JSON is the only publication source. No runtime text generation.
const chartBeatCache=new Map();
let chartBeatBundlePromise=null;
function loadChartBeatBundle(){
  if(chartBeatBundlePromise)return chartBeatBundlePromise;
  chartBeatBundlePromise=(async()=>{
    const response=await fetch(appHref('/data/chart-beat-editorial.json'),{cache:'no-cache'});
    if(!response.ok)throw new Error('Published Chart Beat articles unavailable (HTTP '+response.status+')');
    const prepared=await response.json();
    if(!prepared||typeof prepared.posts!=='object')throw new Error('Invalid Chart Beat editorial data');
    return prepared;
  })();
  chartBeatBundlePromise.catch(()=>{chartBeatBundlePromise=null});
  return chartBeatBundlePromise;
}
function beatParagraphs(text){
  // Preserve the authored narrative rather than reconstructing a stream of chart statistics.
  const safe=String(text||'').replace(/\r/g,'').trim();
  if(!safe)return '<p>Full article coming soon.</p>';
  const paragraphs=safe.split(/\n\s*\n+/).map(p=>p.trim()).filter(Boolean);
  return paragraphs.map(p=>{
    const lines=p.split('\n').map(x=>x.trim()).filter(Boolean);
    const content=lines.map(line=>esc(line)).join(' ');
    return '<p>'+content.replace(/\*\*([^*]+)\*\*/g,'<strong>$1</strong>')+'</p>';
  }).join('');
}
function beatTimestamp(value){
  const match=String(value||'').match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if(match)return Date.UTC(+match[3],+match[2]-1,+match[1]);
  const n=Date.parse(value);return Number.isFinite(n)?n:0;
}
function beatDateParts(value){
  const timestamp=beatTimestamp(value);
  if(!timestamp)return {year:'Other',month:'Other'};
  const d=new Date(timestamp);
  return {year:String(d.getUTCFullYear()),month:d.toLocaleDateString('en-US',{month:'long',timeZone:'UTC'})};
}
function beatClosestWeek(value,dates){
  if(!dates||!dates.length)return '';
  const target=beatTimestamp(value);
  if(!target)return dates[dates.length-1];
  return dates.reduce((best,next)=>Math.abs(beatTimestamp(next)-target)<Math.abs(beatTimestamp(best)-target)?next:best);
}
async function loadChartBeatPosts(blog){
  if(chartBeatCache.has(blog))return chartBeatCache.get(blog);
  const promise=(async()=>{
    const prepared=await loadChartBeatBundle();
    let entries=prepared?.posts?.[blog];
    // Fetch only the requested archive; the home page stays on the small manifest.
    const archive=prepared?.archives?.[blog];
    if(archive){
      if(archive!=='/data/chart-beat/'+blog+'.json')throw new Error('Invalid editorial archive path');
      const version=String(prepared.sourceHash||'').slice(0,16);
      const response=await fetch(appHref(archive)+(version?'?v='+encodeURIComponent(version):''),{cache:'default'});
      if(!response.ok)throw new Error('Chart Beat archive unavailable (HTTP '+response.status+')');
      entries=await response.json();
    }
    if(!Array.isArray(entries))throw new Error('No editorial collection for '+blog);
    return entries.map((p,i)=>({...p,key:p.key??i}))
      .filter(p=>p.title&&p.text)
      .sort((a,b)=>beatTimestamp(b.date)-beatTimestamp(a.date));
  })();
  chartBeatCache.set(blog,promise);
  promise.catch(()=>chartBeatCache.delete(blog));
  return promise;
}
async function renderChartBeat(){
  const routeStamp=routeEpoch;
  loading('Chart Beat');
  const requested=routeParts()[1];
  let active=CHART_BEAT_BLOGS[requested]?requested:'hot100';
  let selectedYear='',selectedMonth='';
  let requestedArticle=new URLSearchParams(location.search).get('article');
  let openYears=new Set();
  let sequence=0,visibleCount=12;
  const render=async()=>{
    const serial=++sequence;
    if(routeStamp!==routeEpoch)return;
    setMode(true);
    if(!chartBeatCache.has(active)){
      if(routeStamp!==routeEpoch)return;
      portalEl.innerHTML=shellHtml('<div class="beat-ref-page">'+refHero('BEAT','Chart Beat','Stories, analysis and insights from the charts')+'<div class="beat-ref-loading">Loading articles…</div></div>');
    }
    setMeta('Chart Beat','Stories, analysis and insights from the charts.','/chart-beat');
    let posts;
    try{posts=await loadChartBeatPosts(active)}
    catch(error){
      if(serial!==sequence)return;
      if(routeStamp!==routeEpoch)return;
      portalEl.innerHTML=shellHtml('<div class="beat-ref-page">'+refHero('BEAT','Chart Beat','Stories, analysis and insights from the charts')+'<div class="portal-empty">Unable to load Chart Beat articles. '+esc(error.message||'')+' <button type="button" id="beatRetry">Try again</button></div></div>');
      portalEl.querySelector('#beatRetry').onclick=()=>{chartBeatCache.delete(active);chartBeatBundlePromise=null;render()};
      return;
    }
    if(serial!==sequence||routeStamp!==routeEpoch)return;
    const config=CHART_BEAT_BLOGS[active];
    let years=new Map();
    for(const p of posts){
      const {year,month}=beatDateParts(p.date);
      if(!years.has(year))years.set(year,new Map());
      const months=years.get(year);
      if(!months.has(month))months.set(month,[]);
      months.get(month).push(p);
    }
    const activePosts=posts.filter(p=>{
      if(requestedArticle)return String(p.key)===requestedArticle;
      const d=beatDateParts(p.date);
      return (!selectedYear||d.year===selectedYear)&&(!selectedMonth||d.month===selectedMonth);
    });
    const archive='<aside class="beat-ref-archive"><h2>Archive</h2><button type="button" data-beat-all class="'+(!selectedYear?'active':'')+'">All articles</button>'+
      [...years].sort((a,b)=>Number(b[0])-Number(a[0])).map(([year,months])=>
        '<div class="beat-ref-archive-year"><button type="button" data-beat-year="'+escAttr(year)+'" aria-expanded="'+openYears.has(year)+'"><span>'+esc(year)+'</span><i class="fas fa-chevron-'+(openYears.has(year)?'up':'down')+'"></i></button>'+
        (openYears.has(year)?'<div class="beat-ref-months">'+[...months].map(([month,items])=>'<button type="button" data-beat-month="'+escAttr(year+'|'+month)+'" class="'+(selectedYear===year&&selectedMonth===month?'active':'')+'">'+esc(month)+' <span>('+items.length+')</span></button>').join('')+'</div>':'')+'</div>'
      ).join('')+'</aside>';
    const article=(p)=>{
      const photo=chartBeatDeezerImage(p.artist,'article');
      const formattedText=beatParagraphs(p.text);
      const artist=p.artist?'<div class="beat-ref-artist-credit"><i class="fas fa-user"></i> '+artistLink(p.artist)+'</div>':'';
      const related=String(p.chartLink||'').trim();
      const validRelated=/^https:\/\//i.test(related)||/^\/chart\//i.test(related);
      const chartHref=validRelated?(related.startsWith('/')?appHref(related):related):'';
      const internalRelated=chartHref.startsWith('/');
      const relatedLink=chartHref?'<a class="beat-ref-related" href="'+escAttr(chartHref)+'" '+(internalRelated?'data-portal-link="'+escAttr(related)+'"':'target="_blank" rel="noopener noreferrer"')+'><i class="fas fa-chart-bar"></i> View the related weekly chart</a>':'';
      return '<article class="beat-ref-article">'+photo+'<div class="beat-ref-date">'+esc(p.date)+'</div><h2>'+esc(p.title)+'</h2>'+(p.subtitle?'<p class="beat-ref-deck">'+esc(p.subtitle)+'</p>':'')+artist+'<div class="beat-ref-text">'+formattedText+'</div>'+
        relatedLink+'</article>';
    };
    const backToArticles=requestedArticle?'<a class="beat-ref-related" href="'+appHref('/chart-beat/'+active)+'" data-portal-link="/chart-beat/'+active+'">← All '+esc(config.title)+' articles</a>':'';
    const tabs='<nav class="beat-ref-tabs" aria-label="Chart Beat categories">'+Object.entries(CHART_BEAT_BLOGS).map(([key,c])=>'<a href="'+appHref('/chart-beat/'+key)+'" data-beat-blog="'+key+'" class="'+(key===active?'active':'')+'" '+(key===active?'aria-current="page"':'')+'>'+esc(c.title)+'</a>').join('')+'</nav>';
    if(routeStamp!==routeEpoch)return;
    portalEl.innerHTML=shellHtml('<div class="beat-ref-page">'+refHero('BEAT','Chart Beat','Stories, analysis and insights from the charts')+tabs+backToArticles+'<div class="beat-ref-layout">'+archive+'<main class="beat-ref-articles">'+(activePosts.length?activePosts.slice(0,visibleCount).map(article).join('')+(activePosts.length>visibleCount?'<button class="beat-ref-more" id="beatMore" type="button">Load more articles ('+(activePosts.length-visibleCount)+' remaining)</button>':''):'<div class="portal-empty">No posts yet.</div>')+'</main></div></div>');
    setMeta(config.title+' - Chart Beat','Stories, analysis and insights from the charts.','/chart-beat/'+active);
    bindLinks();
    const more=document.getElementById('beatMore');
    if(more)more.onclick=()=>{visibleCount+=12;render()};
    portalEl.querySelectorAll('[data-beat-blog]').forEach(el=>el.onclick=e=>{
      e.preventDefault();
      if(active===el.dataset.beatBlog)return;
      active=el.dataset.beatBlog;requestedArticle=null;selectedYear='';selectedMonth='';visibleCount=12;openYears=new Set();
      history.pushState({},'',appHref('/chart-beat/'+active));render();window.scrollTo({top:0,behavior:'smooth'});
    });
    portalEl.querySelector('[data-beat-all]').onclick=()=>{requestedArticle=null;history.replaceState({},'',appHref('/chart-beat/'+active));selectedYear='';selectedMonth='';visibleCount=12;openYears=new Set();render()};
    portalEl.querySelectorAll('[data-beat-year]').forEach(el=>el.onclick=()=>{
      const year=el.dataset.beatYear;
      requestedArticle=null;history.replaceState({},'',appHref('/chart-beat/'+active));
      if(openYears.has(year))openYears.delete(year);else openYears.add(year);
      selectedYear=year;selectedMonth='';visibleCount=12;render();
    });
    portalEl.querySelectorAll('[data-beat-month]').forEach(el=>el.onclick=()=>{
      const [year,month]=el.dataset.beatMonth.split('|');requestedArticle=null;history.replaceState({},'',appHref('/chart-beat/'+active));selectedYear=year;selectedMonth=month;visibleCount=12;
      openYears.add(year);render();
    });
    hydrateChartBeatDeezer();
  };
  await render();
}



const AWARD_SHEET='1DNb6uYi6K231-fhrSt3XPlaag8eG9ZFVHhvSXyjWCuk';
const AWARD_GIDS={2017:'0',2018:'912023648',2019:'221365296',2020:'1123138246',2021:'919977085',2022:'2065423547',2023:'1803569858',2024:'1350904783',2025:'1189047483'};
const AWARD_YEARS=Object.keys(AWARD_GIDS).map(Number).sort((a,b)=>b-a);
const awardCache=new Map(),awardInflight=new Map();
let awardsAllPromise=null,awardsArtistsCache=null;
const awardsPath=()=>cleanPath().replace(/\/+$/,'');
const awardLink=(to,label,cls='')=>'<a class="'+cls+'" data-portal-link="'+to+'" href="'+appHref(to)+'">'+label+'</a>';
const awardSlug=name=>String(name||'').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
const awardArtistLink=name=>awardLink('/artist/'+awardSlug(name),esc(name||'Unknown'));
const awardLoading='<div class="aw-loading" role="status"><span class="aw-spinner"></span>Loading awards...</div>';
const awardBack=()=>awardLink('/awards','<i class="fas fa-arrow-left"></i> Back to Home','aw-back');
const awardHeading=(title)=>'<div class="aw-heading"><h2>'+esc(title)+'</h2>'+awardBack()+'</div>';
const awCell=c=>String(c?.v??c?.f??'').trim();
async function awardFetchText(url){
  const endpoints=[url,'https://api.allorigins.win/raw?url='+encodeURIComponent(url),'https://corsproxy.io/?'+encodeURIComponent(url)];
  let error;
  for(const endpoint of endpoints){
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),8000);
    try{
      const res=await fetch(endpoint,{signal:controller.signal});
      if(!res.ok)throw Error('HTTP '+res.status);
      const body=await res.text();
      if(!body.includes('"table"'))throw Error('Invalid awards response');
      return body;
    }catch(e){error=e}finally{clearTimeout(timer)}
  }
  throw error||Error('Awards unavailable');
}
async function awardEdition(year){
  year=Number(year);
  if(awardCache.has(year))return awardCache.get(year);
  if(awardInflight.has(year))return awardInflight.get(year);
  if(!AWARD_GIDS[year])throw Error('Edition unavailable');
  const p=(async()=>{
    const url='https://docs.google.com/spreadsheets/d/'+AWARD_SHEET+'/gviz/tq?tq=select%20*&tqx=out:json&gid='+AWARD_GIDS[year];
    const raw=await awardFetchText(url),json=JSON.parse(raw.slice(raw.indexOf('{'),raw.lastIndexOf('}')+1));
    const categories={},order=[];
    for(const r of (json.table?.rows||[]).slice(1)){
      const c=r.c||[],category=awCell(c[0]),item=awCell(c[1]),artist=awCell(c[2]),feature=awCell(c[3]),status=awCell(c[4]);
      if(!category)continue;
      if(!categories[category]){categories[category]=[];order.push(category)}
      categories[category].push({category,item,artist,feature,status:/win/i.test(status)?'Winner':'Nominated',year});
    }
    const result={year,categories,order};awardCache.set(year,result);return result;
  })();
  awardInflight.set(year,p);
  try{return await p}finally{awardInflight.delete(year)}
}
async function awardAll(){
  if(!awardsAllPromise){
    awardsAllPromise=(async()=>{
      // Limit concurrent Google Sheets requests to avoid flooding slow mobile connections.
      let next=0;const results=[];
      await Promise.all(Array.from({length:3},async()=>{
        while(next<AWARD_YEARS.length){
          const year=AWARD_YEARS[next++];
          try{results.push(await awardEdition(year))}catch(e){console.warn('Awards edition '+year,e)}
        }
      }));
      return results.sort((a,b)=>b.year-a.year);
    })().finally(()=>{awardsAllPromise=null});
  }
  return awardsAllPromise;
}
function awardArtists(editions){
  if(awardsArtistsCache&&awardsArtistsCache.key===editions.map(x=>x.year).join(','))return awardsArtistsCache.list;
  const artists=new Map();
  for(const ed of editions)for(const [category,nominees] of Object.entries(ed.categories))
    for(const n of nominees){
      if(!n.artist)continue;
      const add=(name,role)=>{
        name=name.trim();if(!name)return;
        const key=name.toLocaleLowerCase();let a=artists.get(key);
        if(!a){a={name,wins:0,nominations:0,entries:[],seen:new Set()};artists.set(key,a)}
        const unique=[n.year,category,n.item,role].join('|');
        if(a.seen.has(unique))return;
        a.seen.add(unique);a.nominations++;if(n.status==='Winner')a.wins++;
        a.entries.push({...n,role});
      };
      add(n.artist,'Main Artist');
      if(n.feature)n.feature.split(',').forEach(x=>add(x,'Featured Artist'));
    }
  const list=[...artists.values()].sort((a,b)=>b.nominations-a.nominations||b.wins-a.wins||a.name.localeCompare(b.name));
  awardsArtistsCache={key:editions.map(x=>x.year).join(','),list};
  return list;
}
function awardHeader(active){
  const nav=[['Home','/awards'],['Categories','/awards/categories'],['Artists','/awards/artists'],['Stats','/awards/stats'],['About','/awards/about']];
  return '<div class="orig-awards-bar">'+awardLink('/awards','<i class="fas fa-trophy"></i><span>DAEGON AWARDS</span>','orig-awards-logo')+
    '<nav aria-label="Awards navigation">'+nav.map(([label,url])=>awardLink(url,label,url===active?'active':'')).join('')+'</nav>'+
    '<div class="orig-awards-search"><i class="fas fa-search"></i><input id="awSearch" type="search" autocomplete="off" aria-label="Search awards" placeholder="Search artists, songs..."><div class="aw-search-results" id="awResults" hidden></div></div></div>';
}
function awardFrame(active,content){
  return '<div class="orig-awards">'+awardHeader(active)+'<div class="orig-awards-body"><div id="awContent">'+content+'</div></div></div>';
}
const aw2Ordinal=n=>{const s=['TH','ST','ND','RD'],v=n%100;return n+(s[(v-20)%10]||s[v]||s[0])};
const aw2WindowStart=year=>{const i=Math.max(0,AWARD_YEARS.indexOf(year));return Math.min(Math.max(i-2,0),Math.max(0,AWARD_YEARS.length-5))};
function aw2Hero(year){
  const edition=year-2016;
  return '<div class="aw2-hero"><h1>DAEGON CHARTS AWARDS</h1><p>'+aw2Ordinal(edition)+' ANNUAL DAEGON CHARTS AWARDS</p></div>';
}
function aw2YearSelector(year,start){
  const max=Math.max(0,AWARD_YEARS.length-5);
  start=Math.min(Math.max(start,0),max);
  const years=AWARD_YEARS.slice(start,start+5);
  return '<div class="aw2-years" data-aw2-year="'+year+'" data-aw2-start="'+start+'">'+
    '<button type="button" class="aw2-arrow" data-aw2-dir="-1" aria-label="Newer years" '+(start<=0?'disabled':'')+'>&larr;</button>'+
    years.map(y=>awardLink('/awards/'+y,String(y),'aw2-year'+(y===year?' selected':''))).join('')+
    '<button type="button" class="aw2-arrow" data-aw2-dir="1" aria-label="Older years" '+(start>=max?'disabled':'')+'>&rarr;</button></div>';
}
const aw2Frame=(year,content)=>aw2Hero(year)+'<div class="aw2-years-wrap">'+aw2YearSelector(year,aw2WindowStart(year))+'</div>'+content;
function aw2Kind(cat,n){
  if(!n.item)return 'artist';
  if(/album/i.test(cat))return 'album';
  return 'song';
}
const aw2ArtistLine=n=>awardArtistLink(n.artist)+(n.feature?' feat. '+n.feature.split(',').map(x=>awardArtistLink(x.trim())).join(', '):'');
function aw2Card(cat,n){
  const kind=aw2Kind(cat,n),winner=n.status==='Winner';
  return '<article class="aw2-card"><div class="aw2-media"><div class="aw2-img" data-portal-image data-kind="'+kind+'" data-name="'+escAttr(n.item||n.artist)+'" data-artist="'+escAttr(n.artist)+'"><i class="fas '+(kind==='artist'?'fa-user':kind==='album'?'fa-compact-disc':'fa-music')+'" aria-hidden="true"></i></div>'+
    (winner?'<div class="aw2-winner">WINNER</div>':'')+'</div>'+
    (n.item?'<div class="aw2-title">&quot;'+esc(n.item)+'&quot;</div><div class="aw2-artist">'+aw2ArtistLine(n)+'</div>'
           :'<div class="aw2-title aw2-title-artist">'+aw2ArtistLine(n)+'</div>')+'</article>';
}
function aw2Edition(data){
  const cats=(data.order.length?data.order:Object.keys(data.categories)).filter(cat=>(data.categories[cat]||[]).length);
  const sections=cats.map(cat=>'<section class="aw2-category" id="aw2-cat-'+awardSlug(cat)+'"><h2>'+esc(cat)+'</h2><div class="aw2-grid">'+
    data.categories[cat].map(n=>aw2Card(cat,n)).join('')+'</div></section>').join('');
  const rows=cats.map(cat=>{
    const w=data.categories[cat].find(n=>n.status==='Winner')||data.categories[cat][0];
    return '<div class="aw2-winner-row"><div class="aw2-winner-cat">'+esc(cat)+'</div><div class="aw2-winner-artist">'+aw2ArtistLine(w)+'</div>'+
      '<div class="aw2-winner-work">'+(w.item?'&quot;'+esc(w.item)+'&quot;':esc(w.artist))+'</div>'+
      '<button type="button" class="aw2-all-nominees" data-aw2-target="aw2-cat-'+awardSlug(cat)+'">ALL NOMINEES &rarr;</button></div>';
  }).join('');
  return sections+'<section class="aw2-category aw2-winners"><h2>WINNERS</h2><div class="aw2-winner-list">'+rows+'</div></section>';
}
function aw2Bind(){
  const wrap=portalEl.querySelector('.aw2-years-wrap');
  if(wrap){
    const bindArrows=()=>{
      wrap.querySelectorAll('.aw2-arrow').forEach(btn=>btn.onclick=()=>{
        const box=wrap.querySelector('.aw2-years');if(!box)return;
        const year=Number(box.dataset.aw2Year),start=Number(box.dataset.aw2Start)+Number(btn.dataset.aw2Dir);
        wrap.innerHTML=aw2YearSelector(year,start);bindLinks();bindArrows();
      });
    };
    bindArrows();
  }
  portalEl.querySelectorAll('.aw2-all-nominees').forEach(btn=>btn.onclick=()=>{
    const target=document.getElementById(btn.dataset.aw2Target);
    if(target)target.scrollIntoView({behavior:'smooth',block:'start'});
  });
}
function awardHome(){
  return '<div class="orig-awards-intro"><h2>Daegon Music Awards</h2><p>Celebrating excellence in music across multiple genres and categories. Explore past editions, winners, and nominees.</p></div>'+
    '<div class="orig-editions">'+AWARD_YEARS.map(y=>awardLink('/awards/'+y,'<strong>'+y+'</strong><span>EDITION</span>','aw-edition')).join('')+'</div>';
}
function awardCategories(all){
  return awardHeading('All Categories')+all.map(ed=>
    '<section class="aw-category"><button type="button" class="aw-category-toggle" aria-expanded="true"><span>'+ed.year+' Edition</span><span class="aw-plus">−</span></button><div class="aw-category-grid">'+Object.keys(ed.categories).sort().map(cat=>
    awardLink('/awards/'+ed.year,esc(cat),'aw-category-link')).join('')+'</div></section>').join('');
}
function awardArtistsView(all){
  return awardHeading('All Artists')+'<div class="aw-artist-grid">'+awardArtists(all).map(a=>
    awardLink('/artist/'+awardSlug(a.name),'<span class="aw-artist-photo" data-portal-image data-kind="artist" data-name="'+escAttr(a.name)+'" data-artist="'+escAttr(a.name)+'"><i class="fas fa-user"></i></span><span class="aw-artist-name">'+esc(a.name)+'</span><span class="aw-artist-totals"><span><b>'+a.wins+'</b> wins</span><span><b>'+a.nominations+'</b> noms</span></span>','aw-artist-card')
  ).join('')+'</div>';
}
function awardStatsView(all){
  const artists=awardArtists(all);
  const mostWins=[...artists].sort((a,b)=>b.wins-a.wins||b.nominations-a.nominations).slice(0,10);
  const mostNoms=[...artists].slice(0,10);
  const totalWins=artists.reduce((sum,a)=>sum+a.wins,0),totalNoms=artists.reduce((sum,a)=>sum+a.nominations,0);
  const ranked=(arr)=>'<div class="aw-rank-list">'+arr.map((a,i)=>
    awardLink('/artist/'+awardSlug(a.name),'<b class="aw-rank-number">'+(i+1)+'</b><span class="aw-rank-name">'+esc(a.name)+'</span><small>'+a.wins+' wins · '+a.nominations+' noms</small>','aw-rank-row')).join('')+'</div>';
  return awardHeading('Award Statistics')+'<div class="aw-stat-cards">'+[[artists.length,'Total Artists'],[totalWins,'Total Wins'],[totalNoms,'Total Nominations']].map(x=>
    '<div><strong>'+x[0].toLocaleString('en-US')+'</strong><span>'+x[1]+'</span></div>').join('')+'</div><div class="aw-stat-lists"><section><h3><i class="fas fa-trophy"></i> Most Wins</h3>'+ranked(mostWins)+'</section><section><h3><i class="fas fa-list"></i> Most Nominations</h3>'+ranked(mostNoms)+'</section></div>';
}
function awardAbout(){
  return awardHeading('About Daegon Awards')+'<div class="aw-about"><h3>Our Mission</h3><p>The Daegon Awards were established to recognize and celebrate exceptional talent in the music industry. Our goal is to honor artists, producers, and contributors who have made significant impacts through their creative work.</p><h3>Selection Process</h3><p>Nominees and winners are documented in the official Daegon Awards editions. Consult the source sheets for the recorded results.</p><h3>Data Source</h3><p>All award data is sourced from publicly available Google Sheets that document the nominations and winners for each edition of the Daegon Awards from 2017 to 2025.</p><a class="aw-back" href="https://docs.google.com/spreadsheets/d/'+AWARD_SHEET+'" target="_blank" rel="noopener noreferrer"><i class="fas fa-external-link-alt"></i> View Data Source</a></div>';
}
const awardArtistArtCache=new Map();
function awardArtistArtwork(artistName){
  const name=String(artistName||'').trim();
  if(!name)return Promise.resolve('');
  const norm=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
  const key=norm(name);
  if(awardArtistArtCache.has(key))return awardArtistArtCache.get(key);
  const promise=(async()=>{
    try{
      const r=await fetch('https://itunes.apple.com/search?term='+encodeURIComponent(name)+'&entity=album&limit=25&country=br');
      if(!r.ok)return '';
      const d=await r.json();
      const results=d.results||[];
      const match=results.find(x=>norm(x.artistName)===key)||results.find(x=>norm(x.artistName).startsWith(key));
      return (match?.artworkUrl100||'').replace('100x100','600x600');
    }catch{return '';}
  })();
  awardArtistArtCache.set(key,promise);
  return promise;
}
function awardHydrateImages(){
  const nodes=[...portalEl.querySelectorAll('.orig-awards [data-portal-image]')];
  let active=0,index=0;
  const queue=[];
  function drain(){
    while(active<4&&queue.length){
      const node=queue.shift();if(!node.isConnected)continue;
      active++;
      const kind=node.dataset.kind||'artist';
      const load=kind==='artist'||typeof window.DaegonAppleReleaseArtwork!=='function'
        ?window.DaegonDeezerArtist(node.dataset.artist||node.dataset.name)
          .then(url=>url||awardArtistArtwork(node.dataset.artist||node.dataset.name))
        :window.DaegonAppleReleaseArtwork({name:node.dataset.name,artist:node.dataset.artist},kind)
          .then(url=>url||window.DaegonDeezerArtist(node.dataset.artist));
      load.then(url=>{if(url&&node.isConnected)node.innerHTML='<img src="'+escAttr(url)+'" alt="" loading="lazy" decoding="async" style="width:100%;height:100%;object-fit:cover">'})
        .catch(()=>{}).finally(()=>{active--;drain()});
    }
  }
  if('IntersectionObserver' in window){
    const observer=new IntersectionObserver(entries=>{
      for(const entry of entries)if(entry.isIntersecting){observer.unobserve(entry.target);queue.push(entry.target)}
      drain();
    },{rootMargin:'320px'});
    nodes.forEach(node=>observer.observe(node));
  }else{
    queue.push(...nodes.slice(0,60));drain();
  }
}
function awardBindInteractions(){
  portalEl.querySelectorAll('.aw-category-toggle').forEach(button=>button.onclick=()=>{
    const content=button.nextElementSibling,open=button.getAttribute('aria-expanded')==='true';
    button.setAttribute('aria-expanded',String(!open));content.hidden=open;
    button.querySelector('.aw-plus').textContent=open?'+':'−';
  });
}
function awardEnableSearch(){
  const input=portalEl.querySelector('#awSearch'),results=portalEl.querySelector('#awResults');
  if(!input||!results)return;
  let timer=0;
  input.oninput=()=>{
    clearTimeout(timer);const q=input.value.trim().toLowerCase();
    if(q.length<2){results.hidden=true;return}
    timer=setTimeout(async()=>{
      const all=await awardAll();
      if(!input.isConnected||input.value.trim().toLowerCase()!==q)return;
      const found=[],seen=new Set();
      for(const a of awardArtists(all))if(a.name.toLowerCase().includes(q)){
        found.push({name:a.name,sub:a.wins+' wins · '+a.nominations+' nominations',to:'/artist/'+awardSlug(a.name)});
      }
      for(const ed of all)for(const nominees of Object.values(ed.categories))for(const n of nominees){
        const key=n.item+'|'+n.artist;if(!n.item||!n.item.toLowerCase().includes(q)||seen.has(key))continue;
        seen.add(key);found.push({name:n.item,sub:n.artist+' · '+ed.year,to:'/artist/'+awardSlug(n.artist)});
      }
      results.innerHTML=found.slice(0,20).map(r=>awardLink(r.to,'<strong>'+esc(r.name)+'</strong><small>'+esc(r.sub)+'</small>','aw-search-result')).join('')||'<div class="aw-search-empty">No results found</div>';
      results.hidden=false;bindLinks();
    },180);
  };
  input.onkeydown=e=>{if(e.key==='Escape')results.hidden=true};
  document.addEventListener('click',e=>{if(input.isConnected&&!e.target.closest('.orig-awards-search'))results.hidden=true},{signal:awardSearchSignal.signal});
}
let awardSearchSignal=new AbortController();
async function renderAwards(){
  const routeStamp=routeEpoch;
  awardSearchSignal.abort();awardSearchSignal=new AbortController();
  const parts=routeParts(),section=parts[1]||'';
  const queryYear=Number(new URLSearchParams(location.search).get('year'));
  const subpage=['categories','artists','stats','about'].includes(section);
  const year=/^\d{4}$/.test(section)?Number(section):(!section&&queryYear?queryYear:null);
  const main=!subpage&&(!section||year!==null);
  const editionYear=year||AWARD_YEARS[0];
  const active=subpage?'/awards/'+section:'/awards';
  const title=main?(year?'Daegon Awards '+year:'Daegon Charts Awards'):section==='categories'?'All Categories':section==='artists'?'All Artists':section==='stats'?'Award Statistics':section==='about'?'About Daegon Awards':'Daegon Music Awards';
  let initial;
  if(main)initial=aw2Frame(editionYear,AWARD_GIDS[editionYear]?awardLoading:'<p class="aw2-empty">Edition not available.</p>');
  else initial=section==='about'?awardAbout():awardHeading(title)+awardLoading;
  if(routeStamp!==routeEpoch)return;
  const frame=main?'<div class="orig-awards aw2"><div class="orig-awards-body aw2-body"><div id="awContent">'+initial+'</div></div></div>':awardFrame(active,initial);
  setMode(true);portalEl.innerHTML=shellHtml(frame);setMeta(title,'Daegon Music Awards.',main?(year?'/awards/'+year:'/awards'):'/awards/'+section);
  awardEnableSearch();awardBindInteractions();aw2Bind();bindLinks();
  if(section==='about'||(main&&!AWARD_GIDS[editionYear]))return;
  const route=awardsPath();
  try{
    const data=main?await awardEdition(editionYear):await awardAll();
    if(route!==awardsPath())return;
    const content=portalEl.querySelector('#awContent');if(!content)return;
    content.innerHTML=main?aw2Frame(editionYear,aw2Edition(data)):
      section==='categories'?awardCategories(data):section==='artists'?awardArtistsView(data):
      section==='stats'?awardStatsView(data):awardHeading(title)+'<p>Page not found.</p>';
    awardBindInteractions();aw2Bind();bindLinks();awardHydrateImages();
  }catch(err){
    if(route!==awardsPath())return;
    const content=portalEl.querySelector('#awContent');
    const error='<div class="aw-error">Unable to load awards data. <button type="button" id="awRetry">Try again</button></div>';
    if(content)content.innerHTML=main?aw2Frame(editionYear,error):awardHeading(title)+error;
    aw2Bind();bindLinks();
    const retry=portalEl.querySelector('#awRetry');if(retry)retry.onclick=renderAwards;
  }
}

async function renderBattle(){
  const routeStamp=routeEpoch;
  loading('Chart Battle');
  const artistData=await loadWeekly('artists');
  const artists=aggregateCatalog(artistData,'artist').map(x=>x.name).sort((a,b)=>a.localeCompare(b));
  const allIds=['songs','albums','artists','radioSongs','topStreamingAlbums','topAlbumSales','streamingSongs','digitalSongsSales'];
  let allData=null;

  let a1=null,a2=null,started=false,selectedChart='All';
  const statsFor=name=>{
    if(!name)return null;
    let totalNo1s=0,totalTop10s=0,totalWeeks=0,totalEntries=0,totalUnits=0;
    for(let i=0;i<allData.length;i++){
      const d=allData[i],id=allIds[i]; if(!d)continue;
      if(selectedChart!=='All'&&selectedChart!==id)continue;
      const seen=new Map();
      for(const date of d.dates)for(const e of d.entriesByDate[date]||[]){
        const artist=d.chartId==='artists'?e.name:e.artist;
        if(String(artist).toLowerCase()!==String(name).toLowerCase())continue;
        const key=(d.chartId==='artists'?e.name:e.name+'|'+e.artist).toLowerCase();
        let x=seen.get(key);if(!x){x={peak:e.position,weeks:0,units:0};seen.set(key,x)}
        x.peak=Math.min(x.peak,e.position);x.weeks++;
        const u=parseFloat(String(e.totalUnits||e.units||'0').replace(/[^0-9.]/g,''))||0;x.units=Math.max(x.units,u);
      }
      for(const x of seen.values()){if(x.peak===1)totalNo1s++;if(x.peak<=10)totalTop10s++;totalWeeks+=x.weeks;totalEntries++;totalUnits+=x.units}
    }
    return {totalNo1s,totalTop10s,totalWeeks,totalEntries,totalUnits};
  };
  const selectHtml=(label,id,value)=>'<div class="ref-battle-select"><label>'+label+'</label>'+(value?
    '<div class="ref-selected-artist"><strong>'+esc(value)+'</strong><button data-clear="'+id+'"><i class="fas fa-times"></i></button></div>':
    '<div class="ref-search-select"><i class="fas fa-search"></i><input data-artist-search="'+id+'" placeholder="Search artist..."><div class="ref-search-results" id="'+id+'Results"></div></div>')+'</div>';

  const draw=()=>{
    if(!started){
      if(routeStamp!==routeEpoch)return;
      portalEl.innerHTML=shellHtml(
        '<div class="ref-battle-page">'+refHero('BATTLE','Chart Battle','Select two artists and a chart to see who dominates').replace('<h1>','<h1><i class="fas fa-bolt"></i> ')+
        '<div class="ref-battle-setup"><div class="ref-battle-picks">'+selectHtml('Artist 1','a1',a1)+'<div class="ref-vs">VS</div>'+selectHtml('Artist 2','a2',a2)+'</div>'+
        '<div class="ref-chart-select"><label>Select Chart</label><select id="refBattleChart"><option value="All">All</option>'+allIds.map(id=>'<option value="'+id+'" '+(id===selectedChart?'selected':'')+'>'+esc(charts[id]?.title||id)+'</option>').join('')+'</select></div>'+
        '<button id="refFight" class="ref-fight" '+(!(a1&&a2)?'disabled':'')+'>Fight!</button></div></div>'
      );
      const bindSearch=(id,setter)=>{
        const input=portalEl.querySelector('[data-artist-search="'+id+'"]'),res=document.getElementById(id+'Results');
        if(!input)return;
        const show=()=>{const q=input.value.toLowerCase();const opts=artists.filter(x=>!q||x.toLowerCase().includes(q)).slice(0,50);res.innerHTML=opts.map(x=>'<button data-pick="'+id+'" data-name="'+escAttr(x)+'">'+esc(x)+'</button>').join('');res.classList.add('open');portalEl.querySelectorAll('[data-pick="'+id+'"]').forEach(b=>b.onmousedown=()=>{setter(b.dataset.name);draw()})};
        input.onfocus=show;input.oninput=show;input.onblur=()=>setTimeout(()=>res.classList.remove('open'),200);
      };
      bindSearch('a1',v=>a1=v);bindSearch('a2',v=>a2=v);
      portalEl.querySelectorAll('[data-clear]').forEach(b=>b.onclick=()=>{if(b.dataset.clear==='a1')a1=null;else a2=null;draw()});
      document.getElementById('refBattleChart').onchange=e=>selectedChart=e.target.value;
      document.getElementById('refFight').onclick=async()=>{
        if(!(a1&&a2))return;
        const btn=document.getElementById('refFight');
        btn.disabled=true;btn.textContent='Loading…';
        allData=await Promise.all(allIds.map(async id=>{try{return await loadWeekly(id)}catch{return null}}));
        started=true;draw();
      };
      return;
    }
    const s1=statsFor(a1),s2=statsFor(a2);
    let p1=0,p2=0;
    const comps=[['totalNo1s',false],['totalTop10s',false],['totalWeeks',false],['totalEntries',false],['totalUnits',false]];
    for(const [k] of comps){if(s1[k]>s2[k])p1++;else if(s2[k]>s1[k])p2++}
    const artistCard=(name,score,stats,win)=>'<div class="ref-battle-artist '+(win?'winner':'')+'">'+
      '<div class="ref-battle-avatar" data-portal-image data-kind="artist" data-name="'+escAttr(name)+'" data-artist="'+escAttr(name)+'"><i class="fas fa-user"></i></div>'+
      '<h2>'+esc(name)+'</h2><div class="ref-battle-score">'+score+'</div></div>';
    const statRows=[
      ["#1's",'totalNo1s'],["Top 10's",'totalTop10s'],['Weeks','totalWeeks'],['Entries','totalEntries'],['Units','totalUnits']
    ].map(([label,k])=>'<div class="ref-battle-stat"><div class="ref-battle-stat-label">'+label+'</div><div class="ref-battle-stat-values"><strong class="'+(s1[k]>s2[k]?'better':'')+'">'+(k==='totalUnits'?fmtNum(s1[k]):s1[k])+'</strong><i class="fas fa-arrows-alt-h"></i><strong class="'+(s2[k]>s1[k]?'better':'')+'">'+(k==='totalUnits'?fmtNum(s2[k]):s2[k])+'</strong></div></div>').join('');
    if(routeStamp!==routeEpoch)return;
    portalEl.innerHTML=shellHtml('<div class="ref-battle-page">'+
      refHero('BATTLE','Chart Battle','Select two artists and a chart to see who dominates').replace('<h1>','<h1><i class="fas fa-bolt"></i> ')+
      '<button id="refResetBattle" class="ref-reset"><i class="fas fa-redo"></i> New Battle</button>'+
      '<div class="ref-battle-results">'+artistCard(a1,p1,s1,p1>p2)+'<div class="ref-battle-center"><div class="ref-battle-chart">'+esc(selectedChart==='All'?'All':charts[selectedChart]?.title||selectedChart)+'</div>'+statRows+'</div>'+artistCard(a2,p2,s2,p2>p1)+'</div>'+
      '<div class="ref-battle-trophy"><i class="fas fa-trophy"></i><div>'+(p1>p2?esc(a1)+' WINS!':p2>p1?esc(a2)+' WINS!':"IT'S A TIE!")+'</div></div></div>');
    document.getElementById('refResetBattle').onclick=()=>{a1=null;a2=null;started=false;draw()};hydratePortalImages();
  };
  if(routeStamp!==routeEpoch)return;
  setMode(true);setMeta('Chart Battle','Compare two artists in a head-to-head chart battle!','/chart-battle');draw();
}

async function renderSearch(){
  const routeStamp=routeEpoch;
  loading('Search');
  const main='<div class="portal-hero"><div class="portal-kicker">Archive search</div><h1 class="portal-title">Search</h1><p class="portal-subtitle">Search songs, albums and artists across the complete archive.</p></div><div class="portal-toolbar"><input id="globalSearch" class="portal-input" placeholder="Type a song, album or artist…" autofocus></div><div id="searchRows" class="portal-empty">Start typing to search.</div>';
  if(routeStamp!==routeEpoch)return;
  setMode(true);portalEl.innerHTML=shellHtml(main);setMeta('Search','Search the Daegon Charts archive.','/search');

  const inp=document.getElementById('globalSearch'),rows=document.getElementById('searchRows');
  let all=null,loadingPromise=null,timer=null;

  const ensureData=()=>{
    if(all)return Promise.resolve(all);
    if(loadingPromise)return loadingPromise;
    loadingPromise=Promise.all([loadWeekly('songs'),loadWeekly('albums'),loadWeekly('artists')]).then(([songs,albums,artists])=>{
      all=[
        ...aggregateCatalog(songs,'song').map(x=>({...x,kind:'song'})),
        ...aggregateCatalog(albums,'album').map(x=>({...x,kind:'album'})),
        ...aggregateCatalog(artists,'artist').map(x=>({...x,kind:'artist'}))
      ];
      return all;
    }).finally(()=>{loadingPromise=null});
    return loadingPromise;
  };

  const draw=async()=>{
    const q=inp.value.trim().toLowerCase();
    if(!q){rows.className='portal-empty';rows.innerHTML='Start typing to search.';return}
    rows.className='portal-empty';rows.innerHTML='Searching archive…';
    const data=await ensureData();
    if(inp.value.trim().toLowerCase()!==q)return;
    const hits=data.filter(x=>(x.name+' '+(x.artist||'')).toLowerCase().includes(q)).slice(0,100);
    rows.className='portal-list';
    rows.innerHTML=hits.map(x=>'<div class="portal-row"><div class="portal-row-rank"><i class="fas '+iconFor(x.kind)+'"></i></div><div class="portal-row-main"><div class="portal-row-title">'+entityLink(x,x.kind)+'</div><div class="portal-row-sub">'+labelFor(x.kind)+(x.kind!=='artist'?' · '+esc(portalArtist(x.artist)):'')+'</div></div><div class="portal-row-meta">Peak #'+x.peak+' · '+x.weeks+' weeks</div></div>').join('')||'<div class="portal-empty">No results.</div>';
    bindLinks();
  };

  inp.oninput=()=>{
    clearTimeout(timer);
    if(!inp.value.trim()){rows.className='portal-empty';rows.innerHTML='Start typing to search.';return}
    timer=setTimeout(draw,180);
  };
}

function renderNotFound(){
  setMode(true);portalEl.innerHTML='<div class="portal-hero"><div class="portal-kicker">404</div><h1 class="portal-title">Page not found</h1><p class="portal-subtitle">This archive page does not exist.</p><button class="portal-btn" id="home404" style="margin-top:14px">Go home</button></div>';document.getElementById('home404').onclick=()=>go('/');
}
function bindLinks(){
  portalEl.querySelectorAll('[data-portal-link]').forEach(a=>{a.onclick=e=>{if(e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;e.preventDefault();go(a.dataset.portalLink)}});
  portalEl.querySelectorAll('[data-go]').forEach(x=>x.onclick=()=>go(x.dataset.go));
}
async function renderRoute(){
  const stamp=++routeEpoch,motion=window.DaegonMotion||{begin:()=>0,reveal:()=>{},finish:()=>{}},progress=motion.begin();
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
  }catch(err){
    if(stamp!==routeEpoch)return;
    console.error(err);
    setMode(true);portalEl.innerHTML='<div class="portal-hero"><div class="portal-kicker">Error</div><h1 class="portal-title">This page did not load</h1><p class="portal-subtitle">'+esc(err?.message||'Unknown error')+'</p><button class="portal-btn" id="retryPortal" style="margin-top:14px">Try again</button></div>';document.getElementById('retryPortal').onclick=renderRoute;
  }finally{motion.finish(progress)}
}
function activateWeeklyIfNeeded(){
  if(cleanPath().startsWith('/chart/')){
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
  if(raw.startsWith('/about')||raw.startsWith('/methodology')||raw.startsWith('/privacy')||raw.startsWith('/contact')||raw.startsWith('/terms'))return;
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
window.addEventListener('popstate',()=>{closePortalMenu();if(!activateWeeklyIfNeeded())renderRoute()});
window.addEventListener('pageshow',closePortalMenu);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)closePortalMenu()});
if(!activateWeeklyIfNeeded())renderRoute();
})();



/* ============================================================
   Daegon Motion v3 — revelação ao rolar, progresso de leitura,
   header reativo, troca de tema suave e barra de carregamento
   nas páginas que ainda não tinham DaegonMotion.
   Sem JS ou sem IntersectionObserver, nada fica escondido.
   ============================================================ */
(function(){
'use strict';
var root=document.documentElement;
var reduced=false,finePointer=false;
try{reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches}catch(e){}
try{finePointer=window.matchMedia('(hover: hover) and (pointer: fine)').matches}catch(e){}
root.classList.add('dc-motion');

/* Barra de progresso de leitura */
var progressBar=document.createElement('div');
progressBar.id='dcScrollProgress';
progressBar.setAttribute('aria-hidden','true');
document.body.appendChild(progressBar);
var scrollTicking=false;
function onScroll(){
  if(scrollTicking)return;
  scrollTicking=true;
  requestAnimationFrame(function(){
    scrollTicking=false;
    var max=document.documentElement.scrollHeight-window.innerHeight;
    var ratio=max>0?Math.min(1,Math.max(0,window.scrollY/max)):0;
    progressBar.style.transform='scaleX('+ratio+')';
    root.classList.toggle('dc-scrolled',window.scrollY>8);
    updateParallax();
  });
}
window.addEventListener('scroll',onScroll,{passive:true});
window.addEventListener('resize',onScroll,{passive:true});
onScroll();

/* Revelação ao rolar: só esconde o que está abaixo da dobra */
var REVEAL_SELECTOR=[
  '.portal-hero','.portal-section','.portal-card','.portal-row','.portal-panel','.portal-no1',
  '.ref-home-section','.ref-side-section','.ref-top-card','.ref-first-card','.ref-beat-card',
  '.ref-home-no1','.aw2-card','.aw2-category','.aw-artist-card','.battle-card','.yec-browser-card',
  '.orig-period-card','.orig-record-row','.orig-top5','.dc-detail-panel','.dc-detail-hero',
  '.dc-detail-highlight','.beat-ref-article','.editorial-block','.dropouts',
  'main .card','main .orig-about-section','main .orig-about-card'
].join(',');
var observer=null;
if(!reduced&&typeof IntersectionObserver!=='undefined'){
  observer=new IntersectionObserver(function(entries){
    var batch=0;
    entries.forEach(function(entry){
      if(!entry.isIntersecting)return;
      observer.unobserve(entry.target);
      var el=entry.target;
      el.style.transitionDelay=Math.min(batch*45,225)+'ms';
      batch++;
      requestAnimationFrame(function(){el.classList.add('dc-in')});
      setTimeout(function(){
        el.classList.remove('dc-reveal','dc-in');
        el.style.transitionDelay='';
      },1250);
    });
  },{rootMargin:'0px 0px -6% 0px',threshold:0.04});
}
function scanReveal(scope,animateVisible){
  if(!scope||!scope.querySelectorAll)return;
  var nodes=[];
  if(scope.matches&&scope.matches(REVEAL_SELECTOR))nodes.push(scope);
  scope.querySelectorAll(REVEAL_SELECTOR).forEach(function(el){nodes.push(el)});
  var visibleBatch=0;
  nodes.forEach(function(el){
    if(el.dataset.dcRevealSeen)return;
    el.dataset.dcRevealSeen='1';
    if(reduced||!observer)return;
    var rect=el.getBoundingClientRect();
    if(rect.top>window.innerHeight*0.94){
      el.classList.add('dc-reveal');
      observer.observe(el);
    }else if(animateVisible&&el.animate){
      el.animate(
        [{opacity:0,transform:'translateY(16px) scale(.995)'},{opacity:1,transform:'translateY(0) scale(1)'}],
        {duration:540,delay:Math.min(visibleBatch*50,250),easing:'cubic-bezier(.22,1,.36,1)',fill:'backwards'}
      );
      visibleBatch++;
    }
  });
}
/* Conteúdo que entra depois (home, Awards, detalhes, artigos) */
if(typeof MutationObserver!=='undefined'){
  var pendingRoots=[],scanQueued=false;
  var queueScan=function(node){
    pendingRoots.push(node);
    if(scanQueued)return;
    scanQueued=true;
    requestAnimationFrame(function(){
      scanQueued=false;
      var roots=pendingRoots;pendingRoots=[];
      roots.forEach(function(r){if(r.isConnected)scanReveal(r,true)});
      flipScan();scanIndicators();scanCounters();
    });
  };
  new MutationObserver(function(mutations){
    mutations.forEach(function(m){
      m.addedNodes.forEach(function(node){
        if(node.nodeType!==1)return;
        /* Fora da UI do site (ex.: DOM oculto do gerador de imagens) não anima */
        if(node.closest&&!node.closest('.page,.portal-page,main'))return;
        queueScan(node);
      });
    });
  }).observe(document.body,{childList:true,subtree:true});
}

/* Troca de tema com transição suave de cores */
document.addEventListener('click',function(e){
  if(e.target.closest&&e.target.closest('#themeToggle,.theme-btn')){
    root.classList.add('dc-theme-anim');
    setTimeout(function(){root.classList.remove('dc-theme-anim')},560);
  }
},true);

/* ---- Daegon Motion v3: continuidade entre estados ---- */

/* Parallax mínimo da capa do nº 1 (desktop, ponteiro fino) */
var no1Img=null;
function updateParallax(){
  if(reduced||!finePointer||window.innerWidth<768)return;
  if(!no1Img||!no1Img.isConnected){
    no1Img=document.querySelector('.chart-list .cover.one .artwork-slot img,.chart-list .cover.artist-one .artwork-slot img');
  }
  if(!no1Img)return;
  var r=no1Img.getBoundingClientRect();
  if(r.bottom<-80||r.top>window.innerHeight+80)return;
  var offset=Math.max(-6,Math.min(6,((r.top+r.height/2)-window.innerHeight/2)*-0.014));
  no1Img.style.setProperty('--dc-parallax',offset.toFixed(1)+'px');
}

/* FLIP das linhas: snapshot no clique (antes do render), deslize depois.
   Só linhas perto da viewport; quem fica não reanima; quem entra surge;
   quem sai vira fantasma rápido quando não há rolagem no meio. */
var flipPending=null;
function chartFlipKey(el){
  var parts=(el.getAttribute('data-key')||'').split('|');
  return parts.length>2?parts.slice(2).join('|'):parts.join('|');
}
function homeFlipKey(el){
  var t=el.querySelector('.ref-top-title'),sub=el.querySelector('.ref-top-sub');
  return ((t?t.textContent:'')+'|'+(sub?sub.textContent:'')).trim().toLowerCase();
}
function captureRows(list,keyFn){
  var map={},count=0,ghosts=0;
  list.forEach(function(el){
    if(count>=40)return;
    var rect=el.getBoundingClientRect();
    if(rect.bottom<-240||rect.top>window.innerHeight+240)return;
    var key=keyFn(el);
    if(!key||map[key])return;
    var clone=null;
    if(ghosts<8&&rect.bottom>0&&rect.top<window.innerHeight){
      clone=el.cloneNode(true);
      clone.removeAttribute('id');
      clone.querySelectorAll('[id]').forEach(function(n){n.removeAttribute('id')});
      clone.setAttribute('aria-hidden','true');
      ghosts++;
    }
    map[key]={x:rect.left+window.scrollX,y:rect.top+window.scrollY,
      vx:rect.left,vy:rect.top,w:rect.width,h:rect.height,clone:clone};
    count++;
  });
  return map;
}
function captureFlip(){
  if(reduced)return;
  var chart=document.querySelectorAll('#content .chart-card[data-key]:not(.skeleton-card)');
  var home=document.querySelectorAll('.ref-top-grid .ref-top-card');
  if(!chart.length&&!home.length)return;
  flipPending={at:Date.now(),scrollY:window.scrollY,
    chart:captureRows(chart,chartFlipKey),home:captureRows(home,homeFlipKey)};
}
document.addEventListener('click',function(e){
  if(!e.target.closest)return;
  if(e.target.closest('#prevBtn,#nextBtn,#prevBtnBottom,#nextBtnBottom,'+
    '.week-picker-option,[data-filter],#colorToggle,.chart-nav button,'+
    '.mobile-chart-menu button,[data-home-tab],.run-jump')){
    captureFlip();
  }
},true);
function applyFlip(list,snap,keyFn,pending){
  var newKeys={},near=[];
  list.forEach(function(el){
    var key=keyFn(el);
    if(key)newKeys[key]=1;
    var rect=el.getBoundingClientRect();
    if(rect.bottom>-160&&rect.top<window.innerHeight+160)near.push({el:el,key:key,rect:rect});
  });
  var enterIdx=0;
  near.slice(0,28).forEach(function(item){
    var old=snap[item.key];
    item.el.style.animation='none';
    if(old){
      var dx=old.x-(item.rect.left+window.scrollX);
      var dy=old.y-(item.rect.top+window.scrollY);
      if(Math.abs(dx)<=2&&Math.abs(dy)<=2)return; /* ficou: continuidade */
      if(Math.abs(dy)<=2600&&Math.abs(dx)<=1200&&item.el.animate){
        item.el.classList.add('dc-flipping');
        var anim=item.el.animate(
          [{transform:'translate('+dx+'px,'+dy+'px)'},{transform:'translate(0,0)'}],
          {duration:480,easing:'cubic-bezier(.22,1,.36,1)'});
        var done=function(){item.el.classList.remove('dc-flipping')};
        if(anim)anim.onfinish=done;
        setTimeout(done,620);
        var rank=item.el.querySelector('.rank-num,.m-rank-num,.ref-rank-badge');
        if(rank&&rank.animate){
          rank.animate([{transform:'scale(1.18)'},{transform:'scale(1)'}],
            {duration:420,delay:70,easing:'cubic-bezier(.22,1,.36,1)'});
        }
        return;
      }
    }
    if(item.el.animate){
      item.el.animate(
        [{opacity:0,transform:'translateY(14px) scale(.995)'},
         {opacity:1,transform:'translateY(0) scale(1)'}],
        {duration:420,delay:Math.min(enterIdx*22,176),
         easing:'cubic-bezier(.22,1,.36,1)',fill:'backwards'});
      enterIdx++;
    }
  });
  /* Saídas: fantasma curto, só sem rolagem entre captura e render */
  if(Math.abs(window.scrollY-pending.scrollY)<4){
    var ghosts=0;
    Object.keys(snap).forEach(function(key){
      var old=snap[key];
      if(ghosts>=6||newKeys[key]||!old.clone)return;
      var c=old.clone;
      c.className+=' dc-flip-ghost';
      c.style.left=old.vx+'px';c.style.top=old.vy+'px';
      c.style.width=old.w+'px';c.style.height=old.h+'px';
      document.body.appendChild(c);
      ghosts++;
      if(c.animate){
        var a=c.animate(
          [{opacity:1,transform:'translateY(0) scale(1)'},
           {opacity:0,transform:'translateY(12px) scale(.99)'}],
          {duration:260,easing:'cubic-bezier(.22,1,.36,1)',fill:'forwards'});
        if(a)a.onfinish=function(){c.remove()};
        setTimeout(function(){c.remove()},460);
      }else{c.remove()}
    });
  }
}
function flipScan(){
  if(reduced||!flipPending)return;
  if(Date.now()-flipPending.at>8000){flipPending=null;return}
  var pending=flipPending,did=false;
  var chart=document.querySelectorAll('#content .chart-card[data-key]:not(.skeleton-card)');
  var home=document.querySelectorAll('.ref-top-grid .ref-top-card');
  if(chart.length&&Object.keys(pending.chart).length){
    applyFlip(chart,pending.chart,chartFlipKey,pending);did=true;
  }
  if(home.length&&Object.keys(pending.home).length){
    applyFlip(home,pending.home,homeFlipKey,pending);did=true;
  }
  if(did)flipPending=null;
}

/* Indicador deslizante do item ativo. Sobrevive a re-render do
   contêiner guardando o retângulo anterior e deslizando dele. */
var INDICATOR_GROUPS=[
  {sel:'.chart-nav',key:'chart-nav',item:'button'},
  {sel:'.ref-home-tabs',key:'home-tabs',item:'button'},
  {sel:'.dc-detail-tabs',key:'detail-tabs',item:'button'},
  {sel:'.beat-ref-tabs',key:'beat-tabs',item:'a'}
];
var indicatorPrev={},indicatorQueued=false,indicatorInstant=false;
function relRect(host,item){
  var hr=host.getBoundingClientRect(),ir=item.getBoundingClientRect();
  return {x:ir.left-hr.left+host.scrollLeft,y:ir.top-hr.top+host.scrollTop,
    w:ir.width,h:ir.height};
}
function placeIndicator(ind,r){
  ind.style.width=r.w+'px';ind.style.height=r.h+'px';
  ind.style.transform='translate3d('+r.x+'px,'+r.y+'px,0)';
}
function scanIndicators(instant){
  if(instant)indicatorInstant=true;
  if(indicatorQueued)return;
  indicatorQueued=true;
  requestAnimationFrame(function(){
    indicatorQueued=false;
    var useInstant=indicatorInstant;indicatorInstant=false;
    INDICATOR_GROUPS.forEach(function(group){
      document.querySelectorAll(group.sel).forEach(function(host){
        if(!host.getBoundingClientRect().width)return;
        var active=host.querySelector(group.item+'.active');
        if(!active){host.classList.remove('dc-indicator-ready');return}
        var ind=null;
        for(var i=0;i<host.children.length;i++){
          if(host.children[i].classList.contains('dc-slide-indicator')){ind=host.children[i];break}
        }
        var created=false;
        if(!ind){
          ind=document.createElement('span');
          ind.className='dc-slide-indicator';
          ind.setAttribute('aria-hidden','true');
          host.insertBefore(ind,host.firstChild);
          host.classList.add('dc-slide-host');
          created=true;
        }
        var r=relRect(host,active);
        var prev=indicatorPrev[group.key];
        if(created&&prev&&!reduced&&!useInstant&&
           (Math.abs(prev.x-r.x)>2||Math.abs(prev.y-r.y)>2)){
          placeIndicator(ind,prev);
          host.classList.add('dc-indicator-ready');
          requestAnimationFrame(function(){placeIndicator(ind,r)});
        }else if(created||useInstant||reduced){
          host.classList.add('dc-indicator-instant');
          placeIndicator(ind,r);
          requestAnimationFrame(function(){
            host.classList.remove('dc-indicator-instant');
            host.classList.add('dc-indicator-ready');
          });
        }else{
          placeIndicator(ind,r);
          host.classList.add('dc-indicator-ready');
        }
        indicatorPrev[group.key]=r;
      });
    });
  });
}
window.addEventListener('resize',function(){scanIndicators(true)},{passive:true});

/* Números vivos: contam ao entrar na tela ou ao trocar de valor,
   com a mesma formatação e o valor final exato. */
var COUNTER_SELECTOR='.dc-detail-metric strong,'+
  '.dc-detail-highlight strong:not(.dc-detail-date-value),'+
  '.orig-summary-value,.dc-detail-track-stat b';
var activeCounters=0,counterObserver=null;
function parseCount(text){
  var m=/^()([0-9][0-9,]*(?:\.[0-9]+)?)([^0-9·\/]{0,12})$/.exec(text.trim());
  if(!m)return null;
  var raw=m[2],value=parseFloat(raw.replace(/,/g,''));
  if(!isFinite(value)||value<2)return null;
  return {prefix:m[1],value:value,
    decimals:raw.indexOf('.')>=0?raw.split('.')[1].length:0,
    grouped:raw.indexOf(',')>=0||value>=1000,suffix:m[3]};
}
function formatCount(p,v){
  var n=p.decimals?v.toFixed(p.decimals):String(Math.round(v));
  if(p.grouped){
    var parts=n.split('.');
    parts[0]=parts[0].replace(/\B(?=(\d{3})+(?!\d))/g,',');
    n=parts.join('.');
  }
  return p.prefix+n+p.suffix;
}
function animateCounter(el,parsed,finalText,from){
  if(activeCounters>=20){el.textContent=finalText;el.dataset.dcCountDone='1';return}
  activeCounters++;
  el.dataset.dcCounting='1';
  var token=(parseInt(el.dataset.dcCountToken||'0',10)+1);
  el.dataset.dcCountToken=String(token);
  var duration=Math.min(950,620+Math.log10(parsed.value)*90);
  var start=null;
  function step(now){
    if(el.dataset.dcCountToken!==String(token)){activeCounters--;return}
    if(start===null)start=now;
    var t=Math.min(1,(now-start)/duration);
    var eased=1-Math.pow(1-t,4);
    el.textContent=t>=1?finalText:formatCount(parsed,from+(parsed.value-from)*eased);
    if(t<1){requestAnimationFrame(step)}
    else{
      el.dataset.dcCounting='';el.dataset.dcCountDone='1';activeCounters--;
    }
  }
  requestAnimationFrame(step);
}
if(!reduced&&typeof IntersectionObserver!=='undefined'){
  counterObserver=new IntersectionObserver(function(entries){
    entries.forEach(function(entry){
      if(!entry.isIntersecting)return;
      counterObserver.unobserve(entry.target);
      var el=entry.target,parsed=parseCount(el.dataset.dcCountFinal||'');
      if(parsed&&!el.dataset.dcCountDone){
        animateCounter(el,parsed,el.dataset.dcCountFinal,
          parseFloat(el.dataset.dcCountFrom||'0'));
      }
    });
  },{threshold:0.3});
}
function scanCounters(){
  if(reduced)return;
  document.querySelectorAll(COUNTER_SELECTOR).forEach(function(el){
    if(el.dataset.dcCounting)return;
    var text=el.textContent.trim();
    if(el.dataset.dcCountFinal===text)return;
    var parsed=parseCount(text);
    var from=parseFloat(el.dataset.dcCountFrom||'0');
    el.dataset.dcCountFinal=text;
    el.dataset.dcCountDone='';
    if(!parsed){el.dataset.dcCountFrom='0';return}
    el.dataset.dcCountFrom=String(parsed.value);
    var rect=el.getBoundingClientRect();
    if(!counterObserver||(rect.bottom>0&&rect.top<window.innerHeight)){
      animateCounter(el,parsed,text,from===parsed.value?0:from);
    }else{
      counterObserver.observe(el);
    }
  });
}

/* DaegonMotion: completa nas páginas sem a v1 e amplia a existente */
var existing=window.DaegonMotion;
if(existing&&existing.begin&&existing.reveal){
  var originalReveal=existing.reveal;
  existing.reveal=function(el){
    originalReveal(el);
    scanReveal(el||document.body,true);
  };
}else{
  var serial=0,timers=[];
  var loadBar=document.createElement('div');
  loadBar.id='dcLoadBar';
  loadBar.setAttribute('aria-hidden','true');
  document.body.appendChild(loadBar);
  var clearTimers=function(){timers.forEach(clearTimeout);timers=[]};
  var setWidth=function(n){loadBar.style.transform='scaleX('+n+')'};
  window.DaegonMotion={
    begin:function(){
      var id=++serial;clearTimers();
      root.classList.add('dc-loading');setWidth(.09);
      [[200,.35],[650,.62],[1600,.82],[5000,.92]].forEach(function(step){
        timers.push(setTimeout(function(){if(id===serial)setWidth(step[1])},step[0]));
      });
      return id;
    },
    current:function(id){return id===serial},
    finish:function(id){
      if(id!==serial)return;
      clearTimers();setWidth(1);
      timers.push(setTimeout(function(){
        if(id!==serial)return;
        root.classList.remove('dc-loading');
        timers.push(setTimeout(function(){if(id===serial)setWidth(0)},220));
      },180));
    },
    reveal:function(el){scanReveal(el||document.body,true)}
  };
}

/* Primeira varredura: visível não some, abaixo da dobra revela ao rolar */
scanReveal(document.body,false);
scanIndicators();scanCounters();
})();
