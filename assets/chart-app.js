/* Daegon Charts shared chart app.
   Extracted from the inline script duplicated across the 49 app pages.
   Per-page behavior is selected with data-* attributes on this script tag:
   data-profile (modern|legacy), data-credit-mode (apple|explicit-apple|explicit-only),
   data-artist-art (square-deezer|round-generic), data-chart-image-ghost (wide|offset).
   Classic synchronous script on purpose: portal.js depends on these top-level globals. */
const DC_PAGE=(document.currentScript&&document.currentScript.dataset)||{};
const DC_MODERN=DC_PAGE.profile==='modern';
const DC_CREDIT=DC_PAGE.creditMode||'apple';
const DC_SQUARE_ART=DC_PAGE.artistArt==='square-deezer';
const DC_GHOST_WIDE=DC_PAGE.chartImageGhost==='wide';
const SHEET='https://docs.google.com/spreadsheets/d/1t6_7SOlspmNYrXq8PSfJ74frIdrWwQBFITQ3bQmRzeg/export?format=csv&gid=';
const HIST='https://docs.google.com/spreadsheets/d/1BUo5KNCtoWAMpezDYwv80MY9njOUyuJJRPQbmPbCZH4/gviz/tq?tq=select%20*&tqx=out:csv&gid=';
const HIST_SONGS='https://docs.google.com/spreadsheets/d/1BUo5KNCtoWAMpezDYwv80MY9njOUyuJJRPQbmPbCZH4/gviz/tq?tq=select%20A,B,C,D,E,F,G,H,I,J&tqx=out:csv&gid=';
const SUPABASE_URL='https://kvnzhuwmgadqicixbzvb.supabase.co';
const SUPABASE_KEY='sb_publishable_h5gDNPl6krj8av3fJnVMbw_QiHf1P01';
const SUPABASE_ANON_JWT='eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imt2bnpodXdtZ2FkcWljaXhienZiIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODkzMDYxNTYsImV4cCI6MjEwNDg4MjE1Nn0.7e6Fa7sCTUI9mqjNXhY7fXlp1EdATk2qSbSEVb9a4ss';

const charts={
  songs:{id:'songs',title:'Daegon 100',kind:'song',url:SHEET+'904867620',secondaryUrl:HIST_SONGS+'1011796371'},
  artists:{id:'artists',title:'Artist 50',kind:'artist',url:SHEET+'1568177610',secondaryUrl:HIST+'1959135946'},
  albums:{id:'albums',title:'Top 100 Albums',kind:'album',url:SHEET+'1940039611',secondaryUrl:HIST+'765580865'},
  radioSongs:{id:'radioSongs',title:'Radio Songs',kind:'song',url:SHEET+'1681272096'},
  topStreamingAlbums:{id:'topStreamingAlbums',title:'Top Streaming Albums',kind:'album',url:SHEET+'1028545573'},
  topAlbumSales:{id:'topAlbumSales',title:'Top Album Sales',kind:'album',url:SHEET+'1111633725'},
  streamingSongs:{id:'streamingSongs',title:'Streaming Songs',kind:'song',url:SHEET+'626144821'},
  topMusicVideos:{id:'topMusicVideos',title:'Top Music Videos',kind:'song',staticOnly:true},
  digitalSongsSales:{id:'digitalSongsSales',title:'Digital Songs Sales',kind:'song',url:SHEET+'302176914'}
};
const SITE_ORIGIN='https://daegoncharts.com.br';
// Both modern and historical weekly archives are published as static JSON on GitHub Pages.
const PUBLIC_CHART_START='2000-01-01';
const MODERN_CHART_START='2017-06-24';
// Retained for the portal's legacy optional credit-enrichment guard, not used by the chart archive.
const PUBLIC_HISTORICAL_SUPABASE_ENABLED=false;
const chartSlugs={
  songs:'daegon-100',
  albums:'daegon-albums-100',
  artists:'daegon-artists-50',
  radioSongs:'radio-songs',
  streamingSongs:'streaming-songs',
  topMusicVideos:'top-music-videos',
  digitalSongsSales:'digital-songs-sales',
  topStreamingAlbums:'top-streaming-albums',
  topAlbumSales:'top-album-sales'
};
const slugToChart=Object.fromEntries(Object.entries(chartSlugs).map(([id,slug])=>[slug,id]));
function sitePath(path){
  const base=location.hostname.endsWith('github.io')?'/daegon-charts':'';
  return base+(path.startsWith('/')?path:'/'+path);
}
function chartPath(id,date){
  const slug=chartSlugs[id]||id;
  return '/chart/'+slug+(date?'/'+date:'');
}
function parseRoute(){
  const parts=location.pathname.split('/').filter(Boolean);
  const ci=parts.indexOf('chart');
  if(ci>=0){
    const slug=parts[ci+1]||'';
    const id=slugToChart[slug];
    const date=parts[ci+2]||null;
    if(id)return{id,date};
  }
  return{id:'songs',date:null};
}
function syncDocumentMeta(id,date){
  const cfg=charts[id];
  const path=chartPath(id,date);
  const canonical=SITE_ORIGIN+path;
  const title=(cfg?.title||'Daegon Charts')+(date?' - '+fmtDate(date):'')+' | Daegon Charts';
  const description=(cfg?.title||'Daegon Charts')+(date?' for '+fmtDate(date):'')+'. Explore rank, movement, peak, weeks charted and historical chart runs on Daegon Charts.';
  document.title=title;
  let d=document.querySelector('meta[name="description"]');if(d)d.setAttribute('content',description);
  let c=document.querySelector('link[rel="canonical"]');if(c)c.setAttribute('href',canonical);
  let ogu=document.querySelector('meta[property="og:url"]');if(ogu)ogu.setAttribute('content',canonical);
  let ogt=document.querySelector('meta[property="og:title"]');if(ogt)ogt.setAttribute('content',title);
  let ogd=document.querySelector('meta[property="og:description"]');if(ogd)ogd.setAttribute('content',description);
}
function updateBrowserRoute(id,date,replace=false){
  const target=sitePath(chartPath(id,date));
  if(location.pathname!==target){
    history[replace?'replaceState':'pushState']({chartId:id,date},'',target);
  }
  syncDocumentMeta(id,date);
}

const weeklyIds=Object.keys(charts);
const state={active:'songs',cache:new Map(),filters:new Set(['all']),diffColors:false,date:null,details:new Set(),images:new Map(),previews:new Map(),audio:null,playingBtn:null};
try{
  const imageCacheVersion='artist-priority-v11-verified-release-first';
  if(localStorage.getItem('imageCacheVersion')!==imageCacheVersion){
    for(let i=localStorage.length-1;i>=0;i--){
      const k=localStorage.key(i);
      if(k&&k.startsWith('img:'))localStorage.removeItem(k);
    }
    localStorage.setItem('imageCacheVersion',imageCacheVersion);
  }
}catch{}

const desktopChartNav=document.getElementById('desktopChartNav'), mobileActiveChart=document.getElementById('mobileActiveChart'), mobileMoreCharts=document.getElementById('mobileMoreCharts'), mobileChartMenu=document.getElementById('mobileChartMenu'), content=document.getElementById('content'), dropoutsEl=document.getElementById('dropouts');
const chartTitle=document.getElementById('chartTitle'), dateLabel=document.getElementById('dateLabel');
const weekPicker=document.getElementById('weekPicker'), weekPickerButton=document.getElementById('weekPickerButton'), weekPickerLabel=document.getElementById('weekPickerLabel'), weekPickerMenu=document.getElementById('weekPickerMenu');

/* Chart control bars (Billboard-style layout, Daegon identity):
   black strip with ALL CHARTS at the right, centered title and week,
   gray strip with calendar / movements / colored / share icons.
   Both strips freeze under the header while scrolling; panels open over the page.
   Existing controls are moved into the bars, so bindings keep working. */
const allChartsBtn=document.createElement('button');
const allChartsPanel=document.createElement('div');
const movementsBtn=document.createElement('button');
const movementsPanel=document.createElement('div');
const calendarPanel=document.createElement('div');
const infoBtn=document.createElement('button');
const infoPanel=document.createElement('div');
const calTitle=document.createElement('div'),calMonthBtn=document.createElement('button'),calPrevArrow=document.createElement('button'),calNextArrow=document.createElement('button'),calLatestBtn=document.createElement('button');
let chartToolbar=null,blackBar=null,grayBar=null;
function positionToolbarPanel(panel,anchor){
  const a=anchor.getBoundingClientRect();
  const width=Math.min(panel===allChartsPanel?420:panel===calendarPanel?300:panel===infoPanel?320:340,window.innerWidth-24);
  panel.style.width=width+'px';
  panel.style.top=(a.bottom+8)+'px';
  panel.style.left=Math.max(12,Math.min(a.left+a.width/2-width/2,window.innerWidth-width-12))+'px';
}
function setPanel(panel,btn,open){
  panel.classList.toggle('open',open);
  panel.setAttribute('aria-hidden',String(!open));
  panel.inert=!open;
  if(btn)btn.setAttribute('aria-expanded',String(open));
}
function closeToolbarPanels(except=null){
  if(except!==allChartsPanel)setPanel(allChartsPanel,allChartsBtn,false);
  if(except!==movementsPanel)setPanel(movementsPanel,movementsBtn,false);
  if(except!==infoPanel)setPanel(infoPanel,infoBtn,false);
  if(except!==calendarPanel){
    setPanel(calendarPanel,weekPickerButton,false);
    weekPicker.classList.remove('open');
  }
  const tools=document.getElementById('chartImageTools');
  if(tools&&except!==tools){
    tools.classList.remove('open');
    const b=document.getElementById('chartImageBtn');
    if(b)b.setAttribute('aria-expanded','false');
  }
}
function closeAllCharts(returnFocus=false){
  if(!allChartsPanel.classList.contains('open'))return false;
  setPanel(allChartsPanel,allChartsBtn,false);
  if(returnFocus)allChartsBtn.focus();
  return true;
}
function openAllCharts(){
  closeToolbarPanels(allChartsPanel);
  positionToolbarPanel(allChartsPanel,allChartsBtn);
  setPanel(allChartsPanel,allChartsBtn,true);
}
function syncHeaderHeight(){
  const header=document.querySelector('.site-header');
  if(header)document.documentElement.style.setProperty('--dc-header-h',header.offsetHeight+'px');
}
function initChartToolbar(){
  const main=document.querySelector('.layout .main'),titleRow=main&&main.querySelector('.title-row');
  const filters=document.getElementById('filters'),prevBtn=document.getElementById('prevBtn'),nextBtn=document.getElementById('nextBtn');
  const colorToggle=document.getElementById('colorToggle');
  const imageTools=document.getElementById('chartImageTools'),imageBtn=document.getElementById('chartImageBtn');
  if(!main||!titleRow||!filters||!prevBtn||!nextBtn||document.getElementById('chartBlackBar'))return;

  /* Black strip: ALL CHARTS outlined at the right. */
  blackBar=document.createElement('div');
  blackBar.id='chartBlackBar';blackBar.className='ct-blackbar';
  allChartsBtn.id='allChartsBtn';allChartsBtn.type='button';allChartsBtn.className='ct-all-charts';
  allChartsBtn.setAttribute('aria-haspopup','true');allChartsBtn.setAttribute('aria-expanded','false');
  allChartsBtn.setAttribute('aria-controls','allChartsPanel');
  allChartsBtn.textContent='All Charts';
  blackBar.appendChild(allChartsBtn);
  allChartsPanel.id='allChartsPanel';allChartsPanel.className='ct-panel';
  allChartsPanel.setAttribute('role','menu');allChartsPanel.setAttribute('aria-label','All charts');
  allChartsPanel.setAttribute('aria-hidden','true');allChartsPanel.inert=true;
  main.insertBefore(blackBar,titleRow);
  main.appendChild(allChartsPanel);

  /* Thin orange strip: calendar, movements, colored, share icons. */
  grayBar=document.createElement('div');
  grayBar.id='chartToolbar';grayBar.className='ct-graybar';
  grayBar.setAttribute('role','region');grayBar.setAttribute('aria-label','Chart controls');
  chartToolbar=grayBar;

  /* Calendar icon button opens a panel with Prev / current / Next + weeks. */
  weekPickerButton.innerHTML='<i class="far fa-calendar" aria-hidden="true"></i>';
  weekPickerButton.className='ct-icon-btn';
  weekPickerButton.title='Chart week';
  weekPickerButton.setAttribute('aria-label','Chart week');
  weekPickerButton.setAttribute('aria-controls','calendarPanel');
  calendarPanel.id='calendarPanel';calendarPanel.className='ct-panel ct-calendar-panel';
  calendarPanel.setAttribute('role','group');calendarPanel.setAttribute('aria-label','Chart weeks');
  calendarPanel.setAttribute('aria-hidden','true');calendarPanel.inert=true;
  /* Three-level week calendar: days, months, years. */
  calTitle.className='ct-cal-title';
  const calHead=document.createElement('div');calHead.className='ct-cal-head';
  calMonthBtn.type='button';calMonthBtn.className='ct-cal-month';
  calMonthBtn.setAttribute('aria-label','Choose month and year');
  const calArrows=document.createElement('span');calArrows.className='ct-cal-arrows';
  calPrevArrow.type='button';calPrevArrow.className='ct-cal-arrow';
  calPrevArrow.innerHTML='<i class="fas fa-chevron-up" aria-hidden="true"></i>';
  calPrevArrow.setAttribute('aria-label','Previous');
  calNextArrow.type='button';calNextArrow.className='ct-cal-arrow';
  calNextArrow.innerHTML='<i class="fas fa-chevron-down" aria-hidden="true"></i>';
  calNextArrow.setAttribute('aria-label','Next');
  calArrows.append(calPrevArrow,calNextArrow);
  calHead.append(calMonthBtn,calArrows);
  const calFoot=document.createElement('div');calFoot.className='ct-cal-foot';
  prevBtn.innerHTML='<i class="fas fa-chevron-left" aria-hidden="true"></i><span>Prev week</span>';
  prevBtn.className='ct-cal-nav';prevBtn.title='Previous week';
  nextBtn.innerHTML='<span>Next week</span><i class="fas fa-chevron-right" aria-hidden="true"></i>';
  nextBtn.className='ct-cal-nav';nextBtn.title='Next week';
  calLatestBtn.type='button';calLatestBtn.className='ct-cal-nav ct-cal-latest';
  calLatestBtn.textContent='Latest';calLatestBtn.title='Latest chart week';
  calFoot.append(prevBtn,calLatestBtn,nextBtn);
  weekPickerLabel.className='ct-cal-current';
  calendarPanel.append(calTitle,calHead,weekPickerMenu,calFoot);

  /* Movements icon button opens the filter panel. */
  movementsBtn.id='movementsBtn';movementsBtn.type='button';movementsBtn.className='ct-icon-btn';
  movementsBtn.innerHTML='<i class="fas fa-arrow-trend-up" aria-hidden="true"></i>';
  movementsBtn.title='Chart movements';
  movementsBtn.setAttribute('aria-label','Chart movements');
  movementsBtn.setAttribute('aria-haspopup','true');movementsBtn.setAttribute('aria-expanded','false');
  movementsBtn.setAttribute('aria-controls','movementsPanel');
  movementsPanel.id='movementsPanel';movementsPanel.className='ct-panel ct-movements-panel';
  movementsPanel.setAttribute('role','group');movementsPanel.setAttribute('aria-label','Chart movements');
  movementsPanel.setAttribute('aria-hidden','true');movementsPanel.inert=true;
  const movTitle=document.createElement('div');movTitle.className='ct-panel-title';movTitle.textContent='Chart Movements';
  if(colorToggle&&colorToggle.parentElement===filters)colorToggle.remove();
  movementsPanel.append(movTitle,filters);

  /* Colored toggle as a palette icon with visible active state. */
  if(colorToggle){
    colorToggle.className='ct-icon-btn ct-colored';
    colorToggle.innerHTML='<i class="fas fa-palette" aria-hidden="true"></i>';
    colorToggle.title='Color movements';
    colorToggle.setAttribute('aria-label','Color movements');
  }

  /* Share icon opens the generate-image menu. */
  if(imageBtn){
    imageBtn.className='ct-icon-btn';
    imageBtn.innerHTML='<i class="fas fa-arrow-up-from-bracket" aria-hidden="true"></i>';
    imageBtn.title='Generate image';
    imageBtn.setAttribute('aria-label','Generate image');
  }

  /* Info icon opens a compact summary card for the current chart. */
  infoBtn.id='chartInfoBtn';infoBtn.type='button';infoBtn.className='ct-icon-btn';
  infoBtn.innerHTML='<i class="fas fa-info" aria-hidden="true"></i>';
  infoBtn.title='About this chart';
  infoBtn.setAttribute('aria-label','About this chart');
  infoBtn.setAttribute('aria-haspopup','true');infoBtn.setAttribute('aria-expanded','false');
  infoBtn.setAttribute('aria-controls','chartInfoPanel');
  infoPanel.id='chartInfoPanel';infoPanel.className='ct-panel ct-info-panel';
  infoPanel.setAttribute('role','group');infoPanel.setAttribute('aria-label','About this chart');
  infoPanel.setAttribute('aria-hidden','true');infoPanel.inert=true;

  grayBar.append(weekPicker,movementsBtn,infoBtn);
  if(colorToggle)grayBar.appendChild(colorToggle);
  if(imageTools)grayBar.appendChild(imageTools);
  titleRow.after(grayBar);
  main.append(calendarPanel,movementsPanel,infoPanel);
  document.body.classList.add('dc-chart-toolbar');

  allChartsBtn.addEventListener('click',e=>{
    e.stopPropagation();
    if(allChartsPanel.classList.contains('open'))closeAllCharts();else openAllCharts();
  });
  movementsBtn.addEventListener('click',e=>{
    e.stopPropagation();
    const open=!movementsPanel.classList.contains('open');
    closeToolbarPanels(open?movementsPanel:null);
    if(open){positionToolbarPanel(movementsPanel,movementsBtn);setPanel(movementsPanel,movementsBtn,true)}
  });
  infoBtn.addEventListener('click',e=>{
    e.stopPropagation();
    const open=!infoPanel.classList.contains('open');
    closeToolbarPanels(open?infoPanel:null);
    if(open){updateChartInfo();positionToolbarPanel(infoPanel,infoBtn);setPanel(infoPanel,infoBtn,true)}
  });
  /* Clicks inside a panel never count as outside clicks. Re-rendering a
     panel grid replaces the clicked button, and the orphaned target used
     to look like an outside click and close the calendar mid-navigation. */
  [calendarPanel,infoPanel,movementsPanel,allChartsPanel].forEach(panel=>{
    panel.addEventListener('click',e=>e.stopPropagation());
  });
  document.addEventListener('click',e=>{
    if(!e.target.isConnected)return;
    if(infoPanel.classList.contains('open')&&!infoPanel.contains(e.target)&&!infoBtn.contains(e.target))setPanel(infoPanel,infoBtn,false);
    if(allChartsPanel.classList.contains('open')&&!allChartsPanel.contains(e.target)&&!allChartsBtn.contains(e.target))closeAllCharts();
    if(movementsPanel.classList.contains('open')&&!movementsPanel.contains(e.target)&&!movementsBtn.contains(e.target))setPanel(movementsPanel,movementsBtn,false);
    if(calendarPanel.classList.contains('open')&&!calendarPanel.contains(e.target)&&!weekPicker.contains(e.target)){
      setPanel(calendarPanel,weekPickerButton,false);weekPicker.classList.remove('open');
    }
  });
  document.addEventListener('keydown',e=>{
    if(e.key!=='Escape')return;
    if(closeAllCharts(true)){e.stopPropagation();return}
    if(movementsPanel.classList.contains('open')){setPanel(movementsPanel,movementsBtn,false);movementsBtn.focus();e.stopPropagation()}
    if(infoPanel.classList.contains('open')){setPanel(infoPanel,infoBtn,false);infoBtn.focus();e.stopPropagation()}
  },true);
  /* Freeze only the ALL CHARTS strip under the header while scrolling.
     A placeholder keeps its layout height, so freezing never makes the
     page jump. The orange icon line scrolls away with the page. */
  const blackPlaceholder=document.createElement('div');
  blackPlaceholder.className='ct-bar-placeholder';blackPlaceholder.style.height='46px';
  blackPlaceholder.setAttribute('aria-hidden','true');
  blackBar.before(blackPlaceholder);
  let blackNaturalTop=null;
  function measureBars(){
    blackNaturalTop=(blackBar.classList.contains('ct-frozen')?blackPlaceholder:blackBar).getBoundingClientRect().top+window.scrollY;
  }
  function freezeBars(){
    syncHeaderHeight();
    const header=document.querySelector('.site-header');
    const headerH=header?header.offsetHeight:62;
    if(blackNaturalTop===null)measureBars();
    const freezeBlack=window.scrollY+headerH>=blackNaturalTop;
    blackBar.classList.toggle('ct-frozen',freezeBlack);
    blackPlaceholder.style.display=freezeBlack?'block':'none';
  }
  window.addEventListener('scroll',freezeBars,{passive:true});
  window.addEventListener('resize',()=>{measureBars();freezeBars()},{passive:true});
  measureBars();freezeBars();

  const reposition=()=>{
    syncHeaderHeight();
    if(allChartsPanel.classList.contains('open'))positionToolbarPanel(allChartsPanel,allChartsBtn);
    if(movementsPanel.classList.contains('open'))positionToolbarPanel(movementsPanel,movementsBtn);
    if(calendarPanel.classList.contains('open'))positionToolbarPanel(calendarPanel,weekPickerButton);
    const tools=document.getElementById('chartImageTools');
    if(tools&&tools.classList.contains('open'))positionToolbarPanel(document.getElementById('chartImageMenu'),document.getElementById('chartImageBtn'));
  };
  window.addEventListener('resize',reposition,{passive:true});
  /* No scroll repositioning: panels are fixed and stay stable; chasing the
     scroll made the calendar flicker and jump while navigating levels. */
  syncHeaderHeight();
}
initChartToolbar();

