/* Daegon portal module: Home and catalog routes (songs, albums, artists).
   Classic script, loaded in order after chart-app.js; top-level names are
   shared across portal modules. See assets/portal/README.md. */
'use strict';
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
      '<div class="ref-top-grid dc-carousel" role="region" aria-label="Top charts, scroll sideways">'+entries.map(e=>'<div class="ref-top-card"><div class="ref-top-art">'+refThumb(e,cfg.kind)+'<div class="ref-rank-badge">'+e.position+'</div></div><div class="ref-top-copy"><div class="ref-top-title">'+entityLink(e,cfg.kind)+'</div>'+(cfg.kind!=='artist'?'<div class="ref-top-sub">'+artistLink(e.artist)+'</div>':'')+'</div></div>').join('')+'</div></section>';
  };

  const numberOnes=(pending=false)=>'<section class="ref-home-section"><div class="ref-section-banner"><span>No. 1 This Week</span><a href="'+appHref('/number-ones')+'" data-portal-link="/number-ones">View All <i class="fas fa-arrow-right"></i></a></div><div class="ref-home-no1-grid">'+
    no1s().filter(x=>x.e).map(x=>'<div class="ref-home-no1"><div class="ref-home-no1-body">'+refThumb(x.e,charts[x.id].kind)+'<div><div class="ref-no1-chart">'+esc(charts[x.id].title)+'</div><div class="ref-no1-title">'+entityLink(x.e,charts[x.id].kind)+'</div>'+(charts[x.id].kind!=='artist'?'<div class="ref-no1-artist">'+artistLink(x.e.artist)+'</div>':'')+'</div></div><a href="'+appHref(chartPath(x.id,x.date))+'" class="ref-no1-view">View Chart →</a></div>').join('')+
    '</div>'+(pending?'<p class="portal-empty" role="status">Loading more chart leaders…</p>':'')+'</section>';

  const first='<section class="ref-home-section"><div class="ref-section-banner"><span>First-Timers</span><a href="'+appHref('/artists')+'" data-portal-link="/artists">View All <i class="fas fa-arrow-right"></i></a></div><div class="ref-first-grid dc-carousel" role="region" aria-label="First-timers, scroll sideways">'+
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
  const beatHead='<div class="dc-beat-head"><div><h2>Chart Beat</h2><p>Latest chart stories</p></div><a href="'+appHref('/chart-beat')+'" data-portal-link="/chart-beat">More</a></div>';
  const ago=post=>{
    const days=Math.floor((Date.now()-beatTimestamp(post.date))/86400000);
    return days>=1?days+(days===1?' day ago':' days ago'):fmtDate(new Date(beatTimestamp(post.date)).toISOString().slice(0,10));
  };
  const withPost=featuredBeat.filter(x=>x.post);
  if(!withPost.length){
    return '<section class="ref-home-section dc-beat-section">'+beatHead+
      (featuredBeat.length?featuredBeat.map(({label,date})=>
        '<div class="ref-beat-card ref-beat-pending"><div class="ref-beat-copy"><div class="ref-no1-chart">'+esc(label)+'</div><div class="ref-beat-title">Latest chart edition: '+esc(fmtDate(date))+'</div><div class="ref-beat-deck">Editorial article in preparation. Previous stories remain in the Chart Beat archive.</div></div></div>').join('')
        :'<p class="portal-empty">No published articles yet.</p>')+'</section>';
  }
  const lead=withPost[0],rest=withPost.slice(1);
  const leadTarget='/chart-beat/'+lead.blog+'?article='+encodeURIComponent(String(lead.post.key));
  return '<section class="ref-home-section dc-beat-section">'+beatHead+
    '<a href="'+appHref(leadTarget)+'" data-portal-link="'+escAttr(leadTarget)+'" class="dc-beat-lead">'+
      '<div class="dc-beat-lead-art">'+chartBeatDeezerImage(lead.post.artist,'home')+'</div>'+
      '<div class="ref-no1-chart">'+esc(lead.label)+'</div>'+
      '<h3>'+esc(lead.post.title)+'</h3>'+
      '<div class="dc-beat-ago">'+esc(ago(lead.post))+'</div></a>'+
    (rest.length?'<div class="dc-beat-rest">'+rest.map(({blog,label,post})=>{
      const target='/chart-beat/'+blog+'?article='+encodeURIComponent(String(post.key));
      return '<a href="'+appHref(target)+'" data-portal-link="'+escAttr(target)+'" class="dc-beat-row">'+
        '<div class="dc-beat-row-art">'+chartBeatDeezerImage(post.artist,'home')+'</div>'+
        '<div><div class="ref-no1-chart">'+esc(label)+'</div><div class="dc-beat-row-title">'+esc(post.title)+'</div>'+
        '<div class="dc-beat-ago">'+esc(ago(post))+'</div></div></a>';
    }).join('')+'</div>':'')+'</section>';
  };

  const socialLinks=(cls)=>'<div class="'+cls+'">'+
    [['Instagram','https://www.instagram.com/daegoncharts','fab fa-instagram'],
     ['Twitter','https://twitter.com/daegoncharts','fab fa-twitter'],
     ['YouTube','https://www.youtube.com/@daegoncharts','fab fa-youtube']]
    .map(([name,url,icon])=>'<a href="'+url+'" target="_blank" rel="noopener" aria-label="Daegon Charts on '+name+'"><i class="'+icon+'" aria-hidden="true"></i><span>'+name+' <span class="dc-social-handle">@daegoncharts</span></span></a>').join('')+'</div>';
  const ghost=Array.from({length:6},()=>'<span>Daegon Charts</span>').join('');
  const weekLabel=latestDate?new Date(latestDate+'T00:00:00Z').toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'}):'';
  const main='<div class="ref-home-hero dc-home-hero"><div class="dc-home-ghost" aria-hidden="true"><div class="dc-home-ghost-track">'+ghost+'</div></div><h1>Daegon Charts</h1>'+socialLinks('dc-home-social')+'</div>'+
    '<div class="dc-week-bar"><span>Week of '+esc(weekLabel)+'</span><details class="dc-all-charts"><summary>All Charts</summary><div class="dc-all-charts-menu">'+
      ids.map(id=>'<a href="'+appHref(chartPath(id,latest(id).date||latestDate))+'">'+esc(charts[id].title)+'</a>').join('')+
    '</div></details></div>'+
    '<div id="dcHomeLeaders">'+numberOnes(true)+'</div>'+
    '<div id="refTopCharts">'+topSection('songs')+'</div>'+
    yec2026Promo('Explore 2026')+
    '<div class="dc-home-promos">'+
      '<a class="dc-home-promo" href="'+appHref('/awards/2026')+'" data-portal-link="/awards/2026"><small>Daegon Awards 2026</small><strong>105 nominees</strong><span>19 categories, winners to be announced.</span></a>'+
      '<a class="dc-home-promo" href="'+appHref('/building/')+'"><small>Building Chart</small><strong>Week of Jan 2, 2027</strong><span>The next chart week, forming live.</span></a>'+
    '</div>'+
    first+
    '<section class="ref-home-section dc-on-week-section"><div class="ref-section-banner"><span>On This Week</span></div><div id="refOnThisWeek"></div></section>'+
    '<div id="dcHomeBeat"><section class="ref-home-section dc-beat-section"><div class="dc-beat-head"><div><h2>Chart Beat</h2><p>Latest chart stories</p></div><a href="'+appHref('/chart-beat')+'">More</a></div><p class="portal-empty" role="status">Loading articles…</p></section></div>'+
    '<details class="dc-home-about"><summary><span>About this section</span><span class="dc-home-about-plus" aria-hidden="true">+</span></summary>'+
      '<h2>An independent weekly music chart and historical archive</h2>'+
      '<p>Daegon Charts follows songs, albums and artists week by week, preserving movement, peaks, weeks charted and long-term chart runs in one continuous archive. The main rankings are original Daegon Charts outputs rather than copies of a commercial chart.</p>'+
      '<p>Beyond the current week, the site generates year-end and all-time rankings from the underlying weekly history. That means the archive can be explored from several angles while keeping the same underlying chart record.</p>'+
      '<div class="editorial-links"><a href="'+appHref('/methodology')+'">Read the methodology <i class="fas fa-arrow-right"></i></a><a href="'+appHref('/about')+'">About the project <i class="fas fa-arrow-right"></i></a></div>'+
    '</details>'+
    '<a href="'+appHref('/chart-battle')+'" data-portal-link="/chart-battle" class="ref-battle-float dc-battle-quiet"><span>VS</span><div><small>Mini-Game</small><strong>Play Chart Battle</strong></div></a>'+
    socialLinks('dc-home-social dc-home-social-footer');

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
      if(routeStamp===routeEpoch&&beatNode.isConnected)beatNode.innerHTML='<section class="ref-home-section dc-beat-section"><div class="dc-beat-head"><div><h2>Chart Beat</h2><p>Latest chart stories</p></div><a href="'+appHref('/chart-beat')+'">More</a></div><p class="portal-empty">Articles temporarily unavailable.</p></section>';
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
      on.innerHTML='<div class="dc-on-week"><div class="ref-year-scroll">'+years.map(y=>'<button data-on-year="'+y+'" class="'+(y===selected?'active':'')+'">'+y+'</button>').join('')+'</div><div class="ref-on-list">'+items.filter(x=>x.e).map(x=>'<div class="ref-on-item">'+refThumb(x.e,charts[x.id].kind)+'<div><div class="ref-no1-chart">'+esc(charts[x.id].title)+'</div><div class="ref-on-title">'+entityLink(x.e,charts[x.id].kind)+'</div>'+(charts[x.id].kind!=='artist'?'<div class="ref-on-artist">'+artistLink(x.e.artist)+'</div>':'')+'</div></div>').join('')+'</div><a class="ref-on-view" href="'+appHref(chartPath(destination.id,destination.date))+'">View Full Chart <i class="fas fa-arrow-right"></i></a></div>';
      bindLinks();hydratePortalImages();on.querySelectorAll('[data-on-year]').forEach(b=>b.onclick=()=>{selected=Number(b.dataset.onYear);drawOn()});
    };
    drawOn();
  }
}

async function renderCatalog(kind){
  const routeStamp=routeEpoch;
  const id=chartIdForKind(kind);
  loading(labelFor(kind)+'s');
  const data=await loadWeekly(id);
  let items=aggregateCatalog(data,kind).map(x=>({...x,entries:x.weeks,slug:entitySlug(x,kind)}));
  if(kind==='artist'){
    // Featured-only artists belong in the catalog too, with their own page.
    try{
      const songs=await loadWeekly('songs');
      const known=new Set(items.map(x=>creditNorm(x.name)));
      for(const [key,x] of aggregateFeaturedArtists(songs)){
        if(known.has(key))continue;
        items.push({...x,entries:x.weeks,slug:slugify(x.name)});
      }
      items.sort((a,b)=>a.name.localeCompare(b.name));
    }catch{}
  }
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
      '<div class="ref-catalog-sub">'+(kind==='artist'?(x.featuredOnly?'Featured · ':'')+fmtNum(x.entries)+' entries':artistLink(x.artist)+' · '+fmtNum(x.entries)+' entries')+'</div></div></a>'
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

