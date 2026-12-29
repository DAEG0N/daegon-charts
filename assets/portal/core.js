/* Daegon portal module: Portal core: routes, artwork resolvers, config, formatting and CSV loading.
   Classic script, loaded in order after chart-app.js; top-level names are
   shared across portal modules. See assets/portal/README.md. */
'use strict';
const PORTAL_ROUTES=new Set(['','songs','albums','artists','number-ones','stats','year-end','decade-end','goat','chart-beat','awards','chart-battle','search','song','album','artist']);
// Physical pages outside the portal router. Links to these must navigate
// normally; sending them through go() would render the portal 404.
const STATIC_ROUTES=new Set(['about','methodology','privacy','contact','terms','building']);
function isStaticRoute(path){
  const first=String(path||'').split(/[?#]/)[0].split('/').filter(Boolean)[0]||'';
  return STATIC_ROUTES.has(first);
}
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
  yecSalesArtists:{kind:'artist',title:'Top Sales Artists',weeklyId:'digitalSongsSales'},
  yearEndTopMusicVideos:{kind:'song',title:'Top Music Videos',weeklyId:'topMusicVideos'}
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
  goatArtistFemale:{"kind":"artist","title":"Top Artists - Female","weeklyId":"artists","metric":"points","metricLabel":"Total Artist Points","category":"FEMALE"},
  goatArtistMale:{"kind":"artist","title":"Top Artists - Male","weeklyId":"artists","metric":"points","metricLabel":"Total Artist Points","category":"MALE"},
  goatArtistDuoGroup:{"kind":"artist","title":"Top Artists - Duo/Group","weeklyId":"artists","metric":"points","metricLabel":"Total Artist Points","category":"GROUP"},
  goatAlbumsArtists:{"kind":"artist","title":"Top 100 Albums - Artists","weeklyId":"albums","metric":"units","metricLabel":"Total Units"},
  goatRadioArtists:{"kind":"artist","title":"Radio Songs - Artists","weeklyId":"radioSongs","metric":"audience","metricLabel":"Total Audience"},
  goatStreamingArtists:{kind:'artist',title:'Top Streaming Artists',weeklyId:'streamingSongs',combined:'streams',metricLabel:'Total Streams'},
  goatSalesArtists:{kind:'artist',title:'Top Sales Artists',weeklyId:'digitalSongsSales',combined:'sales',metricLabel:'Total Sales'},
  goatTopMusicVideos:{kind:'song',title:'Top Music Videos',weeklyId:'topMusicVideos',metric:'streams',metricLabel:'Total Streams'}
};
const exactYearEndIds=['yearEndSongs','yearEndArtists','yearEndAlbums','yearEndRadio','yearEndDigitalSongsSales','yearEndStreamingSongs','yearEndTopAlbumSales','yearEndTopStreamingAlbums','yecHot100Artists','yecArtist50Female','yecArtist50Male','yecArtist50DuoGroup','yearEndNewArtists','yecTop100AlbumsArtists','yecSalesArtists','yecStreamingArtists','yecRadioSongsArtists','yearEndTopMusicVideos'];
const goatLastIds=['goatSalesArtists','goatStreamingArtists','goatRadioArtists','goatTopMusicVideos'];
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
const LEGACY_ALBUM_SLUG_LEADS={
  'barbie-the-album':'Dua Lipa',
  'encanto-trilha-sonora-original-em-portugues':'Veridiana Benassi',
  'tropicalia-ou-panis-et-circensis':'Os Mutantes',
  'grease-the-original-motion-picture-soundtrack':'Olivia Newton-John',
  'campeoes-do-forro-vol-04':'Forrozão Tropykalia',
  'charlie-s-angels-original-motion-picture-soundtrack':'Ariana Grande',
  'fifty-shades-freed-original-motion-picture-soundtrack':'Kiana Ledé',
  'saturday-night-fever-soundtrack':'Bee Gees',
  'flashdance-soundtrack':'Michael Sembello',
  'moulin-rouge':'Christina Aguilera',
  'fifty-shades-darker-original-motion-picture-soundtrack':'ZAYN',
  'west-side-story-new-broadway-cast-recording-2009':'West Side Story Ensemble (2009)',
  'the-rocky-horror-picture-show-original-soundtrack':'Soundtrack',
  'high-school-musical':'High School Musical',
  'west-side-story-original-motion-picture-soundtrack':'Ariana DeBose'
};
function entitySlugMatches(e,kind,slug){
  if(entitySlug(e,kind)===slug)return true;
  if(kind==='artist')return false;
  // Legacy album slugs from before the platform credit (e.g.
  // barbie-the-album--dua-lipa) still resolve to the same album.
  const legacy=LEGACY_ALBUM_SLUG_LEADS[slugify(e.name)];
  return !!legacy&&slugify(e.name)+'--'+slugify(legacy)===slug;
}
function routeParts(){return cleanPath().split('/').filter(Boolean)}
function isHandled(pathname=cleanPath()){
  const p=pathname.split('/').filter(Boolean);
  if(!p.length)return true;
  return PORTAL_ROUTES.has(p[0]) && p[0]!=='chart';
}
let portalMenuCloseTimer=null;
function openPortalMenu(){
  const menu=document.getElementById('portalMobileMenu');
  const btn=document.getElementById('portalMenuToggle');
  if(!menu)return;
  if(portalMenuCloseTimer){clearTimeout(portalMenuCloseTimer);portalMenuCloseTimer=null}
  menu.style.removeProperty('display');
  menu.removeAttribute('hidden');
  if('inert' in menu)menu.inert=false;
  menu.setAttribute('aria-hidden','false');
  // Force reflow so the off-canvas state paints before sliding in.
  void menu.offsetWidth;
  menu.classList.add('open');
  if(btn)btn.setAttribute('aria-expanded','true');
  document.documentElement.classList.add('menu-open');
  document.body.classList.add('menu-open');
  document.body.style.overflow='hidden';
}
function closePortalMenu(instant=false){
  const menu=document.getElementById('portalMobileMenu');
  const btn=document.getElementById('portalMenuToggle');
  const globalDrawer=document.getElementById('globalMobileDrawer');
  const globalBtn=document.getElementById('globalMenuToggle');
  const reduced=window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if(menu&&menu.classList.contains('open')){
    menu.classList.remove('open');
    if('inert' in menu)menu.inert=true;
    if(portalMenuCloseTimer)clearTimeout(portalMenuCloseTimer);
    const finish=()=>{
      portalMenuCloseTimer=null;
      if(!menu.classList.contains('open')){
        menu.setAttribute('aria-hidden','true');
        menu.style.display='none';
      }
    };
    if(instant===true||reduced)finish();
    else portalMenuCloseTimer=setTimeout(finish,420);
  }else if(menu){
    menu.setAttribute('aria-hidden','true');
    if(instant===true)menu.style.display='none';
  }
  if(btn)btn.setAttribute('aria-expanded','false');
  if(globalDrawer){
    globalDrawer.classList.remove('open');
    globalDrawer.setAttribute('aria-hidden','true');
    if('inert' in globalDrawer)globalDrawer.inert=true;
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
// A fresh portal route must start at the top. The global smooth
// scroll-behavior turned behavior:'auto' into a long animated scroll from
// deep in a chart; while it ran, the async detail render replaced the short
// skeleton with a tall page and scroll anchoring left the reader near the
// footer. Scroll instantly, and re-assert the top after the route renders.
let pendingRouteScrollTop=false;
function scrollPageTop(){window.scrollTo({top:0,left:0,behavior:'instant'});}
function go(path,replace=false){
  closePortalMenu();
  // Static pages are not portal routes: full navigation, never the 404.
  if(isStaticRoute(path)){location.assign(appHref(path));return}
  const target=appHref(path);
  history[replace?'replaceState':'pushState']({},'',target);
  pendingRouteScrollTop=true;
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
function fmtNum(n){return Number(n||0).toLocaleString('en-US',{maximumFractionDigits:1})}
// Display nomenclature (values in the portal are internal units):
// sales/units 1 = 1,000, shown complete with separators, never abbreviated
// (1,000 internal = 1,000,000, not 1M); streams 1 = 1M and 1,000 = 1B.
function fmtAbbreviated(actual){
  const v=Number(actual||0),a=Math.abs(v);
  const trim=(x,d=3)=>x.toLocaleString('en-US',{maximumFractionDigits:d});
  if(a>=1e12)return trim(v/1e12)+'T';
  if(a>=1e9)return trim(v/1e9)+'B';
  if(a>=1e6)return trim(v/1e6)+'M';
  return trim(v,1);
}
function fmtSalesUnits(n){return (Number(n||0)*1000).toLocaleString('en-US',{maximumFractionDigits:0})}
function fmtStreams(n){return fmtAbbreviated(Number(n||0)*1000000)}
function fmtYecStreams(n){return fmtStreams(n)}
function fmtMetricValue(label,n){
  const l=String(label||'').toLowerCase();
  if(l.includes('stream')||l.includes('audience'))return fmtStreams(n);
  if(l.includes('sales')||l.includes('units'))return fmtSalesUnits(n);
  return fmtNum(n);
}
function fmtMetricFull(label,n){
  const l=String(label||'').toLowerCase();
  if(l.includes('stream')||l.includes('audience'))return (Number(n||0)*1000000).toLocaleString('en-US',{maximumFractionDigits:0});
  if(l.includes('sales')||l.includes('units'))return (Number(n||0)*1000).toLocaleString('en-US',{maximumFractionDigits:0});
  return fmtNum(n);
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