function parseCsvRow(line){
  const out=[];let cur='',quoted=false;
  for(let i=0;i<line.length;i++){const ch=line[i];if(ch==='"'){if(quoted&&line[i+1]==='"'){cur+='"';i++}else quoted=!quoted}else if(ch===','&&!quoted){out.push(cur);cur=''}else cur+=ch}
  out.push(cur);return out;
}
function normalizeDate(v){
  if(!v)return'';v=String(v).trim();
  if(v.includes('/')){const p=v.split('/');if(p.length===3)return p[2]+'-'+p[1].padStart(2,'0')+'-'+p[0].padStart(2,'0')}
  return v;
}
function findIdx(h,names){const lower=h.map(x=>String(x).toLowerCase().trim());for(const n of names){const i=lower.indexOf(n.toLowerCase());if(i!==-1)return i}return -1}
function toInt(v){
  let x=String(v??'').trim();if(!x||x==='-')return 0;
  x=x.replace(/[^0-9.,\-]/g,'');if(!x)return 0;
  if(x.includes('.')&&((x.match(/\./g)||[]).length>1||/^\d+\.\d{3}$/.test(x)))x=x.replace(/\./g,'');
  x=x.replace(/,/g,'');const n=parseInt(x,10);return Number.isFinite(n)?n:0;
}
function val(r,i){return i>=0?(r[i]||'').trim():''}
function esc(s){return String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'","&#039;")}
function fmtDate(d){try{return new Date(d+'T00:00:00').toLocaleDateString('en-US',{year:'numeric',month:'long',day:'numeric'})}catch{return d}}
function fmtShort(d){try{return new Date(d+'T00:00:00').toLocaleDateString('en-US',{year:'numeric',month:'short',day:'numeric'})}catch{return d}}
function itemKey(e){return (e.name||'').toLowerCase()+'|'+(e.artist||'').toLowerCase()}
function computeChartPoints(position,chartId){const n=['songs','streamingSongs','radioSongs','digitalSongsSales'].includes(chartId)?100:50;return Math.round(1000*Math.pow(Math.max(0,(n-position+1))/n,1.5))}
// Sheet values use the internal scale: sales/units 1 = 1,000, 100 = 100,000
// and 1,000 = 1M; streams and audience 1 = 1M, 100 = 100M and 1,000 = 1B.
// parseDecimal reads the Brazilian sheet spelling ("94.500", "2.126.500")
// into that internal scale, so display multiplies back to actuals here.
function fmtAbbreviated(actual){
  const v=Number(actual||0),a=Math.abs(v);
  const trim=(x,d=3)=>x.toLocaleString('en-US',{maximumFractionDigits:d});
  if(a>=1e12)return trim(v/1e12)+'T';
  if(a>=1e9)return trim(v/1e9)+'B';
  if(a>=1e6)return trim(v/1e6)+'M';
  return trim(v,0);
}
function formatValue(v,chartId,isStream=false){
  const num=parseDecimal(v);if(!num)return String(v??'-')||'-';
  if(isStream==='audience'||chartId==='radioSongs'){
    if(Math.abs(num)>=1000)return (num/1000).toLocaleString('en-US',{maximumFractionDigits:1})+'B';
    return num.toLocaleString('en-US',{maximumFractionDigits:1})+'M';
  }
  if(isStream===true||['topStreamingAlbums','streamingSongs','topMusicVideos'].includes(chartId))return fmtAbbreviated(num*1000000);
  return fmtAbbreviated(num*1000);
}
// Full total with comma thousands, for text that already carries the complete
// number (copy chart text): internal 2126.5 -> "2,126,500", never abbreviated.
function formatFullValue(v,isStream=false){
  const num=parseDecimal(v);if(!num)return String(v??'-')||'-';
  return (num*(isStream?1000000:1000)).toLocaleString('en-US',{maximumFractionDigits:0});
}
function parseDecimal(v){let x=String(v??'').trim().replace(/\s/g,'');if(!x||x==='-')return 0;if(/^[-+]?\d{1,3}(?:\.\d{3}){2,}$/.test(x))return Number(x.replace(/\./g,''))/1000;if(/^[-+]?\d{1,3}(?:\.\d{3})+,\d+$/.test(x))x=x.replace(/\./g,'').replace(',','.');else if(/^[-+]?\d+,\d+$/.test(x))x=x.replace(',','.');const n=Number(x);return Number.isFinite(n)?n:0}
// Scaled sheet columns (sales, streams, airplay, audience, units and their
// totals) carry the real value in Brazilian spelling: "48.000" is 48,000
// real = 48 internal, "2.126.500" is 2126.5 internal and a bare "500" is
// 500 real = 0.5 internal, not 500 internal. Convert once, at parse time,
// so every downstream reader sees the internal scale.
function parseScaledDecimal(v){
  let x=String(v??'').trim().replace(/\s/g,'');
  if(!x||x==='-')return 0;
  if(/^[-+]?\d+\.\d{1,2}$/.test(x))return Number(x); // already internal
  x=x.replace(/\./g,'').replace(',','.');
  const n=Number(x);return Number.isFinite(n)?n/1000:0;
}
function scaledField(v){return v===''||v==null?'':String(parseScaledDecimal(v))}
// Song points are plain integers; above 999 the sheet spells them with a
// thousands dot ("2.597" = 2597 points), which must not read as a decimal.
function pointsField(v,cfg){
  const x=String(v??'').trim();
  if(cfg.id==='songs'&&/^[-+]?\d{1,3}(?:\.\d{3})+$/.test(x))return x.replace(/\./g,'');
  return x;
}
function formatPoints(v){const n=parseDecimal(v);return n?n.toLocaleString('en-US',{minimumFractionDigits:1,maximumFractionDigits:1}):''}
function certification(units,type){
  if(type==='song'){if(units>=12000000)return'2x Diamond';if(units>=6000000)return'Diamond';if(units>=600000){const x=Math.floor(units/600000);return x>=2?x+'x Platinum':'Platinum'}if(units>=400000)return'Gold';if(units>=200000)return'Silver'}
  else{if(units>=20000000)return'2x Diamond';if(units>=10000000)return'Diamond';if(units>=1000000){const x=Math.floor(units/1000000);return x>=2?x+'x Platinum':'Platinum'}if(units>=500000)return'Gold'}
  return'';
}
async function fetchTextLegacy(url,retries=3){
  const cached=sessionStorage.getItem('csv:'+url);
  const ts=Number(sessionStorage.getItem('csvts:'+url)||0);
  if(cached&&Date.now()-ts<10*60*1000)return cached;
  let last;
  for(let attempt=0;attempt<=retries;attempt++){
    try{
      const ctrl=new AbortController();const timer=setTimeout(()=>ctrl.abort(),30000);
      const res=await fetch(url,{cache:'default',signal:ctrl.signal});clearTimeout(timer);
      if(res.status===429&&attempt<retries){await new Promise(r=>setTimeout(r,1000*(attempt+1)));continue}
      if(!res.ok)throw new Error('CSV '+res.status);
      let text=await res.text();if(text.charCodeAt(0)===0xFEFF)text=text.slice(1);
      try{sessionStorage.setItem('csv:'+url,text);sessionStorage.setItem('csvts:'+url,String(Date.now()))}catch{}
      return text;
    }catch(e){last=e;if(attempt<retries)await new Promise(r=>setTimeout(r,1000*(attempt+1)))}
  }
  throw last||new Error('CSV failed');
}
async function fetchRowsLegacy(url){const text=await fetchText(url);return text.trim().split(/\r?\n/).filter(Boolean).map(parseCsvRow)}

const csvJobs=new Map();
function fetchText(url,retries=3){
  if(!DC_MODERN)return fetchTextLegacy(url,retries);
  if(csvJobs.has(url))return csvJobs.get(url);
  const job=(async()=>{
    const ttl=10*60*1000;
    // Reuse the existing session cache if it is fresh, then the larger persistent cache.
    try{const cached=sessionStorage.getItem('csv:'+url),ts=Number(sessionStorage.getItem('csvts:'+url)||0);if(cached&&Date.now()-ts<ttl)return cached}catch{}
    const entry=await Promise.race([window.DaegonCsvCache.get(url),new Promise(resolve=>setTimeout(()=>resolve(null),500))]);
    if(entry?.text&&Date.now()-entry.ts<ttl)return entry.text;
    let last;
    for(let attempt=0;attempt<=retries;attempt++){
      const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),30000);
      try{
        const res=await fetch(url,{cache:'default',signal:ctrl.signal});
        if(!res.ok)throw new Error('CSV '+res.status);
        let text=await res.text();if(text.charCodeAt(0)===0xFEFF)text=text.slice(1);
        // Avoid large, synchronous storage operations on the rendering thread.
        window.DaegonCsvCache.put(url,{text,ts:Date.now()});
        return text;
      }catch(e){last=e;if(attempt<retries)await new Promise(r=>setTimeout(r,1000*(attempt+1)))}
      finally{clearTimeout(timer)}
    }
    throw last||new Error('CSV failed');
  })();
  csvJobs.set(url,job);job.finally(()=>{if(csvJobs.get(url)===job)csvJobs.delete(url)}).catch(()=>{});return job;
}
const rowJobs=new Map();
function fetchRows(url){
  if(!DC_MODERN)return fetchRowsLegacy(url);
  if(rowJobs.has(url))return rowJobs.get(url);
  const job=fetchText(url).then(text=>text.trim().split(/\r?\n/).filter(Boolean).map(parseCsvRow));
  rowJobs.set(url,job);job.finally(()=>{if(rowJobs.get(url)===job)rowJobs.delete(url)}).catch(()=>{});return job;
}

const ALBUM_OVERRIDES={anitta:{'versions of me':'Girl from Rio'},waneesa:{'w (2005)':'W','w':'W'}};
function parseSheet(rows,cfg){
  if(!rows.length)return{};
  const h=rows[0].map(x=>String(x).toLowerCase().trim());
  const idx={
    date:findIdx(h,['date','chart date']),position:findIdx(h,['position','rank','pos']),diff:findIdx(h,['dif','diff','▲▼']),
    song:findIdx(h,['song','title','track']),album:findIdx(h,['album']),artist:findIdx(h,['artist','artists']),
    lastWeek:findIdx(h,['last week','lw','last wk','prev week','previous week']),peak:findIdx(h,['peak']),weeks:findIdx(h,['weeks','wks']),
    weeksAt1:findIdx(h,['weeks at 1','wks at 1','week at #1','week at 1','weeks at #1']),points:findIdx(h,['artist points','points']),songsPoints:findIdx(h,['songs points']),albumsPoints:findIdx(h,['albums points']),radioPoints:findIdx(h,['radio points']),totalPoints:findIdx(h,['total artist points']),
    sales:findIdx(h,['sales','sales/streams','sales/streaming','pure sales']),streams:findIdx(h,['streams','sea','streaming']),
    airplay:findIdx(h,['airplay']),audience:findIdx(h,['audience']),certification:findIdx(h,['certification']),
    units:findIdx(h,['units','spins','sales','streams','audience']),totalUnits:findIdx(h,['total units','total']),
    totalStreams:findIdx(h,['total streams','total streaming']),totalSales:findIdx(h,['total sales'])
  };
  if(cfg.id==='radioSongs'){const a=h.indexOf('audience');if(a!==-1)idx.units=a}
  const nameIdx=cfg.kind==='artist'?idx.artist:cfg.kind==='album'?idx.album:idx.song;
  const out={};
  for(const r of rows.slice(1)){
    const date=normalizeDate(r[idx.date]);if(!date)continue;
    const rawName=val(r,nameIdx),rawArtist=val(r,idx.artist);
    const finalName=cfg.kind==='album'?((ALBUM_OVERRIDES[rawArtist.toLowerCase()]||{})[rawName.toLowerCase()]||rawName):rawName;
    const e={
      position:toInt(r[idx.position]),diff:idx.diff>=0?val(r,idx.diff):'',name:finalName,artist:rawArtist,
      album:idx.album>=0?val(r,idx.album):'',peak:toInt(r[idx.peak]),weeks:toInt(r[idx.weeks]),weeksAt1:idx.weeksAt1>=0?toInt(r[idx.weeksAt1]):0,
      lastWeek:idx.lastWeek>=0?val(r,idx.lastWeek):'',points:idx.points>=0?pointsField(val(r,idx.points),cfg):'',sales:idx.sales>=0?scaledField(val(r,idx.sales)):'',
      streams:idx.streams>=0?scaledField(val(r,idx.streams)):'',airplay:idx.airplay>=0?scaledField(val(r,idx.airplay)):'',audience:idx.audience>=0?scaledField(val(r,idx.audience)):'',
      certification:idx.certification>=0?val(r,idx.certification):'',units:idx.units>=0?scaledField(val(r,idx.units)):'',totalUnits:idx.totalUnits>=0?scaledField(val(r,idx.totalUnits)):'',songsPoints:idx.songsPoints>=0?val(r,idx.songsPoints):'',albumsPoints:idx.albumsPoints>=0?val(r,idx.albumsPoints):'',radioPoints:idx.radioPoints>=0?val(r,idx.radioPoints):'',totalPoints:idx.totalPoints>=0?val(r,idx.totalPoints):'',
      totalStreams:idx.totalStreams>=0?scaledField(val(r,idx.totalStreams)):'',totalSales:idx.totalSales>=0?scaledField(val(r,idx.totalSales)):''
    };
    if(cfg.id==='artists'){e.units=e.points;e.totalUnits=e.totalPoints}
    if(!e.name||!e.position)continue;(out[date]??=[]).push(e);
  }
  return out;
}
function computeDiffs(dates,entriesByDate){
  const seen=new Map();
  for(let di=0;di<dates.length;di++){
    const d=dates[di],prev=dates[di-1],prevMap=new Map();
    if(prev)for(const e of entriesByDate[prev]||[])prevMap.set(itemKey(e),e.position);
    for(const e of entriesByDate[d]||[]){
      const key=itemKey(e),p=prevMap.get(key);
      if(p==null)e.diff=seen.has(key)?'RE':'NEW';
      else{const move=p-e.position;e.diff=move>0?'▲'+move:move<0?'▼'+Math.abs(move):'='}
      if(!seen.has(key))seen.set(key,d);
    }
  }
}
// Historical snapshots contain the original archived rows, without recalculating the chart data.
const historicalArchiveJobs=new Map();
let historicalManifestJob=null;
function loadHistoricalManifest(){
  if(!historicalManifestJob){
    historicalManifestJob=staticJson('/data/charts/historical/manifest.json');
    historicalManifestJob.catch(()=>{historicalManifestJob=null});
  }
  return historicalManifestJob;
}
function loadHistoricalArchive(chartId){
  if(!charts[chartId]?.secondaryUrl)return Promise.resolve({});
  if(historicalArchiveJobs.has(chartId))return historicalArchiveJobs.get(chartId);
  const job=(async()=>{
    const manifest=await loadHistoricalManifest();
    const files=manifest?.charts?.[chartId]?.files;
    if(!Array.isArray(files)||files.length!==18)throw new Error('Historical archive manifest incomplete');
    const parts=await Promise.all(files.map(async file=>{
      const payload=await staticJson('/data/charts/historical/'+chartId+'/'+file.year+'.json');
      if(payload?.format!=='daegon-historical/v1'||payload.chartId!==chartId||payload.year!==file.year||!Array.isArray(payload.weeks)||payload.weeks.length!==file.weeks)throw new Error('Invalid historical year '+file.year);
      const result={};let entries=0;
      for(const week of payload.weeks){
        if(!week.date||week.date<PUBLIC_CHART_START||week.date>=MODERN_CHART_START||!Array.isArray(week.entries)||result[week.date])throw new Error('Invalid historical week '+week.date);
        result[week.date]=week.entries.map(e=>({...e})).sort((a,b)=>a.position-b.position);
        entries+=week.entries.length;
      }
      if(entries!==file.entries)throw new Error('Historical entries incomplete: '+file.year);
      return result;
    }));
    const merged=Object.assign({},...parts);
    if(Object.keys(merged).length!==manifest.charts[chartId].weeks)throw new Error('Historical archive incomplete');
    return merged;
  })();
  historicalArchiveJobs.set(chartId,job);
  job.catch(()=>{if(historicalArchiveJobs.get(chartId)===job)historicalArchiveJobs.delete(chartId)});
  return job;
}

// Static chart data (data/charts) is the primary weekly source. The sheet
// remains a safe fallback when static data is missing or stale. Partial
// loads fetch only the latest published year (or only the generated latest
// week for home leaders); full loads fetch every static year in parallel
// and are triggered by calendar, detail expansion, older weeks and the
// aggregate routes that need complete history.
const STATIC_GENERATED_KEYS={songs:'daegon_100',albums:'top_100_albums',artists:'artist_50',radioSongs:'radio_songs',streamingSongs:'streaming_songs',topMusicVideos:'top_music_videos',digitalSongsSales:'digital_songs_sales',topStreamingAlbums:'top_streaming_albums',topAlbumSales:'top_album_sales'};
// History folders do not all match the route slugs: albums and artists
// live under top-100-albums and artist-50, so the route slug 404s and
// those charts silently fell back to the spreadsheet.
const STATIC_FIRST_YEAR={topMusicVideos:2021};
const STATIC_HISTORY_DIRS={songs:'daegon-100',albums:'top-100-albums',artists:'artist-50',radioSongs:'radio-songs',streamingSongs:'streaming-songs',topMusicVideos:'top-music-videos',digitalSongsSales:'digital-songs-sales',topStreamingAlbums:'top-streaming-albums',topAlbumSales:'top-album-sales'};
let staticStatePromise=null;
let staticGeneratedPromise=null;
const staticYearJobs=new Map();
function staticJson(path){
  return fetch(sitePath(path),{cache:'default'}).then(res=>{
    if(!res.ok)throw new Error('Static chart data '+res.status);
    return res.json();
  });
}
function loadStaticState(){
  if(!staticStatePromise){
    staticStatePromise=staticJson('/data/charts/state.json');
    staticStatePromise.catch(()=>{staticStatePromise=null});
  }
  return staticStatePromise;
}
function loadStaticGenerated(date){
  if(!staticGeneratedPromise){
    staticGeneratedPromise=staticJson('/data/charts/generated/'+date+'.json');
    staticGeneratedPromise.catch(()=>{staticGeneratedPromise=null});
  }
  return staticGeneratedPromise;
}
function staticEntry(e,cfg,generated=false){
  const m=e.metrics||{},c=e.components||{},totals=e.totals||{};
  const scaled=v=>v==null||v===''?'':String(Number(v)/(generated?1:1000));
  const name=cfg.kind==='artist'?(e.artist||''):(e.title||e.song||e.album||'');
  const lastWeek=e.last_week??e.lw??'';
  const position=toInt(e.rank??e.position);
  const weeks=toInt(e.weeks);
  const entry={
    position,
    diff:lastWeek===''||lastWeek==null?(weeks<=1?'NEW':'RE'):(Number(lastWeek)-position>0?'▲'+(Number(lastWeek)-position):Number(lastWeek)-position<0?'▼'+(position-Number(lastWeek)):'='),
    name,artist:e.artist||'',album:cfg.kind==='album'?name:(e.album||''),
    peak:toInt(e.peak),weeks,weeksAt1:toInt(e.weeks_at_1),
    lastWeek:lastWeek==null?'':String(lastWeek),
    points:e.points??'',
    sales:scaled(m.sales??e.sales),streams:scaled(m.streams??e.streams??e.streaming),
    airplay:scaled(m.airplay??e.airplay),audience:scaled(m.audience??e.audience),
    certification:e.certification||'',units:scaled(e.units),
    totalUnits:scaled(totals.units??e.total_units),
    songsPoints:String(m.songs_points??c.songs_points??''),
    albumsPoints:String(m.albums_points??c.albums_points??''),
    radioPoints:String(m.radio_points??c.radio_points??''),
    totalPoints:String(totals.points??e.total_points??''),
    totalStreams:scaled(totals.streams??e.total_streams),
    totalSales:scaled(totals.sales??e.total_sales)
  };
  if(cfg.id==='radioSongs')entry.units=entry.audience;
  if(cfg.id==='artists'){entry.units=entry.points;entry.totalUnits=entry.totalPoints}
  return entry;
}
function loadStaticYear(chartId,year){
  const key=chartId+'|'+year;
  if(staticYearJobs.has(key))return staticYearJobs.get(key);
  const cfg=charts[chartId];
  const job=staticJson('/data/charts/history/'+(STATIC_HISTORY_DIRS[chartId]||chartSlugs[chartId])+'/'+year+'.json').then(data=>{
    const entriesByDate={};
    for(const week of data.weeks||[]){
      entriesByDate[week.date]=(week.entries||[]).map(e=>staticEntry(e,cfg)).sort((a,b)=>a.position-b.position);
    }
    return entriesByDate;
  });
  staticYearJobs.set(key,job);
  job.catch(()=>{if(staticYearJobs.get(key)===job)staticYearJobs.delete(key)});
  return job;
}
async function mergeGeneratedWeek(chartId,entriesByDate,asOf){
  const dates=Object.keys(entriesByDate).sort();
  if(!asOf||entriesByDate[asOf]||(dates.length&&dates[dates.length-1]>asOf))return entriesByDate;
  const generated=await loadStaticGenerated(asOf);
  const list=generated?.charts?.[STATIC_GENERATED_KEYS[chartId]];
  if(!Array.isArray(list)||!list.length){if(charts[chartId]?.staticOnly)return entriesByDate;throw new Error('Generated week missing chart')}
  const cfg=charts[chartId];
  const prevDate=dates[dates.length-1]||'';
  const entries=list.map(raw=>{
    const e=staticEntry(raw,cfg,true);
    if(!e.weeks||!e.peak){
      let prev=null,prevSeen='';
      for(const d of dates){
        const hit=(entriesByDate[d]||[]).find(x=>itemKey(x)===itemKey(e));
        if(hit){prev=hit;prevSeen=d}
      }
      e.weeks=prev?prev.weeks+1:1;
      e.peak=prev?Math.min(prev.peak||e.position,e.position):e.position;
      e.weeksAt1=(prev?prev.weeksAt1||0:0)+(e.position===1?1:0);
      e.lastWeek=prev&&prevSeen===prevDate?String(prev.position):'';
      e.diff=e.lastWeek===''?(e.weeks<=1?'NEW':'RE'):(Number(e.lastWeek)-e.position>0?'▲'+(Number(e.lastWeek)-e.position):Number(e.lastWeek)-e.position<0?'▼'+(e.position-Number(e.lastWeek)):'=');
    }
    return e;
  }).sort((a,b)=>a.position-b.position);
  entriesByDate[asOf]=entries;
  return entriesByDate;
}
async function loadStaticWeekly(chartId,{partial=false,latestOnly=false}={}){
  const cfg=charts[chartId];
  const stateData=await loadStaticState();
  const asOf=stateData?.as_of||'';
  if(!asOf)throw new Error('Static chart state missing as_of');
  if(latestOnly){
    const generated=await loadStaticGenerated(asOf);
    const list=generated?.charts?.[STATIC_GENERATED_KEYS[chartId]];
    if(!Array.isArray(list)||!list.length){
      // Static-only charts (Top Music Videos) publish history JSON, not a
      // generated week; their latest week comes from the current year file.
      if(cfg.staticOnly)return loadStaticWeekly(chartId,{partial:true});
      throw new Error('Generated week missing chart');
    }
    const entries=list.map(e=>staticEntry(e,cfg,true)).sort((a,b)=>a.position-b.position);
    return {chartId,title:cfg.title,kind:cfg.kind,dates:[asOf],entriesByDate:{[asOf]:entries},partial:true,latestOnly:true,static:true};
  }
  const latestYear=Number(asOf.slice(0,4));
  const firstYear=STATIC_FIRST_YEAR[chartId]||2017;
  const years=partial?[latestYear]:Array.from({length:latestYear-firstYear+1},(_,i)=>firstYear+i);
  const [parts,historical]=await Promise.all([
    Promise.all(years.map(year=>loadStaticYear(chartId,year))),
    partial?Promise.resolve({}):loadHistoricalArchive(chartId)
  ]);
  const entriesByDate=Object.assign({},historical,...parts);
  await mergeGeneratedWeek(chartId,entriesByDate,asOf);
  for(const d of Object.keys(entriesByDate))if(d<PUBLIC_CHART_START)delete entriesByDate[d];
  const dates=Object.keys(entriesByDate).sort();
  if(!dates.length||(!cfg.staticOnly&&dates[dates.length-1]<asOf))throw new Error('Static chart data is stale');
  if(!partial){
    // Keep the original modern-era opening week and historical-era calculations independent.
    computeDiffs(dates.filter(d=>d<MODERN_CHART_START),entriesByDate);
    computeDiffs(dates.filter(d=>d>=MODERN_CHART_START),entriesByDate);
  }
  return {chartId,title:cfg.title,kind:cfg.kind,dates,entriesByDate,partial,static:true};
}

const weeklyJobs=new Map();
function loadWeekly(chartId,opts={}){
  if(!DC_MODERN&&!charts[chartId]?.staticOnly){if(state.cache.has(chartId))return Promise.resolve(state.cache.get(chartId));return loadWeeklyUncached(chartId)}
  const cached=state.cache.get(chartId);
  if(cached&&(!cached.partial||opts.partial||opts.latestOnly)&&!(opts.partial&&cached.latestOnly))return Promise.resolve(cached);
  const jobKey=chartId+'|'+(opts.latestOnly?'latest':opts.partial?'partial':'full');
  if(weeklyJobs.has(jobKey))return weeklyJobs.get(jobKey);
  const job=(async()=>{
    try{
      const data=await loadStaticWeekly(chartId,opts);
      const current=state.cache.get(chartId);
      if(!current||data.partial===false||(current.partial&&(!data.latestOnly||current.latestOnly)))state.cache.set(chartId,data);
      return data;
    }catch(e){
      if(charts[chartId]?.staticOnly)throw e;
      // Safe fallback: the published sheet still covers every week.
      return loadWeeklyUncached(chartId);
    }
  })();
  weeklyJobs.set(jobKey,job);
  job.finally(()=>{if(weeklyJobs.get(jobKey)===job)weeklyJobs.delete(jobKey)}).catch(()=>{});
  return job;
}
async function loadWeeklyUncached(chartId){
  const cfg=charts[chartId];
  const primaryPromise=fetchRows(cfg.url);
  const secondaryPromise=loadHistoricalArchive(chartId);
  const [primaryRows,secondaryEntries]=await Promise.all([primaryPromise,secondaryPromise]);
  const entriesByDate=parseSheet(primaryRows,cfg);
  if(secondaryEntries){
    for(const [d,list] of Object.entries(secondaryEntries)){
      if(!Array.isArray(list))continue;
      if(DC_MODERN&&d<MODERN_CHART_START)entriesByDate[d]=list.map(e=>({...e}));
      else (entriesByDate[d]??=[]).push(...list.map(e=>({...e})));
    }
  }
  if(DC_MODERN)for(const d of Object.keys(entriesByDate)){
    if(d<PUBLIC_CHART_START)delete entriesByDate[d];
  }
  const dates=Object.keys(entriesByDate).sort();
  for(const d of dates){
    entriesByDate[d].sort((a,b)=>a.position-b.position);
    const byKey=new Map(),dedup=[];
    for(const e of entriesByDate[d]){
      const k=itemKey(e),existing=byKey.get(k);
      if(!existing){byKey.set(k,e);dedup.push(e)}
      else{
        // Historical Supabase rows can carry enrichment fields (notably album)
        // that are absent from the primary sheet row. Preserve them while
        // keeping the strongest chart position as the authoritative row.
        const winner=e.position<existing.position?e:existing;
        const donor=e.position<existing.position?existing:e;
        for(const field of ['album','certification','totalUnits','totalStreams','totalSales']){
          if(!winner[field]&&donor[field])winner[field]=donor[field];
        }
        if(winner!==existing){
          const ix=dedup.indexOf(existing);if(ix>=0)dedup[ix]=winner;
          byKey.set(k,winner);
        }
      }
    }
    entriesByDate[d]=dedup.sort((a,b)=>a.position-b.position);
  }
  if(cfg.secondaryUrl){
    const running=new Map(),prevPos=new Map();
    for(const d of dates){
      if(DC_MODERN&&d<MODERN_CHART_START)continue;
      for(const e of entriesByDate[d]){
        e.position=toInt(e.position);e.peak=toInt(e.peak);e.weeks=toInt(e.weeks);e.weeksAt1=toInt(e.weeksAt1);
        e.name=String(e.name||'').trim();e.artist=String(e.artist||'').trim();
        const k=itemKey(e),st=running.get(k)||{weeks:0,peak:Infinity,weeksAt1:0};
        st.weeks++;st.peak=Math.min(st.peak,e.position);if(e.position===1)st.weeksAt1++;
        e.lastWeek=prevPos.has(k)?String(prevPos.get(k)):'';
        e.weeks=st.weeks;e.peak=st.peak;e.weeksAt1=st.weeksAt1||0;
        if(chartId==='songs'&&!e.points)e.points=String(computeChartPoints(e.position,'songs'));
        else if(chartId!=='songs'&&!e.units)e.units=String(computeChartPoints(e.position,chartId));
        running.set(k,st);
      }
      prevPos.clear();for(const e of entriesByDate[d])prevPos.set(itemKey(e),e.position);
    }
  }
  if(DC_MODERN){computeDiffs(dates.filter(d=>d<MODERN_CHART_START),entriesByDate);computeDiffs(dates.filter(d=>d>=MODERN_CHART_START),entriesByDate)}
  else computeDiffs(dates,entriesByDate);
  const data={chartId,title:cfg.title,kind:cfg.kind,dates,entriesByDate};
  state.cache.set(chartId,data);return data;
}

