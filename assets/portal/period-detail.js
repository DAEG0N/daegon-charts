/* Daegon portal module: Period detail routes: year-end, decade-end and GOAT charts.
   Classic script, loaded in order after chart-app.js; top-level names are
   shared across portal modules. See assets/portal/README.md. */
'use strict';
// COPY CHART text for one Year-End item, same per-item copy block as
// the weekly charts, in the official format:
// Daegon's Top 100 Albums of 2026 Year-End Chart:
//
// #50 Deadbeat (Tame Impala)
//
// Peak: #3
// Weeks: 17
// Units: 202,500
// The metric adapts to the chart (Units, Sales, Streams, Audience,
// Points or Artist Points) and always uses the official number
// nomenclature: sales and units complete with separators, never
// abbreviated, streams and audience on the 1M to 1B scale.
function yecCopyItemText(cfg,kind,year,entry,metricLabel){
  const metric=String(metricLabel||'TOTAL UNITS').replace(/^TOTAL\s+/i,'').toLowerCase().replace(/\b\w/g,c=>c.toUpperCase());
  const position=entry.position||1;
  let heading;
  if(kind==='artist'){
    heading='#'+position+' '+entry.name;
  }else if(kind==='song'&&typeof chartSongCredit==='function'){
    const title=typeof visibleChartTitle==='function'?visibleChartTitle(entry.name):entry.name;
    heading='#'+position+' '+title+' ('+chartSongCredit(entry).text+')';
  }else{
    const artist=typeof formatWeeklyCredit==='function'?formatWeeklyCredit(entry.artist||''):entry.artist||'';
    heading='#'+position+' '+entry.name+' ('+artist+')';
  }
  return "Daegon's "+cfg.title+' of '+year+' Year-End Chart:\n\n'+heading+'\n\nPeak: #'+(entry.peak||position)+'\nWeeks: '+fmtNum(entry.weeks)+'\n'+metric+': '+fmtMetricValue(metricLabel,entry.totalUnits||0);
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

  const metricLabel=['yearEndArtists','yecArtist50Female','yecArtist50Male','yecArtist50DuoGroup','yearEndNewArtists'].includes(chartSeg)?'TOTAL ARTIST POINTS':['yearEndSongs','yecHot100Artists'].includes(chartSeg)?'TOTAL POINTS':['yearEndRadio','yecRadioSongsArtists'].includes(chartSeg)?'TOTAL AUDIENCE':['yearEndStreamingSongs','yearEndTopStreamingAlbums','yecStreamingArtists','yearEndTopMusicVideos'].includes(chartSeg)?'TOTAL STREAMS':['yearEndDigitalSongsSales','yearEndTopAlbumSales','yecSalesArtists'].includes(chartSeg)?'TOTAL SALES':'TOTAL UNITS';

  const draw=()=>{
    const official=data.entriesByYear[selected]||[];
    const arr=sort==='official'?official:yecSortRows(alternative?.entriesByYear[selected]||[],sort,official.length);
    const visibleIds=exactYearEndIds;

    const videoChart=chartSeg==='yearEndTopMusicVideos';
    const officialByItem=new Map(official.map((entry,i)=>[String(entry.name||'').toLowerCase()+'|'+String(entry.artist||'').toLowerCase(),{...entry,position:entry.position||i+1}]));
    const desktopCards=arr.map((entry,i)=>{
      const e={...entry,position:entry.position||i+1};
      const key='yec-'+selected+'-'+e.position+'-'+slugify(e.name);
      const isFirst=e.position===1;
      const expanded=openDetails.has(key);
      const mainMetric=metricLabel;
      const mainNumber=fmtMetricValue(metricLabel,e.totalUnits||0);
      const toggler='<button type="button" class="action details-btn" aria-label="Toggle Year-End details" aria-expanded="'+expanded+'" data-yec-detail="'+escAttr(key)+'">'+(expanded?'−':'+')+'</button>';
      const artistHtml=kind==='artist'?'':(typeof chartRowArtistHtml==='function'?chartRowArtistHtml(e,kind):artistLink(e.artist||''));
      const metricParts=[];
      if(!['yearEndArtists','yecArtist50Female','yecArtist50Male','yecArtist50DuoGroup'].includes(chartSeg)){metricParts.push('PEAK <strong>#'+(e.peak||e.position)+'</strong>');metricParts.push('WEEKS <strong>'+fmtNum(e.weeks)+'</strong>')}
      if(e.entries!=null)metricParts.push('ENTRIES <strong>'+fmtNum(e.entries)+'</strong>');
      metricParts.push(esc(mainMetric)+' <strong>'+esc(mainNumber)+'</strong>');
      const metricLine='<div class="yec-cat-metrics">'+metricParts.map(x=>'<span>'+x+'</span>').join('')+'</div>';
      const copyEntry=officialByItem.get(String(e.name||'').toLowerCase()+'|'+String(e.artist||'').toLowerCase())||e;
      const copy=yecCopyItemText(cfg,kind,selected,copyEntry,metricLabel);
      const copyBlock=
        '<button class="details-copy copy-detail" type="button" data-copy="'+esc(copy)+'">'+
          '<div class="details-copy-top"><span>Copy chart text</span><i class="fas fa-copy"></i></div>'+
          '<div class="details-copy-text">'+esc(copy)+'</div>'+
        '</button>';
      return '<article class="chart-card goat-weekly-card '+(isFirst?'goat-weekly-first':'')+'">'+
        '<div class="desktop-row">'+
          '<div class="rank-wrap"><div class="rank-num '+(isFirst?'one':'')+'">'+e.position+'</div></div>'+
          '<div class="cover '+(isFirst?'one':'')+(videoChart?' video-thumb':'')+'">'+refThumb(e,kind,true,videoChart?'topMusicVideos':'')+'</div>'+
          '<div class="goat-weekly-spacer" aria-hidden="true"></div>'+
          '<div class="entry"><div class="entry-title '+(isFirst?'one':'')+'">'+entityLink(e,kind)+'</div>'+(kind!=='artist'?'<div class="artist '+(isFirst?'one':'')+'">'+artistHtml+'</div>':'')+metricLine+'</div>'+
          '<div class="right"><div class="actions">'+toggler+'</div></div>'+
        '</div>'+
        '<div class="mobile-row">'+
          '<div class="m-rank"><div class="m-rank-num">'+e.position+'</div></div>'+
          '<div class="m-cover '+(isFirst?'one':'')+(videoChart?' video-thumb':'')+'">'+refThumb(e,kind,true,videoChart?'topMusicVideos':'')+'</div>'+
          '<div class="m-entry"><div class="m-title">'+entityLink(e,kind)+'</div>'+(kind!=='artist'?'<div class="m-artist">'+artistHtml+'</div>':'')+
            '</div>'+
          '<div class="m-actions">'+toggler+'</div>'+
        '</div>'+
        '<div class="details-panel goat-weekly-details '+(expanded?'open':'')+'">'+
          copyBlock+
          '<div class="details-grid">'+
            (['yearEndArtists','yecArtist50Female','yecArtist50Male','yecArtist50DuoGroup'].includes(chartSeg)?'':'<div class="detail-box"><span>Peak in '+esc(selected)+'</span><strong>#'+(e.peak||e.position)+'</strong></div><div class="detail-box"><span>Weeks in '+esc(selected)+'</span><strong>'+fmtNum(e.weeks)+'</strong></div>')+
            (e.entries!=null?'<div class="detail-box"><span>Entries</span><strong>'+fmtNum(e.entries)+'</strong></div>':'')+
            '<div class="detail-box"><span>'+esc(mainMetric)+'</span><strong>'+esc(mainNumber)+'</strong></div>'+(sort==='official'?'':'<div class="detail-box"><span>'+ (sort==='weeks'?'Weeks on Chart':'Chart Performance')+'</span><strong>'+fmtNum(sort==='weeks'?(e.uniqueWeeks??e.weeks??0):(e.positionPerformance??e.chartPerformance??0))+'</strong></div>')+
          '</div>'+
        '</div>'+
      '</article>';
    }).join('');

    const allChartsPanel=
      '<div class="yec-cat-bar">'+
        '<button type="button" class="ct-all-charts yec-cat-all-btn" data-yec-all-btn aria-haspopup="true" aria-expanded="false" aria-controls="yecAllChartsPanel">All Charts</button>'+
        '<div class="yec-cat-panel" id="yecAllChartsPanel" role="menu" aria-label="All Year-End charts" aria-hidden="true" inert>'+
          '<div class="ct-panel-title">Year-End Charts</div>'+
          visibleIds.map(id=>'<a role="menuitem" href="'+appHref('/year-end/'+id)+'?year='+encodeURIComponent(selected)+'" class="'+(id===chartSeg?'active':'')+'"'+(id===chartSeg?' aria-current="page"':'')+'>'+esc(officialYearEnd[id]?.title||id)+(id===chartSeg?' <i class="fas fa-check" aria-hidden="true"></i>':'')+'</a>').join('')+
          '<a role="menuitem" class="yec-cat-panel-back" href="'+appHref('/year-end')+'?year='+encodeURIComponent(selected)+'"><i class="fas fa-arrow-left" aria-hidden="true"></i> All Year-End</a>'+
        '</div>'+
      '</div>';

    const main=
      '<div class="exact-goat-page yec-cat-page">'+allChartsPanel+
        '<main class="exact-goat-content yec-cat-content">'+
          originalHero('Year-End Charts',cfg.title,arr.length+' items \u00b7 '+selected+(chartSeg==='yearEndTopMusicVideos'?' \u00b7 Archive starts June 5, 2021':''))+
          '<div class="yec-cat-controls" style="flex-wrap:wrap">'+
            '<label class="yec-cat-sort"><span>Sort by</span><select id="yecSort" aria-label="Sort by">'+[['official',metricLabel.toLowerCase().replace(/\b\w/g,c=>c.toUpperCase())],['weeks','Weeks on Chart'],['chartPerformance','Chart Performance']].map(([k,v])=>'<option value="'+k+'" '+(sort===k?'selected':'')+'>'+esc(v)+'</option>').join('')+'</select></label>'+
            '<div class="yec-cat-year" role="group" aria-label="Year">'+
              '<button type="button" class="yec-cat-step" data-detailperiod-prev aria-label="Previous year" '+(!(years.indexOf(selected)<years.length-1)?'disabled':'')+'><i class="fas fa-chevron-left" aria-hidden="true"></i></button>'+
              '<div class="orig-select-wrap"><button type="button" class="yec-cat-year-btn" aria-haspopup="true" aria-expanded="false" data-detailperiod-toggle>'+esc(selected)+' <i class="fas fa-chevron-down" aria-hidden="true"></i></button><div class="orig-select-menu yec-cat-year-menu" data-detailperiod-menu>'+years.map(v=>'<button data-detailperiod-value="'+escAttr(v)+'" class="'+(v===selected?'active':'')+'">'+esc(v)+'</button>').join('')+'</div></div>'+
              '<button type="button" class="yec-cat-step" data-detailperiod-next aria-label="Next year" '+(!(years.indexOf(selected)>0)?'disabled':'')+'><i class="fas fa-chevron-right" aria-hidden="true"></i></button>'+
            '</div>'+
          '</div>'+
          '<div class="exact-chart-list'+(videoChart?' video-list':'')+'">'+desktopCards+'</div>'+
          (!arr.length?'<div class="exact-empty">'+(selected?'No data for this year.':'Select a year.')+'</div>':'')+
        '</main>'+
      '</div>';

    if(routeStamp!==routeEpoch)return;
    setMode(true);
    portalEl.innerHTML=shellHtml(main);
    setMeta('Year-End Charts - '+cfg.title,cfg.title,path);
    bindLinks();
    hydratePortalImages();

    const selector=portalEl.querySelector('#yecSort');
    if(selector)selector.onchange=async()=>{const v=selector.value,request=++sortRequest;try{if(v!=='official'&&!alternative){selector.disabled=true;alternative=await loadYecAlternativePool(chartSeg);}if(request!==sortRequest||!selector.isConnected)return;sort=v;openDetails.clear();draw()}catch(err){if(selector.isConnected){selector.disabled=false;selector.value=sort;console.warn(err)}}};
    portalEl.querySelectorAll('.copy-detail').forEach(copyBtn=>copyBtn.onclick=async()=>{
      const text=copyBtn.dataset.copy||'';
      try{
        if(navigator.clipboard?.writeText)await navigator.clipboard.writeText(text);
        else{
          const ta=document.createElement('textarea');ta.value=text;ta.style.position='fixed';ta.style.left='-9999px';document.body.appendChild(ta);ta.select();document.execCommand('copy');ta.remove();
        }
        const top=copyBtn.querySelector('.details-copy-top span');
        if(top){const old=top.textContent;top.textContent='Copied!';setTimeout(()=>top.textContent=old,1200)}
      }catch{}
    });
    const change=v=>{
      selected=v;
      history.replaceState({},'',appHref(path)+'?year='+encodeURIComponent(v));
      mobileExpanded=false;
      draw();
    };

    const toggle=portalEl.querySelector('[data-detailperiod-toggle]');
    const menu=portalEl.querySelector('[data-detailperiod-menu]');
    if(toggle&&menu)toggle.onclick=()=>{const open=menu.classList.toggle('open');toggle.setAttribute('aria-expanded',String(open))};
    portalEl.querySelectorAll('[data-detailperiod-value]').forEach(b=>b.onclick=()=>change(b.dataset.detailperiodValue));

    const idx=years.indexOf(selected),prev=idx<years.length-1?years[idx+1]:null,next=idx>0?years[idx-1]:null;
    const pb=portalEl.querySelector('[data-detailperiod-prev]'),nb=portalEl.querySelector('[data-detailperiod-next]');
    if(pb)pb.onclick=()=>prev&&change(prev);
    if(nb)nb.onclick=()=>next&&change(next);

    const siteHeader=document.querySelector('.site-header');
    if(siteHeader)document.documentElement.style.setProperty('--dc-header-h',siteHeader.offsetHeight+'px');
    const allBtn=portalEl.querySelector('[data-yec-all-btn]');
    const allPanel=portalEl.querySelector('#yecAllChartsPanel');
    if(window.__yecCatCleanup)window.__yecCatCleanup();
    if(allBtn&&allPanel){
      const setAll=open=>{allPanel.classList.toggle('open',open);allPanel.setAttribute('aria-hidden',String(!open));allPanel.inert=!open;allBtn.setAttribute('aria-expanded',String(open))};
      const onDocClick=e=>{if(!allBtn.isConnected)return;if(allPanel.classList.contains('open')&&!allPanel.contains(e.target)&&!allBtn.contains(e.target))setAll(false)};
      const onKey=e=>{if(e.key==='Escape'&&allPanel.classList.contains('open')){setAll(false);allBtn.focus();e.stopPropagation()}};
      allBtn.onclick=e=>{e.stopPropagation();setAll(!allPanel.classList.contains('open'))};
      allPanel.addEventListener('click',e=>e.stopPropagation());
      document.addEventListener('click',onDocClick);
      document.addEventListener('keydown',onKey,true);
      window.__yecCatCleanup=()=>{document.removeEventListener('click',onDocClick);document.removeEventListener('keydown',onKey,true)};
    }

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
  artists:{title:'Artist 50',source:'artists',metric:'points'},
  hot100Artists:{title:'Daegon 100 - Artists',source:'songs',metric:'points'},
  artistFemale:{title:'Top Artists - Female',source:'artists',metric:'points',category:'FEMALE'},
  artistMale:{title:'Top Artists - Male',source:'artists',metric:'points',category:'MALE'},
  artistDuoGroup:{title:'Top Artists - Duo/Group',source:'artists',metric:'points',category:'GROUP'},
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
      for(const credit of entryCreditRoles(e,data.kind)){
        const artist=credit.name;
        if(category&&confirmedArtistCategory(meta,artist)!==category)continue;
        const key=String(artist).trim().toLowerCase();
        let x=m.get(key);
        if(!x){
          x={name:artist,artist,score:0,totalMetric:0,weeks:0,leadWeeks:0,featuredWeeks:0,peak:Number(e.position)||100,weeksAt1:0,lastEntry:e,kind:'artist'};
          m.set(key,x);
        }
        const value=metricNumber(e[metricField]??0);
        x.score+=value;
        x.totalMetric+=value;
        x.weeks++;
        if(credit.role==='featured')x.featuredWeeks++;else x.leadWeeks++;
        x.peak=Math.min(x.peak,Number(e.position)||100);
        if(Number(e.position)===1)x.weeksAt1++;
        x.lastEntry=e;
      }
    }
  }
  return [...m.values()].sort((a,b)=>b.totalMetric-a.totalMetric||b.weeks-a.weeks||a.peak-b.peak);
}

