/* Daegon portal module: Daegon Awards routes and data.
   Classic script, loaded in order after chart-app.js; top-level names are
   shared across portal modules. See assets/portal/README.md. */
'use strict';
const AWARD_SHEET='1DNb6uYi6K231-fhrSt3XPlaag8eG9ZFVHhvSXyjWCuk';
const AWARD_GIDS={2017:'0',2018:'912023648',2019:'221365296',2020:'1123138246',2021:'919977085',2022:'2065423547',2023:'1803569858',2024:'1350904783',2025:'1189047483',2026:'1379278611'};
const AWARD_YEARS=Object.keys(AWARD_GIDS).map(Number).sort((a,b)=>b-a);
const awardCache=new Map(),awardInflight=new Map();
let awardsAllPromise=null,awardsArtistsCache=null;
/* Credit rule (all editions): Song of the Year nominees are the
   songwriters; Record of the Year nominees are the songwriters and
   producers; Album of the Year lists the album songwriters and producers
   alongside the artist; Best Music Video credits the directors alongside
   the artist. Verified credits live in data/awards-credits.json (credits
   for songs, albumCredits for albums, videoCredits for videos). The
   credits file is fetched versioned and revalidated, never from a stale
   cache: an unversioned fetch once paired new code with the previous
   credits file and Best Music Video showed a placeholder instead of the
   directors. If the credits cannot load, the edition shows its error
   state with retry rather than cards without credits. Credited names resolve through the aliases list in
   the same file: a real name or spelling variant (Alvaro Lafuente Calvo)
   displays and counts under the artist name (guitarricadelafuente),
   once, with no duplicate credited page. */
let awardCreditsMap=null,awardAlbumCreditsMap=null,awardVideoCreditsMap=null,awardAliasMap=null,awardCreditsPromise=null;
const awardIsSongCat=cat=>/^song of the year$/i.test(String(cat||'').trim());
const awardIsRecordCat=cat=>/^record of the year$/i.test(String(cat||'').trim());
const awardIsAlbumCat=cat=>/^album of the year$/i.test(String(cat||'').trim());
const awardIsVideoCat=cat=>/^best music video$/i.test(String(cat||'').trim());
const awardSlug=name=>String(name||'').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
const awardCanonical=name=>awardAliasMap&&awardAliasMap.get(creditNorm(name))||name;
function awardAliasForSlug(slug){
  if(!awardAliasMap)return null;
  for(const [alias,artist] of awardAliasMap)
    if(awardSlug(alias)===slug)return artist;
  return null;
}
const awardCreditKey=n=>creditNorm(n.item)+'|'+creditNorm(n.artist);
const AWARD_CREDITS_VERSION='20261226-stats-awards';
async function awardFetchCredits(){
  const url=appHref('/data/awards-credits.json')+'?v='+AWARD_CREDITS_VERSION;
  let lastError;
  for(const cache of ['no-cache','reload']){
    try{
      const r=await fetch(url,{cache});
      if(!r.ok)throw Error('HTTP '+r.status);
      const data=await r.json();
      if(!Array.isArray(data.credits)||!Array.isArray(data.albumCredits)||!Array.isArray(data.videoCredits))
        throw Error('Stale awards credits');
      return data;
    }catch(e){lastError=e}
  }
  throw lastError||Error('Awards credits unavailable');
}
function awardLoadCredits(){
  if(awardCreditsMap)return Promise.resolve(awardCreditsMap);
  if(!awardCreditsPromise){
    awardCreditsPromise=awardFetchCredits().then(data=>{
      awardCreditsMap=new Map();awardAlbumCreditsMap=new Map();awardVideoCreditsMap=new Map();awardAliasMap=new Map();
      for(const c of data.credits||[])awardCreditsMap.set(creditNorm(c.title)+'|'+creditNorm(c.artist),c);
      for(const c of data.albumCredits||[])awardAlbumCreditsMap.set(creditNorm(c.title)+'|'+creditNorm(c.artist),c);
      for(const c of data.videoCredits||[])awardVideoCreditsMap.set(creditNorm(c.title)+'|'+creditNorm(c.artist),c);
      for(const a of data.aliases||[])if(a.name&&a.artist)awardAliasMap.set(creditNorm(a.name),a.artist);
      return awardCreditsMap;
    }).catch(e=>{awardCreditsPromise=null;throw e});
  }
  return awardCreditsPromise;
}
const awardCreditsFor=n=>awardCreditsMap?awardCreditsMap.get(awardCreditKey(n))||null:null;
const awardAlbumCreditsFor=n=>awardAlbumCreditsMap?awardAlbumCreditsMap.get(awardCreditKey(n))||null:null;
const awardVideoCreditsFor=n=>awardVideoCreditsMap?awardVideoCreditsMap.get(awardCreditKey(n))||null:null;
/* Every verified credited person (songwriters and producers, songs and
   albums), for credited-only artist pages. */