function visibleCharts(date){return date&&date<MODERN_CHART_START?['songs','artists','albums']:weeklyIds}
function renderNav(){
  const ids=visibleCharts(state.date);

  desktopChartNav.innerHTML=ids.map(id=>'<button data-id="'+id+'" class="'+(id===state.active?'active':'')+'">'+charts[id].title+'</button>').join('');
  desktopChartNav.querySelectorAll('button').forEach(b=>b.onclick=()=>loadChart(b.dataset.id,state.date,{routeMode:'push'}));

  mobileActiveChart.textContent=charts[state.active].title;
  mobileChartMenu.innerHTML=ids.filter(id=>id!==state.active).map(id=>'<button data-id="'+id+'">'+charts[id].title+'</button>').join('');
  mobileChartMenu.querySelectorAll('button').forEach(b=>b.onclick=()=>{
    mobileChartMenu.classList.remove('open');
    mobileMoreCharts.textContent='+ More Charts';
    loadChart(b.dataset.id,state.date,{routeMode:'push'});
  });
  allChartsBtn.setAttribute('aria-label','All charts, current chart: '+charts[state.active].title);
  allChartsPanel.innerHTML='<div class="ct-panel-title">All Charts</div>'+ids.map(id=>'<button type="button" role="menuitem" data-id="'+id+'" class="'+(id===state.active?'active':'')+'"'+(id===state.active?' aria-current="true"':'')+'><span>'+charts[id].title+'</span>'+(id===state.active?'<i class="fas fa-check" aria-hidden="true"></i>':'')+'</button>').join('');
  allChartsPanel.querySelectorAll('button').forEach(b=>b.onclick=()=>{
    const id=b.dataset.id;closeAllCharts();
    if(id!==state.active)loadChart(id,state.date,{routeMode:'push'});
  });
}
function diffType(diff){const d=String(diff||'');if(d==='NEW')return'debut';if(d==='RE')return're';if(d.startsWith('▲'))return'rising';if(d.startsWith('▼'))return'falling';return'static'}
function diffHtml(diff){
  const d=String(diff||'');
  if(d==='NEW')return '<span class="diff-badge diff-new">NEW</span>';
  if(d==='RE')return '<span class="diff-badge diff-new diff-re">RE-ENTRY</span>';
  if(d.startsWith('▲'))return '<span role="img" aria-label="Up '+esc(d.slice(1))+'"><svg class="diff-arrow" aria-hidden="true" focusable="false" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2"><path d="M8 3v10M4 7l4-4 4 4"/></svg></span>';
  if(d.startsWith('▼'))return '<span role="img" aria-label="Down '+esc(d.slice(1))+'"><svg class="diff-arrow" aria-hidden="true" focusable="false" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2"><path d="M8 13V3M4 9l4 4 4-4"/></svg></span>';
  return '<span role="img" aria-label="No movement"><svg class="diff-arrow" aria-hidden="true" focusable="false" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 8h10M9 4l4 4-4 4"/></svg></span>';
}
function colorClass(diff){
  if(!state.diffColors)return'';const d=String(diff||'');
  if(d==='NEW')return'color-new';if(d==='RE')return'color-re';
  if(d.startsWith('▲'))return toInt(d.slice(1))>=10?'color-up10':'color-up1';
  if(d.startsWith('▼'))return toInt(d.slice(1))>=10?'color-down10':'color-down1';
  return'color-static';
}
function rowName(e,cfg){return e.name||'Unknown'}

function awardsFor(e,entries,chartId){
  const eligible=(chartId==='songs'||chartId==='albums')&&(e.diff==='NEW'||e.diff==='RE'||String(e.diff).startsWith('▲'));
  if(!eligible)return{hasStar:false,gainer:false};
  let maxStreams=0,streamKey='',maxSales=0,salesKey='';
  for(const x of entries){
    const st=toInt(x.streams);if(st>maxStreams){maxStreams=st;streamKey=itemKey(x)}
    const sa=toInt(x.sales);if(sa>maxSales){maxSales=sa;salesKey=itemKey(x)}
  }
  const k=itemKey(e),g=(maxStreams>0&&streamKey===k)||(maxSales>0&&salesKey===k);
  return{hasStar:true,gainer:g};
}
function detailFields(e,cfg){
  const out=[];
  if(cfg.id==='artists'){
    out.push(['Artist Points',formatPoints(e.points)],['Songs (55)',formatPoints(e.songsPoints)],['Albums (35)',formatPoints(e.albumsPoints)],['Radio (10)',formatPoints(e.radioPoints)],['Total Artist Points',formatPoints(e.totalPoints)]);
  }else if(cfg.id==='songs'){
    if(e.points)out.push(['Points',parseDecimal(e.points).toLocaleString('en-US',{maximumFractionDigits:1})]);
    out.push(['Streams',formatValue(e.streams,cfg.id,true)]);
    if(e.airplay)out.push(['Airplay',formatValue(e.airplay,cfg.id,'audience')]);
    out.push(['Sales',formatValue(e.sales,cfg.id)],['Units',formatValue(e.units,cfg.id)]);
    if(e.totalUnits)out.push(['Total Units',formatValue(e.totalUnits,cfg.id)]);
  }else if(cfg.id==='albums'){
    out.push(['Units',formatValue(e.units,cfg.id)]);
    if(e.totalUnits)out.push(['Total Units',formatValue(e.totalUnits,cfg.id)]);
    out.push(['Pure Sales',formatValue(e.sales,cfg.id)],['SEA',formatValue(e.streams,cfg.id,true)]);
  }else if(cfg.id==='radioSongs'){
    out.push(['Audience',formatValue(e.audience||e.units,cfg.id,'audience')]);
  }else if(cfg.id==='topStreamingAlbums'||cfg.id==='streamingSongs'||cfg.id==='topMusicVideos'){
    out.push(['Streams',formatValue(e.streams||e.units,cfg.id,true)]);
    if(e.totalStreams)out.push(['Total Streams',formatValue(e.totalStreams,cfg.id,true)]);
  }else if(cfg.id==='topAlbumSales'||cfg.id==='digitalSongsSales'){
    out.push(['Sales',formatValue(e.sales||e.units,cfg.id)]);
    if(e.totalSales)out.push(['Total Sales',formatValue(e.totalSales,cfg.id)]);
  }
  const cert=e.certification||((cfg.id==='songs'||cfg.id==='albums')?certification(parseDecimal(e.totalUnits)*1000,cfg.kind):'');
  if(cert)out.push(['Certification',cert]);
  return out.filter(x=>x[1]&&x[1]!=='-'&&x[1]!=='0');
}
function runEntries(e,data,date){
  const k=itemKey(e),arr=[];
  for(const d of data.dates){if(d>date)break;for(const x of data.entriesByDate[d]||[])if(itemKey(x)===k)arr.push({date:d,...x})}
  return arr;
}
function wordOrdinal(n){
  const w=['zeroth','first','second','third','fourth','fifth','sixth','seventh','eighth','ninth','tenth','eleventh','twelfth','thirteenth','fourteenth','fifteenth','sixteenth','seventeenth','eighteenth','nineteenth','twentieth'];
  return n>=0&&n<=20?w[n]:n+'th';
}
function copyText(e,cfg,date,data,run=runEntries(e,data,date)){
  let copyDiff=e.diff;if(copyDiff==='NEW')copyDiff='new';else if(copyDiff==='RE')copyDiff='re';else if(String(copyDiff).startsWith('▲'))copyDiff='+'+copyDiff.slice(1);else if(String(copyDiff).startsWith('▼'))copyDiff='-'+copyDiff.slice(1);
  const isNew=e.diff==='NEW',isUp=String(e.diff).startsWith('▲'),isRe=e.diff==='RE',atPeak=e.position===e.peak,w1=e.weeksAt1||0;
  const pos=isNew?'#'+e.position+'(new)':'#'+e.position+'('+copyDiff+')';
  let detail='';
  if(cfg.kind==='album'&&isNew){
    const units=parseDecimal(e.units),streams=parseDecimal(e.streams),sales=parseDecimal(e.sales),parts=[];
    if(streams)parts.push(formatValue(streams,cfg.id,true)+' on-demand streams');
    if(sales)parts.push(formatValue(sales,cfg.id)+' pure sales');
    detail=(units?formatValue(units,cfg.id):'')+(parts.length?' ['+parts.join(' | ')+'].':'.');
  }else if(cfg.kind==='album'&&e.units){
    detail=formatValue(e.units,cfg.id)+(e.totalUnits?' ('+formatFullValue(e.totalUnits)+' units since release)':'');
  }
  const weeksAtPeak=run.filter(x=>x.position===e.peak).length;
  let annotation='';
  if(atPeak&&isUp&&!isNew&&e.position===1&&w1>1)annotation='*re-peak; '+wordOrdinal(w1)+' week at #1*';
  else if(e.position===1&&w1>1)annotation='*'+wordOrdinal(w1)+' week at #1*';
  else if(atPeak&&(isUp||isRe)&&!isNew)annotation='*new peak*';
  else if(e.peak===1&&w1>=1)annotation=w1>1?'*peak: #1 for '+w1+' weeks*':'*peak: #1*';
  else if(e.peak>0&&weeksAtPeak>1)annotation='*peak: #'+e.peak+' for '+weeksAtPeak+' weeks*';
  else annotation='*peak: #'+e.peak+'*';
  const weeksPart=isNew?'':'['+e.weeks+' weeks].';
  const copyTitle=cfg.id==='songs'?'100 Songs':cfg.title;
  const artistPart=cfg.kind==='artist'?'':(cfg.kind==='song'&&DC_CREDIT!=='apple'?chartSongCredit(e).text:formatWeeklyCredit(e.artist))+(isNew?'.':'');
  return ['Daegon\'s '+copyTitle+':',pos,(cfg.kind==='song'&&DC_CREDIT!=='apple'?visibleChartTitle(e.name):e.name)+(cfg.kind==='artist'?(isNew?'.':'') : ','),artistPart,detail,weeksPart,isNew?'':annotation].filter(Boolean).join(' ')+'\n\nChart dated '+fmtDate(date)+'.';
}

function comparable(value){
  return String(value||'')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g,'')
    .replace(/&/g,'and')
    .replace(/[’‘]/g,"'")
    .replace(/[^a-z0-9' ]/g,' ')
    .replace(/\s+/g,' ')
    .trim();
}
function exactish(a,b){
  const x=comparable(a),y=comparable(b);
  return !!x&&!!y&&x===y;
}
function exactArtist(a,b){
  return exactish(a,b);
}
function exactTitle(a,b){
  return exactish(a,b);
}
function artworkIdentityTitle(kind,value){
  let x=comparable(DC_MODERN?artworkSearchTitle(kind,value):value);
  if(kind==='song'){
    x=x
      .replace(/\bpt\s*(\d+)\b/g,'part $1')
      .replace(/\bpart\s*(\d+)\b/g,'part $1')
      .replace(/\b(?:radio edit|single version|album version|edit|remaster(?:ed)?(?: \d{4})?|mono|stereo|explicit|clean)\b/g,'')
      .replace(DC_MODERN?/$^/:/\b(?:with|feat|ft|featuring)\b.*$/g,'')
      .replace(/\s+/g,' ')
      .trim();
  }
  return x;
}
function artworkSearchTitle(kind,value){
  let x=String(value||'').trim();
  if(kind!=='song')return x;
  return x
    .replace(/\s*[\(\[]\s*(?:with|feat\.?|ft\.?|featuring)\b[^\)\]]*[\)\]]/gi,'')
    .replace(DC_MODERN?/\s+(?:feat\.?|ft\.?|featuring)\s+.+$/gi:/\s+(?:with|feat\.?|ft\.?|featuring)\s+.+$/gi,'')
    .replace(/\s*[\(\[]\s*(?:radio edit|single version|album version|edit|remaster(?:ed)?(?:\s+\d{4})?|mono|stereo|explicit|clean)\s*[\)\]]\s*$/gi,'')
    .replace(/\s+/g,' ')
    .trim();
}
function usableImage(url){
  if(!url)return false;
  const u=String(url).toLowerCase();
  return !u.includes('2a96cbd8b46e442fc41c2b86b821562f')&&!u.includes('default_album')&&!u.includes('noimage')&&!u.includes('no-image');
}
async function jsonFetch(url,timeout=5000){
  try{
    const ctrl=new AbortController();
    const timer=setTimeout(()=>ctrl.abort(),timeout);
    const r=await fetch(url,{signal:ctrl.signal});
    clearTimeout(timer);
    if(!r.ok)return null;
    return await r.json();
  }catch{return null}
}
function pickLastfmImage(images){
  for(const img of [...(images||[])].reverse()){
    const u=img&&img['#text'];
    if(usableImage(u))return u;
  }
  return '';
}
function generatedFallbackImage(e,cfg){
  const title=String(e.name||'Unknown').trim();
  const artist=String(e.artist||'').trim();
  const initials=(title.split(/\s+/).filter(Boolean).slice(0,2).map(x=>x[0]).join('')||'♪').toUpperCase();
  const label=cfg.kind==='artist'?'ARTIST':cfg.kind==='album'?'ALBUM':'SONG';
  const safe=(v)=>String(v).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  const svg='<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600" viewBox="0 0 600 600">'+
    '<rect width="600" height="600" fill="#111"/>'+
    '<rect x="24" y="24" width="552" height="552" fill="none" stroke="#FF6D00" stroke-width="6"/>'+
    '<text x="50%" y="42%" text-anchor="middle" dominant-baseline="middle" fill="#FF6D00" font-family="Arial,Helvetica,sans-serif" font-size="150" font-weight="900">'+safe(initials)+'</text>'+
    '<text x="50%" y="61%" text-anchor="middle" fill="#fff" font-family="Arial,Helvetica,sans-serif" font-size="34" font-weight="800">'+safe(title.slice(0,28))+'</text>'+
    (artist?'<text x="50%" y="68%" text-anchor="middle" fill="#aaa" font-family="Arial,Helvetica,sans-serif" font-size="24">'+safe(artist.slice(0,34))+'</text>':'')+
    '<text x="50%" y="88%" text-anchor="middle" fill="#FF6D00" font-family="Arial,Helvetica,sans-serif" font-size="18" font-weight="700" letter-spacing="3">'+label+'</text>'+
    '</svg>';
  return 'data:image/svg+xml;charset=UTF-8,'+encodeURIComponent(svg);
}

const HARDCODED_ALBUM_IMAGES={
  checkmate:'https://image-cdn-ak.spotifycdn.com/image/ab67706c0000da841ebe14cc216c7be9269638d7',
  solo:'https://image-cdn-fa.spotifycdn.com/image/ab67616d00001e02c0f23c0d2af5ec63daef87f0',
  ritalee1979:'https://image-cdn-fa.spotifycdn.com/image/ab67616d00001e02471646faaecf4b53e95b5c1c',
  rebeldes:'https://image-cdn-ak.spotifycdn.com/image/ab67616d00001e025637ea9091a58684212c8fea',
  equals:'https://image-cdn-ak.spotifycdn.com/image/ab67616d00001e02dc806722f6802a8ea9953c89',
  brasileirinha:'https://static.wikia.nocookie.net/anitta/images/0/0c/BRASILEIRINHA.png/revision/latest?cb=20210622000705&path-prefix=pt-br',
  girlfromrio:'https://i.pinimg.com/736x/9d/1a/66/9d1a663dae6e7251e69c75e8605b9ce9.jpg',
  acontece:'https://i.pinimg.com/736x/72/c5/fd/72c5fdbdcb418854b7aee2c12720007b.jpg',
  wanessacamargo:'https://image-cdn-fa.spotifycdn.com/image/ab67616d00001e02b3053279804f33dd993d032c',
  wanessacamargo2002:'https://image-cdn-ak.spotifycdn.com/image/ab67616d00001e02a492ad852a3ff45542494af6',
  w:'https://image-cdn-fa.spotifycdn.com/image/ab67616d00001e022cd46c56308c5aba148c03dc',
  deadline:'https://image-cdn-ak.spotifycdn.com/image/ab67616d00001e028db56c674b13b3a4c6a4dbb8'
};
const HARDCODED_TRACK_IMAGES={
  saveyourtearsremix:'https://image-cdn-ak.spotifycdn.com/image/ab67616d00001e02c6af5ffa661a365b77df6ef6'
};
function compactKey(v){return comparable(v).replace(/[^a-z0-9]/g,'')}
function extractYear(name){
  const m=String(name||'').match(/\b(19|20)\d{2}\b/);
  return {year:m?m[0]:null,stripped:m?String(name).replace(m[0],'').trim():String(name||'')};
}
function albumVariants(name){
  const {year,stripped}=extractYear(name);
  const out=[String(name||'')];
  if(year&&stripped&&stripped!==name)out.push(stripped);
  return [...new Set(out)];
}
async function searchTheAudioDB(name,kind,artistName=''){
  if(kind==='artist'){
    const d=await jsonFetch('https://www.theaudiodb.com/api/v1/json/123/search.php?s='+encodeURIComponent(name),7000);
    const hit=(d?.artists||[]).find(a=>exactArtist(a?.strArtist,name));
    return hit?.strArtistThumb||'';
  }
  const d=await jsonFetch('https://www.theaudiodb.com/api/v1/json/123/searchalbum.php?s='+encodeURIComponent(artistName)+'&a='+encodeURIComponent(name),7000);
  const hit=(d?.album||[]).find(a=>exactTitle(a?.strAlbum,name)&&exactArtist(a?.strArtist,artistName));
  return hit?.strAlbumThumb||'';
}
async function searchWikidataArtist(name){
  const s=await jsonFetch('https://www.wikidata.org/w/api.php?action=wbsearchentities&search='+encodeURIComponent(name)+'&language=en&limit=5&format=json&origin=*',7000);
  for(const item of s?.search||[]){
    if(!exactArtist(item?.label,name))continue;
    const d=await jsonFetch('https://www.wikidata.org/w/api.php?action=wbgetclaims&entity='+encodeURIComponent(item.id)+'&property=P18&format=json&origin=*',7000);
    const fn=d?.claims?.P18?.[0]?.mainsnak?.datavalue?.value;
    if(fn)return 'https://commons.wikimedia.org/wiki/Special:FilePath/'+encodeURIComponent(String(fn).replace(/ /g,'_'))+'?width=600';
  }
  return '';
}
async function spotifyArtwork(name,artist,kind){
  try{
    const ctrl=new AbortController();
    const timer=setTimeout(()=>ctrl.abort(),10000);
    const r=await fetch(SUPABASE_URL+'/functions/v1/spotify-artwork',{
      method:'POST',
      headers:{
        'Content-Type':'application/json',
        'apikey':SUPABASE_ANON_JWT,
        'Authorization':'Bearer '+SUPABASE_ANON_JWT
      },
      body:JSON.stringify({name,artist,kind}),
      signal:ctrl.signal
    });
    clearTimeout(timer);
    if(!r.ok)return '';
    const d=await r.json();
    return usableImage(d?.imageUrl)?d.imageUrl:'';
  }catch{return ''}
}


