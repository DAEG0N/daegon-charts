(function(root){
'use strict';
const YEAR='2026', START='2026-01-01', END='2026-12-31', LAST='2026-12-26', DAY=86400000;
const IDS=['songs','albums','artists'];
const RACE_LIMIT=10, ARCHIVE_START='2017-06-24';
const DEFINITIONS={
 songs:{kind:'song',label:'Daegon 100',award:'Song of the Year',metric:'points',metricLabel:'Total points',yec:'yearEndSongs'},
 albums:{kind:'album',label:'Top 100 Albums',award:'Album of the Year',metric:'units',metricLabel:'Total units',yec:'yearEndAlbums'},
 artists:{kind:'artist',label:'Artist 50',award:'Artist of the Year',metric:'points',metricLabel:'Total Artist Points',yec:'yearEndArtists'}
};
const norm=v=>String(v??'').trim().toLowerCase();
const keyOf=(e,id)=>id==='artists'?norm(e.name):norm(e.name+'||'+e.artist);
const amount=(e,id,metricNumber)=>metricNumber(e[DEFINITIONS[id].metric]??(id==='artists'?e.units??0:e.units??0));
// Display nomenclature: album units are internal thousands (1 = 1,000,
// 1,000 = 1M); song points and Artist Points print as plain totals.
const fmtValue=(id,v)=>{
 const n=Number(v||0);
 if(id!=='albums')return n.toLocaleString('en-US',{maximumFractionDigits:1});
 const actual=n*1000,a=Math.abs(actual);
 if(a>=1e9)return (actual/1e9).toLocaleString('en-US',{maximumFractionDigits:3})+'B';
 if(a>=1e6)return (actual/1e6).toLocaleString('en-US',{maximumFractionDigits:3})+'M';
 return actual.toLocaleString('en-US',{maximumFractionDigits:0});
};
const days=(a,b)=>(Date.parse(a+'T00:00:00Z')-Date.parse(b+'T00:00:00Z'))/DAY;
const localDate=()=>{
 const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Maceio',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());
 const p=Object.fromEntries(parts.map(x=>[x.type,x.value]));return p.year+'-'+p.month+'-'+p.day;
};
function sortRows(a,b,id){
 return b.totalUnits-a.totalUnits||(id==='artists'?a.name.localeCompare(b.name):a.peak-b.peak);
}
function buildSeries(data,id,until,metricNumber){
 const dates=(data?.dates||[]).filter(d=>d>=START&&d<=END&&d<=until&&(data.entriesByDate[d]||[]).some(e=>e.name&&Number(e.position)>0)).sort();
 const totals=new Map(),snapshots=[],leaders=[],byArtist=new Map();
 let previous=new Map(),previousDate='';
 const records={};
 const take=(key,value,e,date)=>{
  if(!Number.isFinite(value)||value<=0)return;
  const old=records[key];
  if(!old||value>old.value)records[key]={value,entry:{name:e.name,artist:e.artist||e.name},date,ties:1};
  else if(value===old.value&&keyOf(e,id)!==keyOf(old.entry,id))old.ties++;
 };
 let streak={key:'',weeks:0};
 for(const date of dates){
  const entries=(data.entriesByDate[date]||[]).filter(e=>e.name&&Number(e.position)>0);
  if(previousDate&&days(date,previousDate)!==7){previous=new Map();streak={key:'',weeks:0}}
  const current=new Map(),groups=new Map();
  for(const e of entries){
   const key=keyOf(e,id),pos=Number(e.position),value=amount(e,id,metricNumber);
   current.set(key,pos);
   let row=totals.get(key);
   if(!row){row={name:e.name,artist:e.artist||e.name,totalUnits:0,weeks:0,peak:pos,weeksAt1:0,top5:0,top10:0,first:date,last:date};totals.set(key,row)}
   row.totalUnits+=value;row.weeks++;row.peak=Math.min(row.peak,pos);row.last=date;
   if(pos===1)row.weeksAt1++;if(pos<=5)row.top5++;if(pos<=10)row.top10++;
   if(e.diff==='NEW')take('debut',value,e,date);
   if(previous.has(key))take('climb',previous.get(key)-pos,e,date);
   const name=id==='artists'?e.name:e.artist;
   if(name){const ak=norm(name);let a=byArtist.get(ak);if(!a){a={name,titles:new Set(),dates:new Set(),no1:new Set(),top10:new Set()};byArtist.set(ak,a)}
    a.titles.add(key);a.dates.add(date);if(pos===1)a.no1.add(key);if(pos<=10)a.top10.add(key);
    groups.set(ak,{name,count:(groups.get(ak)?.count||0)+1});}
  }
  const winner=entries.find(e=>Number(e.position)===1);
  if(winner){
   const key=keyOf(winner,id),last=leaders[leaders.length-1];
   if(last&&last.key===key&&days(date,last.end)===7){last.end=date;last.weeks++}
   else leaders.push({key,entry:winner,start:date,end:date,weeks:1});
   streak=streak.key===key?{key,weeks:streak.weeks+1}:{key,weeks:1};
   take('reign',streak.weeks,winner,date);
  }else streak={key:'',weeks:0};
  if(id!=='artists')for(const a of groups.values())take('simultaneous',a.count,{name:a.name,artist:a.name},date);
  const sorted=[...totals.values()].sort((a,b)=>sortRows(a,b,id));
  snapshots.push({date,rows:sorted.slice(0,RACE_LIMIT).map((e,i)=>({...e,position:i+1}))});
  previous=current;previousDate=date;
 }
 const rows=[...totals.values()].sort((a,b)=>sortRows(a,b,id)).map((e,i)=>({...e,position:i+1}));
 for(const row of rows){take('longevity',row.weeks,row,row.last);take('no1weeks',row.weeksAt1,row,row.last)}
 if(id!=='artists')for(const a of byArtist.values())take('entries',a.titles.size,{name:a.name,artist:a.name},'');
 return {id,dates,snapshots,rows,leaders,records,byArtist};
}
function buildHistoricalRace(data,id,until,metricNumber){
 const dates=(data?.dates||[]).filter(d=>d>=ARCHIVE_START&&d<=END&&d<=until&&(data.entriesByDate[d]||[]).some(e=>e.name&&Number(e.position)>0)).sort();
 const totals=new Map(),snapshots=[];
 // Keep only ten ranked entries per week: no full intermediate rankings or
 // statistical records are stored. An insertion-order tiebreak matches buildSeries.
 const compare=(a,b)=>sortRows(a,b,id)||a.order-b.order;
 for(const date of dates){
  for(const e of data.entriesByDate[date]||[]){
   if(!e.name||!(Number(e.position)>0))continue;
   const key=keyOf(e,id),pos=Number(e.position),value=metricNumber(e[DEFINITIONS[id].metric]??0);
   let row=totals.get(key);
   if(!row){row={name:e.name,artist:e.artist||e.name,totalUnits:0,peak:pos,order:totals.size};totals.set(key,row)}
   if(Number.isFinite(value))row.totalUnits+=value;
   row.peak=Math.min(row.peak,pos);
  }
  const top=[];
  for(const row of totals.values()){
   if(top.length===RACE_LIMIT&&compare(row,top[RACE_LIMIT-1])>=0)continue;
   let i=top.length;while(i>0&&compare(row,top[i-1])<0)i--;
   top.splice(i,0,row);if(top.length>RACE_LIMIT)top.pop();
  }
  snapshots.push({date,rows:top.map(({name,artist,totalUnits,peak},i)=>({name,artist,totalUnits,peak,position:i+1}))});
 }
 return {id,dates,snapshots};
}
function matchCrown(song,album,artist){
 return !!(song?.artist&&album?.artist&&artist?.name&&norm(song.artist)===norm(artist.name)&&norm(album.artist)===norm(artist.name));
}
const api={buildSeries,buildHistoricalRace,matchCrown};
if(typeof module!=='undefined'&&module.exports)module.exports=api;
if(!root||!root.document)return;
root.DaegonYec2026={...api,render};
async function render(ctx){
 const {portalEl,shellHtml,setMode,setMeta,appHref,esc,escAttr,fmtDate,fmtNum,entityPath,chartPath,refThumb,bindLinks,hydratePortalImages,resolveImage,loadOfficialPeriodWeekly,loadYecExact,metricNumber,curatedNewArtists,genres,loadGenreRows,isActive}=ctx;
 const now=localDate();
 const daysLeft=Math.max(0,days('2027-01-01',now));
 const link=(path,label,cls='')=>'<a class="'+cls+'" href="'+escAttr(appHref(path))+'">'+label+'</a>';
 const art=(e,kind)=>'<div class="ym-art">'+refThumb(e,kind,true)+'</div>';
 const sub=(e,id)=>id==='artists'?'': '<span class="ym-credit">'+esc(e.artist||'')+'</span>';
 const titleLink=(e,kind)=>link(entityPath(e,kind),esc(e.name),'ym-entry-link');
 const selector=(name,id)=>'<div class="ym-switch" role="group" aria-label="'+name+'">'+IDS.map(x=>'<button type="button" data-'+name+'="'+x+'" aria-pressed="'+(x===id)+'">'+({songs:'Songs',albums:'Albums',artists:'Artists'}[x])+'</button>').join('')+'</div>';
 const raceMarkup=(prefix,historical)=>'<div class="ym-race-home"><div class="ym-race-box'+(historical?' ym-race-historical':'')+'"><div class="ym-race-toolbar">'+selector('race','songs')+'<button type="button" class="ym-btn ym-outline ym-race-expand" data-race-expand aria-haspopup="dialog" aria-expanded="false"><span aria-hidden="true">⛶</span> <span data-race-expand-label>Full screen</span></button></div><div class="ym-race-top"><div><span class="ym-small" id="'+prefix+'-race-metric">TOTAL POINTS</span><h3 id="'+prefix+'-race-date">Loading…</h3></div><div class="ym-race-actions">'+(historical?'<select class="ym-race-select" data-race-speed aria-label="Playback speed" disabled><option value="1">1×</option><option value="2">2×</option><option value="4" selected>4×</option></select>':'')+'<button class="ym-btn ym-play" data-race-play disabled>▶ Play</button></div></div><div id="'+prefix+'-race-bars" class="ym-bars" aria-live="off"></div><div class="ym-race-controls"><button type="button" data-race-step="-1" aria-label="Previous week" disabled>←</button><input aria-label="Chart week" id="'+prefix+'-range" type="range" min="0" max="0" value="0" disabled><button type="button" data-race-step="1" aria-label="Next week" disabled>→</button></div><div class="ym-range-labels"><span id="'+prefix+'-first"></span>'+(historical?'<select class="ym-race-select ym-race-year" data-race-year aria-label="Jump to year" disabled><option>Year</option></select>':'')+'<span id="'+prefix+'-last"></span></div></div></div><dialog class="ym-race-modal" aria-label="'+(historical?'2017–2026 Historical Chart Race':'2026 Chart Race')+' - full screen"></dialog>';
 const main='<main class="ym-page" id="ym-page">'+
 '<header class="ym-hero"><div class="ym-hero-inner"><div class="ym-hero-top"><span>DAEGON CHARTS</span><span class="ym-pill" id="ym-status">2026 YEAR-END</span></div><div class="ym-hero-body"><div class="ym-year" aria-label="2026">2026</div><div class="ym-hero-copy"><h1>THE YEAR<br>IN MOTION<span>.</span></h1><p>One year. Every chart. All the moments that made it.</p></div></div><div class="ym-hero-footer"><span>JAN 1 — DEC 31, 2026</span><span id="ym-cutoff">'+'52 WEEKS \u2022 OFFICIAL EDITION'+'</span><a class="ym-hero-link" href="#ym-overview">Explore 2026 ↓</a></div></div></header>'+
 '<div class="ym-wrap"><div class="ym-nav-slot"><div class="ym-nav-band"><nav class="ym-jump" aria-label="Year in Motion sections"><a href="#ym-overview">Overview</a><a href="#ym-stories">Stories</a><a href="#ym-big">The Big Three</a><a href="#ym-race">Chart Race</a><a href="#ym-genres">Genres</a><a href="#ym-no1">Number Ones</a><a href="#ym-records">Records</a><a href="#ym-class">New Artists</a><a href="#artist-report">Artist Report</a><a href="#ym-decade">2017–2026</a></nav><div class="ym-reading-track" aria-hidden="true"><div class="ym-reading-fill"></div></div></div></div>'+
 '<div class="ym-notice" id="ym-notice" role="status"><span>YEAR-END 2026</span> Loading the official 52-week annual results.</div>'+
 '<section class="ym-section ym-overview" id="ym-overview"><div class="ym-section-head"><div><h2>2026 in numbers</h2><p>All 52 published weeks of 2026, through the final edition of December 26.</p></div></div><div class="ym-overview-grid" id="ym-overview-grid"><div class="ym-placeholder">Loading the 2026 chart archive…</div></div></section>'+
 '<section class="ym-section" id="ym-stories"><div class="ym-section-head"><div><h2>2026 Stories</h2><p>Watch the year unfold in animated, shareable collages made from the published rankings.</p></div></div><div id="ym-story-studio" class="ym-placeholder" aria-live="off">Preparing stories from the chart archive…</div></section>'+
 '<section class="ym-section" id="ym-big"><div class="ym-section-head"><div><h2>The Big Three</h2><p id="ym-big-caption">The leaders of the three flagship charts.</p></div></div><div class="ym-big-grid" id="ym-big-grid">'+IDS.map(id=>'<div class="ym-placeholder"><div> '+DEFINITIONS[id].award+'</div><span>Loading chart data…</span></div>').join('')+'</div></section>'+
 '<section class="ym-section" id="ym-race"><div class="ym-section-head"><div><h2>Chart Race</h2><p>Watch the cumulative Top 10 evolve with each published week.</p></div></div>'+raceMarkup('ym',false)+'</section>'+
 '<section class="ym-section" id="ym-genres"><div class="ym-section-head"><div><h2>Sound of 2026</h2><p>Song, album and artist highlights from every year-end genre chart.</p></div></div><div id="ym-genre-grid" class="ym-genre-grid"><div class="ym-placeholder">Loading genre rankings…</div></div></section>'+
 '<section class="ym-section" id="ym-no1"><div class="ym-section-head"><div><h2>The Number Ones</h2><p>Every reign, in chronological order.</p></div>'+selector('leaders','songs')+'</div><div class="ym-summary" id="ym-no1-summary"></div><div class="ym-leaders" id="ym-leaders-list"></div><button class="ym-btn ym-outline" id="ym-leaders-more" hidden>Show all reigns</button></section>'+
 '<section class="ym-section" id="ym-records"><div class="ym-section-head"><div><h2>The Record Book</h2><p>Records from the published 2026 weeks, not all-time totals.</p></div>'+selector('records','songs')+'</div><div class="ym-record-grid" id="ym-record-grid"></div></section>'+
 '<section class="ym-section" id="ym-class"><div class="ym-section-head"><div><h2>The Class of 2026</h2><p>Eligible new artists, ranked by Artist Points.</p></div></div><div class="ym-class-grid" id="ym-class-grid"></div></section>'+
 '<section class="ym-section" id="artist-report"><div class="ym-section-head"><div><h2>Artist Report 2026</h2><p>Look up an artist and create a shareable annual report card.</p></div></div><div class="ym-report-control"><label for="ym-artist-search">Artist</label><input id="ym-artist-search" type="search" placeholder="Search an artist…" list="ym-artist-list" autocomplete="off" disabled><datalist id="ym-artist-list"></datalist><button class="ym-btn" id="ym-report-submit" disabled>View report</button></div><div id="ym-report" class="ym-report"></div></section>'+
 '<section class="ym-section" id="ym-decade"><div class="ym-section-head"><div><h2>Ten Chart Years</h2><p>2017–2026 · The archive begins June 24, 2017.</p></div></div><div class="ym-history-grid" id="ym-years"></div><div id="ym-history-detail"></div><div class="ym-crown" id="ym-crown"></div><div class="ym-historical-race" id="ym-history-race"><div class="ym-section-head"><div><h2>The Decade in Motion</h2><p>Follow the cumulative Top 10 from the first chart week on June 24, 2017 through the latest published edition. Every week counts; totals never reset at the start of a year.</p></div></div>'+raceMarkup('ym-history',true)+'</div></section>'+
 '<section class="ym-section"><div class="ym-section-head"><div><h2>Beyond the rankings</h2></div></div><div class="ym-more-grid">'+
 link('/year-end','<span>YEAR-END ARCHIVE</span><strong>Explore every chart</strong><small>Overall, genres, streaming, sales and radio →</small>','ym-more')+
 link('/chart-beat','<span>CHART BEAT</span><strong>The stories behind the numbers</strong><small>Read the archive →</small>','ym-more')+
 link('/awards','<span>DAEGON AWARDS</span><strong>Artistic recognition</strong><small>Separate from the statistical rankings →</small>','ym-more')+'</div></section>'+
 '<footer class="ym-footer"><span>DAEGON CHARTS • 2026</span><p>Data: official weekly Daegon Charts archive. Rankings sum points for songs, units for albums and Artist Points for artists across the 52 weekly editions of 2026.</p>'+link('/methodology','Methodology →')+'</footer></div></main>';
 setMode(true);portalEl.innerHTML=shellHtml(main);setMeta('2026 - The Year in Motion','Explore the Daegon Charts 2026 year-end experience, chart race, number ones, records and artist reports.','/year-end/2026');
 const page=portalEl.querySelector('#ym-page'),q=s=>page.querySelector(s),qa=s=>[...page.querySelectorAll(s)];
 const alive=()=>page.isConnected&&isActive();
 const motion=window.DaegonYecMotion?.mount(page,{fmtNum,isActive:alive});
 const pending=await Promise.allSettled(IDS.map(id=>loadOfficialPeriodWeekly(id)));
 if(!alive())return;
 const datasets=Object.fromEntries(IDS.map((id,i)=>[id,pending[i].status==='fulfilled'?pending[i].value:null]));
 const until=now<LAST?LAST:now; // final edition of Dec 26, 2026 is published and frozen
 const series=Object.fromEntries(IDS.map(id=>[id,buildSeries(datasets[id],id,until,metricNumber)]));
 const complete=IDS.every(id=>series[id].dates.includes(LAST)&&series[id].dates.length===52);
 const available=IDS.filter(id=>series[id].dates.length);
 const through=available.map(id=>series[id].dates.at(-1)).sort()[0];
 const status=complete?'YEAR-END 2026':'PROVISIONAL';
 const countAttr=value=>typeof value==='number'&&Number.isFinite(value)&&value>=0&&Number.isInteger(value)?' data-ym-count="'+value+'"':'';
 const numberMarkup=value=>typeof value==='number'?fmtNum(value):esc(String(value));
 const overview=[
  ['Published weeks',available.length===3?series.songs.dates.filter(d=>series.albums.dates.includes(d)&&series.artists.dates.includes(d)).length:null,'Across all three charts'],
  ['Songs charted',series.songs.dates.length?series.songs.rows.length:null,'Daegon 100'],
  ['Albums charted',series.albums.dates.length?series.albums.rows.length:null,'Top 100 Albums'],
  ['Artists charted',series.artists.dates.length?series.artists.rows.length:null,'Artist 50']
 ];
 q('#ym-overview-grid').innerHTML=overview.map(([label,value,detail])=>'<article class="ym-overview-card"><span>'+label+'</span><strong'+countAttr(value)+'>'+ (value===null?'—':fmtNum(value))+'</strong><small>'+detail+'</small></article>').join('');
 q('#ym-status').textContent=complete?'2026 OFFICIAL EDITION':'2026 PREVIEW • NOT FINAL';
 q('#ym-notice').innerHTML='<span>'+status+'</span> '+(complete?'The final weekly edition is published: the 52-week 2026 year-end rankings are official.':through?'Preview based on published weeks through '+esc(fmtDate(through))+' (latest common coverage). Official annual results remain locked until the calendar year and final editions are complete.':'Published chart data could not be loaded. No results have been estimated.');
 if(available.length<3)q('#ym-notice').insertAdjacentHTML('beforeend',' <button class="ym-inline" data-retry>Retry data</button>');
 const retry=q('[data-retry]');if(retry)retry.onclick=()=>render(ctx);
 q('#ym-big-caption').textContent=complete?'The official year-end chart leaders.':'Current leaders to date — not the final winners.';
 q('#ym-big-grid').innerHTML=IDS.map(id=>{
  const def=DEFINITIONS[id],e=series[id].rows[0];
  if(!e)return '<article class="ym-placeholder"><strong>'+def.award+'</strong><span>Data unavailable</span></article>';
  const open=complete?link('/year-end/'+def.yec+'?year=2026','Full chart →','ym-big-link'):link(entityPath(e,def.kind),'Chart history →','ym-big-link');
  return '<article class="ym-winner"><div class="ym-winner-label"><span>'+def.award+'</span><b>'+ (complete?'#1':'#1 TO DATE')+'</b></div>'+art(e,def.kind)+'<div class="ym-winner-copy"><h3>'+titleLink(e,def.kind)+'</h3>'+sub(e,id)+'<div class="ym-winner-value"><strong'+countAttr(e.totalUnits)+'>'+fmtValue(id,e.totalUnits)+'</strong><span>'+def.metricLabel+'</span></div>'+open+'</div></article>';
 }).join('');
 let leader=available[0]||'songs',record=leader,more=false;
 const pressed=(group,id)=>qa('[data-'+group+']').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset[group]===id)));
 const players=[];
 function mountRace(host,prefix,getSeries,historical=false){
  const rq=s=>host.querySelector(s),rqa=s=>[...host.querySelectorAll(s)];
  let race=available[0]||'songs',raceIndex=0,timer=null,speed=historical?4:1;
  const intervalMs=()=>650/speed;
  const raceHome=rq('.ym-race-home'),raceBox=rq('.ym-race-box'),raceModal=rq('.ym-race-modal'),expand=rq('[data-race-expand]');
  const speedSelect=rq('[data-race-speed]'),yearSelect=rq('[data-race-year]');
  function stop(){clearInterval(timer);timer=null;rq('[data-race-play]').textContent='▶ Play'}
  // Retain a row (and its artwork) by chart identity across the weekly animation.
  // Only visible entries need an artwork request; completed requests are reused on replay.
  const raceRows=new Map();
  const raceBars=rq('#'+prefix+'-race-bars');
  function raceRow(e,id){
   const key=id+'|'+keyOf(e,id);
   if(raceRows.has(key))return raceRows.get(key);
   const kind=DEFINITIONS[id].kind,row=document.createElement('div');
   row.className='ym-bar-row';
   row.innerHTML='<span class="ym-bar-rank"></span><div class="ym-race-art">'+refThumb(e,kind,true)+'</div><span class="ym-bar-name">'+esc(e.name)+sub(e,id)+'</span><div class="ym-bar-track" aria-hidden="true"><div class="ym-bar-fill"></div></div><strong></strong>';
   const thumb=row.querySelector('.ref-thumb');
   // Use the site's existing square artwork resolver, not repeated page-wide hydration.
   thumb.removeAttribute('data-portal-image');thumb.setAttribute('aria-hidden','true');
   const ref={row,rank:row.querySelector('.ym-bar-rank'),name:row.querySelector('.ym-bar-name'),fill:row.querySelector('.ym-bar-fill'),value:row.querySelector('strong')};
   raceRows.set(key,ref);
   Promise.resolve().then(()=>typeof resolveImage==='function'?resolveImage(e,{kind}):'').then(url=>{
    if(!url||!alive())return;
    const img=document.createElement('img');
    img.alt='';img.decoding='async';
    img.onload=()=>thumb.replaceChildren(img);
    img.src=url;
   }).catch(()=>{});
   return ref;
  }
  function drawRace(){
   const s=getSeries(race),snap=s.snapshots[raceIndex];rqa('[data-race]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.race===race)));
   const range=rq('#'+prefix+'-range'),play=rq('[data-race-play]');
   range.disabled=!snap;play.disabled=s.snapshots.length<2;range.max=Math.max(0,s.snapshots.length-1);range.value=raceIndex;
   rq('[data-race-step="-1"]').disabled=raceIndex===0||!snap;
   rq('[data-race-step="1"]').disabled=!snap||raceIndex>=s.snapshots.length-1;
   rq('#'+prefix+'-race-metric').textContent=DEFINITIONS[race].metricLabel.toUpperCase()+(historical&&snap?' · WEEK '+(raceIndex+1)+'/'+s.dates.length:'');
   rq('#'+prefix+'-race-date').textContent=snap?fmtDate(snap.date):'No published weeks';
   rq('#'+prefix+'-first').textContent=s.dates.length?fmtDate(s.dates[0]):'';
   rq('#'+prefix+'-last').textContent=s.dates.length?fmtDate(s.dates.at(-1)):'';
   if(speedSelect)speedSelect.disabled=s.dates.length<2;
   if(yearSelect){
    const years=[...new Set(s.dates.map(d=>d.slice(0,4)))],signature=years.join(',');
    if(yearSelect.dataset.years!==signature){yearSelect.dataset.years=signature;yearSelect.replaceChildren(...years.map(y=>new Option(y,y)))}
    yearSelect.disabled=!snap;yearSelect.value=snap?.date.slice(0,4)||'';
   }
   raceBox.style.setProperty('--ym-race-duration',Math.min(280,intervalMs()*.75)+'ms');
   const max=Math.max(1,...(snap?.rows||[]).map(e=>e.totalUnits));
   if(!snap){raceBars.innerHTML='<p class="ym-empty">No chart data available.</p>';return}
   raceBars.style.setProperty('--ym-race-count',Math.max(1,snap.rows.length));
   const refs=snap.rows.map((e,i)=>{
    const ref=raceRow(e,race);
    ref.rank.textContent=String(i+1);
    ref.name.innerHTML='<span class="ym-bar-title">'+esc(e.name)+'</span>'+sub(e,race);
    ref.name.title=e.name+(race!=='artists'&&e.artist?' - '+e.artist:'');
    ref.fill.style.width=Math.max(0,e.totalUnits/max*100).toFixed(2)+'%';
    ref.value.textContent=fmtValue(race,e.totalUnits);
    return ref;
   });
   const keep=new Set(refs.map(ref=>ref.row));
   // FLIP reordering keeps the chart race in motion while the cumulative bars grow.
   const moving=timer&&!window.matchMedia('(prefers-reduced-motion: reduce)').matches;
   const positions=moving?new Map([...raceBars.children].filter(el=>keep.has(el)).map(el=>[el,el.getBoundingClientRect().top])):null;
   for(const child of [...raceBars.children])if(!keep.has(child))child.remove();
   refs.forEach((ref,i)=>{if(raceBars.children[i]!==ref.row)raceBars.insertBefore(ref.row,raceBars.children[i]||null)});
   if(positions)for(const {row} of refs){
    const before=positions.get(row),rect=row.getBoundingClientRect();
    if(before!==undefined&&rect.bottom>0&&rect.top<window.innerHeight&&Math.abs(before-rect.top)>1&&typeof row.animate==='function'){
     row.animate([{translate:'0 '+(before-rect.top)+'px'},{translate:'0 0px'}],{duration:Math.min(310,intervalMs()*.75),easing:'cubic-bezier(.2,.75,.2,1)'});
    }
   }
  }
  raceIndex=Math.max(0,getSeries(race).dates.length-1);
  rqa('[data-race]').forEach(b=>b.onclick=()=>{stop();race=b.dataset.race;raceIndex=Math.max(0,getSeries(race).dates.length-1);drawRace()});
  rq('#'+prefix+'-range').oninput=e=>{stop();raceIndex=Number(e.target.value);drawRace()};
  rqa('[data-race-step]').forEach(b=>b.onclick=()=>{stop();raceIndex=Math.max(0,Math.min(getSeries(race).dates.length-1,raceIndex+Number(b.dataset.raceStep)));drawRace()});
  const controller={stop};players.push(controller);
  function startPlayback(){
   if(getSeries(race).dates.length<2)return;
   players.forEach(p=>{if(p!==controller)p.stop()});
   if(raceIndex===getSeries(race).dates.length-1)raceIndex=0;
   drawRace();rq('[data-race-play]').textContent='❚❚ Pause';
   timer=setInterval(()=>{if(!alive()){clearInterval(timer);timer=null;return}if(raceIndex>=getSeries(race).dates.length-1){stop();return}raceIndex++;drawRace()},intervalMs());
  }
  rq('[data-race-play]').onclick=()=>timer?stop():startPlayback();
  if(speedSelect)speedSelect.onchange=()=>{const playing=!!timer;stop();speed=Number(speedSelect.value)||1;if(playing)startPlayback();else drawRace()};
  if(yearSelect)yearSelect.onchange=()=>{stop();const index=getSeries(race).dates.findIndex(d=>d.startsWith(yearSelect.value));if(index>=0){raceIndex=index;drawRace()}};
  drawRace();
  // Native modal top layer escapes the site header and sticky chapter bar, including iOS Safari.
  // Move the actual player, so the selected chart, week, artwork and playback all stay in sync.
  let expanded=false;
  function restoreRace(){
   if(!expanded)return;
   expanded=false;
   raceHome.appendChild(raceBox);raceHome.style.minHeight='';
   raceModal.removeAttribute('open');
   expand.setAttribute('aria-expanded','false');expand.querySelector('[data-race-expand-label]').textContent='Full screen';
   expand.firstElementChild.textContent='⛶';
   if(alive())expand.focus({preventScroll:true});
  }
  function closeRace(){
   if(typeof raceModal.close==='function'&&raceModal.open)raceModal.close();
   restoreRace();
  }
  function openRace(){
   if(expanded)return;
   players.forEach(p=>{if(p!==controller)p.stop()});
   raceHome.style.minHeight=raceBox.offsetHeight+'px';expanded=true;
   raceModal.appendChild(raceBox);
   expand.setAttribute('aria-expanded','true');expand.querySelector('[data-race-expand-label]').textContent='Exit';
   expand.firstElementChild.textContent='×';
   try{raceModal.showModal()}catch{raceModal.setAttribute('open','')}
   expand.focus({preventScroll:true});
  }
  expand.onclick=()=>expanded?closeRace():openRace();
  raceModal.addEventListener('cancel',e=>{e.preventDefault();closeRace()});
  raceModal.addEventListener('close',()=>{if(!raceModal.open)restoreRace()});
  raceModal.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();closeRace()}});
  return controller;
 }
 mountRace(q('#ym-race'),'ym',id=>series[id]);
 // Use the very same year-end genre browser and the editorial 2026 classifications.
 // A missing curated entry is not promoted into a different leader or given invented totals.
 const genreGrid=q('#ym-genre-grid');
 const genreIds=Array.isArray(genres)?genres:[];
 const genreLabel=g=>g==='Dance/Eletronic'?'Dance/Electronic':g;
 const genreSpecs=[['songs','Top Song'],['albums','Top Album'],['artists','Top Artist']];
 function genreItem(e,id,label,unavailable){
  const def=DEFINITIONS[id];
  if(!e||e.totalUnits==null||!Number.isFinite(e.totalUnits))return '<div class="ym-genre-entry ym-genre-empty"><div><span class="ym-small">'+label+'</span><p>'+esc(unavailable?'Data unavailable':e?'No published result for the curated leader':'No eligible entry')+'</p></div></div>';
  return '<div class="ym-genre-entry">'+art(e,def.kind)+'<div><span class="ym-small">'+label+' <b>#1'+(complete?'':' TO DATE')+'</b></span><h4>'+titleLink(e,def.kind)+'</h4>'+sub(e,id)+'<span class="ym-genre-value"><strong'+countAttr(e.totalUnits)+'>'+fmtValue(id,e.totalUnits)+'</strong> '+(id==='artists'?'Genre points':def.metricLabel)+'</span></div></div>';
 }
 function genreRanking(rows,id,label){
  const def=DEFINITIONS[id];
  return '<div class="ym-genre-ranking"><h4>'+label+'</h4>'+(rows.length?'<ol>'+rows.map((e,i)=>'<li><span class="ym-genre-rank">'+(i+1)+'</span><div>'+titleLink(e,def.kind)+sub(e,id)+'</div><b>'+(e.totalUnits!=null&&Number.isFinite(e.totalUnits)?fmtValue(id,e.totalUnits):'—')+'</b></li>').join('')+'</ol>':'<p>No eligible entries.</p>')+'</div>';
 }
 async function drawGenres(){
  if(!genreIds.length||typeof loadGenreRows!=='function'){genreGrid.innerHTML='<p class="ym-empty">Genre rankings unavailable.</p>';return}
  const results=await Promise.all(genreIds.map(async genre=>({
   genre,groups:await Promise.allSettled(genreSpecs.map(([id])=>datasets[id]?loadGenreRows(YEAR,genre,DEFINITIONS[id].kind,now):Promise.reject(new Error('Chart unavailable'))))
  })));
  if(!alive())return;
  const rows=result=>result.status==='fulfilled'?result.value:[];
  genreGrid.innerHTML=results.map(({genre,groups},i)=>'<article class="ym-genre"><header class="ym-genre-head"><h3>'+esc(genreLabel(genre))+'</h3><span>'+ (complete?'2026 YEAR-END':'2026 PREVIEW')+'</span></header><div class="ym-genre-leaders">'+groups.map((group,j)=>genreItem(rows(group)[0],genreSpecs[j][0],genreSpecs[j][1],group.status==='rejected')).join('')+'</div>'+(groups.some(group=>rows(group).length>1)?'<details class="ym-genre-detail" data-genre-detail="'+i+'"><summary>View genre rankings</summary><div class="ym-genre-lists"></div></details>':'')+'</article>').join('');
  qa('[data-genre-detail]').forEach(detail=>detail.addEventListener('toggle',()=>{
   if(!detail.open||detail.dataset.loaded)return;detail.dataset.loaded='true';
   const {groups}=results[Number(detail.dataset.genreDetail)];
   detail.querySelector('.ym-genre-lists').innerHTML=groups.map((group,j)=>genreRanking(rows(group),genreSpecs[j][0],genreSpecs[j][1]+'s')).join('');
   bindLinks();
  }));
  if(results.some(x=>x.groups.some(g=>g.status==='rejected'))){
   const button=document.createElement('button');button.className='ym-btn ym-outline ym-genre-retry';button.textContent='Retry genre data';button.onclick=()=>{button.disabled=true;drawGenres()};genreGrid.appendChild(button);
  }
  bindLinks();hydratePortalImages();
 }
 const genreLoad=drawGenres();
 function drawLeaders(){
  const s=series[leader],def=DEFINITIONS[leader];pressed('leaders',leader);
  const uniqueLeaders=new Set(s.leaders.map(x=>x.key)).size,leaderWeeks=s.leaders.reduce((n,x)=>n+x.weeks,0);
  q('#ym-no1-summary').innerHTML=s.dates.length?'<strong'+countAttr(uniqueLeaders)+'>'+fmtNum(uniqueLeaders)+'</strong> unique chart leaders <span>·</span> <strong'+countAttr(leaderWeeks)+'>'+fmtNum(leaderWeeks)+'</strong> weeks with a recorded #1':'No published weeks loaded.';
  q('#ym-leaders-list').innerHTML=(more?s.leaders:s.leaders.slice(0,8)).map(x=>'<article class="ym-leader">'+art(x.entry,def.kind)+'<div><span class="ym-small">'+esc(fmtDate(x.start))+(x.end!==x.start?' – '+esc(fmtDate(x.end)):'')+'</span><h3>'+titleLink(x.entry,def.kind)+'</h3>'+sub(x.entry,leader)+'<span class="ym-leader-weeks">'+x.weeks+' '+(x.weeks===1?'week':'weeks')+' at #1</span>'+link(chartPath(leader,x.start),'View edition →','ym-edition')+'</div></article>').join('')||'<p class="ym-empty">No published leaders for this chart.</p>';
  const button=q('#ym-leaders-more');button.hidden=s.leaders.length<=8;button.textContent=more?'Show fewer reigns':'Show all '+s.leaders.length+' reigns';
  bindLinks();hydratePortalImages();
 }
 qa('[data-leaders]').forEach(b=>b.onclick=()=>{leader=b.dataset.leaders;more=false;drawLeaders()});
 q('#ym-leaders-more').onclick=()=>{more=!more;drawLeaders()};
 drawLeaders();
 function drawRecords(){
  const s=series[record],def=DEFINITIONS[record];pressed('records',record);
  const specs=[['debut','Biggest Debut',record==='artists'?'Artist Points':def.metric==='points'?'points':'units'],['climb','Biggest Climber','positions'],['longevity','Longest Chart Run','weeks in 2026'],['reign','Longest Consecutive Reign','consecutive weeks at #1'],['no1weeks','Most Weeks at #1','weeks at #1']];
  if(record!=='artists')specs.push(['simultaneous','Most Simultaneous Entries','entries in one week'],['entries','Most Chart Entries','distinct entries in 2026']);
  q('#ym-record-grid').innerHTML=specs.map(([key,label,unit])=>{
   const r=s.records[key];if(!r)return '<article class="ym-record"><span>'+label+'</span><strong>—</strong><small>No documented result</small></article>';
   const kind=['simultaneous','entries'].includes(key)?'artist':def.kind;
   return '<article class="ym-record"><span>'+label+'</span><strong'+countAttr(r.value)+'>'+(key==='debut'?fmtValue(record,r.value):fmtNum(r.value))+'</strong><small>'+unit+(r.ties>1?' · shared record':'')+'</small><h3>'+titleLink(r.entry,kind)+'</h3>'+(kind!=='artist'?sub(r.entry,record):'')+(r.date?link(chartPath(record,r.date),'View edition →','ym-edition'):'')+'</article>';
  }).join('');
  bindLinks();
 }
 qa('[data-records]').forEach(b=>b.onclick=()=>{record=b.dataset.records;drawRecords()});drawRecords();
 const eligible=new Set((curatedNewArtists||[]).map(norm));
 const newRows=series.artists.rows.filter(e=>eligible.has(norm(e.name))).sort((a,b)=>b.totalUnits-a.totalUnits||a.peak-b.peak).slice(0,10);
 q('#ym-class-grid').innerHTML=newRows.map((e,i)=>'<article class="ym-new">'+art(e,'artist')+'<div><span class="ym-small">#'+(i+1)+(complete?'':' TO DATE')+'</span><h3>'+titleLink(e,'artist')+'</h3><span class="ym-credit"><b'+countAttr(e.totalUnits)+'>'+fmtNum(e.totalUnits)+'</b> Artist Points</span></div></article>').join('')||'<p class="ym-empty">New artist data unavailable.</p>';
 const storyHost=q('#ym-story-studio');
 storyHost.classList.remove('ym-placeholder');
 if(window.DaegonYecStories)window.DaegonYecStories.mount(storyHost,{series,newRows,complete,resolveImage:ctx.resolveImage});
 else storyHost.textContent='Story studio could not load. Refresh the page to retry.';
 const artistMap=new Map();
 for(const id of IDS)for(const [key,a] of series[id].byArtist)if(!artistMap.has(key))artistMap.set(key,a.name);
 const artistNames=[...artistMap.values()].sort((a,b)=>a.localeCompare(b));
 const input=q('#ym-artist-search'),submit=q('#ym-report-submit');
 q('#ym-artist-list').innerHTML=artistNames.map(n=>'<option value="'+escAttr(n)+'"></option>').join('');
 input.disabled=submit.disabled=!artistNames.length;
 let history={};
 function reportFor(name){
  const key=norm(name),a=series.artists.rows.find(e=>norm(e.name)===key),old=history.artists?.entriesByYear?.['2025']?.find(e=>norm(e.name)===key);
  const song=series.songs.byArtist.get(key),album=series.albums.byArtist.get(key);
  return {name:artistMap.get(key)||name,a,old,song,album};
 }
 function stat(label,value){return '<div><strong'+countAttr(value)+'>'+numberMarkup(value)+'</strong><span>'+label+'</span></div>'}
 function drawReport(){
  const name=input.value.trim(),key=norm(name);
  if(!artistMap.has(key)){q('#ym-report').innerHTML='<p class="ym-empty">Select an artist with a published 2026 chart entry.</p>';return}
  const r=reportFor(name),a=r.a,rank=a&&a.position<=100?'#'+a.position:'—';
  const datum=(id,value)=>datasets[id]?value:'—';
  const movement=r.old&&a?'2025 #'+r.old.position+' → 2026 #'+a.position:'';
  q('#ym-report').innerHTML='<div class="ym-report-card"><div class="ym-report-header">'+art({name:r.name,artist:r.name},'artist')+'<div><span class="ym-small">'+status+' ARTIST REPORT</span><h3>'+link(entityPath({name:r.name,artist:r.name},'artist'),esc(r.name))+'</h3><span>'+esc(movement)+'</span></div><b class="ym-report-year">26</b></div><div class="ym-report-grid">'+stat('Year-End Artists'+(complete?'':' to date'),rank)+stat('Artist Points',a?a.totalUnits:datum('artists','—'))+stat('Artist 50 weeks',a?.weeks??datum('artists',0))+stat('Weeks at #1',a?.weeksAt1??datum('artists',0))+stat('Weeks in Top 5',a?.top5??datum('artists',0))+stat('Weeks in Top 10',a?.top10??datum('artists',0))+stat('Songs charted',datum('songs',r.song?.titles.size??0))+stat('Albums charted',datum('albums',r.album?.titles.size??0))+'</div><div class="ym-report-actions"><button class="ym-btn" data-report-download>Download PNG</button><button class="ym-btn ym-outline" data-report-copy>Copy text</button><span role="status" data-report-status></span></div></div>';
  const lines=[r.name+' | Daegon Charts 2026 '+status,'Year-End Artists: '+rank,'Artist Points: '+(a?fmtNum(a.totalUnits):'—'),'Weeks at #1: '+(a?.weeksAt1??datum('artists',0)),'Songs charted: '+datum('songs',r.song?.titles.size??0),'Albums charted: '+datum('albums',r.album?.titles.size??0),'Data through '+(through?fmtDate(through):'available published weeks')];
  q('[data-report-copy]').onclick=async()=>{try{await navigator.clipboard.writeText(lines.join('\n'));q('[data-report-status]').textContent='Copied'}catch{q('[data-report-status]').textContent='Clipboard unavailable. Use Download PNG instead.'}};
  q('[data-report-download]').onclick=()=>{
   const canvas=document.createElement('canvas');canvas.width=1080;canvas.height=1080;const c=canvas.getContext('2d');if(!c)return;
   c.fillStyle='#141414';c.fillRect(0,0,1080,1080);c.fillStyle='#ff6d00';c.fillRect(0,0,1080,28);
   c.font='bold 38px Arial';c.fillText('DAEGON CHARTS',64,99);c.font='900 188px Arial';c.fillText('2026',54,295);
   c.fillStyle='#fff';let size=74;do{c.font='bold '+size+'px Arial';size-=2}while(c.measureText(r.name).width>950&&size>22);c.fillText(r.name,64,390,950);
   c.font='bold 30px Arial';c.fillStyle='#ff6d00';c.fillText(status+' ARTIST REPORT',64,450);
   c.fillStyle='#fff';c.font='bold 40px Arial';lines.slice(1,6).forEach((l,i)=>c.fillText(l,64,535+i*86,950));
   c.fillStyle='#b5b5b5';c.font='28px Arial';c.fillText(lines.at(-1),64,1000,950);
   canvas.toBlob(blob=>{if(!blob)return;const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='daegon-2026-'+r.name.replace(/[^\p{L}\p{N}]+/gu,'-')+'.png';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000)},'image/png');
  };
  bindLinks();hydratePortalImages();
 }
 input.onchange=drawReport;input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();drawReport()}};submit.onclick=drawReport;
 const requested=new URLSearchParams(location.search).get('artist');
 if(requested)input.value=artistMap.get(norm(requested))||requested;
 else input.value=series.artists.rows[0]?.name||artistNames[0]||'';
 if(input.value)drawReport();else q('#ym-report').innerHTML='<p class="ym-empty">Artist reports will be available when chart data loads.</p>';
 await genreLoad;
 if(!alive())return;
 if(!requested&&!['#ym-decade','#ym-history-race'].includes(location.hash))motion?.restoreAnchor();
 const historyResult=await Promise.allSettled(IDS.map(id=>datasets[id]?loadYecExact(DEFINITIONS[id].yec):Promise.resolve(null)));
 if(!alive())return;
 history=Object.fromEntries(IDS.map((id,i)=>[id,historyResult[i].status==='fulfilled'?historyResult[i].value:null]));
 let year='2026';
 const entriesFor=y=>IDS.map(id=>y==='2026'?series[id].rows[0]:history[id]?.entriesByYear?.[y]?.[0]);
 const years=Array.from({length:10},(_,i)=>String(2017+i));
 q('#ym-years').innerHTML=years.map(y=>'<button type="button" data-year="'+y+'" aria-pressed="'+(y===year)+'">'+y+'</button>').join('');
 function drawHistory(){
  qa('[data-year]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.year===year)));
  const rows=entriesFor(year);
  q('#ym-history-detail').innerHTML='<div class="ym-history-head"><strong>'+year+(year==='2026'&&!complete?' • PROVISIONAL':'')+'</strong>'+link(year==='2026'&&!complete?'/year-end':'/year-end?year='+year,year==='2026'&&!complete?'Explore the archive →':'Full year-end charts →')+'</div><div class="ym-history-cards">'+rows.map((e,i)=>{const id=IDS[i],def=DEFINITIONS[id];return e?'<article>'+art(e,def.kind)+'<div><span class="ym-small">'+def.award+'</span><h3>'+titleLink(e,def.kind)+'</h3>'+sub(e,id)+'</div></article>':'<p class="ym-empty">'+def.award+' unavailable</p>'}).join('')+'</div>';
  bindLinks();hydratePortalImages();
 }
 qa('[data-year]').forEach(b=>b.onclick=()=>{year=b.dataset.year;drawHistory()});drawHistory();
 const crowns=years.filter(y=>y!=='2026'||complete).map(y=>({y,rows:entriesFor(y)})).filter(x=>matchCrown(...x.rows));
 const hasCompleteHistory=years.filter(y=>y!=='2026').every(y=>entriesFor(y).every(Boolean));
 q('#ym-crown').innerHTML='<div><span class="ym-small">THE TRIPLE CROWN</span><h3>One artist. Three year-end #1s.</h3><p>Song, album and artist of the year credited to the same main artist, evaluated only for completed editions.</p></div><div>'+(crowns.length?crowns.map(x=>'<p><strong>'+x.y+'</strong> '+esc(x.rows[2].name)+'</p>').join(''):hasCompleteHistory?'<strong>No Triple Crown recorded in completed editions.</strong>':'<strong>Historical coverage incomplete.</strong>')+'</div>';
 const historicalSeries={};
 mountRace(q('#ym-history-race'),'ym-history',id=>historicalSeries[id]||(historicalSeries[id]=buildHistoricalRace(datasets[id],id,until,metricNumber)),true);
 if(input.value&&artistMap.has(norm(input.value)))drawReport();
 if(requested&&alive())requestAnimationFrame(()=>q('#artist-report').scrollIntoView({block:'start'}));
 else motion?.restoreAnchor();
 bindLinks();hydratePortalImages();
}
})(typeof window!=='undefined'?window:null);