function awardCreditedPeople(){
  const names=new Map();
  for(const map of [awardCreditsMap,awardAlbumCreditsMap,awardVideoCreditsMap])if(map)
    for(const c of map.values())for(const raw of [...(c.songwriters||[]),...(c.producers||[]),...(c.directors||[])])
      {const name=awardCanonical(raw);
      if(name&&!names.has(creditNorm(name)))names.set(creditNorm(name),name)}
  return [...names.values()];
}
/* People nominated for a Song/Record entry, with their role. Empty when the
   credits are not verified yet. */
function awardNomineePeople(cat,n){
  const album=awardIsAlbumCat(cat),video=awardIsVideoCat(cat);
  if(!album&&!video&&!awardIsSongCat(cat)&&!awardIsRecordCat(cat))return null;
  const c=album?awardAlbumCreditsFor(n):video?awardVideoCreditsFor(n):awardCreditsFor(n);
  const people=new Map();
  const add=(raw,role)=>{const name=awardCanonical(raw);const key=creditNorm(name);if(!key)return;
    if(people.has(key)){if(!people.get(key).role.includes(role))people.get(key).role+=' & '+role}
    else people.set(key,{name,role})};
  if(album){
    /* Album of the Year belongs to the artist and the credited
       songwriters and producers; without verified credits the artist
       still counts and nobody else is guessed. */
    creditedArtists(n.artist).forEach(x=>add(x,'Main Artist'));
    if(n.feature)splitCreditNames(n.feature).forEach(x=>add(x,'Featured Artist'));
    if(c){(c.songwriters||[]).forEach(x=>add(x,'Songwriter'));
      (c.producers||[]).forEach(x=>add(x,'Producer'))}
    return [...people.values()];
  }
  if(video){
    /* Best Music Video belongs to the artist and the credited
       directors; without verified credits the artist still counts. */
    creditedArtists(n.artist).forEach(x=>add(x,'Main Artist'));
    if(n.feature)splitCreditNames(n.feature).forEach(x=>add(x,'Featured Artist'));
    if(c)(c.directors||[]).forEach(x=>add(x,'Director'));
    return [...people.values()];
  }
  if(!c)return [];
  (c.songwriters||[]).forEach(x=>add(x,'Songwriter'));
  if(awardIsRecordCat(cat))(c.producers||[]).forEach(x=>add(x,'Producer'));
  return [...people.values()];
}
function awardCreditLines(cat,n){
  const album=awardIsAlbumCat(cat),video=awardIsVideoCat(cat);
  if(!album&&!video&&!awardIsSongCat(cat)&&!awardIsRecordCat(cat))return '';
  const c=album?awardAlbumCreditsFor(n):video?awardVideoCreditsFor(n):awardCreditsFor(n);
  if(!c||(!(c.songwriters||[]).length&&!(c.producers||[]).length&&!(c.directors||[]).length))
    return '';
  const line=(label,names)=>{
    const seen=new Set(),list=[];
    for(const raw of names||[]){const name=awardCanonical(raw);
      if(!seen.has(creditNorm(name))){seen.add(creditNorm(name));list.push(name)}}
    return list.length?'<div class="aw2-credit-line"><span>'+label+'</span> '+joinCreditNames(list.map(x=>awardLink('/artist/'+awardSlug(x),esc(x))))+'</div>':''};
  if(video)return '<div class="aw2-credits">'+line('Directors',c.directors)+'</div>';
  return '<div class="aw2-credits">'+line('Songwriters',c.songwriters)+
    (album||awardIsRecordCat(cat)?line('Producers',c.producers):'')+'</div>';
}
const awardsPath=()=>cleanPath().replace(/\/+$/,'');
const awardLink=(to,label,cls='')=>'<a class="'+cls+'" data-portal-link="'+to+'" href="'+appHref(to)+'">'+label+'</a>';
const awardArtistLink=name=>joinCreditNames(creditedArtists(name||'Unknown').map(x=>awardLink('/artist/'+awardSlug(x),esc(x))));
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
      await awardLoadCredits();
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
      const add=(raw,role)=>{
        const name=awardCanonical(String(raw||'').trim());if(!name)return;
        const key=creditNorm(name);let a=artists.get(key);
        if(!a){a={name,wins:0,nominations:0,entries:[],seen:new Set()};artists.set(key,a)}
        const unique=[n.year,category,n.item,role].join('|');
        if(a.seen.has(unique))return;
        a.seen.add(unique);a.nominations++;if(n.status==='Winner')a.wins++;
        a.entries.push({...n,role});
      };
      const people=awardNomineePeople(category,n);
      if(people){people.forEach(x=>add(x.name,x.role));continue}
      creditedArtists(n.artist).forEach(x=>add(x,'Main Artist'));
      if(n.feature)splitCreditNames(n.feature).forEach(x=>add(x,'Featured Artist'));
    }
  const list=[...artists.values()].sort((a,b)=>b.nominations-a.nominations||b.wins-a.wins||a.name.localeCompare(b.name));
  awardsArtistsCache={key:editions.map(x=>x.year).join(','),list};
  return list;
}
/* Awards record for one artist, for the artist detail page. Matching is by
   normalized exact name (accents, case and punctuation ignored) against the
   main artist and each featured artist listed in the edition data. Duo and
   group names stay whole: "Chloe x Halle" never credits a solo member, and
   no fuzzy matching is used, so a prize is never attributed by guess. */