// For these two albums, prefer exact standalone single artwork; otherwise
// inherit the pinned album cover only after confirming track membership.
const pinnedTrackArtworkJobs=new Map();
const pinnedArtistKey=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase();
const pinnedReleaseKey=v=>pinnedArtistKey(v).replace(/[^a-z0-9]+/g,' ').trim();
async function pinnedTrackArtwork(e){
  const artist=pinnedArtistKey(e.artist);
  const album=artist==='adela'?'PRIMA':artist==='slayyyter'?'WOR$T GIRL IN AMERICA':'';
  if(!album)return '';
  const title=pinnedReleaseKey(artworkSearchTitle('song',e.name));
  const key=artist+'|'+title+'|'+pinnedReleaseKey(e.album);
  if(pinnedTrackArtworkJobs.has(key))return pinnedTrackArtworkJobs.get(key);
  const job=(async()=>{
    const isAlbum=v=>{const n=pinnedReleaseKey(v),base=pinnedReleaseKey(album);return n===base||(artist==='slayyyter'&&n.startsWith(base+' '))};
    let member=isAlbum(e.album);
    let single='';
    let successfulSearch=false;
    for(const country of ['us','br']){
      try{
        const d=await jsonFetch('https://itunes.apple.com/search?term='+encodeURIComponent(e.name+' '+e.artist)+'&entity=song&limit=100&country='+country,8000);
        if(!d||!Array.isArray(d.results))continue;
        successfulSearch=true;
        const matches=d.results.filter(x=>pinnedArtistKey(x.artistName)===artist&&pinnedReleaseKey(artworkSearchTitle('song',x.trackName))===title);
        for(const x of matches){
          const release=String(x.collectionName||'');
          if(isAlbum(release))member=true;
          if(/[-–]\s*(single|ep)\s*$/i.test(release)&&!isAlbum(release)){
            const base=release.replace(/\s*[-–]\s*(single|ep)\s*$/i,'');
            if(pinnedReleaseKey(artworkSearchTitle('song',base))===title||Number(x.trackCount)===1){
              const art=String(x.artworkUrl100||x.artworkUrl60||'').replace(/\/\d+x\d+bb(?:-\d+)?\.(jpg|png)$/i,'/1200x1200bb.$1');
              if(usableImage(art)&&/^https?:\/\//i.test(art))single=art;
            }
          }
        }
        if(member&&single)return single;
      }catch{}
    }
    if(!member||!successfulSearch)return '';
    if(single)return single;
    return await resolveImage({name:album,artist:e.artist},{kind:'album'});
  })();
  pinnedTrackArtworkJobs.set(key,job);
  const result=await job;
  if(!result)pinnedTrackArtworkJobs.delete(key);
  return result;
}
// Top Music Videos rows show the official YouTube thumbnail of the work
// (most watched video of the work in the source history), falling back to
// the regular track artwork when no video was matched.
let videoThumbMapPromise=null;
function videoThumbKey(title,artist){
  const norm=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'')
    .toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
  return norm(title)+'|'+norm(artist);
}
async function videoThumb(e){
  if(!videoThumbMapPromise){
    videoThumbMapPromise=fetch('/data/charts/top-music-videos-thumbs.json')
      .then(r=>r.ok?r.json():null).then(d=>d?.thumbs||{}).catch(()=>({}));
  }
  const map=await videoThumbMapPromise;
  const id=map[videoThumbKey(e.name,e.artist)];
  return id?'https://i.ytimg.com/vi/'+id+'/hqdefault.jpg':'';
}
async function resolveImage(e,cfg){
  if(cfg.id==='topMusicVideos'){
    const thumb=await videoThumb(e);
    if(thumb)return thumb;
  }
  if(DC_MODERN&&cfg.kind==='song'&&['adela','slayyyter'].includes(pinnedArtistKey(e.artist))){
    const pinned=await pinnedTrackArtwork(e);
    if(pinned)return pinned;
  }

  // User-selected PRIMA artwork from the exact Last.fm image identifier.
  if(DC_MODERN&&cfg.kind==='album' && String(e.name||'').trim().toLowerCase()==='prima' &&
     String(e.artist||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase()==='adela'){
    return 'https://lastfm.freetls.fastly.net/i/u/770x0/907ddb337ebf0e67be1673368c94d8ea.jpg';
  }

  if(DC_SQUARE_ART&&cfg.kind==='artist'){
    if(typeof window.DaegonDeezerArtist!=='function')await new Promise(resolve=>{if(document.readyState==='complete')resolve();else window.addEventListener('load',resolve,{once:true})});
    return (await window.DaegonDeezerArtist?.(e.name||e.artist))||'';
  }
  const key=(cfg.kind==='song'?'apple-song-v2|':'')+cfg.kind+'|'+artworkIdentityTitle(cfg.kind,e.name)+'|'+comparable(e.artist||e.name);

  // Exact Apple Music override for releases where generic search can pick the wrong edition.
  // The Life of a Showgirl must use the artwork from "The Encore" edition supplied by the user.
  // Exact Apple Music fallback for tracks from Rebeldes (2011).
  // Only applies when the requested song is actually returned inside album 721250427,
  // so other Rebeldes releases keep using the normal resolver.
  if(
    cfg.kind==='song' &&
    comparable(e.artist)==='rebeldes'
  ){
    try{
      const d=await fetch('https://itunes.apple.com/lookup?id=721250427&entity=song&country=br')
        .then(r=>r.ok?r.json():null);
      const results=d?.results||[];
      const track=results.find(x=>
        String(x.wrapperType||'').toLowerCase()==='track' &&
        comparable(x.trackName||'')===comparable(e.name||'')
      );
      if(track){
        const collection=results.find(x=>
          String(x.wrapperType||'').toLowerCase()==='collection' ||
          String(x.collectionType||'').toLowerCase()==='album'
        );
        let art=track.artworkUrl100||track.artworkUrl60||collection?.artworkUrl100||collection?.artworkUrl60||'';
        if(art){
          art=art
            .replace(/\/\d+x\d+bb(?:-\d+)?\.(jpg|png)$/i,'/1200x1200bb.$1')
            .replace(/\/100x100bb\.(jpg|png)$/i,'/1200x1200bb.$1');
          if(/^https?:\/\//i.test(art)){
            state.images.set(key,art);
            try{localStorage.setItem('img:'+key,art)}catch{}
            return art;
          }
        }
      }
    }catch{}
  }

  if(
    cfg.kind==='album' &&
    comparable(e.name)==='the life of a showgirl' &&
    comparable(e.artist)==='taylor swift'
  ){
    try{
      const d=await fetch('https://itunes.apple.com/lookup?id=6814997249&country=br')
        .then(r=>r.ok?r.json():null);
      const hit=(d?.results||[]).find(x=>String(x.collectionId||'')==='6814997249')||(d?.results||[])[0];
      let art=hit?.artworkUrl100||hit?.artworkUrl60||'';
      if(art){
        art=art.replace(/\/\d+x\d+bb(?:-\d+)?\.(jpg|png)$/i,'/1200x1200bb.$1')
               .replace(/\/100x100bb\.(jpg|png)$/i,'/1200x1200bb.$1');
        if(/^https?:\/\//i.test(art)){
          state.images.set(key,art);
          try{localStorage.setItem('img:'+key,art)}catch{}
          return art;
        }
      }
    }catch{}
  }

  // Slayyyter: use the official expanded edition artwork without changing chart identity.
  if(DC_MODERN&&cfg.kind==='album' &&
     String(e.name||'').trim().toLowerCase()==='wor$t girl in america' &&
     comparable(e.artist)==='slayyyter'){
    const overrideKey='artwork-edition-6818244685';
    if(state.images.has(overrideKey))return state.images.get(overrideKey);
    for(const country of ['us','br']){
      try{
        const d=await fetch('https://itunes.apple.com/lookup?id=6818244685&country='+country)
          .then(r=>r.ok?r.json():null);
        const hit=(d?.results||[]).find(x=>String(x.collectionId)==='6818244685');
        const art=String(hit?.artworkUrl100||hit?.artworkUrl60||'').replace(/\/\d+x\d+bb(?:-\d+)?\.(jpg|png)$/i,'/1200x1200bb.$1');
        if(usableImage(art)&&/^https?:\/\//i.test(art)){
          state.images.set(overrideKey,art);
          state.images.set(key,art);
          try{localStorage.setItem('img:'+key,art)}catch{}
          return art;
        }
      }catch{}
    }
    const art=await window.DaegonAppleReleaseArtwork?.({name:'WOR$T GIRL IN AMERICA / wor$t man in america',artist:'Slayyyter'},'album');
    if(usableImage(art)&&/^https?:\/\//i.test(art)){state.images.set(overrideKey,art);return art}
  }

  if(state.images.has(key))return state.images.get(key);

  const persistedKey='img:'+key;
  try{
    const persisted=localStorage.getItem(persistedKey);
    if(persisted&&/^https?:\/\//i.test(persisted)){
      state.images.set(key,persisted);
      return persisted;
    }
  }catch{}

  let name=String(e.name||'').trim();
  let artist=String(e.artist||e.name||'').trim();
  let searchName=artworkSearchTitle(cfg.kind,name);

  // Songs are canonicalized against Apple's catalog before artwork lookup.
  // Keep Daegon's visible primary-artist credit untouched; Apple metadata is
  // used only as the authoritative identity for cover/preview resolution.
  if(cfg.kind==='song'&&name&&artist){
    try{
      const apple=await resolveAppleSongCredit(e);
      if(apple?.found){
        const appleName=String(apple.apple_track_name||apple.display_title||name).trim();
        const appleArtist=String(apple.apple_artist_name||artist).trim();
        const appleId=apple.apple_track_id;
        const country=String(apple.source_country||'br').toLowerCase();

        if(appleId){
          const d=await fetch('https://itunes.apple.com/lookup?id='+encodeURIComponent(appleId)+'&entity=song&country='+encodeURIComponent(country))
            .then(r=>r.ok?r.json():null);
          const hit=(d?.results||[]).find(x=>String(x.trackId||'')===String(appleId))||(d?.results||[])[0];
          let art=hit?.artworkUrl100||hit?.artworkUrl60||'';
          if(art){
            art=art
              .replace(/\/\d+x\d+bb(?:-\d+)?\.(jpg|png)$/i,'/1200x1200bb.$1')
              .replace(/\/100x100bb\.(jpg|png)$/i,'/1200x1200bb.$1');
            if(/^https?:\/\//i.test(art)){
              state.images.set(key,art);
              try{localStorage.setItem(persistedKey,art)}catch{}
              return art;
            }
          }
        }

        // If direct lookup fails, resolve again using Apple's exact spelling.
        name=appleName||name;
        artist=appleArtist||artist;
        searchName=artworkSearchTitle(cfg.kind,name);
      }
    }catch{}
  }

  async function requestArtwork(queryName){
    try{
      const ctrl=new AbortController();
      const timer=setTimeout(()=>ctrl.abort(),20000);
      const r=await fetch(SUPABASE_URL+'/functions/v1/artwork-resolver',{
        method:'POST',
        headers:{
          'Content-Type':'application/json',
          'apikey':SUPABASE_ANON_JWT,
          'Authorization':'Bearer '+SUPABASE_ANON_JWT
        },
        body:JSON.stringify({kind:cfg.kind,name:queryName,artist}),
        signal:ctrl.signal
      });
      clearTimeout(timer);
      if(!r.ok)return '';
      const d=await r.json();
      return usableImage(d?.imageUrl)?d.imageUrl:'';
    }catch{return ''}
  }

  let url=await window.DaegonAppleReleaseArtwork?.({name,artist,album:e.album},cfg.kind)||'';
  if(!url)url=await requestArtwork(searchName||name);
  if(!url&&searchName&&searchName!==name)url=await requestArtwork(name);

  const isReal=usableImage(url)&&/^https?:\/\//i.test(url);
  if(!isReal)url='';

  // Final visual fallback: if a song/album cover cannot be found, use the
  // artist's square image instead of leaving the artwork slot empty.
  if(!url&&cfg.kind!=='artist'&&artist){
    try{
      const artistUrl=(await window.DaegonAppleReleaseArtwork?.(e,cfg.kind))||(await window.DaegonDeezerArtist?.(artist));
      if(usableImage(artistUrl)&&/^https?:\/\//i.test(artistUrl))url=artistUrl;
    }catch{}
  }

  if(url){
    state.images.set(key,url);
    try{localStorage.setItem(persistedKey,url)}catch{}
  }else{
    state.images.delete(key);
    try{localStorage.removeItem(persistedKey)}catch{}
  }
  return url;
}
async function resolvePreview(e){
  const key=e.name+'|'+e.artist;if(state.previews.has(key))return state.previews.get(key);
  let p='';try{const d=await fetch('https://itunes.apple.com/search?term='+encodeURIComponent(e.name+' '+e.artist)+'&entity=song&limit=5').then(r=>r.ok?r.json():null);const hit=(d?.results||[]).find(x=>String(x.trackName||'').toLowerCase()===e.name.toLowerCase())||(d?.results||[])[0];p=hit?.previewUrl||''}catch{}
  state.previews.set(key,p);return p;
}
async function hydrateImagesLegacy(cfg,rows){
  const nodes=[...content.querySelectorAll('[data-image-key]')];
  const byKey=new Map();

  for(const node of nodes){
    const key=node.dataset.imageKey;
    if(!key)continue;
    if(!byKey.has(key))byKey.set(key,[]);
    byKey.get(key).push(node);
  }

  const entries=[...byKey.keys()]
    .map(key=>rows.find(x=>itemKey(x)===key))
    .filter(Boolean);

  const concurrency=6;
  let cursor=0;

  async function worker(){
    while(cursor<entries.length){
      const e=entries[cursor++];
      const key=itemKey(e);
      const url=await resolveImage(e,cfg);
      if(!url)continue;

      for(const node of byKey.get(key)||[]){
        if(node.isConnected){
          const slot=node.querySelector('.artwork-slot');
          if(slot) slot.innerHTML='<img src="'+esc(url)+'" alt="" width="200" height="200" loading="lazy" decoding="async" onerror="this.onerror=null;this.remove();">';
          else node.innerHTML='<img src="'+esc(url)+'" alt="" width="200" height="200" loading="lazy" decoding="async" onerror="this.onerror=null;this.remove();">';
        }
      }
    }
  }

  await Promise.all(Array.from({length:Math.min(concurrency,entries.length)},()=>worker()));
}function hydrateImages(cfg,rows){
  if(!DC_MODERN)return hydrateImagesLegacy(cfg,rows);
  const byKey=new Map(rows.map(e=>[itemKey(e),e]));
  for(const node of content.querySelectorAll('[data-image-key]')){
    const entry=byKey.get(node.dataset.imageKey);if(!entry)continue;
    window.DaegonArtwork.observe(node,async()=>{
      const url=await window.DaegonArtwork.resolve(entry,cfg,resolveImage);
      if(!url||!node.isConnected)return;
      const slot=node.querySelector('.artwork-slot')||node;
      slot.innerHTML='<img class="dc-art-reveal" src="'+esc(url)+'" alt="" width="200" height="200" loading="lazy" decoding="async" onerror="this.onerror=null;this.remove();">';
    });
  }
}

async function playEntry(e,btn){
  if(state.audio){state.audio.pause();state.audio=null;if(state.playingBtn){state.playingBtn.innerHTML='<i class="fas fa-play" aria-hidden="true"></i>';state.playingBtn.setAttribute('aria-label','Play preview');state.playingBtn.setAttribute('aria-pressed','false')}}
  if(state.playingBtn===btn){state.playingBtn=null;return}
  const p=await resolvePreview(e);if(!p)return;
  const a=new Audio(p);state.audio=a;state.playingBtn=btn;btn.innerHTML='<i class="fas fa-pause" aria-hidden="true"></i>';btn.setAttribute('aria-label','Pause preview');btn.setAttribute('aria-pressed','true');a.play().catch(()=>{});
  a.onended=()=>{btn.innerHTML='<i class="fas fa-play" aria-hidden="true"></i>';btn.setAttribute('aria-label','Play preview');btn.setAttribute('aria-pressed','false');state.audio=null;state.playingBtn=null};
}

function coverHtml(e,one,mobile=false){
  const kind=charts[state.active].kind;
  const isArtist=kind==='artist';
  const videoThumb=state.active==='topMusicVideos'?' video-thumb':'';
  const cls=(mobile
    ? 'm-cover'+((!isArtist&&one)?' one':'')+(isArtist?(DC_SQUARE_ART?' weekly-square-art':' weekly-artist-art'):'')+((isArtist&&one)?' artist-one':'')
    : 'cover'+((!isArtist&&one)?' one':'')+(isArtist?(DC_SQUARE_ART?' weekly-square-art':' weekly-artist-art'):'')+((isArtist&&one)?' artist-one':''))+videoThumb;
  const icon=state.active==='topMusicVideos'?'fa-play':kind==='artist'?'fa-user':kind==='album'?'fa-compact-disc':'fa-music';
  const play=(!mobile&&kind==='song')
    ? '<button class="cover-play play" data-entry="'+esc(itemKey(e))+'" aria-label="Play preview" aria-pressed="false"><i class="fas fa-play" aria-hidden="true"></i></button>'
    : '';
  return '<div class="'+cls+' artwork-cover" data-image-key="'+esc(itemKey(e))+'">'+
    '<div class="artwork-slot"><i class="fas '+icon+'" style="opacity:.3;font-size:24px"></i></div>'+
    play+
  '</div>';
}
function weeklyEntitySlug(e,kind){
  const slug=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
    .replace(/&/g,' and ').replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'');
  if(kind==='artist')return slug(e.name||e.artist);
  return slug(e.name)+'--'+slug(e.artist);
}
function weeklyEntityHref(e,kind){
  return '/'+kind+'/'+weeklyEntitySlug(e,kind);
}
function weeklyEntityLink(e,kind,text){
  if(kind==='artist')return weeklyArtistLink(e.name||e.artist||'');
  return '<a class="weekly-entity-link" href="'+weeklyEntityHref(e,kind)+'">'+esc(text)+'</a>';
}
function weeklyAlbumLink(album,artist){
  const name=String(album||'').trim();
  if(!name)return '';
  return weeklyEntityLink({name,artist:artist||''},'album',name);
}
// Ampersand separates credited artists: each one links to their own page
// and counts on their own. Protected group names stay one entity.
const WEEKLY_CREDIT_PROTECTED=['Christine and the Queens','Elvira, Mistress of the Dark','Tyler, The Creator','Tyler, the Creator','Secos & Molhados','Selena Gomez & the Scene','Macklemore & Ryan Lewis','Jorge & Mateus','Maiara & Maraisa','Zé Neto & Cristiano','Chitãozinho & Xororó','Simon & Garfunkel','Mumford & Sons','Years & Years','Jesse & Joy','Thaeme & Thiago','Maria Cecília & Rodolfo','João Bosco & Vinícius','Chico Science & Nação Zumbi','Francisco, el Hombre','Earth, Wind & Fire','Pasek & Paul'];
function splitWeeklyCreditNames(segment){
  let text=String(segment||'');
  const saved=[];
  for(const name of WEEKLY_CREDIT_PROTECTED){
    const at=text.toLowerCase().indexOf(name.toLowerCase());
    if(at>=0){saved.push(text.slice(at,at+name.length));text=text.slice(0,at)+'\u0001'+(saved.length-1)+'\u0002'+text.slice(at+name.length)}
  }
  return text.split(/\s*(?:,|&|\band\b)\s*/i)
    .map(part=>part.replace(/\u0001(\d+)\u0002/g,(m,i)=>saved[Number(i)]).trim())
    .filter(Boolean);
}
function joinCreditNames(names){
  const list=(names||[]).filter(Boolean);
  if(list.length<2)return list.join('');
  return list.slice(0,-1).join(', ')+' & '+list[list.length-1];
}
function formatWeeklyCredit(artist){
  const names=splitWeeklyCreditNames(artist);
  return names.length?joinCreditNames(names.map(displayArtist)):displayArtist(artist);
}
function weeklyArtistLink(artist){
  const names=splitWeeklyCreditNames(artist);
  const one=value=>'<a class="weekly-entity-link weekly-artist-link" href="/artist/'+weeklyEntitySlug({name:value},'artist')+'">'+esc(displayArtist(value))+'</a>';
  if(names.length<2)return one(String(artist||'').trim());
  return joinCreditNames(names.map(one));
}

function metricsHtml(e){
  const lw=e.lastWeek!==undefined&&String(e.lastWeek).trim()!==''?(String(e.lastWeek)==='0'?'-':String(e.lastWeek)):'-';
  const peak=e.peak>0?String(e.peak):'-';
  const weeks=e.weeks>0?String(e.weeks):'-';
  const w1=Number(e.weeksAt1||0);
  return '<div class="metrics">'+
    '<span class="metric-row"><span class="metric-label">LW</span><span class="metric-v">'+esc(lw)+'</span></span>'+
    '<span class="metric-row"><span class="metric-label">PEAK</span><span class="metric-v">'+esc(peak)+'</span></span>'+
    (w1>0?'<span class="metric-row"><span class="metric-label">WEEKS AT NO. 1</span><span class="metric-v">'+esc(w1)+'</span></span>':'')+
    '<span class="metric-row"><span class="metric-label">WEEKS ON CHART</span><span class="metric-v">'+esc(weeks)+'</span></span>'+
  '</div>';
}
function mobileMetricsHtml(e){const lw=e.lastWeek&&e.lastWeek!=='0'?e.lastWeek:'-';const w1=Number(e.weeksAt1||0);return '<div class="m-metrics"><span><b>LW</b> '+esc(lw)+'</span><span><b>PEAK</b> '+esc(e.peak||'-')+'</span><span><b>WEEKS ON CHART</b> '+esc(e.weeks||'-')+'</span></div>'+(w1>0?'<div class="m-weeks-no1"><b>WEEKS AT NO. 1</b> '+esc(w1)+'</div>':'')}
function weeklyRunCells(run,data,limit){
  const runs=run.slice(-limit),dates=new Set(data.dates||[]);let html='';
  for(let i=0;i<runs.length;i++){
    const r=runs[i];
    if(i){
      const prev=runs[i-1],gap=Math.round((Date.parse(r.date+'T00:00:00Z')-Date.parse(prev.date+'T00:00:00Z'))/604800000)-1;
      if(gap>0){
        let out=0,missing=0;const start=Date.parse(prev.date+'T00:00:00Z');
        for(let j=1;j<=gap;j++){const d=new Date(start+j*604800000).toISOString().slice(0,10);if(dates.has(d))out++;else missing++}
        if(out)html+='<span class="details-run-gap" title="'+out+' published week'+(out===1?'':'s')+' outside chart"><b>OUT</b><span>'+out+' wk'+(out===1?'':'s')+'</span></span>';
        if(missing)html+='<span class="details-run-gap" title="'+missing+' week'+(missing===1?'':'s')+' unavailable in archive"><b>GAP</b><span>'+missing+' wk'+(missing===1?'':'s')+'</span></span>';
      }
    }
    const pos=Number(r.position),cls=pos===1?' rank-no1':pos<=10?' rank-top10':'';
    html+='<button type="button" class="run-jump details-run-cell'+cls+'" data-date="'+esc(r.date)+'" aria-label="Week of '+esc(fmtShort(r.date))+', position '+pos+'" title="Week of '+esc(fmtShort(r.date))+'"><strong>'+pos+'</strong><time datetime="'+esc(r.date)+'">'+esc(r.date.slice(8,10)+'/'+r.date.slice(5,7)+'/'+r.date.slice(2,4))+'</time></button>';
  }
  return '<div class="details-run-grid" role="group" aria-label="Chart run by week">'+html+'</div>';
}
function weeklyRunLegend(){
  return '<div class="details-run-legend"><span><i class="no1"></i>No. 1</span><span><i class="top10"></i>Top 10</span><span><i></i>Charted</span><span>OUT = off chart · GAP = missing archive</span></div>';
}
function detailHtml(e,cfg,data,date,runLimit=60){
  const run=runEntries(e,data,date),copy=copyText(e,cfg,date,data,run);
  const copyBlock=
    '<button class="details-copy copy-detail" type="button" data-copy="'+esc(copy)+'">'+
      '<div class="details-copy-top"><span>Copy chart text</span><i class="fas fa-copy"></i></div>'+
      '<div class="details-copy-text">'+esc(copy)+'</div>'+
    '</button>';
  if(!run.length)return '<div class="details details-panel">'+copyBlock+'<div class="details-empty">No chart run available.</div></div>';
  const peak=Math.min(...run.map(x=>Number(x.position)||Infinity));
  const summary=[['Peak','#'+peak],['Weeks',run.length],['No. 1',run.filter(x=>Number(x.position)===1).length],['Top 5',run.filter(x=>Number(x.position)<=5).length],['Top 10',run.filter(x=>Number(x.position)<=10).length]]
    .map(([label,value])=>'<span class="details-run-chip">'+label+' <b>'+value+'</b></span>').join('');
  return '<div class="details details-panel">'+
    copyBlock+
    '<div class="details-title" tabindex="-1">Chart run</div>'+
    '<div class="details-run-summary">'+summary+'</div>'+
    weeklyRunCells(run,data,runLimit)+
    weeklyRunLegend()+
    (run.length>runLimit?'<button type="button" class="details-run-more" data-run-limit="'+(runLimit+60)+'">Show '+Math.min(60,run.length-runLimit)+' earlier weeks ('+Math.min(runLimit,run.length)+' of '+run.length+')</button>':'')+
  '</div>';
}
function bindDetailPanel(panel,entry,cfg,data,date){
  if(!panel)return;
  const copyBtn=panel.querySelector('.copy-detail');
  if(copyBtn)copyBtn.onclick=async()=>{
    const text=copyBtn.dataset.copy||'';
    try{
      if(navigator.clipboard?.writeText) await navigator.clipboard.writeText(text);
      else{
        const ta=document.createElement('textarea');ta.value=text;ta.style.position='fixed';ta.style.left='-9999px';document.body.appendChild(ta);ta.select();document.execCommand('copy');ta.remove();
      }
      const top=copyBtn.querySelector('.details-copy-top span');
      if(top){const old=top.textContent;top.textContent='Copied!';setTimeout(()=>top.textContent=old,1200)}
    }catch{}
  };
  panel.querySelectorAll('.run-jump').forEach(run=>run.onclick=async()=>{const target=run.dataset.date;setDate(target,data.entriesByDate[target]?data:await loadWeekly(cfg.id))});
  if(data.partial&&!panel.dataset.fullRun){
    panel.dataset.fullRun='1';
    loadWeekly(cfg.id).then(full=>{
      if(!panel.isConnected||state.date!==date)return;
      const template=document.createElement('template');
      template.innerHTML=detailHtml(entry,cfg,full,date).trim();
      const next=template.content.firstElementChild;
      if(next){panel.replaceWith(next);bindDetailPanel(next,entry,cfg,full,date)}
    }).catch(()=>{});
  }
  const more=panel.querySelector('.details-run-more');
  if(more)more.onclick=()=>{
    const template=document.createElement('template');
    template.innerHTML=detailHtml(entry,cfg,data,date,Number(more.dataset.runLimit)||120).trim();
    const next=template.content.firstElementChild;
    if(!next)return;
    panel.replaceWith(next);
    bindDetailPanel(next,entry,cfg,data,date);
    (next.querySelector('.details-run-more')||next.querySelector('.details-title'))?.focus({preventScroll:true});
  };
}
const DISPLAY_CASE_EXCEPTIONS=new Map([
  ['P!NK','P!nk'],['AC/DC','AC/DC'],['T.A.T.U.','t.A.T.u.'],['WILL.I.AM','will.i.am'],
  ['*NSYNC','*NSYNC'],['NSYNC','*NSYNC'],['OUTKAST','OutKast'],['JAY Z','JAY Z'],['JAY-Z','JAY Z'],
  ['ABBA','ABBA'],['U2','U2'],['R.E.M.','R.E.M.'],['TLC','TLC'],['BTS','BTS'],['M.I.A.','M.I.A.'],
  ['N.E.R.D.','N.E.R.D.'],['N.E.R.D','N.E.R.D.'],['INXS','INXS'],['UB40','UB40'],['D12','D12'],
  ['RBD','RBD'],['CSS','CSS'],['S.H.E','S.H.E'],['T.I.','T.I.'],['DMX','DMX'],['OMG','OMG'],['LL COOL J','LL Cool J'],
  ['3LW','3LW'],['2NE1','2NE1'],['4 NON BLONDES','4 Non Blondes']
]);
const DISPLAY_SMALL_WORDS=new Set(['a','an','and','as','at','but','by','for','from','in','into','nor','of','on','or','the','to','vs','with']);
// Preserve the exact capitalization provided by the source spreadsheet.
function smartDisplayCase(value,{artist=false}={}){return String(value??'')}
function displayTitle(name){return smartDisplayCase(visibleChartTitle(name))}
function displayArtist(name){return smartDisplayCase(name,{artist:true})}
// Explicit collaborations in the spreadsheet title take precedence over external metadata.
function chartTitleCollaboration(name){
  const match=String(name||'').match(/\s*[\(\[]\s*(with|feat\.?|ft\.?|featuring)\s+([^\)\]]+)[\)\]]\s*$/i);
  if(!match)return null;
  const collaborators=splitWeeklyCreditNames(match[2]);
  return collaborators.length?{joiner:/^with$/i.test(match[1])?' & ':' feat. ',collaborators}:null;
}
function chartSongCredit(e){
  const primary=String(e.artist||'');
  const credit=chartTitleCollaboration(e.name);
  if(!credit)return {text:formatWeeklyCredit(primary),html:weeklyArtistLink(primary)};
  const primaryNames=splitWeeklyCreditNames(primary);
  const collaborators=credit.collaborators.flatMap(x=>splitWeeklyCreditNames(x))
    .filter(name=>!primaryNames.some(x=>x.toLowerCase()===name.toLowerCase()));
  if(credit.joiner===' & '){
    const all=[...primaryNames,...collaborators];
    return {text:joinCreditNames(all.map(displayArtist)),html:joinCreditNames(all.map(x=>weeklyArtistLink(x)))};
  }
  return {
    text:formatWeeklyCredit(primary)+(collaborators.length?' feat. '+joinCreditNames(collaborators.map(displayArtist)):''),
    html:weeklyArtistLink(primary)+(collaborators.length?' feat. '+joinCreditNames(collaborators.map(x=>weeklyArtistLink(x))):'')
  };
}
function chartRowArtistHtml(e,kind){return kind==='song'&&DC_CREDIT!=='apple'?chartSongCredit(e).html:weeklyArtistLink(e.artist)}
function visibleChartTitle(name){
  const raw=String(name||'');
  return raw
    .replace(/\s*[\(\[]\s*(?:with|feat\.?|ft\.?|featuring)\s+[^\)\]]+[\)\]]?\s*$/i,'')
    .replace(DC_MODERN?/\s+(?:feat\.?|ft\.?|featuring)\s+.+$/i:/\s+(?:with|feat\.?|ft\.?|featuring)\s+.+$/i,'')
    .trim()||raw;
}

const appleSongCreditCache=new Map();
async function resolveAppleSongCredit(e,chartDate=''){
  const title=String(e?.name||'').trim(),artist=String(e?.artist||'').trim();
  if(!title||!artist)return null;
  const key=comparable(artist)+'|'+comparable(artworkSearchTitle('song',title))+'|'+String(chartDate||'').slice(0,4);
  if(appleSongCreditCache.has(key))return appleSongCreditCache.get(key);
  const job=(async()=>{
    try{
      const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),12000);
      const r=await fetch(SUPABASE_URL+'/functions/v1/apple-song-credits',{
        method:'POST',
        headers:{
          'Content-Type':'application/json',
          'apikey':SUPABASE_ANON_JWT,
          'Authorization':'Bearer '+SUPABASE_ANON_JWT
        },
        body:JSON.stringify({mode:'track',name:title,artist,chartDate}),
        signal:ctrl.signal
      });
      clearTimeout(timer);
      if(!r.ok)return null;
      const d=await r.json();
      return d&&d.found?d:null;
    }catch{return null}
  })();
  appleSongCreditCache.set(key,job);
  const out=await job;
  appleSongCreditCache.set(key,Promise.resolve(out));
  return out;
}
function songCreditHtml(primary,credit){
  const base=weeklyArtistLink(primary);
  const collaborators=Array.isArray(credit?.collaborators)?credit.collaborators.filter(Boolean):[];
  if(!collaborators.length)return base;
  const joiner=String(credit?.joiner||' feat. ');
  if(joiner.trim()==='&'){
    return base+' & '+collaborators.map(x=>weeklyArtistLink(x)).join(' & ');
  }
  return base+' feat. '+collaborators.map(x=>weeklyArtistLink(x)).join(', ');
}
async function hydrateSongCreditsLegacy(rows,chartDate){
  const nodes=[...content.querySelectorAll('[data-song-credit]')];
  if(!nodes.length)return;
  const byKey=new Map();
  for(const node of nodes){
    const key=node.dataset.creditKey;
    if(!byKey.has(key))byKey.set(key,[]);
    byKey.get(key).push(node);
  }
  const entries=[...byKey.keys()].map(k=>rows.find(e=>itemKey(e)===k)).filter(Boolean);
  let cursor=0;
  async function worker(){
    while(cursor<entries.length){
      const e=entries[cursor++];
      if(DC_CREDIT==='explicit-apple'&&chartTitleCollaboration(e.name))continue;
      const credit=await resolveAppleSongCredit(e,chartDate);
      if(!credit)continue;
      const html=songCreditHtml(e.artist,credit);
      for(const node of byKey.get(itemKey(e))||[])if(node.isConnected)node.innerHTML=html;
    }
  }
  await Promise.all(Array.from({length:Math.min(6,entries.length)},()=>worker()));
}async function hydrateSongCredits(rows,chartDate){
  if(DC_CREDIT==='explicit-only')return;
  return hydrateSongCreditsLegacy(rows,chartDate);
}
window.resolveAppleSongCredit=resolveAppleSongCredit;
window.appleSongCreditCache=appleSongCreditCache;

