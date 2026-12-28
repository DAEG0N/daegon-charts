/* Daegon portal module: Year-end, decade-end and GOAT indexes, number ones and stats.
   Classic script, loaded in order after chart-app.js; top-level names are
   shared across portal modules. See assets/portal/README.md. */
'use strict';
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
    {id:'yearEndSongs',title:'Daegon 100'},{id:'yearEndRadio',title:'Radio Songs'},{id:'yearEndDigitalSongsSales',title:'Digital Songs Sales'},{id:'yearEndStreamingSongs',title:'Streaming Songs'},{id:'yearEndTopMusicVideos',title:'Top Music Videos'}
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
    Radio:['yearEndRadio','yecRadioSongsArtists'],
    'Music Videos':['yearEndTopMusicVideos']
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
    const limitRows=rows=>rows.slice(0,10).map((e,i)=>({...e,position:i+1}));
    const sortRows=rows=>[...rows].sort((a,b)=>(b.totalUnits??-Infinity)-(a.totalUnits??-Infinity)||a.position-b.position);
    async function splitArtists(title,base,metric,manual=null){
      const meta=await loadExactArtistMetadata();
      const manualClass=new Map();
      if(manual)for(const [,classification,key] of definitions){
        for(const item of manual[key]||[])manualClass.set(genreIdentity('artist',{name:Array.isArray(item)?item[0]:item}),classification);
      }
      const slices=definitions.map(([label,classification])=>{
        const rows=sortRows(base.filter(e=>(manualClass.get(genreIdentity('artist',{name:e.name}))||confirmedArtistCategory(meta,e.name))===classification));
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
      const newCandidates=CURATED_NEW_ARTISTS_EXACT[year]||[];
      const norm=name=>genreIdentity('artist',{name});
      const eligibleKeys=new Set(newCandidates.map(norm));
      const base=await yecGenreBrowserRows(year,category,'artist','',100);
      const rows=limitRows(sortRows(base.filter(e=>eligibleKeys.has(norm(e.name))&&e.totalUnits>0)));
      const display=category==='Dance/Eletronic'?'Dance/Electronic':category;
      return [{kind:'artist',title:'Top New '+display+' '+(rows.length===1?'Artist':'Artists'),rows,metric:'TOTAL GENRE POINTS'}];
    }
    const cards=await Promise.allSettled(genre?[...kinds.map(async kind=>{
      const title='Top '+category+' '+({song:'Songs',album:'Albums',artist:'Artists'}[kind]);
      const rows=await yecGenreBrowserRows(year,category,kind,'',kind==='artist'?50:20);
      const card={kind,title,rows:kind==='artist'?rows.slice(0,20):rows,metric:kind==='artist'?'TOTAL GENRE POINTS':undefined};
      if(kind!=='artist'||!rows.length)return [card];
      try{return [card,...await splitArtists(title,rows,'TOTAL GENRE POINTS',curatedGender)]}
      catch(e){console.warn('Genre artist subdivisions unavailable',e);return [card]}
    }),newGenreArtistCard()]:(groups[category]||groups.Overall).filter(id=>!excluded.has(id)).map(async id=>{
      const data=await chartData(id);
      const kind=data.kind||officialYearEnd[id].kind,title=allCharts.find(x=>x.id===id)?.title||data.title,rows=data.entriesByYear[year]||[];
      const card={id,kind,title,rows};
      if(kind!=='artist'||id==='yearEndNewArtists'||!rows.length)return [card];
      const metric=aggregateDefs[id]?.[2]||(id==='yecStreamingArtists'?'TOTAL STREAMS':id==='yecSalesArtists'?'TOTAL SALES':'TOTAL ARTIST POINTS');
      try{const full=await fullArtistData(id);return [card,...await splitArtists(title,full.entriesByYear[year]||[],metric)]}
      catch(e){console.warn('Artist subdivisions unavailable',e);return [card]}
    }));
    if(!root.isConnected||year!==selected||category!==browserSelected)return;
    const entries=cards.filter(x=>x.status==='fulfilled').flatMap(x=>x.value).filter(x=>x.rows.length);
    root.innerHTML=entries.length?'<div class="yec-browser-grid">'+entries.map((c,i)=>{
      const e=c.rows[0],art='<div class="yec-browser-art">'+refThumb(e,c.kind,true,c.id==='yearEndTopMusicVideos'?'topMusicVideos':'')+'<span class="yec-browser-rank">#1</span><span class="yec-browser-arrow" aria-hidden="true">›</span></div>';
      const copy='<span class="yec-browser-title">'+esc(c.title)+'</span><span class="yec-browser-leader">'+esc(e.name)+(c.kind!=='artist'&&e.artist?' · '+esc(formatArtistCredit(e.artist)):'')+'</span>';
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
  // Same editorial landing layout as Year-End Charts, with decade content.
  const CHARTS={
    songs:{title:'Daegon 100',kind:'song',weeklyId:'songs'},
    radio:{title:'Radio Songs',kind:'song',weeklyId:'radioSongs'},
    'digital-songs-sales':{title:'Digital Songs Sales',kind:'song',weeklyId:'digitalSongsSales'},
    'streaming-songs':{title:'Streaming Songs',kind:'song',weeklyId:'streamingSongs'},
    albums:{title:'Top 100 Albums',kind:'album',weeklyId:'albums'},
    'top-album-sales':{title:'Top Album Sales',kind:'album',weeklyId:'topAlbumSales'},
    'top-streaming-albums':{title:'Top Streaming Albums',kind:'album',weeklyId:'topStreamingAlbums'},
    artists:{title:'Artist 50',kind:'artist'},
    hot100Artists:{title:'Daegon 100 - Artists',kind:'artist'},
    artistFemale:{title:'Top Artists - Female',kind:'artist'},
    artistMale:{title:'Top Artists - Male',kind:'artist'},
    artistDuoGroup:{title:'Top Artists - Duo/Group',kind:'artist'},
    albumsArtists:{title:'Top 100 Albums - Artists',kind:'artist'},
    salesArtists:{title:'Top Sales Artists',kind:'artist'},
    streamingArtists:{title:'Top Streaming Artists',kind:'artist'},
    radioArtists:{title:'Radio Songs - Artists',kind:'artist'},
    'top-music-videos':{title:'Top Music Videos',kind:'song',weeklyId:'topMusicVideos'}
  };
  const groups={
    Overall:['artists','artistDuoGroup','artistFemale','artistMale','songs','albums'],
    'Daegon 100':['songs','hot100Artists'],
    'Top 100 Albums':['albums','albumsArtists'],
    'Artist 50':['artists','artistDuoGroup','artistFemale','artistMale'],
    Streaming:['streaming-songs','top-streaming-albums','streamingArtists'],
    Sales:['digital-songs-sales','top-album-sales','salesArtists'],
    Radio:['radio','radioArtists'],
    'Music Videos':['top-music-videos']
  };
  let browserSelected='Overall';
  async function leader(id,decade){
    const pred=d=>Number(d.slice(0,4))>=Number(decade)&&Number(d.slice(0,4))<Number(decade)+10;
    const view=decadeArtistViews[id];
    let rows;
    if(view&&view.combined){const combined=await combinedArtistPeriods(view.metric,'decade');rows=combined[decade]||[]}
    else if(view)rows=await aggregateDecadeArtists(view.source,view.metric,pred,view.category);
    else{const weeklyId=CHARTS[id].weeklyId;rows=aggregateDecadePeriod(await loadOfficialPeriodWeekly(weeklyId),weeklyId,pred)}
    return rows[0]||null;
  }
  async function drawBrowser(root,decade,category){
    root.innerHTML='<p role="status">Loading chart leaders…</p>';
    const cards=await Promise.allSettled((groups[category]||groups.Overall).map(async id=>({
      title:CHARTS[id].title,kind:CHARTS[id].kind,entry:await leader(id,decade),path:'/decade-end/'+id+'?decade='+decade
    })));
    if(!root.isConnected||decade!==selected||category!==browserSelected)return;
    root.innerHTML=editorialLeaderCards(cards.filter(x=>x.status==='fulfilled').map(x=>x.value));
    if(cards.some(x=>x.status==='rejected'))root.insertAdjacentHTML('beforeend','<p role="status">Some charts could not be loaded. Change the category to retry.</p>');
    bindLinks();hydratePortalImages();
  }
  const draw=()=>{
    const main='<div class="orig-page yec-editorial">'+originalHero('DECADE-END CHARTS','Decade-End Charts','The definitive decade-end rankings across every chart')+
      editorialBlock(
        'How the Decade-End Charts work',
        [
          'Decade-End Charts combine the weekly Daegon archive across the selected ten-year period, so the ranking reflects sustained performance throughout the decade rather than one isolated year or a single peak week.',
          'Songs are ranked by accumulated points, Albums by accumulated units and Artists by accumulated Artist Points. Weeks charted and best peak are used only as secondary tie-breakers when accumulated performance is equal.'
        ],
        [['/methodology','See the full methodology'],['/stats','Explore chart records']]
      )+
      originalYearControls('Decade',decades.map(x=>x+'s'),selected+'s','decade')+
      yecEditorialTop5('Daegon 100 Songs',aggregate(data[0],'songs'),'song','/decade-end/songs?decade='+selected,selected+'s','Decade-End Charts '+selected+'s')+
      yecEditorialTop5('Top 100 Albums',aggregate(data[1],'albums'),'album','/decade-end/albums?decade='+selected,selected+'s')+
      yecEditorialTop5('Top Artists',aggregate(data[2],'artists'),'artist','/decade-end/artists?decade='+selected,selected+'s')+
      editorialBrowserSection('Browse All Decade-End Charts','decade-browser-select',Object.keys(groups),browserSelected,'decade-browser-grid')+
      '<div class="orig-bottom-control">'+originalYearControls('Decade',decades.map(x=>x+'s'),selected+'s','decadebottom')+'</div></div>';
    if(routeStamp!==routeEpoch)return;
    setMode(true);portalEl.innerHTML=shellHtml(main);setMeta('Decade-End Charts','The definitive decade-end rankings across every chart.','/decade-end');
    const change=v=>{selected=String(v).replace(/s$/,'');history.replaceState({},'',appHref('/decade-end')+'?decade='+selected);draw()};
    for(const key of ['decade','decadebottom']){
      const toggle=portalEl.querySelector('[data-'+key+'-toggle]'),menu=portalEl.querySelector('[data-'+key+'-menu]');
      if(toggle&&menu)toggle.onclick=()=>{const open=menu.classList.toggle('open');toggle.setAttribute('aria-expanded',String(open))};
      portalEl.querySelectorAll('[data-'+key+'-value]').forEach(b=>b.onclick=()=>change(b.dataset[key+'Value']));
      const vals=decades.map(x=>x+'s'),idx=vals.indexOf(selected+'s'),prev=idx<vals.length-1?vals[idx+1]:null,next=idx>0?vals[idx-1]:null;
      const pb=portalEl.querySelector('[data-'+key+'-prev]'),nb=portalEl.querySelector('[data-'+key+'-next]');
      if(pb)pb.onclick=()=>prev&&change(prev); if(nb)nb.onclick=()=>next&&change(next);
    }
    ensurePeriodDesktopStyle();
    ensureYecBrowserStyle();
    const picker=portalEl.querySelector('#decade-browser-select'),grid=portalEl.querySelector('#decade-browser-grid');
    picker.onchange=()=>{browserSelected=picker.value;drawBrowser(grid,selected,browserSelected)};
    drawBrowser(grid,selected,browserSelected);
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
  // Same editorial landing layout as Year-End Charts, with all-time content.
  const groups={
    Overall:['goatArtists','goatArtistDuoGroup','goatArtistFemale','goatArtistMale','goatSongs','goatAlbums'],
    'Daegon 100':['goatSongs','goatHot100Artists'],
    'Top 100 Albums':['goatAlbums','goatAlbumsArtists'],
    'Artist 50':['goatArtists','goatArtistDuoGroup','goatArtistFemale','goatArtistMale'],
    Streaming:['goatStreamingSongs','goatTopStreamingAlbums','goatStreamingArtists'],
    Sales:['goatDigitalSongsSales','goatTopAlbumSales','goatSalesArtists'],
    Radio:['goatRadio','goatRadioArtists'],
    'Music Videos':['goatTopMusicVideos']
  };
  let browserSelected='Overall';
  async function drawBrowser(root,category){
    root.innerHTML='<p role="status">Loading chart leaders…</p>';
    const cards=await Promise.allSettled((groups[category]||groups.Overall).map(async id=>{
      const data=await computeGoatExact(id);
      return {title:officialGoat[id].title,kind:officialGoat[id].kind,entry:data.entries[0]||null,path:'/goat/'+id};
    }));
    if(!root.isConnected||category!==browserSelected)return;
    root.innerHTML=editorialLeaderCards(cards.filter(x=>x.status==='fulfilled').map(x=>x.value));
    if(cards.some(x=>x.status==='rejected'))root.insertAdjacentHTML('beforeend','<p role="status">Some charts could not be loaded. Change the category to retry.</p>');
    bindLinks();hydratePortalImages();
  }
  const main='<div class="orig-page yec-editorial">'+originalHero('GREATEST OF ALL TIME','Greatest of All Time','All-time rankings from the weekly spreadsheets since June 24, 2017')+
    editorialBlock(
      'What Greatest of All Time means here',
      [
        'All GOAT rankings use only the weekly spreadsheet records from June 24, 2017 onward. Earlier charts and Supabase historical data are not counted.',
        'GOAT Songs defaults to Total Points: the sum of the original Points column from each weekly Daegon 100 appearance since June 24, 2017. Chart Performance is an alternate ranking based on weekly positions (100 for No. 1 through 1 for No. 100).',
        'GOAT Albums, Artists and Radio retain their existing chart-performance methodology. Additional sales, streaming and artist rankings use accumulated weekly metrics from the corresponding charts; artist categories follow the Year-End metadata. Weeks on Chart remains available as a separate longevity view.'
      ],
      [['/methodology','How chart metrics are calculated'],['/number-ones','Browse every No. 1']]
    )+
    yecEditorialTop5('Greatest Songs',topSongs,'song','/goat/goatSongs','','Greatest of All Time')+
    yecEditorialTop5('Greatest Albums',topAlbums,'album','/goat/goatAlbums','')+
    yecEditorialTop5('Greatest Artists',topArtists,'artist','/goat/goatArtists','')+
    editorialBrowserSection('Browse All Greatest of All Time Charts','goat-browser-select',Object.keys(groups),browserSelected,'goat-browser-grid')+
  '</div>';
  if(routeStamp!==routeEpoch)return;
  setMode(true);portalEl.innerHTML=shellHtml(main);setMeta('Greatest of All Time','The definitive all-time rankings.','/goat');
  ensurePeriodDesktopStyle();
  ensureYecBrowserStyle();
  const picker=portalEl.querySelector('#goat-browser-select'),grid=portalEl.querySelector('#goat-browser-grid');
  picker.onchange=()=>{browserSelected=picker.value;drawBrowser(grid,browserSelected)};
  drawBrowser(grid,browserSelected);
  bindLinks();hydratePortalImages();
}

async function renderNumberOnes(){
  const routeStamp=routeEpoch;
  loading("#1's");
  const ids=['songs','albums','artists','radioSongs','topStreamingAlbums','topAlbumSales','streamingSongs','digitalSongsSales','topMusicVideos'];
  const datasets=await Promise.all(ids.map(async id=>{try{return await loadWeekly(id)}catch{return {chartId:id,dates:[],entriesByDate:{}}}}));
  const allDates=[...new Set(datasets.flatMap(d=>d.dates||[]))].sort().reverse();
  let selected=allDates[0]||'';

  const draw=()=>{
    const idx=allDates.indexOf(selected),prev=idx<allDates.length-1?allDates[idx+1]:null,next=idx>0?allDates[idx-1]:null;
    const cards=datasets.map((data,i)=>{
      const id=ids[i],cfg=charts[id],entry=(data.entriesByDate[selected]||[]).find(e=>e.position===1);
      if(!entry)return '<div class="ref-no1-card"><div class="ref-no1-empty">No data</div></div>';
      return '<div class="ref-no1-card"><div class="ref-no1-body">'+refThumb(entry,cfg.kind,false,id)+'<div class="ref-no1-copy"><div class="ref-no1-chart">'+esc(cfg.title)+'</div><div class="ref-no1-title">'+entityLink(entry,cfg.kind)+'</div>'+(cfg.kind!=='artist'?'<div class="ref-no1-artist">'+artistLink(entry.artist)+'</div>':'')+'</div></div><a class="ref-no1-view" href="'+appHref(chartPath(id,selected))+'">View Chart →</a></div>';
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
  const field=chartId==='streamingSongs'||chartId==='topStreamingAlbums'||chartId==='topMusicVideos'?'streams':
    chartId==='radioSongs'?'audience':
    chartId==='digitalSongsSales'||chartId==='topAlbumSales'?'sales':
    chartId==='songs'||chartId==='artists'?'points':'units';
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
  /* Stats is split in two tabs: Charts keeps the chart records below and
     Awards carries the Daegon Awards record categories, loaded lazily on
     first activation. /stats?tab=awards opens straight on Awards. */
  let statsTab=new URLSearchParams(location.search).get('tab')==='awards'?'awards':'charts';
  const statsTabsHtml='<div class="orig-stats-tabs" role="tablist" aria-label="Stats sections" data-active="'+statsTab+'">'+
    '<span class="orig-stats-tab-indicator" aria-hidden="true"></span>'+
    '<button type="button" role="tab" id="stats-tab-charts" class="orig-stats-tab" aria-selected="'+(statsTab==='charts')+'" aria-controls="stats-panel-charts"'+(statsTab==='charts'?'':' tabindex="-1"')+'>Charts</button>'+
    '<button type="button" role="tab" id="stats-tab-awards" class="orig-stats-tab" aria-selected="'+(statsTab==='awards')+'" aria-controls="stats-panel-awards"'+(statsTab==='awards'?'':' tabindex="-1"')+'>Awards</button></div>';
  const statsLoading='<div class="orig-stats-loading" role="status"><span class="aw-spinner" aria-hidden="true"></span>Loading records...</div>';
  setMode(true);
  portalEl.innerHTML=shellHtml('<div class="orig-stats-page">'+
    originalHero('STATS','Stats','Records, milestones & history across the charts and the Daegon Awards')+
    statsTabsHtml+
    '<section role="tabpanel" id="stats-panel-charts" aria-labelledby="stats-tab-charts"'+(statsTab==='charts'?'':' hidden')+'>'+statsLoading+'</section>'+
    '<section role="tabpanel" id="stats-panel-awards" aria-labelledby="stats-tab-awards"'+(statsTab==='awards'?'':' hidden')+'>'+statsLoading+'</section>'+
    '</div>');
  setMeta('Stats','Records, milestones & history across the charts and the Daegon Awards.','/stats');
  const statsPanel=id=>document.getElementById(id);
  let awardsStatsState=null,awardsStatsLoading=false;
  const drawAwardsStats=()=>{
    const panel=statsPanel('stats-panel-awards');if(!panel||!awardsStatsState)return;
    const {categories,summary}=awardsStatsState.data;
    const cat=categories[awardsStatsState.type]||categories[0];
    let records=cat.records.filter(x=>!awardsStatsState.search||
      String(x.name||'').toLowerCase().includes(awardsStatsState.search.toLowerCase())||
      String(x.artist||'').toLowerCase().includes(awardsStatsState.search.toLowerCase())||
      String(x.details||'').toLowerCase().includes(awardsStatsState.search.toLowerCase()));
    if(awardsStatsState.sort==='name-asc')records=[...records].sort((a,b)=>String(a.name).localeCompare(String(b.name)));
    else if(awardsStatsState.sort==='name-desc')records=[...records].sort((a,b)=>String(b.name).localeCompare(String(a.name)));
    else if(awardsStatsState.sort==='value-asc')records=[...records].sort((a,b)=>a.value-b.value||String(a.name).localeCompare(String(b.name)));
    else if(awardsStatsState.sort==='value-desc')records=[...records].sort((a,b)=>b.value-a.value||String(a.name).localeCompare(String(b.name)));
    const PAGE=50,pages=Math.max(1,Math.ceil(records.length/PAGE));
    awardsStatsState.page=Math.max(1,Math.min(awardsStatsState.page,pages));
    const page=awardsStatsState.page;
    const groups=[...new Set(categories.map(c=>c.group))];
    const options=groups.map(g=>'<optgroup label="'+escAttr(g)+'">'+
      categories.map((c,i)=>c.group===g?'<option value="'+i+'" '+(i===awardsStatsState.type?'selected':'')+'>'+esc(c.title)+'</option>':'').join('')+'</optgroup>').join('');
    const rows=records.slice((page-1)*PAGE,page*PAGE).map((x,i)=>{
      const rank=i+1+(page-1)*PAGE;
      const thumb=x.kind==='edition'
        ?'<div class="ref-thumb orig-stats-edition-thumb" aria-hidden="true"><i class="fas fa-trophy"></i></div>'
        :refThumb({name:x.name,artist:x.artist||x.name},x.kind);
      const nameHtml=x.href
        ?'<a class="portal-link" href="'+appHref(x.href)+'" data-portal-link="'+x.href+'">'+esc(portalText(x.name))+'</a>'
        :entityLink({name:x.name,artist:x.artist},x.kind);
      const sub=[x.kind==='song'||x.kind==='album'?artistLink(x.artist||''):'',x.details?esc(x.details):'']
        .filter(Boolean).join(' · ');
      return '<div class="orig-record-row"><div class="orig-record-rank '+(rank<=3?'top':'')+'">'+rank+'</div>'+thumb+
        '<div class="orig-record-main"><div class="orig-record-name">'+nameHtml+'</div>'+
        (sub?'<div class="orig-record-artist">'+sub+'</div>':'')+'</div>'+
        '<div class="orig-record-value">'+x.value.toLocaleString('en-US')+
        '<small>'+esc(x.unit)+(x.valueNote?' · '+esc(x.valueNote):'')+'</small></div></div>';
    }).join('');
    panel.innerHTML=
      '<div class="orig-stats-awards-summary">'+
      [[summary.editions,'Editions · '+summary.firstYear+'–'+summary.lastYear],
       [summary.nominations,'Award nominations'],[summary.people,'People nominated']]
        .map(x=>'<div><strong>'+x[0].toLocaleString('en-US')+'</strong><span>'+esc(x[1])+'</span></div>').join('')+'</div>'+
      '<p class="orig-stats-note">Records count the credited people: Song of the Year songwriters, Record of the Year '+
      'songwriters and producers, Album of the Year and Best Music Video the artist plus the credited people. '+
      'One nomination can credit several people.</p>'+
      '<section class="orig-stats-tools orig-stats-tools-awards">'+
      '<select id="awStatsType" aria-label="Awards record category">'+options+'</select>'+
      '<select id="awStatsSort" aria-label="Sort records">'+
      [['auto','Best First'],['value-desc','Highest Value'],['value-asc','Lowest Value'],['name-asc','Name A–Z'],['name-desc','Name Z–A']]
        .map(o=>'<option value="'+o[0]+'" '+(awardsStatsState.sort===o[0]?'selected':'')+'>'+o[1]+'</option>').join('')+'</select>'+
      '<input id="awStatsSearch" type="search" placeholder="Search by name..." value="'+escAttr(awardsStatsState.search)+'" aria-label="Search awards records">'+
      '</section>'+
      '<div class="orig-stats-cat-head"><h2><i class="fas '+cat.icon+'" aria-hidden="true"></i> '+esc(cat.title)+'</h2>'+
      '<span>'+records.length.toLocaleString('en-US')+' record'+(records.length===1?'':'s')+' found</span></div>'+
      '<section class="orig-record-list">'+(rows||'<p>No records found. Try another search.</p>')+'</section>'+
      (pages>1?'<div class="orig-stats-pagination"><button id="awStatsPrev" '+(page===1?'disabled':'')+'>Prev</button><span>Page '+page+' of '+pages+'</span><button id="awStatsNext" '+(page===pages?'disabled':'')+'>Next</button></div>':'');
    bindLinks();hydratePortalImages();
    const typeEl=document.getElementById('awStatsType');
    if(typeEl)typeEl.addEventListener('change',e=>{awardsStatsState.type=Number(e.target.value);awardsStatsState.page=1;drawAwardsStats()});
    const sortEl=document.getElementById('awStatsSort');
    if(sortEl)sortEl.addEventListener('change',e=>{awardsStatsState.sort=e.target.value;awardsStatsState.page=1;drawAwardsStats()});
    const searchEl=document.getElementById('awStatsSearch');
    if(searchEl)searchEl.addEventListener('change',e=>{awardsStatsState.search=e.target.value;awardsStatsState.page=1;drawAwardsStats()});
    const prev=document.getElementById('awStatsPrev'),next=document.getElementById('awStatsNext');
    if(prev)prev.onclick=()=>{awardsStatsState.page--;drawAwardsStats()};
    if(next)next.onclick=()=>{awardsStatsState.page++;drawAwardsStats()};
  };
  const loadAwardsStats=async()=>{
    if(awardsStatsState||awardsStatsLoading)return;
    awardsStatsLoading=true;
    try{
      const all=await awardAll();
      if(routeStamp!==routeEpoch)return;
      if(!all.length)throw Error('Awards editions unavailable');
      awardsStatsState={data:awardStatsCategories(all),type:0,search:'',sort:'auto',page:1};
      drawAwardsStats();
    }catch(err){
      if(routeStamp!==routeEpoch)return;
      const panel=statsPanel('stats-panel-awards');
      if(panel)panel.innerHTML='<div class="orig-stats-error">Awards records are temporarily unavailable. '+
        '<button type="button" id="awStatsRetry">Try again</button></div>';
      const retry=document.getElementById('awStatsRetry');
      if(retry)retry.onclick=()=>{panel.innerHTML=statsLoading;loadAwardsStats()};
    }finally{awardsStatsLoading=false}
  };
  const selectStatsTab=(tab,focus)=>{
    statsTab=tab;
    const tablist=portalEl.querySelector('.orig-stats-tabs');if(!tablist)return;
    tablist.dataset.active=tab;
    tablist.querySelectorAll('[role=tab]').forEach(t=>{
      const on=t.id==='stats-tab-'+tab;
      t.setAttribute('aria-selected',String(on));t.tabIndex=on?0:-1;
      if(on&&focus)t.focus();
    });
    const chartsPanel=statsPanel('stats-panel-charts'),awardsPanel=statsPanel('stats-panel-awards');
    if(chartsPanel)chartsPanel.hidden=tab!=='charts';
    if(awardsPanel)awardsPanel.hidden=tab!=='awards';
    try{history.replaceState(null,'',appHref('/stats')+(tab==='awards'?'?tab=awards':''))}catch(e){}
    if(tab==='awards')loadAwardsStats();
  };
  const statsTablist=portalEl.querySelector('.orig-stats-tabs');
  if(statsTablist){
    const tabs=[...statsTablist.querySelectorAll('[role=tab]')];
    tabs.forEach(t=>t.addEventListener('click',()=>selectStatsTab(t.id.replace('stats-tab-',''),false)));
    statsTablist.addEventListener('keydown',e=>{
      const i=tabs.indexOf(document.activeElement);if(i<0)return;
      let next=null;
      if(e.key==='ArrowRight')next=tabs[(i+1)%tabs.length];
      else if(e.key==='ArrowLeft')next=tabs[(i-1+tabs.length)%tabs.length];
      else if(e.key==='Home')next=tabs[0];
      else if(e.key==='End')next=tabs[tabs.length-1];
      if(next){e.preventDefault();selectStatsTab(next.id.replace('stats-tab-',''),true)}
    });
  }
  if(statsTab==='awards')loadAwardsStats();
  const ids=['songs','streamingSongs','radioSongs','digitalSongsSales','albums','topStreamingAlbums','topAlbumSales','artists','topMusicVideos'];
  // Stats uses spreadsheet chart rows only, starting with the first active week (2017-06-24).
  // Apply this boundary before calculating any category or cumulative artist totals.
  const STATS_FIRST_WEEK='2017-06-24';
  const loaded=await Promise.all(ids.map(async id=>{
    try{
      // Stats must read only the primary spreadsheet, never secondary Supabase data.
      const cfg=charts[id];
      if(cfg.staticOnly){
        // Top Music Videos has no spreadsheet tab; its archive is the
        // static weekly JSON (2021 onward), read through loadWeekly.
        const weekly=await loadWeekly(id);
        const dates=(weekly.dates||[]).filter(date=>date>=STATS_FIRST_WEEK).sort();
        return {id,data:{kind:cfg.kind,dates,entriesByDate:Object.fromEntries(dates.map(d=>[d,weekly.entriesByDate[d]||[]]))}};
      }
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
        if(!s){s={name:e.name,artist:e.artist||e.name,credits:entryCreditRoles(e,kind),firstDate:date,peak:pos,weeks:0,at1:0,top5:0,top10:0,top50:0,debutPosition:pos,debutMetric:statsDebutMetric(e,id)};stats.set(k,s)}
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
        const newly=String(e.diff||e.dif||'').trim().toUpperCase()==='NEW'||(s.weeks===1&&!previous.has(k));
        for(const credit of entryCreditRoles(e,kind)){
          const art=credit.name;
          if(!artistEntries.has(art))artistEntries.set(art,new Set());
          artistEntries.get(art).add(e.name);
          if(!artistTop.has(art))artistTop.set(art,{at1:new Set(),top5:new Set(),top10:new Set()});
          if(pos===1)artistTop.get(art).at1.add(e.name);
          if(pos<=5)artistTop.get(art).top5.add(e.name);
          if(pos<=10)artistTop.get(art).top10.add(e.name);
          if(newly){
            if(!artistDebuts.has(art))artistDebuts.set(art,{at1:new Set(),top5:new Set(),top10:new Set()});
            if(pos===1)artistDebuts.get(art).at1.add(e.name);
            if(pos<=5)artistDebuts.get(art).top5.add(e.name);
            if(pos<=10)artistDebuts.get(art).top10.add(e.name);
          }
          if(!counts.has(art))counts.set(art,[]);
          counts.get(art).push({name:e.name,position:pos});
        }
        if(previous.has(k)){
          const delta=previous.get(k)-pos;
          if(delta>=5)changesUp.push({name:e.name,artist:e.artist||e.name,peak:s.peak,firstDate:date,value:delta,details:'#'+previous.get(k)+' → #'+pos+' · '+date});
          if(delta<=-5)changesDown.push({name:e.name,artist:e.artist||e.name,peak:s.peak,firstDate:date,value:-delta,details:'#'+previous.get(k)+' → #'+pos+' · '+date});
        }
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
    const artistCat=c=>({...c,artistRecord:true});
    const artists=(map,field,title,icon,label)=>artistCat(number([...map].map(([artist,v])=>({name:artist,artist,firstDate:'',n:v})),x=>x.n[field].size,v=>v+' '+label,icon,title));
    const entries=artistCat(number([...artistEntries].map(([artist,v])=>({name:artist,artist,n:v})),x=>x.n.size,v=>v+' entries','fa-users','Artists with Most Entries'));
    // Sum every individual chart entry's weeks for each artist (not unique calendar weeks).
    // Example: three songs charting for 100 weeks each = 300 artist-weeks.
    const artistWeeksMap=new Map();
    for(const entry of raw){
      for(const credit of (entry.credits||entryCreditRoles(entry,kind))){
        const name=credit.name,normalized=name.toLocaleLowerCase();
        if(!artistWeeksMap.has(normalized))artistWeeksMap.set(normalized,{name,artist:name,weeksTotal:0,leadWeeks:0,featuredWeeks:0,at1:0,top5:0,top10:0,top50:0,itemCount:0,leadItems:0,featuredItems:0,firstDate:entry.firstDate});
        const group=artistWeeksMap.get(normalized);
        group.weeksTotal+=entry.weeks;
        if(credit.role==='featured'){group.featuredWeeks+=entry.weeks;group.featuredItems++}else{group.leadWeeks+=entry.weeks;group.leadItems++}
        for(const field of ['at1','top5','top10','top50'])group[field]+=entry[field]||0;
        group.itemCount++;
        if(entry.firstDate&&(!group.firstDate||entry.firstDate<group.firstDate))group.firstDate=entry.firstDate;
      }
    }
    const artistWeeks=artistCat(number([...artistWeeksMap.values()],x=>x.weeksTotal,v=>v+' weeks','fa-calendar-days','Artists with Most Weeks on Chart'));
    artistWeeks.records.forEach(x=>{x.details=x.itemCount+' chart '+(x.itemCount===1?'entry':'entries')+' · '+x.leadItems+' lead · '+x.featuredItems+' featured · summed weeks';});
    // Biggest Debuts: actual debut-week metric, descending, exactly formatted with separators.
    // Do not substitute chart position or extrapolated values for missing spreadsheet data.
    const debutLabel=v=>id==='streamingSongs'||id==='topStreamingAlbums'||id==='topMusicVideos'||id==='radioSongs'?fmtAbbreviated(v*1000):id==='digitalSongsSales'||id==='topAlbumSales'||id==='albums'?fmtAbbreviated(v):v.toLocaleString('en-US',{maximumFractionDigits:1});
    const debuts=number(raw.filter(x=>x.debutMetric>0),x=>x.debutMetric,debutLabel,'fa-rocket','Biggest Debuts');
    debuts.records.forEach(x=>{x.valueLabel=debutLabel(x.debutMetric)});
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
      artistCat(number([...artistWeeksMap.values()],x=>x.at1,v=>v+' weeks','fa-crown','Artists with Most Weeks at #1')),
      artistCat(number([...artistWeeksMap.values()],x=>x.top5,v=>v+' weeks','fa-star','Artists with Most Weeks in Top 5')),
      artistCat(number([...artistWeeksMap.values()],x=>x.top10,v=>v+' weeks','fa-chart-line','Artists with Most Weeks in Top 10')),
      artistCat(number([...artistWeeksMap.values()],x=>x.top50,v=>v+' weeks','fa-list-ol','Artists with Most Weeks in Top 50')),
      artistCat(number([...simul.values()],x=>x.value,v=>v+' entries','fa-layer-group','Most Simultaneous Entries')),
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
  if(!present.length){const panel=statsPanel('stats-panel-charts');
    if(panel)panel.innerHTML='<div class="orig-stats-error">Chart data is temporarily unavailable.</div>';return}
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
    const summary=cats.map(c=>{const x=c.records[0],catKind=c.artistRecord?'artist':charts[active]?.kind||'song';return '<div class="orig-summary-card"><div class="orig-summary-head"><span class="orig-summary-icon"><i class="fas '+c.icon+'"></i></span><span>'+esc(c.title)+'</span></div>'+(x?'<div class="orig-summary-name">'+esc(portalText(x.name))+'</div>'+(catKind!=='artist'?'<div class="orig-summary-artist">'+artistLink(x.artist||'')+'</div>':'')+'<div class="orig-summary-value">'+esc(c.value(x))+'</div>':'')+'</div>'}).join('');
    const rows=records.slice((page-1)*PAGE_SIZE,page*PAGE_SIZE).map((x,i)=>'<div class="orig-record-row"><div class="orig-record-rank '+(i+(page-1)*PAGE_SIZE<3?'top':'')+'">'+(i+1+(page-1)*PAGE_SIZE)+'</div>'+refThumb(x,kind,false,kind==='artist'?'':active)+'<div class="orig-record-main"><div class="orig-record-name">'+entityLink(x,kind)+'</div>'+(kind!=='artist'?'<div class="orig-record-artist">'+artistLink(x.artist||'')+'</div>':'')+'</div><div class="orig-record-value">'+esc(cat.value(x))+(x.peak?'<small>Peak #'+x.peak+'</small>':'')+(cat.artistRecord&&x.firstDate?'<small>'+esc(fmtDate(x.firstDate))+'</small>':'')+'</div></div>').join('');
    const select=(id,options,selected)=>'<select id="'+id+'">'+options.map(o=>'<option value="'+escAttr(String(o[0]))+'" '+(String(o[0])===String(selected)?'selected':'')+'>'+esc(String(o[1]))+'</option>').join('')+'</select>';
    const main=
      '<section class="orig-stats-tools">'+
      select('origStatsChart',present.map(id=>[id,charts[id]?.title||id]),active)+
      select('origStatsType',cats.map((c,i)=>[i,c.title]),type)+
      select('origStatsYear',[['all','All Years'],...years.map(y=>[y,y])],year)+
      select('origStatsSort',[['auto','Best First'],['value-desc','Highest Value'],['value-asc','Lowest Value'],['name-asc','Name A–Z'],['name-desc','Name Z–A']],sort)+
      '<input id="origStatsSearch" type="search" placeholder="Search by name..." value="'+escAttr(search)+'" aria-label="Search records">'+
      select('origStatsArtist',[['all','All Artists'],...allArtists.map(a=>[a,a])],artist)+'</section>'+

      '<div class="orig-stats-count">'+records.length+' records found</div>'+
      '<section class="orig-record-list">'+(rows||'<p>No records found. Try another filter.</p>')+'</section>'+
      (pages>1?'<div class="orig-stats-pagination"><button id="statsPrev" '+(page===1?'disabled':'')+'>Prev</button><span>Page '+page+' of '+pages+'</span><button id="statsNext" '+(page===pages?'disabled':'')+'>Next</button></div>':'');
    if(routeStamp!==routeEpoch)return;
    const panel=statsPanel('stats-panel-charts');if(!panel)return;
    panel.innerHTML=main;bindLinks();hydratePortalImages();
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