async function renderDecadeDetailExact(chartSeg){
  const routeStamp=routeEpoch;
  ensurePeriodDesktopStyle();
  const baseMap={songs:'songs',albums:'albums',radio:'radioSongs','streaming-songs':'streamingSongs','digital-songs-sales':'digitalSongsSales','top-streaming-albums':'topStreamingAlbums','top-album-sales':'topAlbumSales','top-music-videos':'topMusicVideos'};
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
    ['salesArtists','Top Sales Artists'],['streamingArtists','Top Streaming Artists'],['radioArtists','Radio Songs - Artists'],
    ['top-music-videos','Top Music Videos']
  ];

  const draw=async()=>{
    const pred=d=>Number(d.slice(0,4))>=Number(selected)&&Number(d.slice(0,4))<Number(selected)+10;
    const arr=(combined?(combined[selected]||[]):artistView
      ? await aggregateDecadeArtists(artistView.source,artistView.metric,pred,artistView.category)
      : aggregateDecadePeriod(data,weeklyId,pred)
    ).slice(0,['salesArtists','streamingArtists','radioArtists'].includes(chartSeg)?20:chartSeg==='top-music-videos'?50:100);
    const values=decades.map(x=>x+'s');
    const selectedLabel=selected+'s';

    const videoChart=weeklyId==='topMusicVideos';
    const cards=arr.map((entry,i)=>{
      const e={...entry,position:i+1};
      const key='decade-'+chartSeg+'-'+selected+'-'+e.position+'-'+slugify(e.name);
      const isFirst=e.position===1;
      const expanded=false;
      const mainMetric='TOTAL '+(artistView?.metric|| (weeklyId==='songs'?'points':weeklyId==='topMusicVideos'?'streams':'units')).toUpperCase();
      const mainNumber=fmtMetricValue(mainMetric,e.totalMetric);
      const toggler='<button type="button" class="action details-btn" aria-label="Toggle decade-end details" aria-expanded="'+expanded+'" data-decade-detail="'+escAttr(key)+'">'+(expanded?'−':'+')+'</button>';
      return '<article class="chart-card goat-weekly-card '+(isFirst?'goat-weekly-first':'')+'">'+
        '<div class="desktop-row">'+
          '<div class="rank-wrap"><div class="rank-num '+(isFirst?'one':'')+'">'+e.position+'</div></div>'+
          '<div class="cover '+(isFirst?'one':'')+(videoChart?' video-thumb':'')+'">'+refThumb(e,kind,true,videoChart?'topMusicVideos':'')+'</div>'+
          '<div class="goat-weekly-spacer" aria-hidden="true"></div>'+
          '<div class="entry"><div class="entry-title '+(isFirst?'one':'')+'">'+entityLink(e,kind)+'</div>'+(kind!=='artist'?'<div class="artist '+(isFirst?'one':'')+'">'+artistLink(e.artist||'')+'</div>':'')+'</div>'+
          '<div class="right"><div class="actions">'+toggler+'</div></div>'+
        '</div>'+
        '<div class="mobile-row">'+
          '<div class="m-rank"><div class="m-rank-num">'+e.position+'</div></div>'+
          '<div class="m-cover '+(isFirst?'one':'')+(videoChart?' video-thumb':'')+'">'+refThumb(e,kind,true,videoChart?'topMusicVideos':'')+'</div>'+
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
        '<div class="exact-goat-heading"><div class="exact-goat-bg">Decade-End</div><h1>'+esc(title)+'</h1><p>'+arr.length+' items · '+esc(selectedLabel)+(chartSeg==='top-music-videos'?' · Archive starts June 5, 2021':'')+'</p></div>'+
        originalYearControls('Decade',values,selectedLabel,'decadedetail')+
        '<div class="exact-chart-list'+(videoChart?' video-list':'')+'">'+cards+'</div>'+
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
    if(toggle&&menu)toggle.onclick=()=>{const open=menu.classList.toggle('open');toggle.setAttribute('aria-expanded',String(open))};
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
    ...(['goatSongs','goatAlbums','goatArtists'].includes(chartSeg)?[['units',chartSeg==='goatArtists'?'Total Artist Points':'Total Units']]:[])
  ];

  const metricValue=e=>{
    if(sort==='performance'){
      const n=Number(chartSeg==='goatSongs'?e.totalPoints:e.chartPerformance)||0;
      return cfg.metric?fmtMetricValue(cfg.metricLabel,n):n.toLocaleString('en-US',{maximumFractionDigits:1})+(chartSeg==='goatSongs'?' points':' performance');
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

    const videoChart=cfg.weeklyId==='topMusicVideos';
    const cards=displayed.map(e=>{
      const key='goat-'+chartSeg+'-'+e.position+'-'+slugify(e.name);
      const isFirst=e.position===1;
      const expanded=openDetails.has(key);
      const mainMetric=sort==='chartPerformance'?'CHART PERFORMANCE':sort==='units'?(chartSeg==='goatArtists'?'TOTAL ARTIST POINTS':'TOTAL UNITS'):(sort==='weeks'?'WEEKS ON CHART':(cfg.metricLabel?cfg.metricLabel.toUpperCase():chartSeg==='goatSongs'?'TOTAL POINTS':'CHART PERFORMANCE'));
      const mainNumber=sort==='chartPerformance'?fmtNum(e.chartPerformance):sort==='units'?(chartSeg==='goatArtists'?fmtNum(e.totalUnits):fmtSalesUnits(e.totalUnits)):sort==='weeks'?fmtNum(e.weeks):chartSeg==='goatSongs'?fmtNum(e.totalPoints):cfg.metric?fmtMetricValue(cfg.metricLabel,e.chartPerformance):fmtNum(e.chartPerformance);
      const toggler='<button type="button" class="action details-btn" aria-label="Toggle GOAT details" aria-expanded="'+expanded+'" data-goat-detail="'+escAttr(key)+'">'+(expanded?'−':'+')+'</button>';
      return '<article class="chart-card goat-weekly-card '+(isFirst?'goat-weekly-first':'')+'">'+
        '<div class="desktop-row">'+
          '<div class="rank-wrap"><div class="rank-num '+(isFirst?'one':'')+'">'+e.position+'</div></div>'+
          '<div class="cover '+(isFirst?'one':'')+(videoChart?' video-thumb':'')+'">'+refThumb(e,data.kind,true,videoChart?'topMusicVideos':'')+'</div>'+
          '<div class="goat-weekly-spacer" aria-hidden="true"></div>'+
          '<div class="entry"><div class="entry-title '+(isFirst?'one':'')+'">'+entityLink(e,data.kind)+'</div>'+(data.kind!=='artist'?'<div class="artist '+(isFirst?'one':'')+'">'+artistLink(e.artist||'')+'</div>':'')+'</div>'+
          '<div class="right"><div class="actions">'+toggler+'</div></div>'+
        '</div>'+
        '<div class="mobile-row">'+
          '<div class="m-rank"><div class="m-rank-num">'+e.position+'</div></div>'+
          '<div class="m-cover '+(isFirst?'one':'')+(videoChart?' video-thumb':'')+'">'+refThumb(e,data.kind,true,videoChart?'topMusicVideos':'')+'</div>'+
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
            '<div class="exact-goat-heading"><div class="exact-goat-bg">Greatest of All Time</div><h1>'+esc(cfg.title)+'</h1><p>'+sorted.length+' greatest of all time '+(chartSeg==='goatTopMusicVideos'?'June 5, 2021-present':'January 7, 2017-present')+'</p></div>'+
            '<div class="exact-goat-search-wrap"><input id="exactGoatSearch" value="'+escAttr(search)+'" placeholder="Search...">'+(search?'<button id="exactGoatClear">×</button>':'')+'</div>'+
            '<div class="exact-results-count">'+filtered.length+' item'+(filtered.length===1?'':'s')+' found'+(search?' matching “'+esc(search)+'”':'')+'</div>'+
            '<div class="exact-chart-list'+(videoChart?' video-list':'')+'">'+cards+'</div>'+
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