function weeklySkeleton(kind='song'){
  const artist=kind==='artist';
  const rows=Array.from({length:7},(_,i)=>{
    const one=i===0;
    return '<article class="chart-card skeleton-card">'+
      '<div class="desktop-row">'+
        '<div class="rank-wrap"><div class="sk sk-rank"></div></div>'+
        '<div class="sk sk-cover '+((artist&&!DC_SQUARE_ART)?'sk-circle ':'')+(one?'sk-cover-one':'')+'"></div>'+
        '<div class="diff-wrap"><div class="sk sk-diff"></div></div>'+
        '<div class="entry"><div class="sk sk-title"></div>'+(artist?'':'<div class="sk sk-sub"></div>')+'</div>'+
        '<div class="right"><div class="sk sk-metric"></div><div class="sk sk-action"></div></div>'+
      '</div>'+
      '<div class="mobile-row">'+
        '<div class="m-rank"><div class="sk sk-rank-mobile"></div><div class="sk sk-diff-mobile"></div></div>'+
        '<div class="sk sk-cover-mobile '+((artist&&!DC_SQUARE_ART)?'sk-circle ':'')+(one?'sk-cover-mobile-one':'')+'"></div>'+
        '<div class="m-entry"><div class="sk sk-title-mobile"></div>'+(artist?'':'<div class="sk sk-sub-mobile"></div>')+'<div class="sk sk-meta-mobile"></div></div>'+
        '<div class="m-actions"><div class="sk sk-action-mobile"></div></div>'+
      '</div>'+
    '</article>';
  }).join('');
  return '<div class="skeleton-list" aria-hidden="true">'+rows+'</div>';
}

function renderRows(data,date){
  document.body.dataset.chart=state.active;
  const cfg=charts[state.active],all=data.entriesByDate[date]||[],rows=all.filter(e=>state.filters.has('all')||state.filters.has(diffType(e.diff)));
  if(!all.length){content.innerHTML='<div class="error" role="status">No music videos were watched in this tracking window, so no chart was published this week.</div>';return}
  if(!rows.length){content.innerHTML='<div class="error" role="status">No entries match these filters.</div>';return}
  content.innerHTML=rows.map(e=>{
    const one=e.position===1,w1=e.weeksAt1||0,key=date+'|'+e.position+'|'+e.name+'|'+e.artist,open=state.details.has(key),award=awardsFor(e,all,state.active);
    const movementClass=colorClass(e.diff);
    return '<article class="chart-card '+movementClass+(state.diffColors&&movementClass?' diff-colors-active':'')+'" data-key="'+esc(key)+'">'+
      '<div class="desktop-row">'+
        '<div class="rank-wrap"><div class="rank-num '+(one?'one':'')+'">'+e.position+'</div></div>'+
        coverHtml(e,one,false)+
        '<div class="diff-wrap">'+diffHtml(e.diff)+'</div>'+
        '<div class="entry"><div class="entry-title '+(one?'one':'')+'">'+weeklyEntityLink(e,cfg.kind,cfg.kind==='song'?displayTitle(e.name):displayArtist(e.name))+'</div>'+(cfg.kind!=='artist'?'<div class="artist '+(one?'one':'')+'" '+(cfg.kind==='song'?'data-song-credit data-credit-key="'+esc(itemKey(e))+'"':'')+'>'+chartRowArtistHtml(e,cfg.kind)+'</div>':'')+(cfg.kind==='song'&&e.album?'<div class="album-ref '+(one?'one':'')+'">'+weeklyAlbumLink(e.album,e.artist)+'</div>':'')+'</div>'+
        '<div class="right">'+(award.hasStar?'<span class="award '+(award.gainer?'award-gainer':'award-performance')+'" title="'+(award.gainer?'Greatest Gainer of the Week':'Gains In Performance')+'"><svg class="award-star-svg" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 1.8l3.02 6.12 6.76.98-4.89 4.77 1.15 6.73L12 17.22 5.96 20.4l1.15-6.73L2.22 8.9l6.76-.98L12 1.8z"/></svg></span>':'')+
          metricsHtml(e)+
          '<div class="actions">'+
          '<button class="action details-btn" type="button" aria-expanded="'+(open?'true':'false')+'" aria-label="'+(open?'Hide':'Show')+' details for '+esc(e.name)+'" data-key="'+esc(key)+'">'+(open?'−':'+')+'</button></div>'+
        '</div>'+
      '</div>'+
      '<div class="mobile-row">'+
        '<div class="m-rank"><div class="m-rank-num">'+e.position+'</div><div class="m-diff">'+diffHtml(e.diff)+'</div></div>'+
        coverHtml(e,one,true)+
        '<div class="m-entry"><div class="m-title">'+weeklyEntityLink(e,cfg.kind,cfg.kind==='song'?displayTitle(e.name):displayArtist(e.name))+'</div>'+(cfg.kind!=='artist'?'<div class="m-artist" '+(cfg.kind==='song'?'data-song-credit data-credit-key="'+esc(itemKey(e))+'"':'')+'>'+chartRowArtistHtml(e,cfg.kind)+'</div>':'')+(cfg.kind==='song'&&state.active!=='streamingSongs'&&state.active!=='topMusicVideos'&&(!DC_MODERN||state.active!=='songs')&&e.album?'<div class="m-album-ref">'+weeklyAlbumLink(e.album,e.artist)+'</div>':'')+mobileMetricsHtml(e)+'</div>'+
        '<div class="m-actions">'+(award.hasStar?'<span class="award '+(award.gainer?'award-gainer':'award-performance')+'"><svg class="award-star-svg" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 1.8l3.02 6.12 6.76.98-4.89 4.77 1.15 6.73L12 17.22 5.96 20.4l1.15-6.73L2.22 8.9l6.76-.98L12 1.8z"/></svg></span>':'')+'<button class="action details-btn" type="button" aria-expanded="'+(open?'true':'false')+'" aria-label="'+(open?'Hide':'Show')+' details for '+esc(e.name)+'" data-key="'+esc(key)+'">'+(open?'−':'+')+'</button></div>'+
      '</div>'+
      (open?detailHtml(e,cfg,data,date):'')+
    '</article>';
  }).join('');

  content.querySelectorAll('.details-panel').forEach(panel=>{
    const card=panel.closest('.chart-card');
    const entry=rows.find(x=>(date+'|'+x.position+'|'+x.name+'|'+x.artist)===card?.dataset.key);
    if(entry)bindDetailPanel(panel,entry,cfg,data,date);
  });
  content.querySelectorAll('.details-btn').forEach(b=>b.onclick=e=>{
    e.preventDefault();
    e.stopPropagation();
    const k=b.dataset.key;
    const card=b.closest('.chart-card');
    if(!card)return;
    const entry=rows.find(x=>(date+'|'+x.position+'|'+x.name+'|'+x.artist)===k);
    if(!entry)return;

    const isOpen=state.details.has(k);
    if(isOpen){
      state.details.delete(k);
      card.querySelector('.details-panel')?.remove();
      card.querySelectorAll('.details-btn').forEach(btn=>{btn.textContent='+';btn.setAttribute('aria-expanded','false')});
      return;
    }

    state.details.add(k);
    const template=document.createElement('template');
    template.innerHTML=detailHtml(entry,cfg,data,date).trim();
    const panel=template.content.firstElementChild;
    if(panel){
      card.appendChild(panel);
      card.querySelectorAll('.details-btn').forEach(btn=>{btn.textContent='−';btn.setAttribute('aria-expanded','true')});

      bindDetailPanel(panel,entry,cfg,data,date);
    }
    b.blur();
  });
  content.querySelectorAll('.play').forEach(b=>b.onclick=()=>{const e=all.find(x=>itemKey(x)===b.dataset.entry);if(e)playEntry(e,b)});
  hydrateImages(cfg,rows);
  if(cfg.kind==='song')hydrateSongCredits(rows,date);
}
async function hydrateDropoutImagesLegacy(cfg,outs){
  const nodes=[...dropoutsEl.querySelectorAll('[data-dropout-image-key]')];
  await Promise.all(nodes.map(async node=>{
    const key=node.dataset.dropoutImageKey;
    const e=outs.find(x=>itemKey(x)===key);
    if(!e)return;
    const url=await resolveImage(e,cfg);
    if(url&&node.isConnected){
      node.innerHTML='<img src="'+esc(url)+'" alt="'+esc(e.artist||e.name)+'" loading="lazy" decoding="async">';
    }
  }));
}function hydrateDropoutImages(cfg,outs){
  if(!DC_MODERN)return hydrateDropoutImagesLegacy(cfg,outs);
  const byKey=new Map(outs.map(e=>[itemKey(e),e]));
  for(const node of dropoutsEl.querySelectorAll('[data-dropout-image-key]')){
    const entry=byKey.get(node.dataset.dropoutImageKey);if(!entry)continue;
    window.DaegonArtwork.observe(node,async()=>{
      const url=await window.DaegonArtwork.resolve(entry,cfg,resolveImage);
      if(url&&node.isConnected)node.innerHTML='<img class="dc-art-reveal" src="'+esc(url)+'" alt="'+esc(entry.artist||entry.name)+'" loading="lazy" decoding="async">';
    });
  }
}

function renderDropouts(data,date){
  const idx=data.dates.indexOf(date);
  if(idx<=0){dropoutsEl.innerHTML='';return}

  const prev=data.entriesByDate[data.dates[idx-1]]||[];
  const curr=data.entriesByDate[date]||[];

  // Same logic as daegoncharts: an item is a dropout only when the exact
  // name + artist pair existed in the immediately previous week and is absent now.
  const outs=prev.filter(prevEntry=>
    !curr.some(currEntry=>
      String(currEntry.name||'')===String(prevEntry.name||'') &&
      String(currEntry.artist||'')===String(prevEntry.artist||'')
    )
  );

  if(!outs.length){dropoutsEl.innerHTML='';return}

  const cfg=charts[state.active];
  dropoutsEl.innerHTML=
    '<div class="dropouts">'+
      '<div class="dropouts-title">DROP-OUTS</div>'+
      '<div class="dropouts-list">'+
        outs.map(e=>
          '<div class="dropout">'+
            '<div class="dropout-cover" data-dropout-image-key="'+esc(itemKey(e))+'">'+
              '<i class="fas '+(cfg.kind==='album'?'fa-compact-disc':cfg.kind==='song'?'fa-music':'fa-user')+'"></i>'+
            '</div>'+
            '<div class="dropout-info">'+
              '<div class="dropout-name">'+esc(e.name)+'</div>'+
              (cfg.kind!=='artist'?'<div class="dropout-artist">'+weeklyArtistLink(e.artist)+'</div>':'')+
              '<div class="dropout-meta">'+
                '<span>LW: <strong>#'+esc(e.position)+'</strong></span>'+
                (e.peak?'<span>Peak: <strong>#'+esc(e.peak)+'</strong></span>':'')+
                (e.weeks?'<span>Weeks: <strong>'+esc(e.weeks)+'</strong></span>':'')+
              '</div>'+
            '</div>'+
          '</div>'
        ).join('')+
      '</div>'+
    '</div>';

  hydrateDropoutImages(cfg,outs);
}
/* Week calendar, three levels like the reference: a month grid with the
   selected week highlighted, tapping the month opens the 12 months of the
   year, tapping the year opens the years of the decade. Only published
   chart weeks are selectable; future weeks and history gaps are disabled. */
let calData=null;
const calState={level:'days',year:null,month:null};
const CAL_MONTHS=['January','February','March','April','May','June','July','August','September','October','November','December'];
function calParse(iso){const p=String(iso).split('-').map(Number);return new Date(Date.UTC(p[0],p[1]-1,p[2]))}
function calIso(d){return d.toISOString().slice(0,10)}
function calAddDays(d,n){const x=new Date(d);x.setUTCDate(x.getUTCDate()+n);return x}
function resetCalendarView(){
  calState.level='days';
  if(state.date){const d=calParse(state.date);calState.year=d.getUTCFullYear();calState.month=d.getUTCMonth()}
  if(calData)renderCalendar();
}
function renderWeekPicker(data){
  calData=data;
  weekPickerLabel.textContent=fmtShort(state.date);
  if(!calendarPanel.classList.contains('open')||calState.year===null)resetCalendarView();
  else renderCalendar();
}
function renderCalendar(focusLevel=false){
  if(!calData||!calData.dates.length)return;
  const dates=calData.dates,dateSet=new Set(dates);
  const min=calParse(dates[0]),max=calParse(dates[dates.length-1]);
  const sel=state.date?calParse(state.date):max;
  if(calState.year===null){calState.year=sel.getUTCFullYear();calState.month=sel.getUTCMonth()}
  calTitle.textContent='Week of '+fmtDate(state.date);
  calLatestBtn.disabled=state.date===dates[dates.length-1];
  calLatestBtn.onclick=()=>{
    const last=dates[dates.length-1];
    weekPicker.classList.remove('open');setPanel(calendarPanel,weekPickerButton,false);
    if(last!==state.date)setDate(last,calData);
  };
  const hasMonth=(y,m)=>dates.some(d=>{const x=calParse(d);return x.getUTCFullYear()===y&&x.getUTCMonth()===m});
  const hasYear=y=>dates.some(d=>calParse(d).getUTCFullYear()===y);
  const decade=Math.floor(calState.year/10)*10;
  if(calState.level==='days')calMonthBtn.textContent=CAL_MONTHS[calState.month]+'  '+calState.year;
  else if(calState.level==='months')calMonthBtn.textContent=String(calState.year);
  else calMonthBtn.textContent=decade+'\u2013'+(decade+9);
  calMonthBtn.disabled=calState.level==='years';
  calMonthBtn.onclick=()=>{
    if(calState.level==='days')calState.level='months';
    else if(calState.level==='months')calState.level='years';
    renderCalendar(true);
  };
  const viewKey=calState.year*12+calState.month;
  const minKey=min.getUTCFullYear()*12+min.getUTCMonth(),maxKey=max.getUTCFullYear()*12+max.getUTCMonth();
  if(calState.level==='days'){
    calPrevArrow.disabled=viewKey<=minKey;calNextArrow.disabled=viewKey>=maxKey;
  }else if(calState.level==='months'){
    calPrevArrow.disabled=calState.year<=min.getUTCFullYear();
    calNextArrow.disabled=calState.year>=max.getUTCFullYear();
  }else{
    calPrevArrow.disabled=decade<=Math.floor(min.getUTCFullYear()/10)*10;
    calNextArrow.disabled=decade>=Math.floor(max.getUTCFullYear()/10)*10;
  }
  const step=dir=>{
    if(calState.level==='days'){
      const key=Math.max(minKey,Math.min(maxKey,viewKey+dir));
      calState.year=Math.floor(key/12);calState.month=key%12;
    }else if(calState.level==='months'){
      calState.year=Math.max(min.getUTCFullYear(),Math.min(max.getUTCFullYear(),calState.year+dir));
    }else{
      calState.year=Math.max(Math.floor(min.getUTCFullYear()/10)*10,Math.min(Math.floor(max.getUTCFullYear()/10)*10,decade+dir*10));
    }
    renderCalendar(true);
  };
  calPrevArrow.onclick=()=>step(-1);
  calNextArrow.onclick=()=>step(1);
  let html='';
  if(calState.level==='days'){
    const first=new Date(Date.UTC(calState.year,calState.month,1));
    const start=calAddDays(first,-first.getUTCDay());
    const selSunday=calAddDays(sel,-sel.getUTCDay()),selSaturday=calAddDays(selSunday,6);
    html='<div class="ct-cal-weekdays" aria-hidden="true">'+['Su','Mo','Tu','We','Th','Fr','Sa'].map(d=>'<span>'+d+'</span>').join('')+'</div><div class="ct-cal-grid ct-cal-days" role="group" aria-label="Chart weeks in '+CAL_MONTHS[calState.month]+' '+calState.year+'">';
    const rows=Math.ceil((first.getUTCDay()+new Date(Date.UTC(calState.year,calState.month+1,0)).getUTCDate())/7);
    for(let i=0;i<rows*7;i++){
      const day=calAddDays(start,i),iso=calIso(day);
      const saturday=calIso(calAddDays(day,6-day.getUTCDay()));
      const target=dateSet.has(iso)?iso:(dateSet.has(saturday)?saturday:null);
      const inMonth=day.getUTCMonth()===calState.month;
      const inSelWeek=day>=selSunday&&day<=selSaturday;
      html+='<button type="button" class="ct-cal-day'+(inMonth?'':' other-month')+(inSelWeek?' in-selected-week':'')+(iso===state.date?' selected':'')+'" data-target="'+(target||'')+'" '+(target?'':'disabled ')+(iso===state.date?'aria-current="date" ':'')+'aria-label="'+fmtDate(iso)+(target?', chart week of '+fmtDate(target):', no chart week')+'">'+day.getUTCDate()+'</button>';
    }
    html+='</div>';
  }else if(calState.level==='months'){
    html='<div class="ct-cal-grid ct-cal-months" role="group" aria-label="Months of '+calState.year+'">';
    for(let m=0;m<12;m++){
      const ok=hasMonth(calState.year,m);
      const selected=calState.year===sel.getUTCFullYear()&&m===sel.getUTCMonth();
      html+='<button type="button" class="ct-cal-cell'+(selected?' selected':'')+'" data-month="'+m+'" '+(ok?'':'disabled ')+'aria-pressed="'+String(selected)+'">'+CAL_MONTHS[m].slice(0,3)+'</button>';
    }
    html+='</div>';
  }else{
    html='<div class="ct-cal-grid ct-cal-years" role="group" aria-label="Years '+decade+' to '+(decade+9)+'">';
    for(let y=decade;y<decade+10;y++){
      const ok=hasYear(y),selected=y===sel.getUTCFullYear();
      html+='<button type="button" class="ct-cal-cell'+(selected?' selected':'')+'" data-year="'+y+'" '+(ok?'':'disabled ')+'aria-pressed="'+String(selected)+'">'+y+'</button>';
    }
    html+='</div>';
  }
  weekPickerMenu.innerHTML=html;
  weekPickerMenu.querySelectorAll('.ct-cal-day[data-target]').forEach(btn=>{
    if(!btn.dataset.target)return;
    btn.onclick=()=>{
      weekPicker.classList.remove('open');setPanel(calendarPanel,weekPickerButton,false);
      if(btn.dataset.target!==state.date)setDate(btn.dataset.target,calData);
    };
  });
  weekPickerMenu.querySelectorAll('[data-month]').forEach(btn=>{
    btn.onclick=()=>{calState.month=Number(btn.dataset.month);calState.level='days';renderCalendar(true)};
  });
  weekPickerMenu.querySelectorAll('[data-year]').forEach(btn=>{
    btn.onclick=()=>{calState.year=Number(btn.dataset.year);calState.level='months';renderCalendar(true)};
  });
  if(focusLevel&&calendarPanel.classList.contains('open')){
    const focusTarget=weekPickerMenu.querySelector('.selected:not(:disabled)')||calMonthBtn;
    requestAnimationFrame(()=>focusTarget.focus({preventScroll:true}));
  }
}
/* Chart info card: short summary per chart, faithful to the About page
   methodology, plus the star legend and a link to About. */
const CHART_INFO={
  songs:'The flagship chart combines sales, streaming and radio activity into one weekly ranking. Points = Sales (7d) \u00d7 3 + Streaming (28d) \u00d7 2 + Airplay. Airplay-only songs can chart; re-entries after 20 weeks need a proposed top 50, after 52 weeks a proposed top 25.',
  artists:'Artist Points (0-100) from activity on the main charts: Daegon 100 points weight 55, Top 100 Albums units weight 35 and Radio Songs audience weight 10, each normalized by the week\'s leader. Featured credits earn half.',
  albums:'Albums are ranked by consumption units, with editions (deluxe, expanded, remaster) normalized into one entry. Singles are excluded and pre-release plays count as pre-sale in the debut week only. Units = Sales (7d) + Streaming (28d) \u00f7 2.',
  radioSongs:'Weekly plays build a stock for each song and spins are 25% of that stock. Audience = (Previous Audience \u00d7 0.90) + (Weekly Spins \u00d7 10), capped at 100M, with at most three songs per artist.',
  topStreamingAlbums:'Streaming-only album ranking over the last 28 days.',
  topAlbumSales:'Sales-only album ranking based on the current weekly window (7d).',
  streamingSongs:'Streaming chart based on a rolling four-week window.',
  topMusicVideos:'Music video chart based on a rolling four-week window, the same rule as Streaming Songs: views counted Friday to Thursday over 28 days, chart dated Saturday, Top 50. Ties break by views in the latest seven days, then title. Continuity rule: when fewer than 50 videos have views in the window, this week\'s videos take the first positions and last week\'s chart fills the rest in its previous order, so every week is a full Top 50. Archive starts June 5, 2021, the first complete window of the video history.',
  digitalSongsSales:'Sales-focused ranking based on the current weekly window (7d).'
};
function updateChartInfo(){
  const cfg=charts[state.active]||charts.songs;
  infoPanel.innerHTML=
    '<div class="ct-info-name">'+cfg.title+'</div>'+
    '<p class="ct-info-summary">'+(CHART_INFO[state.active]||CHART_INFO.songs)+'</p>'+
    '<div class="ct-info-awards">Awards</div>'+
    '<div class="ct-info-award"><span class="ct-info-star" aria-hidden="true">\u2605</span><span><strong>Gains in Weekly Performance</strong></span></div>'+
    '<div class="ct-info-award"><span class="ct-info-star circled" aria-hidden="true">\u2605</span><span><strong>Additional Awards</strong><small>Greatest Gainer of the week</small></span></div>'+
    '<a class="ct-info-link" href="/about">See charts legends <span class="ct-info-link-arrow" aria-hidden="true">\u203a</span></a>';
}
function syncWeekButtons(data){
  const idx=data.dates.indexOf(state.date),prev=idx>0?data.dates[idx-1]:null,next=idx>=0&&idx<data.dates.length-1?data.dates[idx+1]:null;
  for(const id of ['prevBtn','prevBtnBottom']){const b=document.getElementById(id);const boundary=data.partial&&idx===0;b.disabled=!prev&&!boundary;b.onclick=async()=>{if(prev)setDate(prev,data);else if(boundary){b.disabled=true;try{const full=await loadWeekly(data.chartId);const fullIdx=full.dates.indexOf(state.date);if(fullIdx>0)setDate(full.dates[fullIdx-1],full)}catch{b.disabled=false}}}}
  for(const id of ['nextBtn','nextBtnBottom']){const b=document.getElementById(id);b.disabled=!next;b.onclick=()=>next&&setDate(next,data)}
}
function setDateLegacy(date,data,{routeMode='push',scroll=true}={}){
  state.date=date;
  updateBrowserRoute(state.active,date,routeMode==='replace');
  dateLabel.textContent='Week of '+fmtDate(date);
  renderWeekPicker(data);
  renderNav();
  syncWeekButtons(data);
  renderRows(data,date);
  renderDropouts(data,date);
  if(scroll)window.scrollTo({top:0,behavior:'smooth'});
}
function setDate(date,data,{routeMode='push',scroll=true}={}){
  if(!DC_MODERN)return setDateLegacy(date,data,{routeMode,scroll});
  if(data.chartId!==state.active)return;
  const progress=window.DaegonMotion.begin();
  state.date=date;
  updateBrowserRoute(state.active,date,routeMode==='replace');
  dateLabel.textContent='Week of '+fmtDate(date);
  renderWeekPicker(data);
  renderNav();
  syncWeekButtons(data);
  renderRows(data,date);
  renderDropouts(data,date);
  if(scroll)window.scrollTo({top:0,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
  window.DaegonMotion.reveal(content);
  requestAnimationFrame(()=>window.DaegonMotion.finish(progress));
}

function chartImageDateLabel(date){
  try{
    return new Date(date+'T00:00:00').toLocaleDateString('en-US',{month:'long',day:'numeric',year:'numeric'}).toUpperCase();
  }catch{return date}
}
function chartImageDisplayName(e,kind){
  return kind==='artist'?displayArtist(e.name):displayTitle(e.name);
}
function chartImageLastWeek(e){
  if(e.diff==='NEW')return'NEW';
  if(e.diff==='RE')return'RE';
  const v=String(e.lastWeek??'').trim();
  return !v||v==='0'?'-':v;
}
function chartImageRoundRect(ctx,x,y,w,h,r){
  const rr=Math.min(r,w/2,h/2);
  ctx.beginPath();
  ctx.moveTo(x+rr,y);
  ctx.arcTo(x+w,y,x+w,y+h,rr);
  ctx.arcTo(x+w,y+h,x,y+h,rr);
  ctx.arcTo(x,y+h,x,y,rr);
  ctx.arcTo(x,y,x+w,y,rr);
  ctx.closePath();
}
function chartImageTrunc(ctx,text,maxW){
  text=String(text||'');
  if(ctx.measureText(text).width<=maxW)return text;
  let t=text;
  while(t.length&&ctx.measureText(t+'…').width>maxW)t=t.slice(0,-1);
  return t+'…';
}
function chartImageLoad(url){
  return new Promise(resolve=>{
    if(!url){resolve(null);return}
    const img=new Image();
    const timer=setTimeout(()=>resolve(null),8000);
    img.crossOrigin='anonymous';
    img.onload=()=>{clearTimeout(timer);resolve(img)};
    img.onerror=()=>{clearTimeout(timer);resolve(null)};
    img.src=url;
  });
}
function chartImageTimeout(promise,ms,label){
  return Promise.race([promise,new Promise((_,reject)=>setTimeout(()=>reject(new Error(label||'Timed out')),ms))]);
}
async function chartImageLibrary(){
  if(typeof ensureChartImageLibrary==='function')await chartImageTimeout(ensureChartImageLibrary(),15000,'Image library timed out');
  if(!window.htmlToImage?.toPng)throw new Error('html-to-image did not load');
}
async function chartImageToCanvas(dataUrl){
  const img=new Image();
  await chartImageTimeout(new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=reject;img.src=dataUrl}),15000,'Image decode timed out');
  const canvas=document.createElement('canvas');
  canvas.width=img.naturalWidth;canvas.height=img.naturalHeight;
  canvas.getContext('2d').drawImage(img,0,0);
  return canvas;
}
async function chartImageDownload(canvas,filename){
  const blob=await chartImageTimeout(new Promise(resolve=>canvas.toBlob(resolve,'image/png',1)),20000,'Image export timed out');
  if(!blob)throw new Error('Image export failed');
  try{
    const file=new File([blob],filename,{type:'image/png'});
    if(navigator.share&&navigator.canShare?.({files:[file]})){
      await navigator.share({files:[file],title:filename});
      return{delivered:true};
    }
  }catch(err){
    if(err&&err.name==='AbortError')return{delivered:true};
    /* Sharing after a long generation can lose the tap gesture on iOS.
       Hand back a save link the reader taps, instead of a blocked popup. */
    return{delivered:false,url:URL.createObjectURL(blob),filename};
  }
  const url=URL.createObjectURL(blob);
  if(/iPad|iPhone|iPod/.test(navigator.userAgent))return{delivered:false,url,filename};
  const a=document.createElement('a');
  a.href=url;a.download=filename;a.rel='noopener';
  document.body.appendChild(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),1500);
  return{delivered:true};
}

