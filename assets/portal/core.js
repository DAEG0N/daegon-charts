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
// Refined matching: exact title and credit are required, then candidates are
// scored so the specific edition wins: a standalone single cover for a song,
// the entry's own album collection, deluxe/expanded only when the chart title
// asks for it, plain editions before reissues, and never a karaoke, tribute or
// compilation cover. The Brazilian store is tried first, then the US store,
// because part of the catalog (7/27, Sweetener, Romance, thank u, next) is
// missing from the BR storefront and used to fall through to generic art.
// Audit 2026-12-29 (268 chart entries, visual contact sheets): term search
// alone misses major albums (Revival, Witness, BADLANDS, Charli, SUPER,
// DOCE 22, Un Verano Sin Ti, Deadbeat), so a weak search falls back to the
// exact artist's discography lookup; a featured credit the chart entry does
// not carry (Hair feat. Sean Paul, Levitating feat. DaBaby, Anti-Hero feat.
// Bleachers, Snowman feat. Belinda) is a different version and loses to the
// credited album cover; edition suffixes (Witness (Deluxe)) match the plain
// title with a penalty instead of missing entirely.
const appleReleaseRequests=new Map();
window.DaegonAppleReleaseArtwork=function(entry,kind){
  const name=String(entry?.name||'').trim(), artist=String(entry?.artist||'').trim();
  if(!name||!artist||kind==='artist')return Promise.resolve('');
  const norm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/&/g,' and ').replace(/[^a-z0-9]+/g,' ').trim();
  const key='v4|'+kind+'|'+norm(name)+'|'+norm(artist)+'|'+norm(entry?.album||'');
  if(appleReleaseRequests.has(key))return appleReleaseRequests.get(key);
  const ALIAS={'mgk':'machine gun kelly','machine gun kelly':'mgk','pink':'p nk','p nk':'pink','kesha':'ke ha','ke ha':'kesha'};
  const titleKey=s=>norm(String(s||'').trim().replace(/\s*[-–]\s*(single|ep)\s*$/i,''))
    .replace(/\bdeluxe edition\b/g,'deluxe').replace(/\bexpanded edition\b/g,'expanded')
    .replace(/\bpt (\d+)\b/g,'part $1').replace(/\b(explicit|clean)\b/g,'')
    .replace(/\s+/g,' ').trim();
  const trackKey=s=>titleKey(String(s||'')
    .replace(/\s*[\(\[]\s*(?:feat\.?|ft\.?|featuring|with)\b[^\)\]]*[\)\]]/gi,'')
    .replace(/\s+(?:feat\.?|ft\.?|featuring)\s+.+$/i,''));
  const artistParts=s=>norm(s).split(/\b(?:feat|ft|featuring|with)\b| and |,/).map(x=>x.trim()).filter(Boolean);
  const artistMatch=(want,apple)=>{
    const e=norm(want),a=norm(apple);
    if(!e||!a)return false;
    if(e===a||ALIAS[e]===a)return true;
    const ep=artistParts(want),ap=artistParts(apple);
    if(ep[0]&&(ap.includes(ep[0])||ap.includes(ALIAS[ep[0]])))return true;
    return !!(ap[0]&&ep.includes(ap[0]));
  };
  const EDITION=['deluxe','expanded','remaster','remastered','anniversary','platinum','gold','complete','special','collector','international','japanese','bonus','taylor s version'];
  // Edition suffixes do not change which release it is: Witness (Deluxe) is
  // Witness with a scoring penalty, while 1989 (Taylor's Version) stays a
  // different release with its own cover.
  const baseTitleKey=v=>titleKey(v).replace(/taylor s version/g,'taylorsversion')
    .replace(/\bbonus track( version)?\b/g,'')
    .replace(/\b(deluxe|expanded|remaster|remastered|anniversary|platinum|gold|complete|special|collector|international|japanese|bonus|edition)\b/g,'')
    .replace(/\s+/g,' ').trim();
  const BAD=['karaoke','tribute','lullaby','8 bit','greatest hits','best of','hits of','compilation','now that s what i call'];
  const artOf=x=>String(x.artworkUrl100||x.artworkUrl60||'')
    .replace(/\/\d+x\d+bb(?:-\d+)?\.(jpg|png)$/i,'/1200x1200bb.$1');
  const usable=x=>{const u=artOf(x);return /^https:\/\//i.test(u)&&!/default|noimage|no-image/i.test(u)?u:''};
  function scoreAlbum(x,wantName,wantArtist){
    if(baseTitleKey(x.collectionName)!==baseTitleKey(wantName))return -999;
    const various=['various artists','soundtrack','original soundtrack'].includes(norm(wantArtist));
    if(various){if(Number(x.trackCount)<5)return -999}
    else if(!artistMatch(wantArtist,x.artistName))return -999;
    const coll=norm(x.collectionName),want=norm(wantName);
    if(BAD.some(b=>coll.includes(b)&&!want.includes(b)))return -999;
    let s=100;
    for(const t of EDITION){const w=want.includes(t),c=coll.includes(t);if(w&&c)s+=30;else if(c&&!w)s-=25;else if(w&&!c)s-=30}
    const tc=Number(x.trackCount)||0;
    if(tc>=5)s+=10;else if(tc===1)s-=40;else if(tc>0)s+=2;
    if(norm(x.artistName)===norm(wantArtist))s+=4;
    if(x.collectionExplicitness==='explicit')s+=2;
    if(x.collectionExplicitness==='cleaned')s-=2;
    return s;
  }
  function scoreSong(x){
    if(trackKey(x.trackName)!==trackKey(name))return -999;
    if(!artistMatch(artist,x.artistName))return -999;
    const coll=String(x.collectionName||''),collN=norm(coll),wantN=norm(name);
    if(BAD.some(b=>collN.includes(b)&&!wantN.includes(b)))return -999;
    let s=100;
    const albumKey=entry.album?titleKey(entry.album):'';
    const isSingle=Number(x.trackCount)===1||/\s*[-–]\s*single\s*$/i.test(coll);
    const isEP=/\s*[-–]\s*ep\s*$/i.test(coll);
    // A single credited to someone the chart entry does not credit is a
    // different version (bad guy with Justin Bieber), not the specific cover.
    const entryParts=artistParts(artist),appleParts=artistParts(x.artistName);
    const extraCredit=appleParts.some(p=>!entryParts.includes(p)&&!entryParts.includes(ALIAS[p]));
    if(isSingle&&trackKey(coll)===trackKey(name))s+=extraCredit?35:70;
    else if(isEP&&trackKey(coll)===trackKey(name))s+=extraCredit?25:55;
    else if(albumKey&&baseTitleKey(coll)===baseTitleKey(entry.album))s+=60;
    else if(albumKey)s-=15;
    for(const t of EDITION){const w=norm(entry.album||'').includes(t),c=collN.includes(t);if(c&&!w)s-=20;if(w&&c)s+=20}
    if(norm(x.artistName)===norm(artist))s+=4;
    if(x.trackExplicitness==='explicit')s+=2;
    if(x.trackExplicitness==='cleaned')s-=2;
    const featOf=v=>{const m=String(v||'').match(/(?:feat\.?|ft\.?|featuring|with)\s+([^)\]]+)/i);return m?norm(m[1]):''};
    const ef=featOf(name),af=featOf(x.trackName)||featOf(x.collectionName)||featOf(x.artistName);
    // A featured credit the entry does not carry is another version of the
    // song, however specific its single cover looks.
    if(ef&&af)s+=ef===af?10:-45;
    else if(!ef&&af)s-=45;
    return s;
  }
  async function fetchJson(url,retry=true){
    const ctrl=new AbortController();const timer=setTimeout(()=>ctrl.abort(),8000);
    try{
      const r=await fetch(url,{signal:ctrl.signal});clearTimeout(timer);
      if(!r.ok){
        if(retry&&(r.status===403||r.status===429||r.status>=500)){
          await new Promise(resolve=>setTimeout(resolve,700));
          return fetchJson(url,false);
        }
        return null;
      }
      return await r.json().catch(()=>null);
    }catch{clearTimeout(timer);return null}
  }
  function bestScored(results,entity,scorer){
    const scored=(results||[]).map(x=>({x,s:scorer(x),art:usable(x)})).filter(o=>o.s>-900&&o.art);
    if(entity==='album'&&scored.length>1){
      // Homonym and reissue tie-break: the original edition wins for a
      // plain title, later reissues lose a point per year of distance.
      const years=scored.map(o=>Number(String(o.x.releaseDate||'').slice(0,4))||9999);
      const min=Math.min(...years);
      for(const o of scored){const y=Number(String(o.x.releaseDate||'').slice(0,4))||9999;o.s-=Math.min(Math.max(y-min,0),12)}
    }
    scored.sort((a,b)=>b.s-a.s);
    return scored[0]||null;
  }
  async function searchStage(term,entity,country,attribute,scorer){
    const url='https://itunes.apple.com/search?term='+encodeURIComponent(term)+'&entity='+entity+'&limit=100&country='+country+(attribute?'&attribute='+attribute:'');
    const d=await fetchJson(url);
    return d?bestScored(d.results,entity,scorer):null;
  }
  // Term search does not return part of the catalog at all, however exact
  // the query. The exact artist's discography does, so a weak search score
  // falls back to looking the artist up and scoring their albums.
  async function discographyAlbum(wantName,wantArtist,scorer){
    if(['various artists','soundtrack','original soundtrack'].includes(norm(wantArtist)))return null;
    const lead=String(wantArtist).split(/\s+(?:feat\.?|ft\.?|featuring)\s+|\s*&\s*/i)[0].trim();
    let best=null;
    for(const country of ['br','us']){
      for(const term of [...new Set([wantArtist,lead])]){
        const d=await fetchJson('https://itunes.apple.com/search?term='+encodeURIComponent(term)+'&entity=musicArtist&limit=10&country='+country);
        const exact=(d?.results||[]).find(a=>norm(a.artistName)===norm(term)||ALIAS[norm(term)]===norm(a.artistName));
        if(!exact)continue;
        const albums=await fetchJson('https://itunes.apple.com/lookup?id='+exact.artistId+'&entity=album&limit=200&country='+country);
        const hit=albums?bestScored(albums.results,'album',scorer):null;
        if(hit&&(!best||hit.s>best.s))best=hit;
        break;
      }
      if(best&&best.s>=108)break;
    }
    return best;
  }
  async function resolveAlbum(wantName,wantArtist){
    const scorer=x=>scoreAlbum(x,wantName,wantArtist);
    const stages=[
      [wantName+' '+wantArtist,'br',''],[wantName+' '+wantArtist,'us',''],
      [wantName,'br','albumTerm'],[wantName,'us','albumTerm']
    ];
    let best=null;
    for(const [term,country,attr] of stages){
      const hit=await searchStage(term,'album',country,attr,scorer);
      if(hit&&(!best||hit.s>best.s))best=hit;
      if(best&&best.s>=108)break;
    }
    if(!best||best.s<108){
      const hit=await discographyAlbum(wantName,wantArtist,scorer);
      if(hit&&(!best||hit.s>best.s))best=hit;
    }
    return best;
  }
  const promise=(async()=>{
    try{
      // Releases absent from the Apple catalog keep their official cover as
      // a fallback, after search, so a specific single cover still wins:
      // Ego (2013) via Cover Art Archive, Checkmate (2017) via Spotify CDN,
      // both verified visually in the 2026-12-29 audit.
      const absentCover=
        norm(artist)==='charlie puth'&&((kind==='album'&&norm(name)==='ego')||(kind==='song'&&norm(entry.album||'')==='ego'))
          ?'https://coverartarchive.org/release/06d37134-5a90-4ed0-9fd8-10e4c8b0ac84/18834398937-1200.jpg'
        :norm(artist).startsWith('anitta')&&((kind==='album'&&norm(name)==='checkmate')||(kind==='song'&&norm(entry.album||'')==='checkmate'))
          ?'https://image-cdn-ak.spotifycdn.com/image/ab67706c0000da841ebe14cc216c7be9269638d7'
        :norm(artist)==='glee cast'&&((kind==='album'&&norm(name)==='glee the music the complete season six')||(kind==='song'&&norm(entry.album||'')==='glee the music the complete season six'))
          ?'https://serializd-tmdb-images.b-cdn.net/t/p/w500/gYhz7e4VUWJIp1pPZgD8TwPbvNL.jpg'
        :norm(artist)==='glee cast'&&((kind==='album'&&norm(name)==='glee the music the complete season five')||(kind==='song'&&norm(entry.album||'')==='glee the music the complete season five'))
          ?'https://img.hmv.co.jp/image/jacket/800/69/6/1/406.jpg':'';
      if(kind==='album'){
        const hit=await resolveAlbum(name,artist);
        return hit&&hit.s>=70?hit.art:(absentCover||(hit?hit.art:''));
      }
      const stages=[
        [name+' '+artist,'br',''],[name+' '+artist,'us',''],
        [name,'br','songTerm'],[name,'us','songTerm']
      ];
      let best=null;
      for(const [term,country,attr] of stages){
        const hit=await searchStage(term,'song',country,attr,scoreSong);
        if(hit&&(!best||hit.s>best.s))best=hit;
        if(best&&best.s>=160)break;
      }
      // A track found only inside another collection loses to the exact
      // cover of the album the chart credits it to.
      if(entry.album&&titleKey(entry.album)!==trackKey(name)&&(!best||best.s<160)){
        const albumHit=await resolveAlbum(String(entry.album),artist);
        if(albumHit&&(!best||best.s<125))return albumHit.art;
        // Only a foreign collection matched (a compilation or another
        // artist's album): the credited album's official cover, or no
        // cover, beats the wrong cover.
        if(best&&best.s<100)return absentCover;
      }
      return best?best.art:absentCover;
    }catch{return '';}
  })();
  appleReleaseRequests.set(key,promise);
  // Do not cache a miss for the whole session; a later row may retry.
  promise.then(url=>{if(!url)appleReleaseRequests.delete(key)});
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
