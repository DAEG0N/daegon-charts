/* Daegon portal module: Chart Beat editorial route.
   Classic script, loaded in order after chart-app.js; top-level names are
   shared across portal modules. See assets/portal/README.md. */
'use strict';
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
// Beat hero: animated ghost contained behind the title only, subtitle clear
// below it (same pattern as the home hero). Tabs are compact side-by-side
// with a sliding indicator; the previous tab rect is kept so the indicator
// glides across the re-render when switching charts.
let beatTabPrevRect=null;
function beatHero(){
  const ghost=Array.from({length:6},()=>'<span>Chart Beat</span>').join('');
  return '<div class="beat-hero"><div class="beat-hero-ghost" aria-hidden="true"><div class="beat-hero-ghost-track">'+ghost+'</div></div><h1>Chart Beat</h1><p>Stories, analysis and insights from the charts</p></div>';
}
function positionBeatTabsIndicator(animateFromPrev){
  const nav=portalEl.querySelector('.beat-ref-tabs');
  if(!nav)return;
  const active=nav.querySelector('a.active');
  const indicator=nav.querySelector('.beat-tabs-indicator');
  if(!active||!indicator)return;
  const place=(left,width)=>{
    indicator.style.width=width+'px';
    indicator.style.transform='translateX('+left+'px)';
  };
  const left=active.offsetLeft,width=active.offsetWidth;
  if(animateFromPrev&&beatTabPrevRect){
    const prev=beatTabPrevRect;beatTabPrevRect=null;
    indicator.style.transition='none';
    place(prev.left,prev.width);
    requestAnimationFrame(()=>requestAnimationFrame(()=>{
      indicator.style.transition='';
      place(left,width);
    }));
  }else{
    beatTabPrevRect=null;
    place(left,width);
  }
  active.scrollIntoView({block:'nearest',inline:'nearest'});
}
// Prepared editorial JSON is the only publication source. No runtime text generation.
const chartBeatCache=new Map();
let chartBeatBundlePromise=null;
function loadChartBeatBundle(){
  if(chartBeatBundlePromise)return chartBeatBundlePromise;
  chartBeatBundlePromise=(async()=>{
    const response=await fetch(appHref('/data/chart-beat-editorial.json'),{cache:'default'});
    if(!response.ok)throw new Error('Published Chart Beat articles unavailable (HTTP '+response.status+')');
    const prepared=await response.json();
    if(!prepared||typeof prepared.posts!=='object')throw new Error('Invalid Chart Beat editorial data');
    return prepared;
  })();
  chartBeatBundlePromise.catch(()=>{chartBeatBundlePromise=null});
  return chartBeatBundlePromise;
}
// Same deterministic article path the generator writes statically
// (scripts/build-chart-beat.mjs beatArticlePath): date + headline slug.
function beatArticlePath(blog,post){
  const iso=(()=>{const m=String(post?.date||'').match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    return m?m[3]+'-'+m[2].padStart(2,'0')+'-'+m[1].padStart(2,'0'):'undated';})();
  let slug=slugify(post?.title||'');
  if(slug.length>72)slug=slug.slice(0,72).replace(/-[^-]*$/,'');
  return '/chart-beat/'+blog+'/'+iso+'-'+(slug||'chart-beat-story')+'/';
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
      portalEl.innerHTML=shellHtml('<div class="beat-ref-page">'+beatHero()+'<div class="beat-ref-loading">Loading articles…</div></div>');
    }
    setMeta('Chart Beat','Stories, analysis and insights from the charts.','/chart-beat');
    let posts;
    try{posts=await loadChartBeatPosts(active)}
    catch(error){
      if(serial!==sequence)return;
      if(routeStamp!==routeEpoch)return;
      portalEl.innerHTML=shellHtml('<div class="beat-ref-page">'+beatHero()+'<div class="portal-empty">Unable to load Chart Beat articles. '+esc(error.message||'')+' <button type="button" id="beatRetry">Try again</button></div></div>');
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
    const sortedYears=[...years].sort((a,b)=>Number(b[0])-Number(a[0]));
    const archive='<aside class="beat-ref-archive"><div class="beat-ref-archive-row"><h2>Archive</h2><button type="button" data-beat-all class="'+(!selectedYear?'active':'')+'">All articles</button>'+
      sortedYears.map(([year])=>'<button type="button" data-beat-year="'+escAttr(year)+'" aria-expanded="'+openYears.has(year)+'"><span>'+esc(year)+'</span><i class="fas fa-chevron-'+(openYears.has(year)?'up':'down')+'"></i></button>').join('')+'</div>'+
      sortedYears.filter(([year])=>openYears.has(year)).map(([year,months])=>'<div class="beat-ref-months" aria-label="Archive '+escAttr(year)+'">'+[...months].map(([month,items])=>'<button type="button" data-beat-month="'+escAttr(year+'|'+month)+'" class="'+(selectedYear===year&&selectedMonth===month?'active':'')+'">'+esc(month)+' <span>('+items.length+')</span></button>').join('')+'</div>').join('')+'</aside>';
    const article=(p)=>{
      const photo=chartBeatDeezerImage(p.artist,'article');
      const formattedText=beatParagraphs(p.text);
      const artist=p.artist?'<div class="beat-ref-artist-credit"><i class="fas fa-user"></i> '+artistLink(p.artist)+'</div>':'';
      const related=String(p.chartLink||'').trim();
      const validRelated=/^https:\/\//i.test(related)||/^\/chart\//i.test(related);
      const chartHref=validRelated?(related.startsWith('/')?appHref(related):related):'';
      const internalRelated=chartHref.startsWith('/');
      const relatedLink=chartHref?'<a class="beat-ref-related" href="'+escAttr(chartHref)+'" '+(internalRelated?'data-portal-link="'+escAttr(related)+'"':'target="_blank" rel="noopener noreferrer"')+'><i class="fas fa-chart-bar"></i> View the related weekly chart</a>':'';
      const articleHref=appHref(beatArticlePath(active,p));
      return '<article class="beat-ref-article">'+photo+'<div class="beat-ref-date">'+esc(p.date)+'</div><h2><a href="'+escAttr(articleHref)+'">'+esc(p.title)+'</a></h2>'+(p.subtitle?'<p class="beat-ref-deck">'+esc(p.subtitle)+'</p>':'')+artist+'<div class="beat-ref-text">'+formattedText+'</div>'+
        '<a class="beat-ref-related" href="'+escAttr(articleHref)+'"><i class="fas fa-share-nodes"></i> Open article page</a>'+relatedLink+'</article>';
    };
    const backToArticles=requestedArticle?'<a class="beat-ref-related" href="'+appHref('/chart-beat/'+active)+'" data-portal-link="/chart-beat/'+active+'">← All '+esc(config.title)+' articles</a>':'';
    const tabs='<nav class="beat-ref-tabs" aria-label="Chart Beat categories">'+Object.entries(CHART_BEAT_BLOGS).map(([key,c])=>'<a href="'+appHref('/chart-beat/'+key)+'" data-beat-blog="'+key+'" class="'+(key===active?'active':'')+'" '+(key===active?'aria-current="page"':'')+'>'+esc(c.title)+'</a>').join('')+'<span class="beat-tabs-indicator" aria-hidden="true"></span></nav>';
    if(routeStamp!==routeEpoch)return;
    portalEl.innerHTML=shellHtml('<div class="beat-ref-page">'+beatHero()+tabs+archive+backToArticles+'<div class="beat-ref-layout"><main class="beat-ref-articles">'+(activePosts.length?activePosts.slice(0,visibleCount).map(article).join('')+(activePosts.length>visibleCount?'<button class="beat-ref-more" id="beatMore" type="button">Load more articles ('+(activePosts.length-visibleCount)+' remaining)</button>':''):'<div class="portal-empty">No posts yet.</div>')+'</main></div></div>');
    setMeta(config.title+' - Chart Beat','Stories, analysis and insights from the charts.','/chart-beat/'+active);
    bindLinks();
    positionBeatTabsIndicator(true);
    const more=document.getElementById('beatMore');
    if(more)more.onclick=()=>{visibleCount+=12;render()};
    portalEl.querySelectorAll('[data-beat-blog]').forEach(el=>el.onclick=e=>{
      e.preventDefault();
      if(active===el.dataset.beatBlog)return;
      const currentTab=portalEl.querySelector('.beat-ref-tabs a.active');
      if(currentTab)beatTabPrevRect={left:currentTab.offsetLeft,width:currentTab.offsetWidth};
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