const CHART_IMAGE_THEMES={
  songs:{accent:'#00E676',accentDark:'#00C853'},
  streamingSongs:{accent:'#00E676',accentDark:'#00C853'},
  topMusicVideos:{accent:'#FF6D00',accentDark:'#E65100'},
  radioSongs:{accent:'#00E676',accentDark:'#00C853'},
  digitalSongsSales:{accent:'#00E676',accentDark:'#00C853'},
  albums:{accent:'#2979FF',accentDark:'#1565C0'},
  topStreamingAlbums:{accent:'#2979FF',accentDark:'#1565C0'},
  topAlbumSales:{accent:'#2979FF',accentDark:'#1565C0'},
  artists:{accent:'#FF1744',accentDark:'#D50000'}
};
function chartImageTheme(id){return CHART_IMAGE_THEMES[id]||CHART_IMAGE_THEMES.songs}
function chartImageWeeksAt1(entry){
  const n=Number(entry?.weeksAt1||entry?.weeks_at_1||entry?.weeksAtNo1||0);
  return Number.isFinite(n)&&n>0?n:0;
}
function chartImageFeatText(e){
  const name=String(e?.name||'');
  const m=name.match(/\s+(?:feat\.?|ft\.?|featuring)\s+(.+)$/i);
  return m?('feat. '+m[1].trim()):null;
}
function chartImageMetalGradient(ctx,W,H){
  const g=ctx.createLinearGradient(0,0,W,H);
  g.addColorStop(0,'#0d0d0d');
  g.addColorStop(.25,'#1a1a1a');
  g.addColorStop(.5,'#2a2a2a');
  g.addColorStop(.75,'#1a1a1a');
  g.addColorStop(1,'#0d0d0d');
  ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
  const r1=ctx.createRadialGradient(W*.2,H*.5,0,W*.2,H*.5,W*.5);
  r1.addColorStop(0,'rgba(255,255,255,.03)');r1.addColorStop(1,'rgba(255,255,255,0)');
  ctx.fillStyle=r1;ctx.fillRect(0,0,W,H);
  const r2=ctx.createRadialGradient(W*.8,H*.2,0,W*.8,H*.2,W*.4);
  r2.addColorStop(0,'rgba(255,255,255,.04)');r2.addColorStop(1,'rgba(255,255,255,0)');
  ctx.fillStyle=r2;ctx.fillRect(0,0,W,H);
}


