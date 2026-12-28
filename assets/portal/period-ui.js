/* Daegon portal module: Period UI helpers, genre browsers and the 2026 year-end promo.
   Classic script, loaded in order after chart-app.js; top-level names are
   shared across portal modules. See assets/portal/README.md. */
'use strict';
function originalHero(bg,title,subtitle){
  var ghost='';for(var i=0;i<6;i++)ghost+='<span>'+esc(bg)+'</span>';return '<div class="orig-hero"><div class="orig-hero-bg" aria-hidden="true"><div class="orig-hero-track">'+ghost+'</div></div><h1>'+esc(title)+'</h1><p>'+esc(subtitle)+'</p></div>';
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
 body.portal-mode .exact-goat-page .exact-chart-list.video-list .goat-weekly-card .desktop-row,
 body.portal-mode .exact-goat-page .exact-chart-list.video-list .goat-weekly-card.goat-weekly-first .desktop-row{grid-template-columns:64px 168px minmax(0,1fr) auto!important}
 body.portal-mode .exact-goat-page .exact-chart-list.video-list .goat-weekly-card .cover,
 body.portal-mode .exact-goat-page .exact-chart-list.video-list .goat-weekly-card.goat-weekly-first .cover.one{width:168px!important;height:95px!important;margin:0!important}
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
  return kind+'|'+(norm(e.name)||String(e.name||'').toLowerCase().trim())+(kind==='artist'?'':'|'+norm(e.artist));
}
function genreCategories(value){
  const g=String(value||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,''),out=[];
  if(/r\s*&\s*b|rnb|rhythm and blues|soul|hip.hop|\brap\b/.test(g))out.push('R&B/Hip-Hop');
  if(/latin|latino|latina|espanhol|reggaeton|urbano|mexican|salsa|tropical|mpb|brasileir|sertanejo|forro|axe|pagode|baile funk/.test(g))out.push('Latin');
  if(/\brock\b|metal|punk|alternative|alternativo|indie/.test(g))out.push('Rock & Alternative');
  if(/country|americana|bluegrass/.test(g))out.push('Country');
  if(/k[\s-]?pop|korean pop/.test(g))out.push('K-Pop');
  if(/dance|electronic|eletronic|electronica|eletronica|house|techno|trance/.test(g))out.push('Dance/Eletronic');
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
        // Genre artist rows come from Artist 50; composite credits count
        // for each credited artist, protected groups stay one entity.
        const credits=kind==='artist'?entryCreditRoles(e,'artist'):[null];
        for(const credit of credits){
          const row=credit?{...e,name:credit.name,artist:credit.name}:e;
          const key=genreIdentity(kind,row);
          if(!map.has(key))map.set(key,{name:row.name,artist:row.artist,peak:e.position,weeks:0,chartPerformance:0,totalUnits:0,kind,key,releaseKeys:new Set()});
          const x=map.get(key);if(kind==='song'&&e.album)x.releaseKeys.add(genreIdentity('album',{name:e.album,artist:e.artist}));x.weeks++;x.chartPerformance+=goatHistoricalPerformance(e.position,kind);x.peak=Math.min(x.peak,e.position);
          x.totalUnits+=metricNumber(kind==='album'?e.units:e.points);
        }
      }
    }
    return [...map.values()].sort((a,b)=>b.totalUnits-a.totalUnits||a.peak-b.peak||a.name.localeCompare(b.name));
  })();
  genreYearCache.set(cacheKey,job);try{return await job}catch(e){genreYearCache.delete(cacheKey);throw e}
}
const CURATED_YEC_GENRES={"2017":{"R&B/Hip-Hop":{"artist":["ZAYN","mgk","Beyoncé","DJ Khaled","Rihanna","TLC","Bruno Mars","Mapei","Iggy Azalea","The Weeknd"],"album":[["Mind of Mine","ZAYN"],["Bloom","mgk"],["Grateful","DJ Khaled"],["BEYONCÉ","Beyoncé"],["4","Beyoncé"]],"song":[["Bad Things (with Camila Cabello)","mgk"],["It's You","ZAYN"],["Wild Thoughts (feat. Rihanna & Bryson Tiller)","DJ Khaled","Wild Thoughts"],["Like I Would","ZAYN"],["Still Got Time (feat. PARTYNEXTDOOR)","ZAYN"]]},"Latin":{"artist":["Anitta","Rouge","Clarice Falcão","Pabllo Vittar","Manu Gavassi","Luan Santana","RBD","Becky G","Claudia Leitte","Sophia Abrahão"],"album":[["Vai Passar Mal","Pabllo Vittar"],["Blá Blá Blá","Rouge"],["Manu","Manu Gavassi"],["Checkmate","Anitta"],["Monomania","Clarice Falcão"],["Anitta","Anitta"],["C' est La Vie","Rouge"],["Rebelde","RBD"],["Rouge","Rouge"],["Problema Meu","Clarice Falcão"]],"song":[["Reggaetón Lento (Remix)","Little Mix"],["Vai Malandra (feat. Tropkillaz & DJ Yuri Martins)","Anitta"],["Blá Blá Blá","Rouge"],["Nêga","Pabllo Vittar"],["Mayores","Becky G"],["Paradinha","Anitta"],["Corpo Sensual (feat. Mateus Carrilho)","Pabllo Vittar"],["Oitavo Andar","Clarice Falcão"],["Por Favor - Spanglish Version","Fifth Harmony"],["Downtown","Anitta"]]},"Rock & Alternative":{"artist":["Halsey","Marian Hill","Lorde","Harry Styles","Avril Lavigne","The All-American Rejects","fun.","Paramore","Melanie Martinez","Sky Ferreira"],"album":[["hopeless fountain kingdom","Halsey"],["BADLANDS","Halsey"],["Act One (The Complete Collection)","Marian Hill"],["Melodrama","Lorde"],["Harry Styles","Harry Styles"]],"song":[["Heaven in Hiding","Halsey"],["New Americana","Halsey"],["Drive","Halsey"],["Strangers (feat. Lauren Jauregui)","Halsey","Strangers"],["Walls Could Talk","Halsey"]]},"K-Pop":{"artist":["Red Velvet","TWICE","Girls' Generation","GFRIEND","SUNMI","EXID","BTS","TAEYEON","gugudan","f(x)"],"album":[["The Red - The 1st Album","Red Velvet"],["Ice Cream Cake - The 1st Mini Album","Red Velvet"],["The Red Summer - Summer Mini Album","Red Velvet"],["PAGE TWO","TWICE"],["twicetagram","TWICE"],["Russian Roulette - The 3rd Mini Album","Red Velvet"],["THE STORY BEGINS","TWICE"],["Rookie - The 4th Mini Album","Red Velvet"],["TWICEcoaster: LANE 1","TWICE"],["The Velvet - The 2nd Mini Album","Red Velvet"]],"song":[["Ice Cream Cake","Red Velvet"],["CHEER UP","TWICE"],["Red Flavor","Red Velvet"],["Dumb Dumb","Red Velvet"],["LIKEY","TWICE"],["Gashina","SUNMI"],["SIGNAL","TWICE"],["TT","TWICE"],["Zoo","Red Velvet"],["러시안 룰렛 Russian Roulette","Red Velvet"]]},"Dance/Eletronic":{"artist":["Calvin Harris","Lady Gaga","Zara Larsson","Major Lazer","Cashmere Cat","NEIKED","Steve Aoki","Terror Jr","Sigrid","Zedd"],"album":[["Funk Wav Bounces Vol.1","Calvin Harris"],["So Good","Zara Larsson"],["Know No Better","Major Lazer"],["9","Cashmere Cat"],["Bionic","Christina Aguilera"]],"song":[["Feels (feat. Pharrell Williams, Katy Perry & Big Sean)","Calvin Harris"],["Wolves","Selena Gomez"],["Gashina","SUNMI"],["Scared to Be Lonely","Dua Lipa"],["Sexual","NEIKED"]]},"Country":{"artist":[],"album":[],"song":[]}},"2018":{"R&B/Hip-Hop":{"artist":["Cardi B","Michael Jackson","Nicki Minaj","Post Malone","Lil Peep","Rihanna","Beyoncé","IZA","ZAYN","The Weeknd"],"album":[["Invasion of Privacy","Cardi B"],["beerbongs & bentleys","Post Malone","beerbongs"],["Dona de Mim","IZA"],["Mind of Mine","ZAYN"],["Come Over When You're Sober, Pt. 2","Lil Peep","Come over when you’re sober II"],["American Teen","Khalid"],["Thriller","Michael Jackson"],["Starboy","The Weeknd"],["The Writing's on the Wall","Destiny's Child","The Writings"],["Come Over When You're Sober, Pt. 1","Lil Peep","Come over when you’re sober"]],"song":[["Bed","Nicki Minaj","Bed (feat. Ariana Grande)"],["Stay","Post Malone"],["I Like It","Cardi B"],["Bad Things (with Camila Cabello)","mgk","Bad Things"],["Bodak Yellow","Cardi B"]]},"Latin":{"artist":["Jão","Pabllo Vittar","Anitta","ANAVITÓRIA","RBD","Erreway","Rouge","IZA","Gustavo Mioto","DUDA BEAT"],"album":[["LOBOS","Jão"],["Não Para Não","Pabllo Vittar"],["O Tempo É Agora","ANAVITÓRIA"],["Checkmate","Anitta"],["Tiempo","Erreway"],["Celestial","RBD"],["Vai Passar Mal","Pabllo Vittar"],["Solo","Anitta"],["Señales","Erreway"],["Dona de Mim","IZA"]],"song":[["Me Beija Com Raiva","Jão"],["Ainda Te Amo","Jão"],["Seu Crime","Pabllo Vittar"],["Buzina","Pabllo Vittar"],["Problema Seu","Pabllo Vittar"],["Eu Quero Ser Como Você","Jão"],["Boa Menina","Luísa Sonza"],["Veneno","Anitta"],["A Rua","Jão"],["Cecília","ANAVITÓRIA"]]},"Rock & Alternative":{"artist":["Declan McKenna","The Neighbourhood","Lana Del Rey","Halsey","Avril Lavigne","The Aces","Hayley Kiyoko","Bazzi","Troye Sivan","Panic! At The Disco"],"album":[["What Do You Think About the Car?","Declan McKenna"],["The Neighbourhood","The Neighbourhood"],["Born to Die","Lana Del Rey"],["I Love You.","The Neighbourhood"],["When My Heart Felt Volcanic","The Aces"],["Expectations","Hayley Kiyoko"],["Let Go","Avril Lavigne"],["COSMIC","Bazzi"],["Wiped Out!","The Neighbourhood"],["hopeless fountain kingdom","Halsey"]],"song":[["Why Do You Feel So Down?","Declan McKenna"],["Without Me","Halsey"],["Make Me Your Queen","Declan McKenna"],["Mind","Declan McKenna"],["Let It Go",""]]},"K-Pop":{"artist":["BLACKPINK","TWICE","i-dle","Red Velvet","BTS","f(x)","Wonder Girls","SEUNGRI","BIGBANG","EXO"],"album":[["SQUARE UP","BLACKPINK"],["LOVE YOURSELF","BTS"],["4 Walls","f(x)","4 Walls - The 4th Album"],["twicetagram","TWICE"],["SQUARE ONE","BLACKPINK"]],"song":[["DDU-DU DDU-DU","BLACKPINK"],["HANN (Alone)","i-dle","HANN"],["Forever Young","BLACKPINK"],["SEE U LATER","BLACKPINK"],["Why So Lonely","Wonder Girls"]]},"Dance/Eletronic":{"artist":["Lady Gaga","Bebe Rexha","Ava Max","Madonna","Carly Rae Jepsen","Cashmere Cat","grandson","Zara Larsson","DJ Snake","Zedd"],"album":[["The Fame","Lady Gaga"],["ARTPOP","Lady Gaga"],["Born This Way","Lady Gaga"],["E•MO•TION","Carly Rae Jepsen","Emotion"],["9","Cashmere Cat"]],"song":[["Sweet but Psycho","Ava Max"],["Aura","Lady Gaga"],["Taki Taki","DJ Snake","Taki Taki (feat. Selena Gomez, Ozuna & Cardi B)"],["Quit","Cashmere Cat","Quit (feat. Ariana Grande)"],["blood // water","grandson"]]},"Country":{"artist":[],"album":[],"song":[]}},"2019":{"R&B/Hip-Hop":{"artist":["Post Malone","Lizzo","Beyoncé","Rihanna","Cardi B","Nicki Minaj","Michael Jackson","Normani","Dinah Jane","Iggy Azalea"],"album":[["Hollywood's Bleeding","Post Malone"],["Cuz I Love You","Lizzo"],["BEYONCÉ","Beyoncé"],["Invasion of Privacy","Cardi B"],["beerbongs & bentleys","Post Malone"],["Talk That Talk","Rihanna"],["Dinah Jane 1","Dinah Jane"],["Lemonade","Beyoncé"],["I AM... SASHA FIERCE","Beyoncé"],["Para Dias Ruins",""]],"song":[["Truth Hurts","Lizzo"],["Good as Hell","Lizzo"],["A Thousand Bad Times","Post Malone"],["Stay","Post Malone"],["I Like It","Cardi B"],["Money","Cardi B"],["Motivation","Normani"],["Circles","Post Malone"],["Pass Me By","Dinah Jane"],["Bodak Yellow","Cardi B"]]},"Latin":{"artist":["DUDA BEAT","Pabllo Vittar","Anitta","Jão","MC Tha","Legião Urbana","ANAVITÓRIA","Silva","Bad Bunny","Manu Gavassi"],"album":[["Sinto Muito","DUDA BEAT"],["Não Para Não","Pabllo Vittar"],["Rito de Passá","MC Tha"],["ANTI-HERÓI","Jão"],["Solo","Anitta"],["O Tempo É Agora","ANAVITÓRIA"],["X 100PRE","Bad Bunny"],["Kisses","Anitta"],["Júpiter","Silva"],["É Amor Demais",""]],"song":[["Não Perco Meu Tempo","Anitta"],["Seu Crime","Pabllo Vittar"],["Veneno","Anitta"],["Triste Pra Sempre","Jão"],["Meu Anjo",""],["Buzina","Pabllo Vittar"],["Bédi Beat","DUDA BEAT"],["Boa Menina","Luísa Sonza"],["Bixinho","DUDA BEAT"],["Amado",""]]},"Rock & Alternative":{"artist":["Billie Eilish","Lana Del Rey","Halsey","ROSALÍA","Lorde","Melanie Martinez","Charli xcx","The Neighbourhood","Avril Lavigne","Troye Sivan"],"album":[["WHEN WE ALL FALL ASLEEP, WHERE DO WE GO?","Billie Eilish"],["dont smile at me","Billie Eilish"],["El Mal Querer","ROSALÍA"],["Norman Fucking Rockwell!","Lana Del Rey"],["Born to Die","Lana Del Rey"],["Ultraviolence","Lana Del Rey"],["hopeless fountain kingdom","Halsey"],["Melodrama","Lorde"],["Cry Baby","Melanie Martinez"],["Wiped Out!","The Neighbourhood"]],"song":[["bad guy","Billie Eilish"],["Without Me","Halsey"],["i love you","Billie Eilish"],["when the party's over","Billie Eilish"],["Doin' Time","Lana Del Rey"],["bury a friend","Billie Eilish"],["idontwannabeyouanymore","Billie Eilish"],["ilomilo","Billie Eilish"],["ocean eyes","Billie Eilish"],["PIENSO EN TU MIRÁ","ROSALÍA","PIENSO EN TU MIRÁ - Cap.3: Celos"]]},"K-Pop":{"artist":["BLACKPINK","TWICE","Red Velvet","SUNMI","BTS"],"album":[["KILL THIS LOVE","BLACKPINK","KILL THIS LOVE - EP"],["SQUARE UP","BLACKPINK"],["FANCY YOU","TWICE"],["The ReVe Festival","Red Velvet"],["SQUARE TWO","BLACKPINK"]],"song":[["Kill This Love","BLACKPINK"],["Noir","SUNMI"],["As If It's Your Last","BLACKPINK"],["FANCY","TWICE"],["DDU-DU DDU-DU","BLACKPINK"]]},"Dance/Eletronic":{"artist":["Lady Gaga","Britney Spears","Madonna","Ava Max","Kim Petras"],"album":[["The Fame","Lady Gaga"],["Blackout","Britney Spears"],["Confessions on a Dance Floor","Madonna"],["In the Zone","Britney Spears"],["ARTPOP","Lady Gaga"],["Madame X","Madonna"],["Madonna","Madonna"],["Born This Way","Lady Gaga"],["Late Night Feelings","Mark Ronson"],["TURN OFF THE LIGHT","Kim Petras"]],"song":[["Sweet but Psycho","Ava Max"],["How Do You Sleep?","Sam Smith"],["Don't Start Now","Dua Lipa"],["Find U Again","Mark Ronson","Find U Again (feat. Camila Cabello)"],["Blood, Sweat & Tears","Ava Max"]]},"Country":{"artist":[],"album":[],"song":[]}},"2020":{"R&B/Hip-Hop":{"artist":["The Weeknd","Doja Cat","Rihanna","Kanye West","Chloe x Halle","Megan Thee Stallion","Beyoncé","Mariah Carey","Cardi B","Lizzo"],"album":[["After Hours","The Weeknd"],["Hot Pink","Doja Cat"],["Ungodly Hour","Chloe x Halle"],["808s & Heartbreak","Kanye West"],["Beauty Behind the Madness","The Weeknd"],["Starboy","The Weeknd"],["ANTI","Rihanna"],["Cuz I Love You","Lizzo"],["Good News","Megan Thee Stallion"],["Limbo","Aminé"]],"song":[["Streets","Doja Cat"],["Forgive Me","Chloe x Halle"],["Savage Remix","Megan Thee Stallion","Savage (feat. Beyoncé) - Remix","Savage (Remix)","Savage Remix (feat. Beyoncé)"],["Wonder What She Thinks of Me","Chloe x Halle"],["Coldest Winter","Kanye West"],["WAP","Cardi B","WAP (feat. Megan Thee Stallion)"],["Can't Decide","Aminé"],["Desperado","Rihanna"],["Drew Barrymore","SZA"],["Scared to Live","The Weeknd"]]},"Latin":{"artist":["Manu Gavassi","RBD","Pabllo Vittar","Bad Bunny","Mon Laferte","Shakira","Anitta","J Balvin","MC Tha","KAROL G"],"album":[["CUTE BUT (still) PSYCHO","Manu Gavassi"],["EL ÚLTIMO TOUR DEL MUNDO","Bad Bunny"],["Mon Laferte","Mon Laferte","Mon Laferte, Vol. 1","Mon Laferte Vol.1"],["111","Pabllo Vittar"],["Rebelde","RBD"]],"song":[["te assusta","Manu Gavassi"],["UN DÍA (ONE DAY)","J Balvin","UN DÍA"],["Música Secreta","Manu Gavassi"],["Surtada","","Surtada - Remix"],["Tu Falta de Querer","Mon Laferte"]]},"Rock & Alternative":{"artist":["Rina Sawayama","Billie Eilish","ROSALÍA","Lana Del Rey","Halsey","Charli xcx","5 Seconds of Summer","Lorde","Fiona Apple","Tears for Fears"],"album":[["SAWAYAMA","Rina Sawayama"],["folklore","Taylor Swift"],["WHEN WE ALL FALL ASLEEP, WHERE DO WE GO?","Billie Eilish"],["Manic","Halsey"],["Fetch the Bolt Cutters","Fiona Apple"],["CALM","5 Seconds of Summer"],["Charli","Charli xcx"],["Norman Fucking Rockwell!","Lana Del Rey"],["Melodrama","Lorde"],["El Mal Querer","ROSALÍA"]],"song":[["XS","Rina Sawayama"],["Slide Away","Miley Cyrus"],["Dolerme","ROSALÍA"],["Greek God","Conan Gray"],["Mad World","Tears for Fears"]]},"K-Pop":{"artist":["BTS","BLACKPINK","Red Velvet","TWICE","LOONA"],"album":[["MAP OF THE SOUL : 7","BTS"],["THE ALBUM","BLACKPINK"],["LOVE YOURSELF","BTS"],["YOU NEVER WALK ALONE","BTS"],["[+ +]","LOONA"]],"song":[["How You Like That","BLACKPINK"],["Black Swan","BTS"],["Lovesick Girls","BLACKPINK"],["Louder than bombs","BTS"],["Pretty Savage","BLACKPINK"],["Dynamite","BTS"],["My Time","BTS"],["Crazy Over You","BLACKPINK"],["ON","BTS"],["Stylish","LOONA"]]},"Dance/Eletronic":{"artist":["Dua Lipa","Lady Gaga","Madonna","Britney Spears","Jessie Ware"],"album":[["Future Nostalgia","Dua Lipa"],["Chromatica","Lady Gaga"],["Born This Way","Lady Gaga"],["What's Your Pleasure?","Jessie Ware"],["Heaven & Hell","Ava Max"]],"song":[["Don't Start Now","Dua Lipa"],["Physical","Dua Lipa"],["Break My Heart","Dua Lipa"],["Save Your Tears","The Weeknd"],["Rain On Me","Lady Gaga","Rain On Me (with Ariana Grande)"],["Blinding Lights","The Weeknd"],["In Your Eyes","The Weeknd"],["Levitating","Dua Lipa"],["911","Lady Gaga"],["Babylon","Lady Gaga"]]},"Country":{"artist":[],"album":[],"song":[]}},"2021":{"R&B/Hip-Hop":{"artist":["Doja Cat","Karol Conká","The Weeknd","Lil Nas X","Don L","Cardi B","Beyoncé","SZA","Rihanna","Megan Thee Stallion"],"album":[["Planet Her","Doja Cat"],["333","Tinashe"],["Ambulante","Karol Conká"],["Hot Pink","Doja Cat"],["After Hours","The Weeknd"],["MONTERO","Lil Nas X"],["Roteiro Pra Ainouz Vol. 3","Don L"],["Batuk Freak","Karol Conká"],["Ctrl","SZA"],["Aaliyah","Aaliyah"]],"song":[["Need to know","Doja Cat"],["Saudade",""],["WAP","Cardi B"],["Streets","Doja Cat"],["Woman","Doja Cat"],["X",""],["Ain’t shit","Doja Cat"],["Dilúvio",""],["Been like this","Doja Cat"],["Sandália",""]]},"Latin":{"artist":["Luísa Sonza","Pabllo Vittar","Jão","Karol Conká","Duda Beat","Marina Sena","Potyguara Bardo","Anavitória","Don L","Novos Baianos"],"album":[["DOCE 22","Luísa Sonza"],["Batidão Tropical","Pabllo Vittar"],["PIRATA","Jão"],["Simulacre","Potyguara Bardo"],["De Primeira","Marina Sena"],["Te Amo Lá Fora","Duda Beat"],["Ambulante","Karol Conká"],["Acabou Chorare","Novos Baianos"],["COR","Anavitória"],["Roteiro Pra Ainouz Vol. 3","Don L"]],"song":[["Ultra Som",""],["melhor sozinha","Luísa Sonza"],["Saudade",""],["Por Supuesto","Marina Sena"],["A Lua",""],["o conto dos dois mundos",""],["penhasco","Luísa Sonza"],["A menina dança","Novos Baianos"],["Ânsia",""],["Acontece","Jão"]]},"Rock & Alternative":{"artist":["Billie Eilish","Kali Uchis","Lorde","Lana del rey","Fiona Apple","Halsey","Phoebe Bridgers","Willow","Melanie Martinez","The Neighbourhood"],"album":[["Happier Than Ever","Billie Eilish"],["Sin Miedo","Kali Uchis"],["folklore","Taylor Swift"],["Fetch the Bolt Cutters","Fiona Apple"],["dont smile at me","Billie Eilish"],["evermore","Taylor Swift"],["WHEN WE ALL FALL ASLEEP","Billie Eilish"],["Melodrama","Lorde"],["Norman fucking Rockwell","Lana Del Rey"],["Punisher","Phoebe Bridgers"]],"song":[["telepatia","Kali Uchis"],["Rack of his","Fiona Apple"],["Your Power","Billie Eilish"],["//AGUARDIENTE Y LIMÓN %ᵕ‿‿ᵕ%","Kali Uchis"],["cardigan","Taylor Swift"],["lovely","Billie Eilish"],["naive",""],["Green Light","Lorde"],["LA Money",""],["gold rush","Taylor Swift"]]},"K-Pop":{"artist":["BLACKPINK","BTS","LISA"],"album":[["THE ALBUM","BLACKPINK"],["MAP OF THE SOUL : 7","BTS"]],"song":[["Lovesick Girls","BLACKPINK"],["Pretty Savage","BLACKPINK"],["MONEY","LISA"]]},"Dance/Eletronic":{"artist":["Dua Lipa","Lady Gaga","Madonna","Britney Spears","Kylie Minogue"],"album":[["Future Nostalgia","Dua Lipa"],["Chromatica","Lady Gaga"],["The Fame","Lady Gaga"],["Blackout","Britney Spears"],["OIL OF EVERY PEARL'S UN-INSIDES","Sophie"]],"song":[["Ultra Som",""],["Levitating","Dua Lipa"],["Don’t Start Now","Dua Lipa"],["Love Again","Dua Lipa"],["Rain on Me","Lady Gaga"],["Break My Heart","Dua Lipa"],["NDA","Billie Eilish"],["Fun tonight","Lady Gaga"],["Replay","Lady Gaga"],["Blinding lights","The Weeknd"]]},"Country":{"artist":[],"album":[],"song":[]}},"2022":{"R&B/Hip-Hop":{"artist":["Doja Cat","Beyoncé","Steve Lacy","The Weeknd","SZA","Lizzo","Rihanna","Nicki Minaj","Lil Nas X","Bruno Mars"],"album":[["Planet Her","Doja Cat"],["RENAISSANCE","Beyoncé"],["Gemini Rights","Steve Lacy"],["Dawn FM","The Weeknd"],["SOS","SZA"],["Special","Lizzo"],["Hot Pink","Doja Cat"],["Montero","Lil Nas X"],["777","Latto"],["After Hours","The Weeknd"]],"song":[["Woman","Doja Cat"],["Buttons","Steve Lacy"],["Vegas","Doja Cat"],["Mercury","Steve Lacy"],["Out of Time","The Weeknd"],["Super Freaky Girl","Nicki Minaj"],["Big Energy","Latto"],["Need to Know","Doja Cat"],["Bad Habit","Steve Lacy"],["I Hate U","SZA"]]},"Latin":{"artist":["Anitta","Jovem Dionisio","Jão","Luísa Sonza","Glória Groove","Bad Bunny","Linn da quebrada","Marina Sena","LUDMILLA","Shakira"],"album":[["PIRATA","Jão"],["Versions of Me","Anitta"],["DOCE 22","Luísa Sonza"],["Acorda, Pedrinho","Jovem Dionisio"],["Lady Leste","Glória Groove"],["Un Verano Sin Ti","Bad Bunny"],["Trava Línguas","Linn da Quebrada"],["De Primeira","Marina Sena"],["Dança Entre Casais",""],["BAILE",""]],"song":[["Envolver","Anitta"],["Por Supuesto","Marina Sena"],["Cê me viu ontem",""],["ACORDA PEDRINHO","Jovem Dionisio"],["Celoso",""],["Acontece","Jão"],["Vermelho","Glória Groove"],["La Buena Vida","Camila Cabello"],["Santo",""],["medrosa",""]]},"Rock & Alternative":{"artist":["Rosalía","Billie Eilish","Omar Apollo","Kate Bush","Paula Cole","Rina Sawayama","Willow","Charli xcx","Lana del rey","Kali Uchis"],"album":[["MOTOMAMI","Rosalía"],["Happier Than Ever","Billie Eilish"],["Ivory","Omar Apollo"],["Hounds of Love","Kate Bush"],["This Fire","Paula Cole"],["Crash","Charli xcx"],["Hold the Girl","Rina Sawayama"],["Sin Miedo","Kali Uchis"],["WHEN WE ALL FALL ASLEEP","Billie Eilish"],["folklore","Taylor Swift"]],"song":[["Running up that hill","Kate Bush"],["Saoko","Rosalía"],["Candy","Rosalía"],["Middle of the night",""],["Where have all the cowboys gone?","Paula Cole"],["Happier than ever","Billie Eilish"],["Despechá","Rosalía"],["En el olvido","Omar Apollo"],["Move Me","Charli xcx"],["Overheated","Billie Eilish"]]},"Country":{"artist":["Nancy Sinatra","Orville Peck","Marília Mendonça"],"album":[["Boots","Nancy Sinatra"],["Batidão Tropical","Pabllo Vittar"],["Bronco","Orville Peck"]],"song":[["Where have all the cowboys gone?","Paula Cole"],["These boots are made for walkin","Nancy Sinatra"],["Cmon Baby, Cry","Orville Peck","C'mon Baby, Cry"]]},"K-Pop":{"artist":["BLACKPINK","NewJeans","BTS"],"album":[["BORN PINK","BLACKPINK"],["NewJeans 1st EP","NewJeans","NewJeans"],["THE ALBUM","BLACKPINK"]],"song":[["Pink Venom","BLACKPINK"],["Shut Down","BLACKPINK"],["Typa Girl","BLACKPINK"]]},"Dance/Eletronic":{"artist":["Beyoncé","Kylie Minogue","Lady Gaga","Dua Lipa","Madonna"],"album":[["RENAISSANCE","Beyoncé"],["Future Nostalgia","Dua Lipa"],["Aphrodite","Kylie Minogue"],["Born this way","Lady Gaga"],["Fever","Kylie Minogue"]],"song":[["Boys Don’t Cry","Anitta"],["BREAK MY SOUL","Beyoncé"],["CUFF IT","Beyoncé"],["All the lovers","Kylie Minogue"],["Fast times","Sabrina Carpenter"],["Te felicito","Shakira"],["ALIEN SUPERSTAR","Beyoncé"],["More More More","Kylie Minogue"],["Play",""],["Lights",""]]}},"2023":{"R&B/Hip-Hop":{"artist":["SZA","Doja Cat","Beyoncé","The Weeknd","Rihanna","Mariah Carey","Post Malone","Flora Matos","Nicki Minaj","Drake"],"album":[["SOS","SZA"],["RENAISSANCE","Beyoncé"],["Scarlet","Doja Cat"],["The Emancipation of Mimi","Mariah Carey"],["ANTI","Rihanna"],["Planet Her","Doja Cat"],["AFRODHIT","IZA"],["Starboy","The Weeknd"],["Pink Friday 2","Nicki Minaj"],["My 21st Century Blues","RAYE"]],"song":[["Kill Bill","SZA"],["Paint the town Red","Doja Cat"],["Snooze","SZA"],["Piloto","Flora Matos"],["Die For You","The Weeknd"],["Nobody Gets Me","SZA"],["Blind","SZA"],["MONACO","Bad Bunny"],["What It Is","Doechii"],["Needed Me","Rihanna"]]},"Latin":{"artist":["Luísa Sonza","Jão","Karol G","Los Hermanos","Marina Sena","Anitta","Bad Bunny","Shakira","Rita Lee","Pabllo Vittar"],"album":[["Escândalo Íntimo","Luísa Sonza"],["SUPER","Jão"],["MAÑANA SERÁ BONITO","KAROL G"],["Vício Inerente","Marina Sena"],["Ventura","Los Hermanos"],["Noitada","Pabllo Vittar"],["DOCE 22","Luísa Sonza"],["Nadie sabe lo que va a pasar mañana","Bad Bunny"],["AFRODHIT","IZA"],["Ligação",""]],"song":[["Sinais","Jão"],["TQG","KAROL G"],["Último Romance","Los Hermanos"],["Principalmente Me Sinto Arrasada",""],["São Paulo, 2015",""],["Shakira: Bzrp Music Sessions, Vol. 53",""],["Luísa Manequim",""],["Pra Ficar Comigo",""],["Chico","Luísa Sonza"],["Me Lambe","Jão"]]},"Rock & Alternative":{"artist":["Olivia Rodrigo","Los Hermanos","Rita Lee","Billie Eilish","Rosalía","Seafret","Legião Urbana","Lana Del Rey","RAYE","Gorillaz"],"album":[["GUTS","Olivia Rodrigo"],["Folklore","Taylor Swift"],["Happier Than Ever","Billie Eilish"],["Evermore","Taylor Swift"],["Tell Me It’s Real","Seafret"],["MOTOMAMI","Rosalía"],["AUSTIN","Post Malone"],["My 21st Century Blues","RAYE"],["Los Hermanos","Los Hermanos"],["Fruto Proibido","Rita Lee"]],"song":[["Vampire","Olivia Rodrigo"],["Love is embarrassing","Olivia Rodrigo"],["Bad idea, right?","Olivia Rodrigo"],["Último romance","Los Hermanos"],["Ballad of a homeschooled girl","Olivia Rodrigo"],["Atlantis","Seafret"],["Escapism","RAYE"],["Where have all the cowboys gone?","Paula Cole"],["All-american bitch","Olivia Rodrigo"],["Get him back!","Olivia Rodrigo"]]},"Country":{"artist":["Taylor Swift","Morgan Wallen","Shania Twain","Carrie Underwood","Kacey Musgraves"],"album":[["Dangerous","Morgan Wallen"],["One thing at a time","Morgan Wallen"],["Come on Over","Shania Twain"],["Speak Now (Taylor’s Version)","Taylor Swift"],["Red (Taylor’s Version)","Taylor Swift"]],"song":[["I wrote the book","Morgan Wallen"],["7 summers","Morgan Wallen"],["Wasted on you","Morgan Wallen"],["Where have all the cowboys gone?","Paula Cole"],["You’re still the one","Shania Twain"]]},"K-Pop":{"artist":["NewJeans","BLACKPINK"],"album":[["NewJeans 2nd EP","NewJeans"],["NewJeans ‘OMG’","NewJeans"]],"song":[["OMG","NewJeans"]]},"Dance/Eletronic":{"artist":["Dua Lipa","Beyoncé","Lady Gaga","Madonna","Kylie Minogue","Carly Rae Jepsen","Troye Sivan","Kim Petras","Jessie Ware"],"album":[["RENAISSANCE","Beyoncé"],["Future Nostalgia","Dua Lipa"],["The Loveliest Time","Carly Rae Jepsen"],["The Fame","Lady Gaga"],["Something to Give Each Other","Troye Sivan"],["Feed the Beast","Kim Petras"],["Trustfall","P!nk"],["Chromatica","Lady Gaga"],["That! Feels Good!","Jessie Ware"],["Born this Way","Lady Gaga"],[".mp3","Emilia"]],"song":[["River","Miley Cyrus"],["Dance the Night","Dua Lipa"],["Shakira: Bzrp Music Sessions",""],["Houdini","Dua Lipa"],["CUFF IT","Beyoncé"],["PROVENZA","KAROL G"],["Rush","Troye Sivan"],["Cha Cha Cha","Käärijä"],["Padam Padam","Kylie Minogue"],["BREAK MY SOUL","Beyoncé"]]}},"2024":{"R&B/Hip-Hop":{"artist":["Beyoncé","SZA","Rihanna","Flora Matos","Mariah Carey","Doja Cat","Tyla","The Weeknd","Megan Thee Stallion","Janet Jackson"],"album":[["SOS","SZA"],["Unapologetic","Rihanna"],["DOPAMINE","Normani"],["RENAISSANCE","Beyoncé"],["TYLA","Tyla"],["Lemonade","Beyoncé"],["Scarlet","Doja Cat"],["The Emancipation of Mimi","Mariah Carey"],["ANTI","Rihanna"],["4","Beyoncé"]],"song":[["Piloto","Flora Matos"],["Kill Bill","SZA"],["Love Drought","Beyoncé"],["Saturn","SZA"],["Paint the town red","Doja Cat"]]},"Latin":{"artist":["Jão","Pabllo Vittar","Luísa Sonza","Anitta","Flora Matos","Anavitória","Marina Sena","Duda Beat","Shakira","Liniker"],"album":[["SUPER","Jão"],["Escândalo Íntimo","Luísa Sonza"],["Batidão Tropical Vol. 2","Pabllo Vittar"],["Funk Generation","Anitta"],["Las Mujeres Ya No Lloran","Shakira"],["PIRATA","Jão"],["Tara e Tal","Duda Beat"],["Vício Inerente","Marina Sena"],["Caju","Liniker"],["LOBOS","Jão"]],"song":[["Piloto","Flora Matos"],["Sinais","Jão"],["Ai Ai Ai Mega Príncipe",""],["Não Vou te Deixar",""],["Gameboy",""],["O Triste é que eu te amo",""],["Iguaria",""],["Pra ficar comigo",""],["Sagrado profano",""],["Fria",""]]},"Rock & Alternative":{"artist":["Olivia Rodrigo","Billie Eilish","Beabadoobee","Sevdaliza","The Beatles","Rita Lee","Willow","Caroline Polachek","Carole King","Los Hermanos"],"album":[["GUTS","Olivia Rodrigo"],["HIT ME HARD AND SOFT","Billie Eilish"],["This is how tomorrow moves","beabadoobee"],["Folklore","Taylor Swift"],["Evermore","Taylor Swift"],["Help!","The Beatles"],["Desire, I want to turn into you","Caroline Polachek"],["Tapestry","Carole King"],["Happier than ever","Billie Eilish"],["But here we are","Foo Fighters"]],"song":[["Vampire","Olivia Rodrigo"],["Alibi","Sevdaliza"],["Casual","Chappell Roan"],["Love is embarrassing","Olivia Rodrigo"],["BIRDS OF A FEATHER","Billie Eilish"],["Take a bite","beabadoobee"],["WILDFLOWER","Billie Eilish"],["Dang","Caroline Polachek"],["My tears ricochet","Taylor Swift"],["Mad woman","Taylor Swift"]]},"Country":{"artist":["Beyoncé","Pabllo Vittar","Dasha","Shania Twain","Morgan Wallen"],"album":[["COWBOY CARTER","Beyoncé"],["Batidão Tropical Vol. 2","Pabllo Vittar"],["What Happens Now?","Dasha"],["Come On Over","Shania Twain"],["Music","Madonna"]],"song":[["TEXAS HOLD EM","Beyoncé","TEXAS HOLD 'EM"],["16 CARRIAGES","Beyoncé"],["ALLIIGATOR TEARS","Beyoncé","ALLIGATOR TEARS"],["Austin","Dasha"],["Pra te esquecer","Pabllo Vittar"]]},"K-Pop":{"artist":["ROSÉ","BLACKPINK","BTS","NewJeans"],"album":[["MAP OF THE SOUL : 7","BTS"],["NewJeans 2nd EP 'Get Up'","NewJeans"],["BORN PINK","BLACKPINK"],["THE ALBUM","BLACKPINK"],["QUERENCIA","CHUNG HA"]],"song":[["ETA","NewJeans"],["Next Level","aespa"],["DON QUIXOTE","Seventeen"],["Sunny Side Up!","Red Velvet"],["Flying on Faith","CHUNG HA"]]},"Dance/Eletronic":{"artist":["Charli XCX","Dua Lipa","Lady Gaga","Conan Gray","Madonna","Troye Sivan","Sophie Ellis-Bextor","PinkPantheress","Britney Spears","Kylie Minogue"],"album":[["BRAT","Charli XCX"],["Radical Opstimism","Dua Lipa","Radical Optimism"],["RENAISSANCE","Beyoncé"],["Born this way","Lady Gaga"],["The fame","Lady Gaga"],["Chromatica","Lady Gaga"],["Heaven knows","PinkPantheress"],["Future Nostalgia","Dua Lipa"],["96 Months","Calvin Harris"],["Found Heaven","Conan Gray"],["Read My Lips","Sophie Ellis-Bextor"]],"song":[["Yes, and?","Ariana Grande"],["I LUV IT","Camila Cabello"],["Houdini","Dua Lipa"],["Girl, so confusing","Charli XCX"],["Training Season","Dua Lipa"],["Ai Ai Ai Mega Príncipe",""],["HOT TO GO","Chappell Roan"],["Illusion","Dua Lipa"],["Apple","Charli XCX"],["Sympathy is a knife","Charli XCX"]]}},"2025":{"R&B/Hip-Hop":{"artist":["Rihanna","Beyoncé","Doja Cat","SZA","Mariah Carey","Tyla","The Weeknd","Cardi B","Ravyn Lenae","Nicki Minaj"],"album":[["AM I THE DRAMA?","Cardi B"],["SOS","SZA"],["VIE","Doja Cat"],["ANTI","Rihanna"],["Good Girl Gone Bad","Rihanna"],["Bird’s Eye","Ravyn Lenae"],["Tyla","Tyla"],["Hurry Up Tomorrow","The Weeknd"],["FutureSex/LoveSounds","Justin Timberlake"],["Here For It All","Mariah Carey"]],"song":[["Love Me Not","Ravyn Lenae"],["Don’t Cha","The Pussycat Dolls"],["Jealous",""],["Cards",""],["Breakin Dishes","Rihanna","Breakin' Dishes"]]},"Latin":{"artist":["Jão","Marina Sena","Bad Bunny","Gaby Amarantos","Cazuza","Anitta","Legião Urbana","Anavitória","Pabllo Vittar","Luísa Sonza"],"album":[["Coisas Naturais","Marina Sena"],["Debi tirar mas fotos","Bad Bunny","DeBÍ TiRAR MáS FOToS"],["SUPER","Jão"],["Ideologia","Cazuza"],["Tropicoqueta","KAROL G"],["Rock Doido","Gaby Amarantos"],["Esquinas","Anavitória"],["Cara Ideal",""],["Pirata","Jão"],["Funk Generation","Anitta"]],"song":[["Numa Ilha","Marina Sena"],["Desmitificar","Marina Sena"],["Nuevayol","Bad Bunny"],["Supernova",""],["Dtmf","Bad Bunny"],["Lua cheia",""],["Devo me odiar",""],["Voy a llvarte pra pr","Bad Bunny","VOY A LLeVARTE PA PR"],["Tinta 90",""],["Romeo","Anitta"]]},"Rock & Alternative":{"artist":["Lola Young","Billie Eilish","Cazuza","Guitarricadelafuente","Legião Urbana","Marina","Olivia Rodrigo","Rita Lee","Lana del rey","Sombr"],"album":[["This wasn’t meant for you anyway","Lola Young"],["Ideologia","Cazuza"],["HIT ME HARD AND SOFT","Billie Eilish"],["Spanish Leather","Guitarricadelafuente"],["Folklore","Taylor Swift"],["I barely know her","Sombr"],["Heroina",""],["GUTS","Olivia Rodrigo"],["As quatro estações","Legião Urbana"],["FROOT","Marina"]],"song":[["Pipe Dream","Lola Young"],["Wish you were dead","Lola Young"],["Walk on by",""],["BIRDS OF A FEATHER","Billie Eilish"],["Hits Me Like A Rock","CSS"],["WILDFLOWER","Billie Eilish"],["Blues da piedade","Cazuza"],["CHIHIRO","Billie Eilish"],["Há tempos","Legião Urbana"],["Froot","Marina"]]},"Country":{"artist":["Beyoncé","Morgan Wallen","Pabllo Vittar"],"album":[["COWBOY CARTER","Beyoncé"],["I’m the problem","Morgan Wallen"],["Batidão Tropical Vol. 2","Pabllo Vittar"],["Dangerous","Morgan Wallen"],["Red (Taylor’s Version)","Taylor Swift"]],"song":[["The Giver","Chappell Roan"],["YA YA","Beyoncé"],["What I Want","Morgan Wallen"],["BODYGUARD","Beyoncé"],["Austin","Dasha"]]},"K-Pop":{"artist":["Jennie","BLACKPINK","Lisa","HUNTR/X","ROSÉ"],"album":[["Ruby","JENNIE"],["Alter Ego","LISA"],["Kpop Demon Hunters",""]],"song":[["Jump","BLACKPINK"],["Like jennie","JENNIE"],["Golden","HUNTR/X"]]},"Dance/Eletronic":{"artist":["Lady Gaga","Charli xcx","Zara Larsson","Gaby Amarantos","PinkPantheress","Dua Lipa","Madonna","Britney Spears","Jade","Demi Lovato"],"album":[["MAYHEM","Lady Gaga"],["BRAT","Charli xcx"],["Fancy That","PinkPantheress"],["Rock Doido","Gaby Amarantos"],["Midnight Sun","Zara Larsson"],["The Fame","Lady Gaga"],["Radical Optimism","Dua Lipa"],["THAT’S SHOWBIZ BABY!","JADE"],["Euphoria",""],["FutureSex/LoveSounds","Justin Timberlake"]],"song":[["Abracadabra","Lady Gaga"],["Midnight Sun","Zara Larsson"],["Sports car","Tate McRae"],["House tour","Sabrina Carpenter"],["Nice to know you","PinkPantheress"],["Sympathy is a knife","Charli xcx"],["Just keep watching","Tate McRae"],["I like it",""],["Apple","Charli xcx"],["Garden of eden","Lady Gaga"]]}},"2026":{"R&B/Hip-Hop":{"artist":["Beyoncé","Rihanna","Michael Jackson","Tyla","FLO","Jhené Aiko","Jack Harlow","Ashanti","Bruno Mars","Leigh-Anne"],"album":[["Thriller","Michael Jackson"],["ANTI","Rihanna"],["B’Day","Beyoncé"],["A*Pop",""],["Westside Whimsy",""],["THERAPY AT THE CLUB",""],["My Ego Told Me To",""],["The Romantic",""],["SOS","SZA"],["THIS MUSIC MAY CONTAIN HOPE.",""]],"song":[["Beat It","Michael Jackson"],["Needed Me","Rihanna"],["Sundown",""],["Teia",""],["Human Nature","Michael Jackson"]],"artistMale":["Michael Jackson","Jack Harlow","Bruno Mars","The Weeknd","Robbie Williams"],"artistFemale":["Beyoncé","Rihanna","Tyla","Jhené Aiko","Ashanti"]},"Latin":{"artist":["Jão","Anitta","Luísa Sonza","Bad Bunny","Marina Sena","Wanessa","Sandy e Júnior","Rita Lee","Gaby Amarantos","Pabllo Vittar"],"album":[["Memórias Póstumas",""],["Brutal Paraíso",""],["Coisas Naturais","Marina Sena"],["Sandy & Junior 2006","","Sandy & Junior"],["EQUILIBRIVM",""],["Debi tirar mas fotos","Bad Bunny","DeBÍ TiRAR MáS FOToS"],["EQUILIBRIVM II",""],["Rock Doido","Gaby Amarantos"],["Escândalo Íntimo","Luísa Sonza"],["Un Verano Sin Ti","Bad Bunny"]],"song":[["Catedral",""],["Aurora",""],["Jetski",""],["Passeios Noturnos",""],["Diferentemente",""],["Jabuticabeira",""],["Coincidências",""],["Replay (Slip Away)","Sandy e Junior","Replay"],["Combo da Sorte",""],["Loira Gelada",""]],"artistMale":["Jão","Bad Bunny","Pedro Sampaio","Guilherme Arantes","Jovuk"],"artistFemale":["Anitta","Luísa Sonza","Marina Sena","Wanessa","Rita Lee"]},"Rock & Alternative":{"artist":["Olivia Rodrigo","Lily Allen","Lola Young","Charli xcx","Billie Eilish","Rita Lee","Willow","Heart","Pat Benatar","Lorde"],"album":[["you seem pretty sad",""],["West End Girl","Lily Allen"],["This wasn’t meant for you","Lola Young"],["Music, fashion, film",""],["GUTS","Olivia Rodrigo"],["HIT ME HARD AND SOFT","Billie Eilish"],["Balacobaco","Rita Lee"],["Aqui, Ali, Em Qualquer Lugar",""],["Dreamboat Annie","Heart"],["folklore","Taylor Swift"]],"song":[["stupid song",""],["my way",""],["Pussy Palace","Lily Allen"],["Messy","Lola Young"],["the cure",""],["Madeline",""],["On Wires",""],["drop dead",""],["expectations",""],["Walk on by",""]],"artistMale":["Tame Impala"],"artistFemale":["Olivia Rodrigo","Lily Allen","Lola Young","Charli xcx","Billie Eilish"]},"Country":{"artist":["Nancy Sinatra"],"album":[["Nancy & Lee","Nancy Sinatra"]],"song":[["Summer Wine","Nancy Sinatra & Lee Hazlewood"],["You've Lost That Lovin' Feelin'","Nancy Sinatra & Lee Hazlewood"],["Greenwich Village Folk Song Salesman","Nancy Sinatra & Lee Hazlewood"],["Elusive Dreams","Nancy Sinatra & Lee Hazlewood"],["Sand","Nancy Sinatra & Lee Hazlewood"]]},"K-Pop":{"artist":["Jennie","BTS"],"album":[["Ruby","JENNIE"],["DEADLINE",""],["ARIRANG","BTS"]],"song":[["like Jennie","JENNIE"],["Dracula",""]],"artistMale":["BTS"],"artistFemale":["Jennie"]},"Dance/Eletronic":{"artist":["Madonna","Slayyyter","Harry Styles","PinkPantheress","KATSEYE","Britney Spears","Zara Larsson","Lady Gaga","Michael Medrano","Jade"],"album":[["WOR$T GIRL IN AMERICA","Slayyyter"],["Kiss All The Time","Harry Styles"],["Fancy That","PinkPantheress"],["CONFESSIONS II","Madonna"],["WILD",""],["THATS SHOWBIZ BABY","JADE","THAT'S SHOWBIZ BABY!"],["Rock Doido","Gaby Amarantos"],["Midnight Sun","Zara Larsson"],["MAYHEM","Lady Gaga"],["Deadbeat",""]],"song":[["Stateside","PinkPantheress"],["DANCE…",""],["Nice to know you","PinkPantheress"],["Love sensation",""],["CANNIBALISM!",""],["GAS STATION","Slayyyter"],["Midnight Sun","Zara Larsson"],["Fame is a Gun",""],["Are you listening yet?",""],["PINKY UP",""]],"artistMale":["Harry Styles","Michael Medrano","Tame Impala"],"artistFemale":["Madonna","Slayyyter","PinkPantheress","Britney Spears"]}}};
const genreArtistRowsCache=new Map();
let curatedGenreMapsCache=null;
function genreNameKey(name){return genreIdentity('artist',{name}).slice(7)}
function curatedGenreMaps(){
  if(curatedGenreMapsCache)return curatedGenreMapsCache;
  const artistByYear=new Map(),historicalArtist=new Map(),work=new Map(),displayName=new Map();
  const add=(map,key,genre)=>{if(!map.has(key))map.set(key,new Set());map.get(key).add(genre)};
  for(const [year,genres] of Object.entries(CURATED_YEC_GENRES)){
    for(const [genre,data] of Object.entries(genres)){
      for(const key of ['artist','artistMale','artistFemale','artistGroup']){
        for(const item of data[key]||[]){
          const name=Array.isArray(item)?item[0]:item,norm=genreNameKey(name);
          if(!norm)continue;
          add(artistByYear,year+'|'+norm,genre);
          if(key==='artist')add(historicalArtist,norm,genre);
          if(!displayName.has(norm))displayName.set(norm,name);
        }
      }
      for(const kind of ['song','album']){
        for(const item of data[kind]||[]){
          if(!Array.isArray(item))continue;
          const [name,artist='',...aliases]=item;
          for(const title of [name,...aliases]){
            const titleKey=genreNameKey(title)||String(title||'').toLowerCase().trim();
            if(titleKey)add(work,year+'|'+kind+'|'+titleKey+'|'+genreNameKey(artist),genre);
          }
        }
      }
    }
  }
  curatedGenreMapsCache={artistByYear,historicalArtist,work,displayName};
  return curatedGenreMapsCache;
}
async function computedGenreArtistRows(year,genre,until='',limit=20){
  const cacheKey=year+'|'+genre+(until?'|'+until:'');
  if(!genreArtistRowsCache.has(cacheKey)){
    const job=(async()=>{
      const [songs,albums,radio,meta]=await Promise.all([
        loadOfficialPeriodWeekly('songs'),
        loadOfficialPeriodWeekly('albums'),
        loadOfficialPeriodWeekly('radioSongs'),
        loadGenreMetadata().catch(()=>({entries:{}}))
      ]);
      const maps=curatedGenreMaps();
      const curatedListExists=(CURATED_YEC_GENRES[year]?.[genre]?.artist||[]).length>0;
      const infoCache=new Map();
      const artistInfo=name=>{
        const norm=genreNameKey(name);
        if(infoCache.has(norm))return infoCache.get(norm);
        const yearGenres=maps.artistByYear.get(year+'|'+norm);
        let info;
        if(yearGenres?.size){
          // The year's editorial genre assignment wins, so an era change
          // (for example Dance one year, Alternative the next) is respected.
          info={genres:new Set(yearGenres),known:true};
        }else{
          const entry=meta.entries?.['artist|'+norm];
          const genres=new Set(genreCategories(entry?.genre));
          let known=!!entry?.genre;
          if(!curatedListExists){
            // Only fill a year with no curated artist list from historical
            // editorial classifications; never override a curated year.
            for(const g of maps.historicalArtist.get(norm)||[])genres.add(g);
            if(genres.size)known=true;
          }
          info={genres,known};
        }
        infoCache.set(norm,info);
        return info;
      };
      const workGenres=(kind,e)=>{
        const out=new Set();
        const titleKey=genreNameKey(e.name)||String(e.name||'').toLowerCase().trim();
        for(const g of maps.work.get(year+'|'+kind+'|'+titleKey+'|'+genreNameKey(e.artist))||[])out.add(g);
        for(const g of maps.work.get(year+'|'+kind+'|'+titleKey+'|')||[])out.add(g);
        for(const g of genreCategories(meta.entries?.[genreIdentity(kind,e)]?.genre))out.add(g);
        if(kind==='song'&&e.album){
          for(const g of genreCategories(meta.entries?.[genreIdentity('album',{name:e.album,artist:e.artist})]?.genre))out.add(g);
        }
        return out;
      };
      const rows=new Map();
      const specs=[
        {data:songs,kind:'song',weight:55,field:'points'},
        {data:albums,kind:'album',weight:35,field:'units'},
        {data:radio,kind:'song',weight:10,field:'audience'}
      ];
      for(const spec of specs){
        for(const date of spec.data.dates){
          if(yecYear(date)!==String(year)||(until&&date>until))continue;
          const entries=(spec.data.entriesByDate[date]||[]).filter(e=>e.name&&Number(e.position)>0);
          if(!entries.length)continue;
          const weeklyTotals=new Map();
          for(const e of entries){
            const value=metricNumber(e[spec.field]);
            for(const credit of entryCreditRoles(e,spec.kind)){
              const norm=genreNameKey(credit.name);
              if(norm)weeklyTotals.set(norm,(weeklyTotals.get(norm)||0)+value*(credit.role==='featured'?.5:1));
            }
          }
          const denominator=Math.max(...weeklyTotals.values(),0);
          if(!(denominator>0))continue;
          for(const e of entries){
            const value=metricNumber(e[spec.field]),wc=workGenres(spec.kind,e);
            for(const credit of entryCreditRoles(e,spec.kind)){
              const norm=genreNameKey(credit.name);
              if(!norm)continue;
              const info=artistInfo(credit.name);
              // A genre artist's featured crossover counts toward their
              // genre; lead and duet work counts when it is classified in
              // the genre or has no competing YEC genre classification.
              // An artist with no known genre identity enters through a
              // genre-classified credited work.
              const counts=(info.genres.has(genre)&&(credit.role==='featured'||wc.has(genre)||wc.size===0))||(wc.has(genre)&&!info.known);
              if(!counts)continue;
              if(!rows.has(norm))rows.set(norm,{name:maps.displayName.get(norm)||credit.name,artist:maps.displayName.get(norm)||credit.name,kind:'artist',peak:Number(e.position),weeks:0,uniqueWeeks:0,chartPerformance:0,totalUnits:0,dates:new Set(),nameCounts:new Map()});
              const row=rows.get(norm);
              row.totalUnits+=spec.weight*value*(credit.role==='featured'?.5:1)/denominator;
              row.peak=Math.min(row.peak,Number(e.position));
              row.chartPerformance+=goatHistoricalPerformance(e.position,spec.kind);
              row.dates.add(date);
              row.nameCounts.set(credit.name,(row.nameCounts.get(credit.name)||0)+1);
            }
          }
        }
      }
      return [...rows.values()].map(row=>{
        const preferred=maps.displayName.get(genreNameKey(row.name));
        const frequent=[...row.nameCounts.entries()].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]))[0]?.[0];
        const name=preferred||frequent||row.name;
        return {name,artist:name,kind:'artist',peak:row.peak,weeks:row.dates.size,uniqueWeeks:row.dates.size,chartPerformance:row.chartPerformance,totalUnits:row.totalUnits};
      }).sort((a,b)=>b.totalUnits-a.totalUnits||a.peak-b.peak||a.name.localeCompare(b.name));
    })();
    genreArtistRowsCache.set(cacheKey,job);
    job.catch(()=>genreArtistRowsCache.delete(cacheKey));
  }
  const rows=await genreArtistRowsCache.get(cacheKey);
  return rows.slice(0,limit).map((row,i)=>({...row,position:i+1}));
}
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
    }).filter(x=>x.score>0).sort((a,b)=>(credit?b.score-a.score:0)||b.e.totalUnits-a.e.totalUnits||b.score-a.score||a.e.peak-b.e.peak||a.e.name.localeCompare(b.e.name));
    // Exact title first; then credited prefix; use the highest year-end metric
    // to resolve multiple versions sharing a prefix, retaining the chart spelling.
    const match=candidates[0]?.e;
    if(!match)return {name,artist:kind==='artist'?name:artist,kind,position:i+1,totalUnits:null};
    return {...match,position:i+1};
  }).sort((a,b)=>(b.totalUnits??-Infinity)-(a.totalUnits??-Infinity)||a.position-b.position)
    .map((e,i)=>({...e,position:i+1}));
}
function genreCards(title,rows,kind,curated=false,metricOverride='',sort='official'){
  const limit=curated?rows.length:Math.min(20,rows.length);
  return '<section class="orig-top5"><h2>'+esc(title)+' - Top '+limit+'</h2><div class="exact-goat-page"><div class="exact-chart-list">'+rows.slice(0,limit).map((e,i)=>{
    const rank=i+1, metric=metricOverride||(kind==='song'?'TOTAL POINTS':kind==='artist'?'TOTAL GENRE POINTS':'TOTAL UNITS');
    const artistHtml=kind==='artist'?'':(typeof chartRowArtistHtml==='function'?chartRowArtistHtml(e,kind):artistLink(e.artist));
    const metricValue=e.totalUnits==null?'\u2014':metric==='TOTAL STREAMS'||metric==='TOTAL AUDIENCE'?fmtYecStreams(e.totalUnits):metric==='TOTAL UNITS'||metric==='TOTAL SALES'?fmtSalesUnits(e.totalUnits):fmtNum(e.totalUnits);
    const metricLine='<div class="yec-cat-metrics"><span>'+esc(metric)+' <strong>'+esc(metricValue)+'</strong></span></div>';
    return '<article class="chart-card goat-weekly-card"><div class="desktop-row"><div class="rank-wrap"><div class="rank-num">'+rank+'</div></div><div class="cover">'+refThumb(e,kind,true)+'</div><div class="entry"><div class="entry-title">'+entityLink(e,kind)+'</div>'+(kind==='artist'?'':'<div class="artist">'+artistHtml+'</div>')+metricLine+'</div><div class="right"><div class="actions"><button class="action details-btn" data-genre-detail aria-label="Toggle details">+</button></div></div></div><div class="mobile-row"><div class="m-rank"><div class="m-rank-num">'+rank+'</div></div><div class="m-cover">'+refThumb(e,kind,true)+'</div><div class="m-entry"><div class="m-title">'+entityLink(e,kind)+'</div>'+(kind==='artist'?'':'<div class="m-artist">'+artistHtml+'</div>')+metricLine+'</div><div class="m-actions"><button class="action details-btn" data-genre-detail aria-label="Toggle details">+</button></div></div><div class="details-panel goat-weekly-details"><div class="details-grid"><div class="detail-box"><span>'+metric+'</span><strong>'+(e.totalUnits==null?'—':metric==='TOTAL STREAMS'||metric==='TOTAL AUDIENCE'?fmtYecStreams(e.totalUnits):metric==='TOTAL UNITS'||metric==='TOTAL SALES'?fmtSalesUnits(e.totalUnits):fmtNum(e.totalUnits))+'</strong></div>'+(sort==='official'?'':'<div class="detail-box"><span>'+(sort==='weeks'?'Weeks on Chart':'Chart Performance')+'</span><strong>'+fmtNum(sort==='weeks'?(e.uniqueWeeks??e.weeks??0):(e.positionPerformance??e.chartPerformance??0))+'</strong></div>')+'</div></div></article>';
  }).join('')+'</div></div>'+(!limit?'<p>No classified eligible entries yet.</p>':'')+'</section>';
}
async function yecGenreBrowserRows(year,genre,kind,until='',limit=20){
  if(kind==='artist')return computedGenreArtistRows(year,genre,until,limit);
  const curated=CURATED_YEC_GENRES[year]?.[genre];
  const hasCurated=(curated?.[kind]||[]).length>0;
  const [list,meta]=await Promise.all([genreYearEntries(year,kind,until),loadGenreMetadata().catch(()=>({entries:{}}))]);
  const resolve=e=>{
    const direct=meta.entries?.[e.key]?.genre;if(direct)return direct;
    if(kind!=='song')return '';
    const releases=[...e.releaseKeys],values=releases.map(k=>meta.entries?.[k]?.genre);
    return values.length&&values.every(g=>g&&g===values[0])?values[0]:'';
  };
  const matches=list.filter(e=>genreCategories(resolve(e)).includes(genre));
  if(hasCurated){
    let rows=curatedGenreRows(list,kind,curated[kind]);
    if(String(year)==='2024'&&genre==='Dance/Eletronic'&&kind==='album')rows=rows.sort((a,b)=>(b.totalUnits??-Infinity)-(a.totalUnits??-Infinity)||a.position-b.position).slice(0,limit).map((e,i)=>({...e,position:i+1}));
    // Genre charts show 20: curated picks keep their order, remaining
    // places fill from metadata-classified entries of the same genre.
    if(rows.length<limit){
      const seen=new Set(rows.map(e=>genreIdentity(kind,e)));
      for(const e of matches){
        if(rows.length>=limit)break;
        if(seen.has(genreIdentity(kind,e)))continue;
        seen.add(genreIdentity(kind,e));
        rows.push({...e,position:rows.length+1});
      }
    }
    return rows.slice(0,limit);
  }
  return matches.slice(0,limit).map((e,i)=>({...e,position:i+1}));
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
function yecEditorialTop5(title,entries,kind,path,year,kicker){
  if(!entries?.length)return '';
  const head='<div class="yec-feature-head"><h2>'+esc(title)+'</h2><a class="yec-feature-view" href="'+escAttr(appHref(path))+'" data-portal-link="'+escAttr(path)+'">VIEW CHART</a></div>';
  const cards=entries.slice(0,5).map((e,i)=>'<div class="yec-feature-card"><div class="yec-feature-art">'+refThumb(e,kind,true)+'<span class="yec-feature-rank">'+(i+1)+'</span></div><div class="yec-feature-name">'+entityLink(e,kind)+'</div>'+(kind==='artist'?'':'<div class="yec-feature-credit">'+artistLink(e.artist||'')+'</div>')+'</div>');
  return '<section class="yec-feature yec-feature-'+kind+'">'+(kind==='song'?'<div class="yec-feature-kicker">'+esc(kicker||('Year-End Charts '+year))+'</div><div class="yec-song-overview"><div class="yec-song-leader">'+cards[0]+'</div><div class="yec-song-side">'+head+'<div class="yec-song-runners">'+cards.slice(1).join('')+'</div></div></div>':head+'<div class="yec-feature-grid">'+cards.join('')+'</div>')+'</section>';
}
// Shared editorial chart browser, the YEC landing layout reused by GOAT and Decade-End.
function editorialBrowserSection(title,selectId,options,selected,gridId){
  return '<section class="yec-browser"><h2>'+esc(title)+'</h2><select class="yec-browser-select" id="'+escAttr(selectId)+'" aria-label="Select chart category">'+options.map(g=>'<option '+(g===selected?'selected ':'')+'value="'+escAttr(g)+'">'+esc(g)+'</option>').join('')+'</select><div id="'+escAttr(gridId)+'"><p role="status">Loading chart leaders…</p></div></section>';
}
function editorialLeaderCards(cards){
  const entries=cards.filter(c=>c&&c.entry);
  if(!entries.length)return '<p>No rankings available for this category.</p>';
  return '<div class="yec-browser-grid">'+entries.map(c=>{
    const e=c.entry,art='<div class="yec-browser-art">'+refThumb(e,c.kind,true,/top-?music-?videos/i.test(c.path||'')?'topMusicVideos':'')+'<span class="yec-browser-rank">#1</span><span class="yec-browser-arrow" aria-hidden="true">›</span></div>';
    const copy='<span class="yec-browser-title">'+esc(c.title)+'</span><span class="yec-browser-leader">'+esc(e.name)+(c.kind!=='artist'&&e.artist?' · '+esc(formatArtistCredit(e.artist)):'')+'</span>';
    return '<a class="yec-browser-card" href="'+escAttr(appHref(c.path))+'" data-portal-link="'+escAttr(c.path)+'">'+art+copy+'</a>';
  }).join('')+'</div>';
}
// The 2026 special is a separate, lazy-loaded experience; annual chart routes stay unchanged.
let yec2026Assets=null;
function yec2026Promo(label='Explore 2026'){
  return '<a class="ym-promo" href="'+appHref('/year-end/2026')+'" data-portal-link="/year-end/2026"><div><small>2026 YEAR-END SPECIAL</small><strong>The Year in Motion</strong></div><b>'+esc(label)+' →</b></a>';
}
function ensureYec2026Style(){
  if(document.getElementById('yec-2026-css'))return;
  const css=document.createElement('link');css.id='yec-2026-css';css.rel='stylesheet';css.href=appHref('/year-end/2026/experience.css?v=20261225-yec-limits');document.head.appendChild(css);
}
async function renderYearEndExperience(){
  const routeStamp=routeEpoch;
  ensureYec2026Style();
  if(!yec2026Assets)yec2026Assets=new Promise((resolve,reject)=>{
    const css=document.createElement('link');css.rel='stylesheet';css.id='yec-2026-stories-css';css.href=appHref('/year-end/2026/stories.css?v=20261225-yec-limits');if(!document.getElementById(css.id))document.head.appendChild(css);
    const load=(file)=>new Promise((ok,fail)=>{const script=document.createElement('script');script.src=appHref('/year-end/2026/'+file+'?v=20261225-yec-limits');
      script.onload=ok;script.onerror=()=>{script.remove();fail(new Error('The 2026 experience could not load.'))};document.head.appendChild(script)});
    Promise.all([load('stories.js').catch(()=>null),load('motion.js').catch(()=>null),load('experience.js')]).then(resolve,error=>{yec2026Assets=null;reject(error)});
  });
  await yec2026Assets;
  const isActive=()=>{const p=routeParts();return routeStamp===routeEpoch&&p[0]==='year-end'&&p[1]==='2026'};
  if(!isActive())return;
  if(!window.DaegonYec2026)throw new Error('The 2026 experience did not initialize.');
  await window.DaegonYec2026.render({portalEl,shellHtml,setMode,setMeta,appHref,esc,escAttr,fmtDate,fmtNum,entityPath,chartPath,refThumb,bindLinks,hydratePortalImages,loadOfficialPeriodWeekly,loadYecExact,metricNumber,resolveImage,curatedNewArtists:CURATED_NEW_ARTISTS_EXACT['2026'],genres:YEC_GENRES,loadGenreRows:yecGenreBrowserRows,isActive});
}