function awardForArtist(editions,name){
  const target=creditNorm(awardCanonical(name));
  if(!target)return{wins:0,nominations:0,entries:[]};
  const entries=[],seen=new Set();
  for(const ed of editions||[])for(const [category,nominees] of Object.entries(ed.categories||{}))
    for(const n of nominees){
      const roles=[];
      const people=awardNomineePeople(category,n);
      if(people){const me=people.find(x=>creditNorm(x.name)===target);if(me)roles.push(me.role)}
      else if(creditedArtists(n.artist).some(x=>creditNorm(awardCanonical(x))===target))roles.push('Main Artist');
      else if(n.feature&&splitCreditNames(n.feature).some(x=>creditNorm(awardCanonical(x))===target))roles.push('Featured Artist');
      for(const role of roles){
        const unique=[n.year,category,n.item,role].join('|');
        if(seen.has(unique))continue;
        seen.add(unique);entries.push({...n,category,role});
      }
    }
  entries.sort((a,b)=>b.year-a.year||(a.status===b.status?0:a.status==='Winner'?-1:1)||a.category.localeCompare(b.category));
  return{wins:entries.filter(e=>e.status==='Winner').length,nominations:entries.length,entries};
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
const aw2ArtistLine=n=>awardArtistLink(n.artist)+(n.feature?' feat. '+joinCreditNames(splitCreditNames(n.feature).map(x=>awardArtistLink(x))):'');
/* Credited artists of a nomination: main artist plus featured artists,
   deduplicated, capped at four slices for the split image. */
function awardCreditedArtists(n){
  const names=[...creditedArtists(n.artist),...splitCreditNames(n.feature||'')];
  const seen=new Set(),out=[];
  for(const name of names){const key=creditNorm(name);if(seen.has(key))continue;seen.add(key);out.push(name)}
  return out.slice(0,4);
}
/* Split image: one equal slice per credited artist, side by side, center
   cropped. A single artist keeps the full image. Each slice hydrates on its
   own and keeps the icon fallback if a photo is missing. */
function awardSplitSlices(names,icon){
  return names.map(name=>'<span class="aw-split-slice" data-portal-image data-kind="artist" data-name="'+escAttr(name)+'" data-artist="'+escAttr(name)+'"><i class="fas '+icon+'" aria-hidden="true"></i></span>').join('');
}
function aw2Card(cat,n){
  const kind=aw2Kind(cat,n),winner=n.status==='Winner',credited=awardCreditedArtists(n);
  const video=awardIsVideoCat(cat)?awardVideoCreditsFor(n):null;
  const thumb=video&&/^[A-Za-z0-9_-]{11}$/.test(video.videoId||'')
    ?'<img class="aw2-video-thumb" src="https://i.ytimg.com/vi/'+video.videoId+'/mqdefault.jpg" alt="Video thumbnail for '+escAttr(n.item)+' by '+escAttr(n.artist)+'" loading="lazy" decoding="async" onerror="this.remove()">':'';
  const media=credited.length>1&&!thumb
    ?'<div class="aw2-img aw-split" role="img" aria-label="Photos of '+escAttr(credited.join(' and '))+'">'+awardSplitSlices(credited,'fa-user')+'</div>'
    :'<div class="aw2-img" data-portal-image data-kind="'+kind+'" data-name="'+escAttr(n.item||n.artist)+'" data-artist="'+escAttr(n.artist)+'"><i class="fas '+(kind==='artist'?'fa-user':kind==='album'?'fa-compact-disc':'fa-music')+'" aria-hidden="true"></i></div>';
  return '<article class="aw2-card"><div class="aw2-media'+(thumb?' aw2-media-video':'')+'">'+media+thumb+
    (winner?'<div class="aw2-winner">WINNER</div>':'')+'</div>'+
    (n.item?'<div class="aw2-title">&quot;'+esc(n.item)+'&quot;</div><div class="aw2-artist">'+aw2ArtistLine(n)+'</div>'
           :'<div class="aw2-title aw2-title-artist">'+aw2ArtistLine(n)+'</div>')+awardCreditLines(cat,n)+'</article>';
}
function aw2Edition(data){
  const cats=(data.order.length?data.order:Object.keys(data.categories)).filter(cat=>(data.categories[cat]||[]).length);
  const sections=cats.map(cat=>'<section class="aw2-category" id="aw2-cat-'+awardSlug(cat)+'"><h2>'+esc(cat)+'</h2><div class="aw2-grid">'+
    data.categories[cat].map(n=>aw2Card(cat,n)).join('')+'</div></section>').join('');
  const hasWinners=cats.some(cat=>data.categories[cat].some(n=>n.status==='Winner'));
  if(!hasWinners)return sections;
  const rows=cats.map(cat=>{
    const w=data.categories[cat].find(n=>n.status==='Winner')||data.categories[cat][0];
    return '<div class="aw2-winner-row"><div class="aw2-winner-cat">'+esc(cat)+'</div><div class="aw2-winner-artist">'+aw2ArtistLine(w)+'</div>'+
      '<div class="aw2-winner-work">'+(w.item?'&quot;'+esc(w.item)+'&quot;':esc(formatArtistCredit(w.artist)))+awardCreditLines(cat,w)+'</div>'+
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
/* Awards record categories for the Stats Awards tab. Every number derives
   from the edition data plus the verified credits, with the same counting
   as the artist pages: one nomination per credited person per category
   entry, roles merged, aliases resolved to the artist name. Song of the
   Year counts songwriters, Record of the Year songwriters and producers,
   Album of the Year and Best Music Video the artist plus the credited
   songwriters, producers and directors. */
function awardStatsCategories(all){
  const artists=awardArtists(all);
  const editions=[...all].sort((a,b)=>a.year-b.year);
  const years=editions.map(ed=>ed.year);
  const personHref=name=>'/artist/'+awardSlug(name);
  const plural=(n,one,many)=>n===1?one:many;
  const byValue=(a,b)=>b.value-a.value||(b.tie||0)-(a.tie||0)||String(a.name).localeCompare(String(b.name));
  const person=(a,value,unit,details,valueNote,tie)=>({name:a.name,artist:a.name,kind:'artist',href:personHref(a.name),value,unit,details,valueNote,tie});
  /* People ranked by nominations or wins, optionally within one role or
     one category. The other total rides along as context. */
  const peopleRank=(metric,predicate)=>{
    const rows=[];
    for(const a of artists){
      let noms=0,wins=0;
      for(const e of a.entries){
        if(predicate&&!predicate(e))continue;
        noms++;if(e.status==='Winner')wins++;
      }
      const value=metric==='wins'?wins:noms;
      if(value>0)rows.push(person(a,value,plural(value,metric==='wins'?'win':'nomination',metric==='wins'?'wins':'nominations'),
        '',metric==='wins'?noms+' '+plural(noms,'nomination','nominations'):wins+' '+plural(wins,'win','wins'),
        metric==='wins'?noms:wins));
    }
    return rows.sort(byValue);
  };
  const roleRank=(role,metric)=>peopleRank(metric,e=>String(e.role||'').split(' & ').includes(role));
  const categoryRank=(category,metric)=>peopleRank(metric,e=>e.category===category);
  /* People ranked by their best single edition. */
  const editionRank=(metric)=>{
    const rows=[];
    for(const a of artists){
      const perYear=new Map();
      for(const e of a.entries){
        if(!perYear.has(e.year))perYear.set(e.year,{noms:0,wins:0});
        const y=perYear.get(e.year);y.noms++;if(e.status==='Winner')y.wins++;
      }
      let best=null;
      for(const [year,y] of perYear){
        const value=metric==='wins'?y.wins:y.noms,tie=metric==='wins'?y.noms:y.wins;
        if(!best||value>best.value||(value===best.value&&(tie>best.tie||(tie===best.tie&&year>best.year))))
          best={year,value,tie,noms:y.noms,wins:y.wins};
      }
      if(best&&best.value>0)rows.push(person(a,best.value,plural(best.value,metric==='wins'?'win':'nomination',metric==='wins'?'wins':'nominations'),
        best.year+' edition',metric==='wins'?best.noms+' '+plural(best.noms,'nomination','nominations')+' that edition':best.wins+' '+plural(best.wins,'win','wins')+' that edition',best.tie));
    }
    return rows.sort(byValue);
  };
  const yearsOf=(a,predicate)=>[...new Set(a.entries.filter(e=>!predicate||predicate(e)).map(e=>e.year))].sort((x,y)=>x-y);
  const editionsRank=()=>{
    const rows=[];
    for(const a of artists){
      const ys=yearsOf(a);
      if(ys.length)rows.push(person(a,ys.length,plural(ys.length,'edition','editions'),
        ys.join(', '),a.wins+' '+plural(a.wins,'win','wins')+' · '+a.nominations+' '+plural(a.nominations,'nomination','nominations'),a.nominations));
    }
    return rows.sort(byValue);
  };
  const spanRank=()=>{
    const rows=[];
    for(const a of artists){
      const ys=yearsOf(a);if(ys.length<2)continue;
      const span=ys[ys.length-1]-ys[0]+1;
      rows.push(person(a,span,'editions span',ys[0]+'–'+ys[ys.length-1],
        ys.length+' '+plural(ys.length,'edition','editions')+' nominated',ys.length));
    }
    return rows.sort(byValue);
  };
  const streakRank=(metric)=>{
    const rows=[];
    for(const a of artists){
      const ys=new Set(yearsOf(a,metric==='wins'?e=>e.status==='Winner':null));
      let best=0,bestStart=0,run=0,runStart=0;
      for(const year of years){
        if(ys.has(year)){if(!run)runStart=year;run++;if(run>best){best=run;bestStart=runStart}}
        else run=0;
      }
      if(best>=2)rows.push(person(a,best,'editions in a row',bestStart+'–'+(bestStart+best-1),
        metric==='wins'?'with a win every edition':'nominated every edition',a.nominations));
    }
    return rows.sort(byValue);
  };
  const categoriesRank=()=>{
    const rows=[];
    for(const a of artists){
      const cats=[...new Set(a.entries.map(e=>e.category))];
      if(cats.length>=2)rows.push(person(a,cats.length,'categories',cats.sort().join(', '),
        a.nominations+' '+plural(a.nominations,'nomination','nominations'),a.nominations));
    }
    return rows.sort(byValue);
  };
  /* Best single category for each person, and every person/category pair
     is one row so the full ranking is searchable. */
  const singleCategoryRank=(metric)=>{
    const rows=[];
    for(const a of artists){
      const perCat=new Map();
      for(const e of a.entries){
        if(!perCat.has(e.category))perCat.set(e.category,{noms:0,wins:0,years:new Set(),winYears:new Set()});
        const c=perCat.get(e.category);c.noms++;c.years.add(e.year);
        if(e.status==='Winner'){c.wins++;c.winYears.add(e.year)}
      }
      for(const [category,c] of perCat){
        const value=metric==='wins'?c.wins:c.noms;
        const years=[...(metric==='wins'?c.winYears:c.years)].sort((x,y)=>x-y);
        const editions=years.length===1?String(years[0])
          :years.length+' editions';
        if(value>=(metric==='wins'?1:2))
          rows.push(person(a,value,plural(value,metric==='wins'?'win':'nomination',metric==='wins'?'wins':'nominations'),
            category,(metric==='wins'?c.noms+' '+plural(c.noms,'nomination','nominations'):c.wins+' '+plural(c.wins,'win','wins'))+' · '+editions,
            metric==='wins'?c.noms:c.wins));
      }
    }
    return rows.sort(byValue);
  };
  const debutRank=()=>{
    const rows=[];
    for(const a of artists){
      const first=Math.min(...a.entries.map(e=>e.year));
      const debut=a.entries.filter(e=>e.year===first);
      const wins=debut.filter(e=>e.status==='Winner').length;
      rows.push(person(a,debut.length,plural(debut.length,'nomination','nominations'),
        'First edition: '+first,wins+' '+plural(wins,'win','wins')+' on debut',wins));
    }
    return rows.sort(byValue);
  };
  const generalFieldRank=()=>{
    const field=['Album of the Year','Song of the Year','Record of the Year'];
    const rows=[];
    for(const a of artists){
      const perYear=new Map();
      for(const e of a.entries){
        if(e.status!=='Winner'||!field.includes(e.category))continue;
        if(!perYear.has(e.year))perYear.set(e.year,new Set());
        perYear.get(e.year).add(e.category);
      }
      for(const [year,cats] of perYear)
        if(cats.size>=2)rows.push(person(a,cats.size,'general field wins',year+' edition',
          [...cats].sort().join(' · '),year));
    }
    return rows.sort(byValue);
  };
  /* Works ranked by nominations or wins inside one edition. */
  const workRank=(metric)=>{
    const works=new Map();
    for(const ed of editions)for(const [category,nominees] of Object.entries(ed.categories))
      for(const n of nominees){
        if(!n.item)continue;
        /* An album and a song with the same title are different works. */
        const album=/album/i.test(category);
        const key=[ed.year,album?'album':'song',creditNorm(n.item),creditNorm(n.artist)].join('|');
        if(!works.has(key))works.set(key,{name:n.item,artist:n.artist,year:ed.year,noms:0,wins:0,cats:[],album});
        const w=works.get(key);w.noms++;if(n.status==='Winner')w.wins++;
        if(!w.cats.includes(category))w.cats.push(category);
      }
    const rows=[];
    for(const w of works.values()){
      const value=metric==='wins'?w.wins:w.noms;
      if(value<2)continue;
      rows.push({name:w.name,artist:w.artist,kind:w.album?'album':'song',href:null,value,
        unit:plural(value,metric==='wins'?'win':'nomination',metric==='wins'?'wins':'nominations'),
        details:w.year+' · '+w.cats.join(', '),
        valueNote:metric==='wins'?w.noms+' '+plural(w.noms,'nomination','nominations'):w.wins+' '+plural(w.wins,'win','wins'),
        tie:metric==='wins'?w.noms:w.wins});
    }
    return rows.sort(byValue);
  };
  const firstYearOf=new Map();
  for(const a of artists)firstYearOf.set(creditNorm(a.name),Math.min(...a.entries.map(e=>e.year)));
  const editionRows=(metric)=>{
    const rows=editions.map(ed=>{
      const nominees=Object.values(ed.categories).flat();
      const winners=nominees.filter(n=>n.status==='Winner').length;
      const categories=Object.keys(ed.categories).length;
      let value,unit,details,valueNote;
      if(metric==='nominations'){value=nominees.length;unit='nominations';
        details=categories+' categories';valueNote=winners?winners+' winners':'Winners to be announced'}
      else if(metric==='winners'){value=winners;unit='winners';
        details=categories+' categories';valueNote=nominees.length+' nominations'}
      else{value=artists.filter(a=>firstYearOf.get(creditNorm(a.name))===ed.year).length;
        unit='first-time nominees';details=nominees.length+' nominations that edition';
        valueNote=categories+' categories'}
      return{name:ed.year+' Edition',artist:'',kind:'edition',href:'/awards/'+ed.year,
        value,unit,details,valueNote,tie:ed.year};
    });
    return rows.sort(byValue);
  };
  const cat=(group,title,icon,records)=>({group,title,icon,records});
  const categories=[
    cat('General','Most Nominations','fa-list',peopleRank('nominations')),
    cat('General','Most Wins','fa-trophy',peopleRank('wins')),
    cat('General','Most Nominations in a Single Edition','fa-calendar-days',editionRank('nominations')),
    cat('General','Most Wins in a Single Edition','fa-crown',editionRank('wins')),
    cat('General','Most Editions Nominated','fa-layer-group',editionsRank()),
    cat('General','Longest Nomination Span','fa-clock',spanRank()),
    cat('General','Most Consecutive Editions Nominated','fa-link',streakRank('nominations')),
    cat('General','Most Consecutive Editions Winning','fa-fire',streakRank('wins')),
    cat('General','Most Categories Nominated In','fa-shapes',categoriesRank()),
    cat('General','Most Nominations in a Single Category','fa-medal',singleCategoryRank('nominations')),
    cat('General','Most Wins in a Single Category','fa-medal',singleCategoryRank('wins')),
    cat('General','Biggest Debut Edition','fa-rocket',debutRank()),
    cat('Roles','Songwriters With Most Nominations','fa-pen',roleRank('Songwriter','nominations')),
    cat('Roles','Songwriters With Most Wins','fa-pen',roleRank('Songwriter','wins')),
    cat('Roles','Producers With Most Nominations','fa-sliders',roleRank('Producer','nominations')),
    cat('Roles','Producers With Most Wins','fa-sliders',roleRank('Producer','wins')),
    cat('Roles','Directors With Most Nominations','fa-clapperboard',roleRank('Director','nominations')),
    cat('Roles','Directors With Most Wins','fa-clapperboard',roleRank('Director','wins')),
    cat('Roles','Featured Artists With Most Nominations','fa-user-plus',roleRank('Featured Artist','nominations')),
    cat('Roles','Featured Artists With Most Wins','fa-user-plus',roleRank('Featured Artist','wins')),
    cat('General Field','Album of the Year: Most Nominations','fa-compact-disc',categoryRank('Album of the Year','nominations')),
    cat('General Field','Album of the Year: Most Wins','fa-compact-disc',categoryRank('Album of the Year','wins')),
    cat('General Field','Song of the Year: Most Nominations','fa-music',categoryRank('Song of the Year','nominations')),
    cat('General Field','Song of the Year: Most Wins','fa-music',categoryRank('Song of the Year','wins')),
    cat('General Field','Record of the Year: Most Nominations','fa-record-vinyl',categoryRank('Record of the Year','nominations')),
    cat('General Field','Record of the Year: Most Wins','fa-record-vinyl',categoryRank('Record of the Year','wins')),
    cat('General Field','Best Music Video: Most Nominations','fa-video',categoryRank('Best Music Video','nominations')),
    cat('General Field','Best Music Video: Most Wins','fa-video',categoryRank('Best Music Video','wins')),
    cat('General Field','Artist of the Year: Most Nominations','fa-star',categoryRank('Artist of the Year','nominations')),
    cat('General Field','Artist of the Year: Most Wins','fa-star',categoryRank('Artist of the Year','wins')),
    cat('General Field','General Field Wins in a Single Edition','fa-crown',generalFieldRank()),
    cat('Works & Editions','Most Nominations for a Single Work','fa-layer-group',workRank('nominations')),
    cat('Works & Editions','Most Wins for a Single Work','fa-trophy',workRank('wins')),
    cat('Works & Editions','Nominations by Edition','fa-calendar-days',editionRows('nominations')),
    cat('Works & Editions','First-Time Nominees by Edition','fa-seedling',editionRows('first')),
    cat('Works & Editions','Winners by Edition','fa-trophy',editionRows('winners'))
  ];
  const nominations=editions.reduce((sum,ed)=>sum+Object.values(ed.categories).flat().length,0);
  const summary={editions:editions.length,firstYear:years[0],lastYear:years[years.length-1],
    nominations,people:artists.length};
  return{categories,summary};
}
function awardStatsView(all){
  const artists=awardArtists(all);
  const mostWins=[...artists].sort((a,b)=>b.wins-a.wins||b.nominations-a.nominations).slice(0,10);
  const mostNoms=[...artists].slice(0,10);
  const totalWins=artists.reduce((sum,a)=>sum+a.wins,0),totalNoms=artists.reduce((sum,a)=>sum+a.nominations,0);
  const ranked=(arr)=>'<div class="aw-rank-list">'+arr.map((a,i)=>
    awardLink('/artist/'+awardSlug(a.name),'<b class="aw-rank-number">'+(i+1)+'</b><span class="aw-rank-name">'+esc(a.name)+'</span><small>'+a.wins+' wins · '+a.nominations+' noms</small>','aw-rank-row')).join('')+'</div>';
  return awardHeading('Award Statistics')+'<div class="aw-stat-cards">'+[[artists.length,'Total Artists'],[totalWins,'Total Wins'],[totalNoms,'Total Nominations']].map(x=>
    '<div><strong>'+x[0].toLocaleString('en-US')+'</strong><span>'+x[1]+'</span></div>').join('')+'</div><div class="aw-stat-lists"><section><h3><i class="fas fa-trophy"></i> Most Wins</h3>'+ranked(mostWins)+'</section><section><h3><i class="fas fa-list"></i> Most Nominations</h3>'+ranked(mostNoms)+'</section></div><div class="dc-awards-all" style="display:flex;justify-content:center;margin-top:24px">'+awardLink('/stats?tab=awards','All Awards records <i class="fas fa-arrow-right"></i>','aw-back')+'</div>';
}
function awardAbout(){
  return awardHeading('About Daegon Awards')+'<div class="aw-about"><h3>Our Mission</h3><p>The Daegon Awards were established to recognize and celebrate exceptional talent in the music industry. Our goal is to honor artists, producers, and contributors who have made significant impacts through their creative work.</p><h3>Song, Record and Album of the Year</h3><p>In Song of the Year the nominees are the songwriters. In Record of the Year the nominees are the songwriters and producers. Album of the Year lists the album songwriters and producers alongside the artist, and Best Music Video credits the directors alongside the artist. This credit rule applies to every edition, and verified credits are listed with each nomination. A credited real name or spelling variant counts under the artist name. Credited songwriters, producers and directors have their own artist page, with an Awards tab even when they have no chart entries.</p><h3>Selection Process</h3><p>Nominees and winners are documented in the official Daegon Awards editions. Consult the source sheets for the recorded results.</p><h3>Data Source</h3><p>All award data is sourced from publicly available Google Sheets that document the nominations and winners for each edition of the Daegon Awards from 2017 to 2026.</p><a class="aw-back" href="https://docs.google.com/spreadsheets/d/'+AWARD_SHEET+'" target="_blank" rel="noopener noreferrer"><i class="fas fa-external-link-alt"></i> View Data Source</a></div>';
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
    const data=main?(await Promise.all([awardEdition(editionYear),awardLoadCredits()]))[0]:await awardAll();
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