function splitChartHero(title){
  const t=String(title||'').trim().toUpperCase();
  const m=t.match(/^(.*?)(\d+)\s*$/);
  return m?{label:m[1].trim(),number:m[2].trim()}:{label:t,number:''};
}
async function generateDaegon100Top10Image(entries,cfg,date,model){
  const albums=model==='albums',artists=model==='artists';
  const list=entries.slice(0,10);
  const weeksAt1=chartImageWeeksAt1(list[0]);
  const dateLabel=chartImageDateLabel(date);
  const F='"Daegon Grotesk","Helvetica Neue",Arial,sans-serif';
  const CREAM='#f7f0da',INK='#111111',ACCENT=artists?'#8780b3':albums?'#7d876c':'#ef4b4b',PILL=artists?'#feee8e':albums?'#8affac':'#e9ebee';
  const titleCase=value=>String(value||'').replace(/[A-Za-zÀ-ÖØ-öø-ÿ]+(?:['’][A-Za-zÀ-ÖØ-öø-ÿ]+)*/g,word=>{
    if(/[a-zà-öø-ÿ]/.test(word)&&/[A-ZÀ-ÖØ-Þ]/.test(word))return word;
    if(word===word.toUpperCase()&&word.replace(/[^A-Za-zÀ-ÖØ-Þ]/g,'').length<=4)return word;
    const lower=word.toLowerCase();
    return lower.charAt(0).toUpperCase()+lower.slice(1);
  });
  const creditText=entry=>{
    let artist=formatWeeklyCredit(entry.artist);
    let extra=chartImageFeatText(entry);
    if(!extra){
      const m=String(entry.name||'').match(/\s*[\(\[]\s*(with|feat\.?|ft\.?|featuring)\s+([^\]\)]+)[\]\)]\s*$/i);
      if(m)extra=(/^with$/i.test(m[1])?'& ':'feat. ')+m[2].trim();
    }
    if(extra&&!artist.toLowerCase().includes(extra.replace(/^(feat\.|&)\s*/i,'').toLowerCase()))artist+=' '+extra;
    return artist;
  };

  const host=document.createElement('div');
  host.style.cssText='position:fixed;top:0;left:0;width:1080px;opacity:0;pointer-events:none;z-index:-99999;overflow:hidden;';
  const root=document.createElement('div');
  root.style.cssText='width:1080px;height:1350px;background:'+CREAM+';color:'+INK+';font-family:'+F+';display:flex;flex-direction:column;padding:28px 30px 26px;box-sizing:border-box;position:relative';

  let rows='';
  list.forEach((entry,i)=>{
    const first=i===0;
    const badge=first
      ? '<div style="height:42px;margin-bottom:12px">'+(weeksAt1
          ? '<div style="display:inline-flex;align-items:center;height:42px;padding:0 28px;border:3px solid '+ACCENT+';border-radius:999px!important;background:'+(albums||artists?PILL:'transparent')+';color:'+ACCENT+';font-size:27px;font-weight:500;line-height:1;letter-spacing:.01em;white-space:nowrap;box-sizing:border-box">'+weeksAt1+' '+(weeksAt1===1?'WEEK':'WEEKS')+' AT NUMBER 1</div>'
          : '')+'</div>'
      : '';
    rows+=
      '<div style="display:flex;align-items:flex-start;'+(first?'height:150px;flex-shrink:0;padding-top:12px':'flex:1;padding-top:'+(artists?'24px':'14px'))+';border-bottom:2px solid '+INK+';box-sizing:border-box">'+
        '<div style="width:88px;flex-shrink:0;font-size:52px;font-weight:600;line-height:1">'+esc(entry.position)+'</div>'+
        '<div style="flex:1;min-width:0">'+badge+
          '<div class="d100-fit" data-max="'+(artists?'44':'34')+'" data-min="'+(artists?'28':'24')+'" style="font-size:'+(artists?'44px':'34px')+';font-weight:'+(artists?'500':'600')+';line-height:1.08;letter-spacing:-.01em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">'+esc(albums||artists?chartImageDisplayName(entry,cfg.kind):titleCase(chartImageDisplayName(entry,cfg.kind)))+'</div>'+
          (artists?'':'<div class="d100-fit" data-max="25" data-min="19" style="font-size:25px;font-weight:400;line-height:1.18;text-transform:uppercase;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:3px">'+esc(creditText(entry))+'</div>')+
        '</div>'+
        '<div style="width:96px;flex-shrink:0;text-align:right;font-size:28px;font-weight:600;line-height:1.1;padding-top:4px">'+esc(chartImageLastWeek(entry))+'</div>'+
      '</div>';
  });

  root.innerHTML=
    '<div style="display:flex;align-items:center;justify-content:space-between;height:56px;flex-shrink:0">'+
      '<div style="display:flex;align-items:center;gap:12px">'+
        '<div style="font-size:58px;font-weight:900;line-height:1;letter-spacing:-.04em">daegon</div>'+
        '<div style="border:4px solid '+INK+';border-radius:999px!important;padding:5px 18px 7px;font-size:31px;font-weight:500;line-height:1;letter-spacing:.02em;box-sizing:border-box">CHARTS</div>'+
      '</div>'+
      '<div style="font-size:21px;line-height:1;white-space:nowrap;padding-top:4px">CHART DATED <span style="font-weight:800">'+esc(dateLabel)+'</span></div>'+
    '</div>'+
    '<div style="align-self:'+(albums?'stretch':'flex-start')+';display:flex;align-items:center;justify-content:center;height:150px;margin-top:22px;padding:0 '+(artists?'58px':'40px')+';border:9px solid '+ACCENT+';border-radius:999px!important;background:'+PILL+';color:'+ACCENT+';font-size:'+(artists?'152px':albums?'116px':'122px')+';font-weight:300;line-height:1;letter-spacing:.005em;white-space:nowrap;box-sizing:border-box;flex-shrink:0">'+(artists?'ARTIST 50':albums?'TOP 100 ALBUMS':'DAEGON 100')+'</div>'+
    '<div style="display:flex;justify-content:space-between;align-items:flex-end;margin-top:26px;padding-bottom:9px;border-bottom:2px solid '+INK+';font-size:23px;font-weight:500;line-height:1.1;letter-spacing:.01em;flex-shrink:0">'+
      (artists?'<div style="width:88px;flex-shrink:0">RANK</div><div style="flex:1">ARTIST</div><div style="width:140px;flex-shrink:0;text-align:right;white-space:nowrap">LAST WEEK</div>':'<div>RANK</div><div>LAST WEEK</div>')+
    '</div>'+
    '<div style="flex:1;display:flex;flex-direction:column;min-height:0">'+rows+'</div>';

  host.appendChild(root);
  document.body.appendChild(host);
  try{
    await document.fonts.ready;
    await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
    root.querySelectorAll('.d100-fit').forEach(el=>{
      let size=Number(el.dataset.max);
      const min=Number(el.dataset.min);
      while(size>min&&el.scrollWidth>el.clientWidth){size-=1;el.style.fontSize=size+'px';}
    });
    await chartImageLibrary();
    let dataUrl;
    try{
      dataUrl=await chartImageTimeout(window.htmlToImage.toPng(root,{width:1080,height:1350,pixelRatio:2,backgroundColor:CREAM}),30000,'Top 10 generation timed out');
    }catch{
      dataUrl=await chartImageTimeout(window.htmlToImage.toPng(root,{width:1080,height:1350,pixelRatio:1,backgroundColor:CREAM}),30000,'Top 10 generation timed out');
    }
    return await chartImageToCanvas(dataUrl);
  }finally{
    host.remove();
  }
}
async function generateTop10ChartImage(entries,cfg,date){
  if(state.active==='songs'&&cfg&&cfg.title==='Daegon 100')return generateDaegon100Top10Image(entries,cfg,date);
  if(state.active==='albums'&&cfg&&cfg.title==='Top 100 Albums')return generateDaegon100Top10Image(entries,cfg,date,'albums');
  if(state.active==='artists'&&cfg&&cfg.title==='Artist 50')return generateDaegon100Top10Image(entries,cfg,date,'artists');
  const list=entries.slice(0,10);
  const theme=chartImageTheme(state.active);
  const accent=theme.accent;
  const weeksAt1=chartImageWeeksAt1(list[0]);
  const isArtist=cfg.kind==='artist';
  const dateLabel=chartImageDateLabel(date);
  const hero=splitChartHero(cfg.title);

  const host=document.createElement('div');
  host.style.cssText='position:fixed;top:0;left:0;width:1080px;opacity:0;pointer-events:none;z-index:-99999;overflow:hidden;';
  const root=document.createElement('div');
  root.style.cssText=[
    'width:1080px',
    'background:#0b0b0b',
    'font-family:Inter,"Helvetica Neue",Arial,sans-serif',
    'display:flex',
    'flex-direction:column',
    'position:relative'
  ].join(';');

  root.innerHTML=
    '<div style="position:absolute;inset:0;background:linear-gradient(115deg,rgba(255,255,255,.02) 0%,transparent 28%,rgba(255,255,255,.05) 46%,transparent 63%,rgba(255,255,255,.02) 82%,transparent 100%);pointer-events:none;z-index:0"></div>'+
    '<div style="background:'+accent+';padding:48px 60px 50px;position:relative;z-index:1">'+
      '<div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:28px">'+
        '<div style="font-size:34px;font-weight:900;color:#000;line-height:1;letter-spacing:-.03em;text-transform:lowercase">daegon charts</div>'+
        '<div style="text-align:right;padding-top:8px">'+
          '<div style="font-size:16px;font-weight:500;color:#000;line-height:1.1;margin-bottom:5px">CHART DATED</div>'+
          '<div style="font-size:26px;font-weight:900;color:#000;line-height:1">'+esc(dateLabel)+'</div>'+
        '</div>'+
      '</div>'+
      '<div style="display:flex;align-items:flex-end;gap:14px;min-height:155px">'+
        '<div style="border:10px solid #000;padding:18px 28px 14px;line-height:.86;font-size:112px;font-weight:900;color:#000;letter-spacing:-.055em;white-space:normal;overflow-wrap:break-word;max-width:100%;box-sizing:border-box">'+esc(hero.label)+'</div>'+
        (hero.number?'<div style="font-size:170px;font-weight:900;color:#000;line-height:.78;letter-spacing:-.075em;white-space:nowrap">'+esc(hero.number)+'</div>':'')+
      '</div>'+
    '</div>'+
    '<div class="dc-img-content" style="padding:24px 54px 28px;display:flex;flex-direction:column;gap:0;position:relative;z-index:1;background:rgba(0,0,0,.12)">'+
      '<div style="display:flex;align-items:center;padding:0 0 8px;border-bottom:1px solid '+accent+';margin-bottom:0">'+
        '<div style="width:58px;flex-shrink:0"></div><div style="flex:1"></div>'+
      '</div>'+
    '</div>';

  const contentEl=root.querySelector('.dc-img-content');

  for(const entry of list){
    const no1=Number(entry.position)===1;
    const wrapper=document.createElement('div');

    if(no1){
      const pre=document.createElement('div');
      pre.style.cssText='display:flex;align-items:center;margin:5px 0 2px';
      const badge=document.createElement('div');

      if(weeksAt1){
        badge.style.cssText='background:'+accent+';color:#000;font-size:14px;font-weight:900;padding:8px 20px;border-radius:999px;letter-spacing:.03em;text-transform:uppercase;width:fit-content;margin-left:68px';
        badge.textContent=weeksAt1+'  '+(weeksAt1===1?'WEEK':'WEEKS')+' AT NO. 1';
      }else{
        badge.style.marginLeft='68px';
      }
      pre.appendChild(badge);

      const spacer=document.createElement('div');spacer.style.flex='1';pre.appendChild(spacer);
      const lwHead=document.createElement('div');
      lwHead.style.cssText='width:62px;font-size:12px;font-weight:800;color:'+accent+';text-transform:uppercase;letter-spacing:.02em;text-align:right;flex-shrink:0;line-height:1.05;padding-right:2px';
      lwHead.innerHTML='LAST<br>WEEK';
      pre.appendChild(lwHead);
      wrapper.appendChild(pre);
    }

    const row=document.createElement('div');
    row.style.cssText='display:flex;align-items:center;padding:'+(no1?'16px 0':'14px 0')+';border-bottom:1px solid '+accent+';position:relative;overflow:visible';

    if(no1){
      const ghost=document.createElement('div');
      ghost.style.cssText=DC_GHOST_WIDE?'position:absolute;left:0;top:50%;width:72px;transform:translateY(-50%);font-size:82px;font-weight:900;color:'+accent+';opacity:.16;line-height:1;text-align:left;pointer-events:none;z-index:0':'position:absolute;left:6px;top:50%;transform:translateY(-50%);font-size:82px;font-weight:900;color:'+accent+';opacity:.16;line-height:1;pointer-events:none;z-index:0';
      ghost.textContent='1';row.appendChild(ghost);
    }

    const pos=document.createElement('div');
    pos.style.cssText='width:'+(no1?'72px':'58px')+';font-size:'+(no1?'52px':'28px')+';font-weight:'+(no1?'800':'500')+';color:'+(no1?accent:'#fff')+';line-height:1;text-align:left;flex-shrink:0;position:relative;z-index:1';
    pos.textContent=String(entry.position);row.appendChild(pos);

    const titleWrap=document.createElement('div');
    titleWrap.style.cssText='flex:1 1 0;min-width:0;text-align:left;position:relative;z-index:1';
    const title=document.createElement('div');
    title.style.cssText='font-size:'+(no1?'30px':'25px')+';font-weight:900;color:#fff;line-height:1.04;letter-spacing:-.02em;text-align:left;white-space:normal;overflow-wrap:anywhere;word-break:normal;text-transform:'+(DC_MODERN?'none':'uppercase');
    title.textContent=chartImageDisplayName(entry,cfg.kind);
    titleWrap.appendChild(title);row.appendChild(titleWrap);

    if(!isArtist){
      const artistWrap=document.createElement('div');
      artistWrap.style.cssText='flex:0 0 30%;min-width:0;text-align:right;margin-left:12px;margin-right:12px;position:relative;z-index:1';
      const artist=document.createElement('div');
      artist.style.cssText='font-size:'+(no1?'27px':'24px')+';color:#f1f1f1;line-height:1.16;white-space:normal;overflow-wrap:anywhere;word-break:normal';
      artist.textContent=formatWeeklyCredit(entry.artist);
      artistWrap.appendChild(artist);

      const feat=chartImageFeatText(entry);
      if(feat){
        const f=document.createElement('div');
        f.style.cssText=artist.style.cssText;
        f.textContent=feat;
        artistWrap.appendChild(f);
      }
      row.appendChild(artistWrap);
    }else{
      const spacer=document.createElement('div');spacer.style.flex='1';row.appendChild(spacer);
    }

    const lw=document.createElement('div');
    lw.style.cssText='width:62px;font-size:'+(no1?'22px':'18px')+';font-weight:800;color:'+accent+';text-align:right;flex-shrink:0;position:relative;z-index:1;padding-right:2px';
    lw.textContent=chartImageLastWeek(entry);
    row.appendChild(lw);

    wrapper.appendChild(row);
    contentEl.appendChild(wrapper);
  }

  host.appendChild(root);
  document.body.appendChild(host);

  try{
    await document.fonts.ready;
    await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
    await chartImageLibrary();
    let dataUrl;
    try{
      dataUrl=await chartImageTimeout(window.htmlToImage.toPng(root,{width:1080,pixelRatio:2,backgroundColor:'#0b0b0b'}),30000,'Top 10 generation timed out');
    }catch{
      dataUrl=await chartImageTimeout(window.htmlToImage.toPng(root,{width:1080,pixelRatio:1,backgroundColor:'#0b0b0b'}),30000,'Top 10 generation timed out');
    }
    return await chartImageToCanvas(dataUrl);
  }finally{
    host.remove();
  }
}
async function generateDaegon100FullImage(entries,cfg,date){
  const F='"Daegon Grotesk","Helvetica Neue",Arial,sans-serif';
  const ORANGE='#FF6D00',DOWN='#d35400',GREEN='#00a651',INK='#1a1a1a',BLACK='#0f0f0f',GRAY='#e8e8e8',MIDGRAY='#6b7280',BORDER='#d4d4d4',MUTED='#f0f0f0';
  // Symbols are drawn as inline SVG: the Daegon Grotesk has no glyphs for arrows/cert marks.
  const svgTri=(dir,color,size)=>{size=size||10;const pts=dir==='down'?'5,9 9.5,1 0.5,1':dir==='right'?'9,5 1,9.5 1,0.5':'5,1 9.5,9 0.5,9';return '<svg width="'+size+'" height="'+size+'" viewBox="0 0 10 10" style="display:inline-block;vertical-align:-1px;flex-shrink:0" aria-hidden="true"><polygon points="'+pts+'" fill="'+color+'"/></svg>'};
  const svgCircle=(filled,color,size)=>{size=size||11;return '<svg width="'+size+'" height="'+size+'" viewBox="0 0 10 10" style="display:inline-block;vertical-align:-1px;flex-shrink:0" aria-hidden="true"><circle cx="5" cy="5" r="'+(filled?'4.2':'3.6')+'" fill="'+(filled?color:'none')+'" stroke="'+color+'" stroke-width="1.4"/></svg>'};
  const svgStream='<svg width="30" height="30" viewBox="0 0 24 24" style="display:block;flex-shrink:0" aria-hidden="true"><circle cx="12" cy="12" r="2.2" fill="'+INK+'"/><path d="M7.5 7.5a6.4 6.4 0 0 0 0 9M16.5 7.5a6.4 6.4 0 0 1 0 9M4.8 4.8a10.2 10.2 0 0 0 0 14.4M19.2 4.8a10.2 10.2 0 0 1 0 14.4" fill="none" stroke="'+INK+'" stroke-width="2" stroke-linecap="square"/></svg>';
  const svgRadio='<svg width="30" height="30" viewBox="0 0 24 24" style="display:block;flex-shrink:0" aria-hidden="true"><path d="M4 21 L19 3" stroke="'+INK+'" stroke-width="2"/><circle cx="19.5" cy="2.8" r="1.8" fill="'+ORANGE+'"/><rect x="2.5" y="10" width="17" height="11" fill="none" stroke="'+INK+'" stroke-width="2"/><circle cx="15.5" cy="15.5" r="2.6" fill="none" stroke="'+INK+'" stroke-width="1.8"/><path d="M5 14h6M5 17.5h6" stroke="'+INK+'" stroke-width="1.8"/></svg>';
  const svgRewind='<svg width="30" height="30" viewBox="0 0 24 24" style="display:inline-block;vertical-align:-5px;flex-shrink:0" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.3-5.6" fill="none" stroke="'+ORANGE+'" stroke-width="2.6"/><polygon points="21.5,2.5 21.5,9.5 14.5,6" fill="'+ORANGE+'"/></svg>';
  const list=[...entries].sort((a,b)=>a.position-b.position).slice(0,100);
  const top=list[0]||{};
  const data=state.cache.get('songs');
  const dates=data?.dates||[date];
  const di=Math.max(0,dates.indexOf(date));
  const prevEntries=di>0?(data.entriesByDate[dates[di-1]]||[]):[];
  const prev2Entries=di>1?(data.entriesByDate[dates[di-2]]||[]):[];
  const byKey=arr=>new Map((arr||[]).map(e=>[itemKey(e),e]));
  const prevMap=byKey(prevEntries),prev2Map=byKey(prev2Entries);
  const num=v=>toInt(v);
  const pct=(cur,prev)=>prev>0?((cur-prev)/prev*100):null;
  const fmtPct=p=>p==null?'':(p>0?svgTri('up','currentColor',10)+' ':p<0?svgTri('down','currentColor',10)+' ':'')+Math.abs(p).toFixed(Math.abs(p)%1?1:0)+'%';
  const ordinal=n=>{const s=['th','st','nd','rd'],v=n%100;return n+(s[(v-20)%10]||s[v]||s[0])};
  const titleOf=e=>displayTitle(e?.name||'');
  const artistOf=e=>formatWeeklyCredit(e?.artist||'');
  const certText=e=>{
    const c=String(e?.certification||'').trim();
    if(!c||c==='-')return'';
    const plat=(c.match(/💿/g)||[]).length;
    if(plat)return (plat>1?plat+'× ':'')+'Platinum';
    if(c.includes('📀'))return'Gold';
    if(c.includes('🥈'))return'Silver';
    return c.replace(/[💿📀🥈]/g,'').trim();
  };
  const certMark=e=>{
    const c=String(e?.certification||'');
    const plat=(c.match(/💿/g)||[]).length;
    if(plat)return '<span style="display:inline-flex;align-items:center;gap:1px">'+svgTri('up',INK,11)+(plat>1?'<span style="font-size:10px;font-weight:700">'+plat+'</span>':'')+'</span>';
    if(c.includes('📀'))return svgCircle(true,INK,11);
    if(c.includes('🥈'))return svgCircle(false,MIDGRAY,11);
    return'';
  };

  // Gainers, from real week-to-week metric movement in the Daegon 100 data.
  const gainerLabels=new Map();
  const addGainer=(entry,label)=>{
    if(!entry)return;
    const k=itemKey(entry),cur=gainerLabels.get(k)||[];
    if(!cur.includes(label))cur.push(label);
    gainerLabels.set(k,cur);
  };
  const metricWinner=(field,minCurrent)=>{
    let best=null;
    for(const e of list){
      const p=prevMap.get(itemKey(e));if(!p)continue;
      const cur=num(e[field]),prev=num(p[field]);
      if(prev<=0||cur<minCurrent||cur<=prev)continue;
      const gain=(cur-prev)/prev;
      if(!best||gain>best.gain||(gain===best.gain&&e.position<best.entry.position))best={entry:e,gain};
    }
    return best?.entry||null;
  };
  addGainer(metricWinner('streams',3000),'STREAMING GAINER');
  addGainer(metricWinner('airplay',5000),'AIRPLAY GAINER');
  addGainer(metricWinner('sales',1000),'SALES GAINER');
  let greatest=null;
  for(const e of list){
    const p=prevMap.get(itemKey(e));if(!p)continue;
    const gain=p.position-e.position;
    if(gain<=0)continue;
    const pointsGain=pct(num(e.points),num(p.points))||0;
    if(!greatest||gain>greatest.gain||(gain===greatest.gain&&pointsGain>greatest.pointsGain))greatest={entry:e,gain,pointsGain};
  }
  if(greatest){
    const k=itemKey(greatest.entry),cur=gainerLabels.get(k);
    if(cur)gainerLabels.set(k,cur.map(l=>l.replace(' GAINER',' & GREATEST GAINER')));
    else addGainer(greatest.entry,'GREATEST GAINER');
  }

  // Component charts for the same week (or the latest available up to it).
  const compDefs=[
    {id:'streamingSongs',label:'Streaming Songs',icon:svgStream,metric:e=>num(e?.streams),metricText:v=>v?formatValue(v/1000,'streamingSongs',true):'',songsField:'streams'},
    {id:'radioSongs',label:'Radio Songs',icon:svgRadio,metric:e=>num(e?.audience||e?.units),metricText:v=>v?(v/1000).toFixed(1).replace(/\.0$/,'')+' million':'',songsField:'airplay'},
    {id:'digitalSongsSales',label:'Digital Song Sales',icon:'$$',metric:e=>num(e?.sales),metricText:v=>v?formatValue(v/1000,'digitalSongsSales'):'',songsField:'sales'}
  ];
  const comps=await Promise.all(compDefs.map(async def=>{
    try{
      const cdata=await loadWeekly(def.id);
      const cdates=(cdata.dates||[]).filter(d=>d<=date);
      if(!cdates.length)return{...def,entries:null};
      const cdate=cdates[cdates.length-1];
      const centries=[...(cdata.entriesByDate[cdate]||[])].sort((a,b)=>a.position-b.position);
      const cprevDate=cdates.length>1?cdates[cdates.length-2]:null;
      const cprev=cprevDate?(cdata.entriesByDate[cprevDate]||[]):[];
      return{...def,date:cdate,entries:centries,prevMap:byKey(cprev),mine:centries.find(e=>itemKey(e)===itemKey(top))||null};
    }catch{return{...def,entries:null}}
  }));

  // Chart notes: short factual sentences calculated from this week's data.
  const topKey=itemKey(top);
  let streak=0;
  for(let i=di;i>=0;i--){
    const first=(data?.entriesByDate[dates[i]]||[]).find(e=>e.position===1);
    if(first&&itemKey(first)===topKey)streak++;else break;
  }
  const weeksAt1=chartImageWeeksAt1(top);
  const notes=[];
  notes.push('"'+titleOf(top)+'" by '+artistOf(top)+' '+(streak>1?'holds at':weeksAt1>1?'returns to':'reaches')+' No. 1 on this week\'s Daegon 100'+(weeksAt1?', for its '+ordinal(weeksAt1)+' week at the summit':'')+' ('+(top.weeks||1)+' weeks on chart).');
  const compFacts=comps.filter(c=>c.mine).map(c=>c.mine.position===1?'leads '+c.label:'ranks No. '+c.mine.position+' on '+c.label);
  if(compFacts.length)notes.push('It also '+compFacts.join(', ').replace(/, ([^,]*)$/,' and $1')+'.');
  if(greatest&&greatest.gain>=5)notes.push('"'+titleOf(greatest.entry)+'" by '+artistOf(greatest.entry)+' vaults '+greatest.gain+' places to No. '+greatest.entry.position+', the week\'s greatest gainer.');
  const debut=list.find(e=>e.diff==='NEW'),reentry=list.find(e=>e.diff==='RE');
  if(debut)notes.push('"'+titleOf(debut)+'" by '+artistOf(debut)+' is the highest debut, at No. '+debut.position+'.');
  else if(reentry)notes.push('"'+titleOf(reentry)+'" by '+artistOf(reentry)+' is the highest re-entry, at No. '+reentry.position+'.');
  const top10Artists={};
  for(const e of list.slice(0,10))top10Artists[artistOf(e)]=(top10Artists[artistOf(e)]||0)+1;
  const multi=Object.entries(top10Artists).filter(([,n])=>n>=3).sort((a,b)=>b[1]-a[1])[0];
  if(multi)notes.push(multi[0]+' places '+multi[1]+' songs in the top 10.');
  while(notes.join(' ').length>350&&notes.length>2)notes.pop();
  const notesText=notes.join(' ');

  // The Rewind: furthest whole-year lookback the archive supports.
  let rewind=null;
  if(data){
    for(let years=10;years>=1&&!rewind;years--){
      const target=(Number(date.slice(0,4))-years)+date.slice(4);
      const cand=dates.filter(d=>d<=target);
      if(!cand.length)continue;
      const rdate=cand[cand.length-1];
      if(rdate>=date)continue;
      const entry=(data.entriesByDate[rdate]||[]).find(e=>e.position===1);
      if(entry)rewind={years,date:rdate,entry};
    }
  }
  let rewindText='';
  if(rewind){
    const rk=itemKey(rewind.entry);
    let totalWeeks=0,peak=Infinity;
    for(const d of dates){
      if(d>date)break;
      for(const e of data.entriesByDate[d]||[])if(itemKey(e)===rk){totalWeeks++;peak=Math.min(peak,e.position)}
    }
    rewindText=rewind.years+(rewind.years===1?' year':' years')+' ago, on '+fmtShort(rewind.date)+', "'+titleOf(rewind.entry)+'" by '+artistOf(rewind.entry)+' was No. 1 on the Daegon 100, in its '+ordinal(rewind.entry.weeks||1)+' week on chart'+(chartImageWeeksAt1(rewind.entry)?' and '+ordinal(chartImageWeeksAt1(rewind.entry))+' at No. 1':'')+'. It has spent '+totalWeeks+' weeks on chart in total, peaking at No. '+(peak===Infinity?1:peak)+'.';
    if(rewindText.length>300)rewindText=rewindText.slice(0,297).replace(/\s+\S*$/,'')+'…';
  }

  // Cover art as data URLs (CORS-clean only), with an elegant fallback block.
  const withTimeout=(p,ms)=>Promise.race([p,new Promise(r=>setTimeout(()=>r(null),ms))]);
  const artDataUrl=async entry=>{
    try{
      const url=await withTimeout(resolveImage(entry,cfg),7000);
      if(!url)return'';
      const img=await withTimeout(chartImageLoad(url),7000);
      if(!img)return'';
      const size=Math.min(700,img.naturalWidth||700);
      const canvas=document.createElement('canvas');canvas.width=size;canvas.height=size;
      canvas.getContext('2d').drawImage(img,0,0,size,size);
      return canvas.toDataURL('image/jpeg',.88);
    }catch{return''}
  };
  const artEntries=[top,...comps.map(c=>c.entries?.[0]).filter(Boolean),...(rewind?[rewind.entry]:[])];
  const artMap=new Map();
  await Promise.all([...new Map(artEntries.map(e=>[itemKey(e),e])).values()].map(async e=>{
    artMap.set(itemKey(e),await artDataUrl(e));
  }));
  const coverHtml=(entry,w,h)=>{
    const url=artMap.get(itemKey(entry));
    if(url)return'<img src="'+url+'" style="width:'+w+'px;height:'+h+'px;object-fit:cover;display:block;flex-shrink:0">';
    return'<div style="width:'+w+'px;height:'+h+'px;flex-shrink:0;background:linear-gradient(135deg,#0f0f0f 62%,'+ORANGE+');color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:14px;box-sizing:border-box;overflow:hidden"><div style="font-size:'+Math.max(17,w/7)+'px;font-weight:800;line-height:1.02;text-transform:uppercase">'+esc(titleOf(entry))+'</div><div style="font-size:'+Math.max(12,w/11)+'px;font-weight:600;margin-top:7px">'+esc(artistOf(entry))+'</div></div>';
  };

  const lwOf=e=>{
    const p=prevMap.get(itemKey(e));
    if(p)return{value:String(p.position),kind:''};
    if(e.diff==='NEW')return{value:'NEW',kind:'new'};
    if(e.diff==='RE')return{value:'RE',kind:'re'};
    return{value:'-',kind:''};
  };
  const twoWOf=e=>{
    const p=prev2Map.get(itemKey(e));
    return p?String(p.position):'-';
  };
  const tableHtml=(rows,right)=>{
    const cols=right?[32,32,28,168,28,118,28,32]:[34,34,30,232,34,170,30,36];
    const head=['TW','LW','2W','TITLE','CERT','ARTIST(S)','PK','WK'].map((h,i)=>
      '<div style="width:'+cols[i]+'px;flex-shrink:0;'+(i>=6?'text-align:center':'')+'">'+h+'</div>').join('');
    let html='<div style="display:flex;align-items:flex-end;height:24px;font-size:10px;font-weight:700;color:#6b7280;letter-spacing:.02em;border-bottom:1px solid #d4d4d4;box-sizing:border-box">'+head+'</div>';
    for(const e of rows){
      const lw=lwOf(e),labels=gainerLabels.get(itemKey(e))||[];
      const prev=prevMap.get(itemKey(e));
      const pointsUp=prev&&num(e.points)>num(prev.points);
      const twBg=labels.length?GREEN:lw.kind==='new'?ORANGE:lw.kind==='re'?MIDGRAY:pointsUp?BLACK:GRAY;
      const twColor=(twBg===GRAY||twBg===ORANGE||twBg===GREEN)?'#0f0f0f':'#fff';
      const lwBg=lw.kind==='new'?ORANGE:lw.kind==='re'?MIDGRAY:'transparent';
      const lwColor=lw.kind==='re'?'#fff':'#0f0f0f';
      html+='<div style="display:flex;align-items:stretch;flex:1;min-height:0;border-bottom:'+(e.position%10===0?'2px solid #1a1a1a':'1px solid #dddddd')+';box-sizing:border-box">'
        +'<div style="width:'+cols[0]+'px;flex-shrink:0;background:'+twBg+';color:'+twColor+';display:flex;align-items:center;justify-content:center;font-size:15px;font-weight:800">'+e.position+'</div>'
        +'<div style="width:'+cols[1]+'px;flex-shrink:0;background:'+lwBg+';color:'+lwColor+';display:flex;align-items:center;justify-content:center;font-size:'+(lw.kind?10.5:13.5)+'px;font-weight:'+(lw.kind?800:600)+'">'+lw.value+'</div>'
        +'<div style="width:'+cols[2]+'px;flex-shrink:0;display:flex;align-items:center;justify-content:center;font-size:13px;color:#444">'+twoWOf(e)+'</div>'
        +'<div style="width:'+cols[3]+'px;flex-shrink:0;display:flex;align-items:center;gap:6px;padding:0 4px 0 7px;box-sizing:border-box;overflow:hidden"><span style="font-size:14px;font-weight:800;text-transform:uppercase;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">'+esc(titleOf(e))+'</span>'+(labels.length?'<span style="font-size:8px;font-weight:800;color:'+GREEN+';white-space:nowrap;letter-spacing:.02em">'+esc(labels.join(' · '))+'</span>':'')+'</div>'
        +'<div style="width:'+cols[4]+'px;flex-shrink:0;display:flex;align-items:center;justify-content:center;font-size:11px;color:#555">'+certMark(e)+'</div>'
        +'<div style="width:'+cols[5]+'px;flex-shrink:0;display:flex;align-items:center;padding:0 4px;box-sizing:border-box;font-size:13.5px;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">'+esc(artistOf(e))+'</div>'
        +'<div style="width:'+cols[6]+'px;flex-shrink:0;display:flex;align-items:center;justify-content:center;font-size:13px;font-weight:600">'+(e.peak||'-')+'</div>'
        +'<div style="width:'+cols[7]+'px;flex-shrink:0;display:flex;align-items:center;justify-content:center;font-size:13px;color:#444">'+(e.weeks||'-')+'</div>'
        +'</div>';
    }
    return html;
  };

  const compBoxHtml=comp=>{
    const mine=comp.mine;
    const metricValue=mine?comp.metric(mine):num(top[comp.songsField]);
    const prevMine=mine?comp.prevMap?.get(itemKey(top)):prevMap.get(itemKey(top));
    const prevMetric=prevMine?(mine?comp.metric(prevMine):num(prevMine[comp.songsField])):0;
    const change=pct(metricValue,prevMetric);
    const changeColor=change>0?GREEN:change<0?DOWN:MIDGRAY;
    return'<div style="flex:1;border:1px solid #d4d4d4;box-sizing:border-box;display:flex;flex-direction:column">'
      +'<div style="flex:1;display:flex;align-items:center;gap:10px;padding:8px 10px;box-sizing:border-box">'
      +'<div style="width:50px;height:50px;flex-shrink:0;border:3px solid #1a1a1a;border-radius:50%!important;background:#f0f0f0;display:flex;align-items:center;justify-content:center;font-size:26px;font-weight:800">'+(mine?mine.position:'—')+'</div>'
      +'<div style="min-width:0"><div style="font-size:11.5px;font-weight:800;letter-spacing:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">'+esc(comp.label.toUpperCase())+'</div>'
      +'<div style="font-size:13.5px;font-weight:600;white-space:nowrap;margin-top:3px">'+(change!=null&&change!==0?'<span style="color:'+changeColor+';font-weight:800">'+fmtPct(change)+'</span> ':'')+esc(comp.metricText(metricValue))+'</div></div></div>'
      +'<div style="display:flex;border-top:1px solid #d4d4d4;font-size:12.5px;font-weight:600">'
      +['LW: '+(mine?chartImageLastWeek(mine):'—'),'PK: '+(mine?.peak||'—'),'WK: '+(mine?.weeks||'—')].map((s,i)=>'<div style="flex:1;text-align:center;padding:5px 0;'+(i?'border-left:1px solid #d4d4d4':'')+'">'+s+'</div>').join('')
      +'</div></div>';
  };

  const compBlockHtml=comp=>{
    let body='';
    if(!comp.entries?.length){
      body='<div style="flex:1;display:flex;align-items:center;justify-content:center;color:#6b7280;font-size:15px;font-weight:600;padding:16px;text-align:center">Component chart unavailable this week.</div>';
    }else{
      const first=comp.entries[0];
      const firstPrev=comp.prevMap?.get(itemKey(first));
      const firstUp=firstPrev&&comp.metric(first)>comp.metric(firstPrev);
      const firstBg=gainerLabels.has(itemKey(first))?GREEN:ORANGE;
      const note=chartImageWeeksAt1(first)>1
        ? chartImageWeeksAt1(first)+' weeks at No. 1 on '+comp.label+'.'
        : (comp.metricText(comp.metric(first))?comp.metricText(comp.metric(first))+' this week.':'');
      const rows=comp.entries.slice(1,5).map(e=>{
        const p=comp.prevMap?.get(itemKey(e));
        const bg=e.diff==='NEW'?ORANGE:e.diff==='RE'?MIDGRAY:p&&comp.metric(e)>comp.metric(p)?BLACK:BORDER;
        const bgColor=(bg===ORANGE||bg===BORDER)?'#0f0f0f':'#fff';
        return'<div style="display:flex;align-items:stretch;flex:1;min-height:0;border-bottom:1px solid #e8e8e8">'
          +'<div style="width:36px;flex-shrink:0;background:'+bg+';color:'+bgColor+';display:flex;align-items:center;justify-content:center;font-size:17px;font-weight:800">'+e.position+'</div>'
          +'<div style="flex:1;min-width:0;display:flex;flex-direction:column;justify-content:center;padding:0 8px;box-sizing:border-box"><div style="font-size:13.5px;font-weight:800;text-transform:uppercase;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">'+esc(titleOf(e))+'</div><div style="font-size:11.5px;color:#444;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">'+esc(artistOf(e))+'</div></div></div>';
      }).join('');
      body='<div style="display:flex;align-items:stretch;height:64px;flex-shrink:0">'
        +'<div style="width:64px;flex-shrink:0;background:'+firstBg+';color:#0f0f0f;display:flex;align-items:flex-start;justify-content:center;padding-top:7px;box-sizing:border-box"><span style="font-size:34px;font-weight:800;line-height:1">1</span>'+(chartImageWeeksAt1(first)?'<span style="font-size:14px;font-weight:800;margin-left:2px">'+chartImageWeeksAt1(first)+'</span>':'')+'</div>'
        +'<div style="flex:1;min-width:0;display:flex;flex-direction:column;justify-content:center;padding:0 10px;box-sizing:border-box"><div style="font-size:17px;font-weight:800;text-transform:uppercase;line-height:1.02;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">'+esc(titleOf(first))+'</div><div style="font-size:14px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">'+esc(artistOf(first))+'</div></div>'
        +(note?'<div style="width:96px;flex-shrink:0;font-size:11.5px;line-height:1.25;color:#333;display:-webkit-box;-webkit-line-clamp:4;-webkit-box-orient:vertical;overflow:hidden;align-self:center;padding-right:6px;box-sizing:border-box">'+esc(note)+'</div>':'')
        +'</div>'
        +'<div style="display:flex;flex:1;min-height:0">'+coverHtml(first,118,118)
        +'<div style="flex:1;min-width:0;display:flex;flex-direction:column">'+rows+'</div></div>';
    }
    return'<div style="display:flex;flex-direction:column;height:216px;flex-shrink:0;border-top:2px solid #1a1a1a;box-sizing:border-box">'
      +'<div style="height:38px;flex-shrink:0;display:flex;align-items:center;gap:9px;padding:0 4px"><span style="display:flex;align-items:center;font-size:19px;font-weight:800">'+comp.icon+'</span><span style="font-size:27px;font-weight:800;letter-spacing:-.01em">'+esc(comp.label)+'</span></div>'
      +body+'</div>';
  };

  const creditCells=[];
  if(top.album&&top.album!=='-')creditCells.push(['ALBUM',top.album]);
  if(num(top.points))creditCells.push(['POINTS',num(top.points).toLocaleString('en-US')]);
  if(certText(top))creditCells.push(['CERTIFICATION',certText(top)]);
  if(num(top.totalUnits))creditCells.push(['TOTAL UNITS',formatValue(top.totalUnits,'albums')]);
  if(top.peak)creditCells.push(['PEAK','No. '+top.peak]);
  if(num(top.units))creditCells.push(['UNITS',formatValue(top.units,'albums')]);
  const credits=creditCells.slice(0,4);
  while(credits.length<4)credits.push(['','']);
  const creditsHtml='<div style="display:grid;grid-template-columns:1fr 1fr;border:1px solid #d4d4d4;box-sizing:border-box;height:82px;flex-shrink:0">'
    +credits.map(([label,value],i)=>'<div style="padding:7px 10px;box-sizing:border-box;overflow:hidden;'+(i%2?'border-left:1px solid #d4d4d4;':'')+(i>=2?'border-top:1px solid #d4d4d4;':'')+'"><div style="font-size:10px;font-weight:700;color:#6b7280;letter-spacing:.06em">'+esc(label)+'</div><div style="font-size:16px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:2px">'+esc(value)+'</div></div>').join('')
    +'</div>';

  const d=new Date(date+'T00:00:00');
  const day=String(d.getDate()).padStart(2,'0');
  const month=d.toLocaleDateString('en-US',{month:'short'}).toUpperCase();
  const year=String(d.getFullYear());
  const topLw=lwOf(top).value,top2w=twoWOf(top);

  const rewindHtml=rewind
    ?'<div style="flex:1;min-height:0;overflow:hidden;display:flex;flex-direction:column;border-top:2px solid #1a1a1a;padding-top:10px;box-sizing:border-box">'
      +'<div style="display:flex;align-items:center;gap:8px;height:40px;flex-shrink:0;overflow:hidden">'+svgRewind+'<span style="font-size:32px;font-weight:800;letter-spacing:-.02em;white-space:nowrap">The Rewind: '+rewind.date.slice(0,4)+'</span></div>'
      +'<div style="display:flex;gap:12px;margin-top:8px;height:112px;flex-shrink:0;overflow:hidden"><div style="flex:1;min-width:0;overflow:hidden">'
      +'<div style="font-size:12px;font-weight:600;color:#6b7280">Title:</div><div class="d100full-fit" data-max="30" data-min="18" style="font-size:30px;font-weight:800;text-transform:uppercase;letter-spacing:-.01em;line-height:1.02;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">'+esc(titleOf(rewind.entry))+'</div>'
      +'<div style="font-size:12px;font-weight:600;color:#6b7280;margin-top:8px">Artist:</div><div class="d100full-fit" data-max="26" data-min="16" style="font-size:26px;font-weight:700;line-height:1.05;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">'+esc(artistOf(rewind.entry))+'</div></div>'
      +coverHtml(rewind.entry,112,112)+'</div>'
      +'<div style="flex:1;min-height:0;overflow:hidden;margin-top:10px"><div style="font-size:13.5px;font-weight:500;line-height:1.3;display:-webkit-box;-webkit-line-clamp:5;-webkit-box-orient:vertical;overflow:hidden">'+esc(rewindText)+'</div></div></div>'
    :'<div style="flex:1;min-height:0;overflow:hidden;display:flex;flex-direction:column;border-top:2px solid #1a1a1a;padding-top:10px;box-sizing:border-box">'
      +'<div style="font-size:32px;font-weight:800;letter-spacing:-.02em;height:40px;flex-shrink:0;overflow:hidden;white-space:nowrap">This Week\'s Entries</div>'
      +list.filter(e=>e.diff==='NEW'||e.diff==='RE').slice(0,5).map(e=>'<div style="display:flex;gap:10px;align-items:baseline;padding:7px 0;border-bottom:1px solid #e8e8e8;overflow:hidden"><span style="font-size:20px;font-weight:800;width:42px;flex-shrink:0">'+e.position+'</span><span style="flex:1;min-width:0;overflow:hidden"><span style="display:block;font-size:16px;font-weight:800;text-transform:uppercase;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">'+esc(titleOf(e))+'</span><span style="display:block;font-size:13px;color:#444;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">'+esc(artistOf(e))+'</span></span><span style="font-size:12px;font-weight:800;color:'+(e.diff==='NEW'?DOWN:MIDGRAY)+'">'+e.diff+'</span></div>').join('')
      +'</div>';

  const host=document.createElement('div');
  host.style.cssText='position:fixed;top:0;left:0;width:1600px;opacity:0;pointer-events:none;z-index:-99999;overflow:hidden;';
  const root=document.createElement('div');
  root.style.cssText='width:1600px;height:1600px;background:#ffffff;color:'+INK+';font-family:'+F+';display:flex;flex-direction:column;padding:30px 36px 0;box-sizing:border-box;position:relative';
  root.innerHTML=
    '<style>@font-face{font-family:"Daegon Grotesk";src:url("https://raw.githubusercontent.com/RandomMaerks/Overused-Grotesk/master/fonts/variable/OverusedGrotesk-VF.woff2") format("woff2-variations");font-style:normal;font-weight:300 900}</style>'
    +'<div style="display:flex;gap:16px;flex:1;min-height:0">'
    // Left column
    +'<div style="width:600px;flex-shrink:0;display:flex;flex-direction:column;min-height:0">'
      +'<div style="display:flex;gap:16px;height:372px;flex-shrink:0">'
        +'<div style="width:356px;flex-shrink:0;display:flex;flex-direction:column">'
          +'<div style="display:flex;height:112px;flex-shrink:0;border:1px solid #d4d4d4;box-sizing:border-box">'
            +'<div style="width:62px;flex-shrink:0;display:flex;flex-direction:column"><div style="flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;border-bottom:1px solid #d4d4d4"><span style="font-size:9px;font-weight:700;color:#6b7280">LAST WEEK</span><span style="font-size:21px;font-weight:800;line-height:1.05">'+esc(topLw)+'</span></div><div style="flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center"><span style="font-size:9px;font-weight:700;color:#6b7280">2 WEEKS AGO</span><span style="font-size:21px;font-weight:800;line-height:1.05">'+esc(top2w)+'</span></div></div>'
            +'<div style="width:106px;flex-shrink:0;background:#FF6D00;color:#0f0f0f;display:flex;align-items:center;justify-content:center;font-size:86px;font-weight:800;line-height:1">1</div>'
            +'<div style="flex:1;border-left:1px solid #d4d4d4;display:flex;flex-direction:column;justify-content:center;padding:0 10px;box-sizing:border-box"><span style="font-size:10.5px;font-weight:700;color:#555;line-height:1.25">WEEKS<br>AT NO. 1</span><span style="font-size:42px;font-weight:800;line-height:1.05">'+(weeksAt1||'—')+'</span></div>'
            +'<div style="flex:1;border-left:1px solid #d4d4d4;display:flex;flex-direction:column;justify-content:center;padding:0 10px;box-sizing:border-box"><span style="font-size:10.5px;font-weight:700;color:#555;line-height:1.25">WEEKS<br>ON CHART</span><span style="font-size:42px;font-weight:800;line-height:1.05">'+(top.weeks||'—')+'</span></div>'
          +'</div>'
          +'<div style="height:104px;flex-shrink:0;display:flex;flex-direction:column;justify-content:center;border-bottom:1px solid #d4d4d4;box-sizing:border-box"><div style="font-size:13px;font-weight:600">Title:</div><div style="font-size:'+(titleOf(top).length>24?34:titleOf(top).length>16?40:46)+'px;font-weight:800;text-transform:uppercase;line-height:.98;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden">'+esc(titleOf(top))+'</div></div>'
          +'<div style="height:74px;flex-shrink:0;display:flex;flex-direction:column;justify-content:center;box-sizing:border-box"><div style="font-size:13px;font-weight:600">Artist(s):</div><div style="font-size:'+(artistOf(top).length>22?30:artistOf(top).length>15?36:42)+'px;font-weight:800;line-height:1;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden">'+esc(artistOf(top))+'</div></div>'
          +creditsHtml
        +'</div>'
        +'<div style="flex:1;display:flex;flex-direction:column;gap:12px">'+coverHtml(top,228,228)
          +'<div style="flex:1;border:1px solid #d4d4d4;box-sizing:border-box;display:flex;flex-direction:column;justify-content:center;padding:10px 14px"><div style="font-size:10px;font-weight:700;color:#6b7280;letter-spacing:.06em">POINTS THIS WEEK</div><div style="font-size:34px;font-weight:800;line-height:1.1">'+(num(top.points)?num(top.points).toLocaleString('en-US'):'—')+'</div><div style="font-size:13px;font-weight:600;color:#555">'+(prevMap.get(topKey)?fmtPct(pct(num(top.points),num(prevMap.get(topKey).points)))+' vs. last week':'')+'</div></div>'
        +'</div>'
      +'</div>'
      +'<div style="display:flex;gap:10px;height:104px;flex-shrink:0;margin-top:12px">'+comps.map(compBoxHtml).join('')+'</div>'
      +'<div style="display:flex;gap:14px;height:138px;flex-shrink:0;margin-top:12px;box-sizing:border-box">'
        +'<div style="width:186px;flex-shrink:0;font-size:50px;font-weight:800;line-height:.92;letter-spacing:-.03em"><span style="color:'+INK+'">CHART</span><br><span style="color:'+ORANGE+'">NOTES:</span></div>'
        +'<div style="flex:1;min-width:0;overflow:hidden"><div style="font-size:13.5px;font-weight:500;line-height:1.28;display:-webkit-box;-webkit-line-clamp:7;-webkit-box-orient:vertical;overflow:hidden">'+svgTri('right',ORANGE,11)+' '+esc(notesText)+'</div></div>'
      +'</div>'
      +'<div style="flex:1;min-height:0;display:flex;flex-direction:column;margin-top:6px">'+tableHtml(list.slice(1,40),false)+'</div>'
    +'</div>'
    // Center column
    +'<div style="width:430px;flex-shrink:0;background:'+MUTED+';border-top:6px solid '+ORANGE+';display:flex;flex-direction:column;min-height:0;padding:10px 14px 0;box-sizing:border-box;overflow:hidden">'
      +'<div style="display:flex;align-items:center;gap:10px;height:40px;flex-shrink:0"><span style="width:34px;height:34px;flex-shrink:0;display:inline-flex;align-items:center;justify-content:center;background:'+ORANGE+';color:#090909;font-size:20px;font-weight:900;letter-spacing:-.05em;transform:skewX(-7deg);box-shadow:3px 3px 0 #ffd54a">D</span><span style="font-size:34px;font-weight:900;letter-spacing:-.035em;line-height:1;text-transform:lowercase">aegon charts</span></div>'
      +'<div style="font-size:104px;font-weight:800;line-height:.94;letter-spacing:-.04em;color:'+INK+';white-space:nowrap">DAEGON</div>'
      +'<div style="font-size:150px;font-weight:800;line-height:.92;letter-spacing:-.04em;color:'+ORANGE+';white-space:nowrap">100</div>'
      +'<div style="text-align:center;font-size:13px;font-weight:800;letter-spacing:.22em;white-space:nowrap;margin:10px 0 12px">WEEKLY MUSIC CHARTS</div>'
      +'<div style="display:flex;border:1px solid #d4d4d4;background:#fff;box-sizing:border-box">'
        +[['DAY',day],['MONTH',month],['YEAR',year]].map(([label,value],i)=>'<div style="flex:1;padding:7px 12px 9px;box-sizing:border-box;'+(i?'border-left:1px solid #d4d4d4;':'')+'"><div style="font-size:10px;font-weight:700;color:#6b7280;letter-spacing:.14em">'+label+'</div><div style="font-size:40px;font-weight:800;line-height:1.05">'+value+'</div></div>').join('')
      +'</div>'
      +'<div style="background:'+ORANGE+';color:#0f0f0f;text-align:center;font-size:17px;font-weight:800;letter-spacing:.14em;white-space:nowrap;padding:13px 0;margin-top:12px">DAEGONCHARTS.COM.BR</div>'
      +'<div style="margin-top:16px;height:96px;flex-shrink:0"><div style="font-size:20px;font-weight:600">This Week\'s</div><div style="font-size:40px;font-weight:800;line-height:1.02;letter-spacing:-.01em">Daegon 100<br>Component Charts:</div></div>'
      +comps.map(compBlockHtml).join('')
      +rewindHtml
    +'</div>'
    // Right column
    +'<div style="width:466px;flex-shrink:0;display:flex;flex-direction:column;min-height:0">'+tableHtml(list.slice(40,100),true)+'</div>'
    +'</div>'
    // Footer
    +'<div style="height:56px;flex-shrink:0;border-top:2px solid #1a1a1a;display:flex;align-items:center;gap:18px;font-size:12px;font-weight:600;color:#333;box-sizing:border-box">'
      +'<span style="display:flex;align-items:center;gap:6px"><span style="width:14px;height:14px;background:#111;display:inline-block"></span>Increase in overall performance</span>'
      +'<span style="display:flex;align-items:center;gap:6px"><span style="width:14px;height:14px;background:'+GRAY+';display:inline-block"></span>No increase</span>'
      +'<span style="display:flex;align-items:center;gap:6px"><span style="width:14px;height:14px;background:'+GREEN+';display:inline-block"></span>Gainer</span>'
      +'<span style="display:flex;align-items:center;gap:6px"><span style="width:14px;height:14px;background:'+ORANGE+';display:inline-block"></span>New entry</span>'
      +'<span style="display:flex;align-items:center;gap:6px"><span style="width:14px;height:14px;background:'+MIDGRAY+';display:inline-block"></span>Re-entry</span>'
      +'<span style="display:flex;align-items:center;gap:5px">'+svgTri('up',INK,11)+' Platinum&nbsp;'+svgCircle(true,INK,11)+' Gold&nbsp;'+svgCircle(false,MIDGRAY,11)+' Silver</span>'
      +'<span style="flex:1;text-align:center;color:#6b7280">Independent weekly music chart · daegoncharts.com.br</span>'
      +'<span style="font-size:16px;font-weight:800;color:#111">@daegoncharts</span>'
    +'</div>';

  host.appendChild(root);
  document.body.appendChild(host);
  try{
    try{await Promise.all([400,500,600,700,800,900].map(w=>document.fonts.load(w+' 32px "Daegon Grotesk"')))}catch{}
    await document.fonts.ready;
    await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
    root.querySelectorAll('.d100full-fit').forEach(el=>{
      let size=Number(el.dataset.max);
      const min=Number(el.dataset.min);
      while(size>min&&el.scrollWidth>el.clientWidth){size-=1;el.style.fontSize=size+'px';}
    });
    await chartImageLibrary();
    let fontEmbedCSS;
    try{if(window.htmlToImage?.getFontEmbedCSS)fontEmbedCSS=await withTimeout(window.htmlToImage.getFontEmbedCSS(root),8000)||undefined}catch{}
    let dataUrl;
    try{
      dataUrl=await chartImageTimeout(window.htmlToImage.toPng(root,{width:1600,height:1600,pixelRatio:1.5,backgroundColor:'#ffffff',...(fontEmbedCSS?{fontEmbedCSS}:{})}),35000,'Full Chart generation timed out');
    }catch{
      dataUrl=await chartImageTimeout(window.htmlToImage.toPng(root,{width:1600,height:1600,pixelRatio:1,backgroundColor:'#ffffff',...(fontEmbedCSS?{fontEmbedCSS}:{})}),35000,'Full Chart generation timed out');
    }
    return await chartImageToCanvas(dataUrl);
  }finally{
    host.remove();
  }
}
async function generateFullChartImage(entries,cfg,date){
  if(state.active==='songs'&&cfg&&cfg.title==='Daegon 100')return generateDaegon100FullImage(entries,cfg,date);
  const titleText=String(cfg.title||'').toUpperCase();
  const dateLabel=chartImageDateLabel(date);
  const kind=cfg.kind;
  const accent='#FF6D00'; // original daegoncharts Full Chart uses orange
  const W=1800;
  const PAD=56;
  const isArtist=kind==='artist';
  const F='"Daegon Grotesk","Helvetica Neue",Arial,sans-serif';
  const col1=entries.slice(1,51);
  const col2=entries.slice(51,100);
  const ROW_H=30;
  const totalW=W-PAD*2;
  const gap=48;
  const chartColW=(totalW-gap)/2;
  const LX=PAD;
  const RX=PAD+chartColW+gap;
  const maxRows=Math.max(col1.length,col2.length);
  const headerH=320;
  const chartH=maxRows*ROW_H+40;
  const footerH=52;
  const H=headerH+chartH+footerH+20;

  const isMobile=navigator.maxTouchPoints>0;
  const pixelRatio=isMobile?1:2;
  const canvas=document.createElement('canvas');
  canvas.width=W*pixelRatio;canvas.height=H*pixelRatio;
  const ctx=canvas.getContext('2d');
  ctx.scale(pixelRatio,pixelRatio);
  ctx.textBaseline='top';

  ctx.fillStyle='#f5f5f0';ctx.fillRect(0,0,W,H);

  ctx.textAlign='center';ctx.fillStyle='#1a365d';ctx.font='900 64px '+F;
  ctx.fillText(titleText,W/2,28);
  ctx.fillStyle='#000';ctx.font='400 22px '+F;ctx.fillText(dateLabel,W/2,102);
  ctx.fillStyle=accent;ctx.fillRect(W/2-120,134,240,3);
  ctx.textAlign='left';

  const top=entries[0];
  if(top){
    const artSize=140,artX=PAD,artY=160;
    let artUrl='';
    try{artUrl=await chartImageTimeout(resolveImage(top,cfg),7000,'Cover lookup timed out')}catch{}
    const art=await chartImageLoad(artUrl);
    if(art){
      ctx.save();chartImageRoundRect(ctx,artX,artY,artSize,artSize,8);ctx.clip();
      ctx.drawImage(art,artX,artY,artSize,artSize);ctx.restore();
    }else{
      const grad=ctx.createLinearGradient(artX,artY,artX+artSize,artY+artSize);
      grad.addColorStop(0,accent);grad.addColorStop(1,'#b84900');
      ctx.fillStyle=grad;chartImageRoundRect(ctx,artX,artY,artSize,artSize,8);ctx.fill();
      ctx.fillStyle='#fff';ctx.font='900 56px '+F;ctx.textAlign='center';
      ctx.fillText('1',artX+artSize/2,artY+artSize/2-28);ctx.textAlign='left';
    }

    const detX=artX+artSize+28;
    const detW=totalW-artSize-28;
    ctx.fillStyle='#000';ctx.font='900 40px '+F;
    ctx.fillText(chartImageTrunc(ctx,chartImageDisplayName(top,kind),detW),detX,artY);

    if(!isArtist){
      ctx.fillStyle='#555';ctx.font='400 24px '+F;
      let artistStr=formatWeeklyCredit(top.artist);
      const feat=chartImageFeatText(top); if(feat)artistStr+=' '+feat;
      ctx.fillText(chartImageTrunc(ctx,artistStr,detW),detX,artY+48);
    }

    const statsY=artY+(isArtist?50:84);
    const stats=[
      {label:'LAST WEEK',value:chartImageLastWeek(top)},
      ...(chartImageWeeksAt1(top)?[{label:'WEEKS AT #1',value:String(chartImageWeeksAt1(top))}]:[]),
      {label:'PEAK',value:String(top.peak||'-')},
      {label:'WEEKS ON CHART',value:String(top.weeks||'-')}
    ];
    let sx=detX;
    for(const s of stats){
      ctx.fillStyle='#888';ctx.font='700 10px '+F;ctx.fillText(s.label,sx,statsY);
      ctx.fillStyle='#000';ctx.font='900 22px '+F;ctx.fillText(s.value,sx,statsY+14);
      sx+=120;
    }
  }

  const chartTopY=headerH+16;
  function drawHeaders(x0,cw){
    let hy=chartTopY;
    const colNumW=38,colLW=42,colTitleW=cw*.40,colArtW=cw*.28,colPkW=34;
    ctx.fillStyle='#888';ctx.font='800 11px '+F;
    let hx=x0;
    ctx.fillText('#',hx,hy);hx+=colNumW;
    ctx.fillText('LW',hx,hy);hx+=colLW;
    ctx.fillText('TITLE',hx,hy);hx+=colTitleW;
    ctx.fillText('ARTIST'+(isArtist?'':'(S)'),hx,hy);hx+=colArtW;
    ctx.fillText('PK',hx,hy);hx+=colPkW;
    ctx.fillText('WK',hx,hy);
    hy+=12;ctx.strokeStyle='#ccc';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(x0,hy);ctx.lineTo(x0+cw,hy);ctx.stroke();
    return hy+8;
  }
  const y1=drawHeaders(LX,chartColW);
  const y2=drawHeaders(RX,chartColW);

  function drawEntries(list,x0,cw,startY){
    const colNumW=38,colLW=42,colTitleW=cw*.40,colArtW=cw*.28,colPkW=34;
    let cy=startY;
    for(const entry of list){
      const top3=Number(entry.position)<=3;
      let cx=x0;
      if(top3){
        ctx.fillStyle=accent;chartImageRoundRect(ctx,cx,cy+3,28,22,3);ctx.fill();
        ctx.fillStyle='#fff';ctx.font='900 13px '+F;
      }else{
        ctx.fillStyle='#000';ctx.font='900 15px '+F;
      }
      ctx.textAlign='center';ctx.fillText(String(entry.position),cx+14,cy+6);ctx.textAlign='left';cx+=colNumW;

      const isNew=entry.diff==='NEW'||entry.diff==='RE';
      ctx.fillStyle=isNew?'#16a34a':'#999';ctx.font=(isNew?'800 13px ':'700 14px ')+F;
      ctx.fillText(chartImageLastWeek(entry),cx+4,cy+7);cx+=colLW;

      ctx.fillStyle=top3?'#000':'#222';ctx.font=(top3?'900 16px ':'700 14px ')+F;
      ctx.fillText(chartImageTrunc(ctx,chartImageDisplayName(entry,kind),colTitleW-8),cx+4,cy+5);cx+=colTitleW;

      if(!isArtist){
        ctx.fillStyle='#999';ctx.font='400 13px '+F;
        ctx.fillText(chartImageTrunc(ctx,formatWeeklyCredit(entry.artist),colArtW-8),cx+4,cy+7);
      }
      cx+=colArtW;

      ctx.fillStyle=Number(entry.peak)===1?accent:'#999';ctx.font='700 14px '+F;
      ctx.textAlign='center';ctx.fillText(String(entry.peak||'-'),cx+colPkW/2,cy+7);ctx.textAlign='left';cx+=colPkW;
      ctx.fillStyle='#999';ctx.font='700 14px '+F;ctx.textAlign='center';
      ctx.fillText(String(entry.weeks||'-'),cx+17,cy+7);ctx.textAlign='left';

      cy+=ROW_H;ctx.strokeStyle='#e5e5e5';ctx.lineWidth=.5;ctx.beginPath();ctx.moveTo(x0,cy-2);ctx.lineTo(x0+cw,cy-2);ctx.stroke();
    }
  }

  drawEntries(col1,LX,chartColW,y1);
  drawEntries(col2,RX,chartColW,y2);

  const footerY=H-footerH;
  ctx.fillStyle='#e5e5e5';ctx.fillRect(PAD,footerY,W-PAD*2,1);
  ctx.fillStyle='#999';ctx.font='600 12px '+F;ctx.textAlign='left';
  ctx.fillText('daegoncharts.com.br',PAD,footerY+16);
  ctx.textAlign='right';ctx.fillText(entries.length+' ENTRIES',W-PAD,footerY+16);

  return canvas;
}
const CHART_IMAGE_FULL_CHARTS=new Set(['songs','albums']);
let chartImageGenerating=false;
function syncChartImageMenu(){
  const full=document.querySelector('#chartImageMenu [data-image-mode="full"]');
  if(full)full.hidden=!CHART_IMAGE_FULL_CHARTS.has(state.active);
}
function chartImageStatus(){
  const menu=document.getElementById('chartImageMenu');
  let el=menu.querySelector('.chart-image-status');
  if(!el){
    el=document.createElement('div');
    el.className='chart-image-status';
    el.setAttribute('role','status');
    el.setAttribute('aria-live','polite');
    menu.appendChild(el);
  }
  return el;
}
async function runChartImage(mode){
  if(chartImageGenerating)return;
  if(mode==='full'&&!CHART_IMAGE_FULL_CHARTS.has(state.active))return;
  const tools=document.getElementById('chartImageTools');
  const btn=document.getElementById('chartImageBtn');
  const menu=document.getElementById('chartImageMenu');
  const data=state.cache.get(state.active);
  if(!data||!state.date)return;
  const entries=data.entriesByDate[state.date]||[];
  if(!entries.length)return;
  const cfg=charts[state.active];
  const label=mode==='full'?'Full Chart':'Top 10';
  const status=chartImageStatus();
  const buttons=[...menu.querySelectorAll('[data-image-mode]')];
  chartImageGenerating=true;
  tools.classList.add('open','generating');
  btn.classList.add('generating');
  btn.setAttribute('aria-expanded','true');
  btn.setAttribute('aria-busy','true');
  buttons.forEach(b=>{b.disabled=true;b.setAttribute('aria-disabled','true')});
  status.className='chart-image-status is-generating';
  status.innerHTML='<span class="chart-image-spinner" aria-hidden="true"></span><span>Generating '+label+'…</span>';
  positionToolbarPanel(menu,btn);
  try{
    await chartImageTimeout(document.fonts?.ready||Promise.resolve(),8000,'Fonts timed out').catch(()=>{});
    const canvas=await chartImageTimeout(mode==='full'
      ? generateFullChartImage(entries,cfg,state.date)
      : generateTop10ChartImage(entries,cfg,state.date),90000,label+' generation timed out');
    const result=await chartImageDownload(canvas,'daegon-'+state.active+'-'+state.date+'-'+mode+'.png');
    if(result&&!result.delivered&&result.url){
      status.className='chart-image-status is-ready';
      status.innerHTML='';
      const save=document.createElement('a');
      save.className='chart-image-save';
      save.href=result.url;save.download=result.filename;save.target='_blank';save.rel='noopener';
      save.innerHTML='<i class="fas fa-download" aria-hidden="true"></i><span>Save '+label+' image</span>';
      save.addEventListener('click',()=>setTimeout(()=>URL.revokeObjectURL(result.url),60000));
      status.appendChild(save);
      save.focus();
    }else{
      status.className='chart-image-status';
      status.textContent='';
      tools.classList.remove('open');
      btn.setAttribute('aria-expanded','false');
      btn.focus();
    }
  }catch(err){
    console.error('Failed to generate chart image',err);
    status.className='chart-image-status is-error';
    status.setAttribute('role','alert');
    status.textContent='Could not generate the '+label+' image. Tap again to retry.';
  }finally{
    chartImageGenerating=false;
    tools.classList.remove('generating');
    btn.classList.remove('generating');
    btn.removeAttribute('aria-busy');
    buttons.forEach(b=>{b.disabled=false;b.removeAttribute('aria-disabled')});
  }
}
async function loadChartLegacy(id,requestedDate=null,{routeMode='push',scroll=true}={}){
  state.active=id;state.details.clear();chartTitle.textContent=charts[id].title;updateChartInfo();syncChartImageMenu();content.innerHTML=weeklySkeleton(charts[id].kind);dropoutsEl.innerHTML='';
  try{
    const data=await loadWeekly(id);if(!data.dates.length)throw new Error('No dates');
    let date=requestedDate&&data.entriesByDate[requestedDate]?requestedDate:data.dates[data.dates.length-1];state.date=date;
    updateBrowserRoute(id,date,routeMode==='replace');
    renderWeekPicker(data);
    dateLabel.textContent='Week of '+fmtDate(date);renderNav();syncWeekButtons(data);renderRows(data,date);renderDropouts(data,date);
  }catch(e){content.innerHTML='<div class="error" role="alert">This chart did not load.<br><button class="gold-btn" style="margin-top:12px" id="retryChart">Try again</button></div>';document.getElementById('retryChart').onclick=()=>{state.cache.delete(state.active);loadChart(state.active,state.date,{routeMode:'replace'})}}
}
async function loadChart(id,requestedDate=null,{routeMode='push',scroll=true}={}){
  if(!DC_MODERN)return loadChartLegacy(id,requestedDate,{routeMode,scroll});
  const motion=window.DaegonMotion,progress=motion.begin();
  state.active=id;state.details.clear();chartTitle.textContent=charts[id].title;updateChartInfo();syncChartImageMenu();renderNav();
  // Avoid showing a skeleton for an already-cached chart.
  if(!state.cache.has(id)){content.innerHTML=weeklySkeleton(charts[id].kind);dropoutsEl.innerHTML='';}
  for(const buttonId of ['prevBtn','prevBtnBottom','nextBtn','nextBtnBottom'])document.getElementById(buttonId).disabled=true;
  weekPicker.classList.remove('open');setPanel(calendarPanel,weekPickerButton,false);weekPickerButton.disabled=true;
  try{
    let data=await loadWeekly(id,{partial:true});
    if(requestedDate&&!data.entriesByDate[requestedDate])data=await loadWeekly(id);
    if(!motion.current(progress))return;
    if(!data.dates.length)throw new Error('No dates');
    const date=requestedDate&&data.entriesByDate[requestedDate]?requestedDate:data.dates[data.dates.length-1];
    state.date=date;updateBrowserRoute(id,date,routeMode==='replace');
    renderWeekPicker(data);
    dateLabel.textContent='Week of '+fmtDate(date);renderNav();syncWeekButtons(data);renderRows(data,date);renderDropouts(data,date);
    motion.reveal(content);
  }catch(e){
    if(!motion.current(progress))return;
    content.innerHTML='<div class="error" role="alert">This chart did not load.<br><button class="gold-btn" style="margin-top:12px" id="retryChart">Try again</button></div>';
    document.getElementById('retryChart').onclick=()=>{state.cache.delete(id);loadChart(id,requestedDate,{routeMode:'replace'})}
  }finally{if(motion.current(progress)){weekPickerButton.disabled=false;motion.finish(progress)}}
}


const chartImageTools=document.getElementById('chartImageTools');
const chartImageBtn=document.getElementById('chartImageBtn');
const chartImageMenu=document.getElementById('chartImageMenu');
chartImageBtn.onclick=e=>{
  e.preventDefault();e.stopPropagation();
  if(chartImageGenerating)return;
  syncChartImageMenu();
  const open=!chartImageTools.classList.contains('open');
  closeToolbarPanels(open?chartImageTools:null);
  chartImageTools.classList.toggle('open',open);
  chartImageBtn.setAttribute('aria-expanded',open?'true':'false');
  if(open)positionToolbarPanel(chartImageMenu,chartImageBtn);
};
chartImageMenu.querySelectorAll('[data-image-mode]').forEach(b=>b.onclick=e=>{
  e.preventDefault();e.stopPropagation();
  runChartImage(b.dataset.imageMode);
});
document.addEventListener('click',e=>{
  if(!e.target.isConnected)return;
  if(!chartImageTools.contains(e.target)){
    chartImageTools.classList.remove('open');
    chartImageBtn.setAttribute('aria-expanded','false');
  }
});

document.getElementById('filters').querySelectorAll('[data-filter]').forEach(b=>b.onclick=()=>{
  const k=b.dataset.filter;if(k==='all')state.filters=new Set(['all']);else{state.filters.delete('all');if(state.filters.has(k))state.filters.delete(k);else state.filters.add(k);if(!state.filters.size)state.filters.add('all')}
  document.querySelectorAll('[data-filter]').forEach(x=>{const on=state.filters.has(x.dataset.filter);x.classList.toggle('active',on);x.setAttribute('aria-pressed',String(on))});
  const data=state.cache.get(state.active);if(data)renderRows(data,state.date);
});
document.getElementById('colorToggle').onclick=()=>{state.diffColors=!state.diffColors;const ct=document.getElementById('colorToggle');ct.classList.toggle('active',state.diffColors);ct.setAttribute('aria-pressed',String(state.diffColors));const data=state.cache.get(state.active);if(data)renderRows(data,state.date)};
document.getElementById('themeToggle').onclick=()=>{const dark=document.documentElement.classList.toggle('dark');try{localStorage.setItem('theme',dark?'dark':'light')}catch{}document.querySelector('#themeToggle i').className='fas '+(dark?'fa-sun':'fa-moon');document.getElementById('themeToggle').setAttribute('aria-pressed',String(dark))};
document.querySelector('#themeToggle i').className='fas '+(document.documentElement.classList.contains('dark')?'fa-sun':'fa-moon');document.getElementById('themeToggle').setAttribute('aria-pressed',String(document.documentElement.classList.contains('dark')));
const backTop=document.getElementById('backTop');window.addEventListener('scroll',()=>backTop.style.display=window.scrollY>300?'flex':'none',{passive:true});backTop.onclick=()=>window.scrollTo({top:0,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});

mobileMoreCharts.onclick=()=>{
  const open=mobileChartMenu.classList.toggle('open');
  mobileMoreCharts.textContent=open?'− Less':'+ More Charts';
  mobileMoreCharts.setAttribute('aria-expanded',String(open));
  mobileActiveChart.setAttribute('aria-expanded',String(open));
};

let lastWeekPickerTouch=0;
weekPickerButton.addEventListener('click',function(e){
  if(!DC_MODERN&&Date.now()-lastWeekPickerTouch<700)return;
  e.preventDefault();
  e.stopPropagation();
  const open=!calendarPanel.classList.contains('open');
  closeToolbarPanels(open?calendarPanel:null);
  weekPicker.classList.toggle('open',open);
  setPanel(calendarPanel,weekPickerButton,open);
  if(open){positionToolbarPanel(calendarPanel,weekPickerButton);
    resetCalendarView();requestAnimationFrame(()=>{const selDay=weekPickerMenu.querySelector('.ct-cal-day.selected');if(selDay)selDay.focus({preventScroll:true})});
    const cachedData=state.cache.get(state.active);
    if(cachedData?.partial)loadWeekly(state.active).then(full=>{
      if(!calendarPanel.classList.contains('open'))return;
      renderWeekPicker(full);syncWeekButtons(full);positionToolbarPanel(calendarPanel,weekPickerButton);
    }).catch(()=>{});
  }
});

if(!DC_MODERN)weekPickerButton.addEventListener('touchend',function(e){
  lastWeekPickerTouch=Date.now();
  e.preventDefault();
  e.stopPropagation();
  const open=!calendarPanel.classList.contains('open');
  closeToolbarPanels(open?calendarPanel:null);
  weekPicker.classList.toggle('open',open);
  setPanel(calendarPanel,weekPickerButton,open);
  if(open){positionToolbarPanel(calendarPanel,weekPickerButton);
    resetCalendarView();requestAnimationFrame(()=>{const selDay=weekPickerMenu.querySelector('.ct-cal-day.selected');if(selDay)selDay.focus({preventScroll:true})});
  }
},{passive:false});

document.addEventListener('click',function(e){
  if(!e.target.isConnected)return;
  if(!weekPicker.contains(e.target)&&!calendarPanel.contains(e.target)){weekPicker.classList.remove('open');setPanel(calendarPanel,weekPickerButton,false)}
});
document.addEventListener('keydown',function(e){
  if(e.key!=='Escape')return;
  let closed=null;
  if(calendarPanel.classList.contains('open')){setPanel(calendarPanel,weekPickerButton,false);weekPicker.classList.remove('open');closed=weekPickerButton}
  if(chartImageTools.classList.contains('open')){chartImageTools.classList.remove('open');chartImageBtn.setAttribute('aria-expanded','false');closed=chartImageBtn}
  if(mobileChartMenu.classList.contains('open')){mobileChartMenu.classList.remove('open');mobileMoreCharts.textContent='+ More Charts';mobileMoreCharts.setAttribute('aria-expanded','false');mobileActiveChart.setAttribute('aria-expanded','false');closed=mobileMoreCharts}
  if(closed)closed.focus();
});

window.addEventListener('popstate',()=>{
  if(DC_MODERN?window.DaegonPortal:(window.DaegonPortal&&window.DaegonPortal.handles()))return;
  const route=parseRoute();
  loadChart(route.id,route.date,{routeMode:'replace',scroll:false});
});
const initialRoute=parseRoute();
renderNav();
if(DC_MODERN){
  // The portal router owns initial and history navigation; keep an emergency fallback.
  window.addEventListener('load',()=>{if(!window.DaegonPortal&&/\/chart\//.test(location.pathname))loadChart(initialRoute.id,initialRoute.date,{routeMode:'replace',scroll:false});},{once:true});
}else if(/\/chart\//.test(location.pathname)){
  loadChart(initialRoute.id,initialRoute.date,{routeMode:'replace',scroll:false});
}
