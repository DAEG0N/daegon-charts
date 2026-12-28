/* Daegon portal module: Year-end and GOAT data computation from weekly history.
   Classic script, loaded in order after chart-app.js; top-level names are
   shared across portal modules. See assets/portal/README.md. */
'use strict';
// Calendar-year YEC. The 2026 edition is closed: the final weekly edition
// (week of December 26, 2026) was published and frozen, completing 52 weeks.
function yecEnd(year){return String(year)+'-12-31'}
function yecYear(date){return date.slice(0,4)}
function completedCalendarYec2026(){return true;}
function completedYecYear(year){
  const localDate=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Maceio',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());
  const currentYear=Number(localDate.find(p=>p.type==='year').value);
  if(Number(year)===2026)return true; // final week of Dec 26, 2026 frozen
  return Number(year)<currentYear;
}
function yecPeriodLabel(year){
  const first=String(year)+'-01-01';
  return 'Tracking period: '+(first<'2017-01-07'?'2017-01-07':first)+' - '+yecEnd(Number(year));
}
const generatedYecCache=new Map();
const generatedGoatCache=new Map();
function metricNumber(v){return typeof parseDecimal==='function'?parseDecimal(v):toInt(String(v??'0'))}
async function computeYearEndExact(weeklyId,full=false){
  const cacheKey=weeklyId+'|'+full;
  if(generatedYecCache.has(cacheKey))return generatedYecCache.get(cacheKey);
  const job=(async()=>{
    const chartData=await loadOfficialPeriodWeekly(weeklyId);
    const years={};
    const metricKey=(weeklyId==='songs'||weeklyId==='artists')?'points':(weeklyId==='streamingSongs'||weeklyId==='topStreamingAlbums'||weeklyId==='topMusicVideos')?'streams':weeklyId==='radioSongs'?'audience':(weeklyId==='topAlbumSales'||weeklyId==='digitalSongsSales')?'sales':'units';
    
    for(const date of chartData.dates){
      const year=yecYear(date); if(!years[year])years[year]={};
      for(const e of chartData.entriesByDate[date]||[]){
        const key=(e.name+'||'+e.artist).toLowerCase();
        if(!years[year][key])years[year][key]={position:0,name:e.name,artist:e.artist,peak:e.position,weeks:0,weeksAt1:0,chartPerformance:0,totalUnits:0,kind:chartData.kind};
        const x=years[year][key];
        x.weeks++;x.chartPerformance+=goatHistoricalPerformance(e.position,chartData.kind);
        x.peak=Math.min(x.peak||999,e.position||999);
        x.weeksAt1+=(Number(e.position)===1?1:0);
        
        x.totalUnits+=metricNumber(e[metricKey]??e.units??0);
      }
    }
    const entriesByYear={};
    for(const [year,obj] of Object.entries(years)){
      entriesByYear[year]=Object.values(obj)
        .sort((a,b)=>b.totalUnits-a.totalUnits||a.peak-b.peak)
        .slice(0,full?undefined:['topStreamingAlbums','streamingSongs','topAlbumSales','digitalSongsSales','radioSongs','topMusicVideos'].includes(weeklyId)?50:100)
        .map((e,i)=>({...e,position:i+1}));
    }
    return {years:Object.keys(entriesByYear).sort().reverse(),entriesByYear,kind:chartData.kind,title:charts[weeklyId]?.title||weeklyId};
  })();
  generatedYecCache.set(cacheKey,job);
  try{return await job}catch(err){generatedYecCache.delete(cacheKey);throw err}
}
async function computeArtistAggregateExact(weeklyId,title,metricField,limit=100){
  const chartData=await loadOfficialPeriodWeekly(weeklyId),years={};
  for(const date of chartData.dates){
    const year=yecYear(date);if(!years[year])years[year]={};
    for(const e of chartData.entriesByDate[date]||[]){
      for(const credit of entryCreditRoles(e,chartData.kind)){
        const artist=credit.name,key=creditNorm(artist);
        if(!years[year][key])years[year][key]={position:0,name:artist,artist,peak:100,weeks:0,leadWeeks:0,featuredWeeks:0,weeksAt1:0,totalUnits:0,chartPerformance:0,datesSet:new Set(),entriesSet:new Set(),kind:'artist'};
        const x=years[year][key];x.weeks++;if(credit.role==='featured')x.featuredWeeks++;else x.leadWeeks++;x.datesSet.add(date);x.chartPerformance+=goatHistoricalPerformance(e.position,chartData.kind);x.entriesSet.add(e.name.toLowerCase());x.peak=Math.min(x.peak,e.position||100);x.weeksAt1+=(Number(e.position)===1?1:0);x.totalUnits+=metricNumber(e[metricField]??e.units??0);
      }
    }
  }
  const entriesByYear={};
  for(const [year,obj] of Object.entries(years)){
    entriesByYear[year]=Object.values(obj).sort((a,b)=>b.totalUnits-a.totalUnits||a.peak-b.peak).slice(0,limit).map((e,i)=>({position:i+1,name:e.name,artist:e.artist,peak:e.peak,weeks:e.datesSet.size,entryWeeks:e.weeks,leadWeeks:e.leadWeeks,featuredWeeks:e.featuredWeeks,uniqueWeeks:e.datesSet.size,chartPerformance:e.chartPerformance,weeksAt1:e.weeksAt1,totalUnits:e.totalUnits,entries:e.entriesSet.size,kind:'artist'}));
  }
  return {years:Object.keys(entriesByYear).sort().reverse(),entriesByYear,kind:'artist',title};
}
// Match the original classification database keys, not the URL slug convention.
function artistMetadataKey(name){
  return String(name||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'');
}
function confirmedArtistCategory(meta,name){
  const key=artistMetadataKey(name);
  if(key==='potyguara-bardo')return null;
  // Restore the original curated chart classifications for these acts.
  if(key==='pabllo-vittar')return 'NON_BINARY';
  if(key==='gloria-groove')return null; // Drag artist; exclude from gendered filters pending editorial classification.
  if(key==='jovem-dionisio')return 'GROUP';
  if(key==='jovuk')return 'MALE';
  if(key==='sandy-junior'||key==='sandy-e-junior'||key==='sandy-and-junior')return 'GROUP';
  const item=meta?.[key];
  return item?.categoryConfirmed===true?item.category:null;
}
let exactArtistMetaPromise=null;
async function loadExactArtistMetadata(){
  if(exactArtistMetaPromise)return exactArtistMetaPromise;
  exactArtistMetaPromise=(async()=>{try{
    const r=await fetch('https://raw.githubusercontent.com/DAEG0N/daegoncharts/main/src/lib/artist-metadata.json',{cache:'no-cache'});
    if(!r.ok)throw new Error('artist metadata '+r.status);return await r.json();
  }catch(err){exactArtistMetaPromise=null;throw new Error('Artist classification database unavailable: '+err.message)}})();
  return exactArtistMetaPromise;
}
async function computeGenderYecExact(category){
  const [base,meta]=await Promise.all([computeTopArtistsYec(false),loadExactArtistMetadata()]);
  const entriesByYear={};
  for(const y of base.years){
    entriesByYear[y]=(base.entriesByYear[y]||[]).filter(e=>{
      // Potyguara Bardo is a non-binary solo artist, not a duo/group or gendered category.
      // Keep the artist in general YEC and New Artists rankings unchanged.
      if(slugify(e.name)==='potyguara-bardo')return false;
      return confirmedArtistCategory(meta,e.name)===category;
    }).slice(0,10).map((e,i)=>({...e,position:i+1}));
  }
  return {years:base.years,entriesByYear,kind:'artist',title:category==='FEMALE'?'Top Artists - Female':category==='MALE'?'Top Artists - Male':'Top Artists - Duo/Group'};
}
const CURATED_NEW_ARTISTS_EXACT={
  "2017":["camila cabello","dua lipa","julia michaels","prettymuch","mgk","niall horan","pabllo vittar","marian hill","zara larsson","harry styles","neiked","louis tomlinson","blackpink","poppy","iza","zayn"],
  "2018":["jão","declan mckenna","duda beat","post malone","cardi b","lil peep","ava max","(g)i-dle","iza","bebe rexha","hayley kiyoko","the aces","gustavo mioto","bazzi","louisa johnson","luísa sonza","khalid","greeicy","lauv"],
  "2019":["billie eilish","lizzo","lil nas x","mc tha","rosalía","kim petras","bad bunny","normani","dinah jane","luísa sonza","blaya","mahmundi","paloma mami","lewis capaldi","davi sabbag"],
  "2020":["doja cat","chloe x halle","conan gray","megan thee stallion","rina sawayama","aminé","summer walker","alma","karol g","dadá boladão","alina baraz","yung beef"],
  "2021":["olivia rodrigo","marina sena","potyguara bardo","phoebe bridgers","don l","clarissa","juliette","nathy peluso","chlöe","lisa","giveon","c. tangana","faye webster","slayyyter","måneskin","day","paloma mami","annikko","chameleo"],
  "2022":["jovem dionisio","tate mcrae","steve lacy","dove cameron","omar apollo","lele pons","elley duhé","gayle","urias","sabrina carpenter","veridiana benassi","latto","newjeans","maria becerra","måneskin","orville peck","flo","liniker","rebelde la serie","pedro sampaio"],
  "2023":["newjeans","bizarrap","gracie abrams","raye","melanie fiona","maria becerra","eslabon armando","la cruz","käärijä","doechii","emilia","clarissa","coi leray","coco jones","jung kook","ice spice"],
  "2024":["chappell roan","beabadoobee","sevdaliza","tyla","addison rae","dasha","benson boone","rosé","caroline polachek","wicked movie cast","flo","magdalena bay","ayra starr","ice spice"],
  "2025":["lola young","pinkpantheress","guitarricadelafuente","katseye","jade","reneé rapp","lucas pretti","sombr","ravyn lenae","cynthia erivo","huntr/x","mariah the scientist","olivia dean","amaarae","laufey","os garotin","rose gray","destin conrad"],
  "2026":["olivia dean","adéla","sienna spiro","michael medrano","jovuk","leigh-anne","jae stephens","ella langley","fred de palma","jessie murph"]
};
async function computeNewArtistsExact(full=false){
  const chartData=await loadOfficialPeriodWeekly('artists');
  const years={};

  for(const date of chartData.dates){
    const year=yecYear(date);
    const entries=chartData.entriesByDate[date]||[];
    if(!years[year])years[year]={};

    const curated=CURATED_NEW_ARTISTS_EXACT[year];
    if(!curated)continue;

    for(const e of entries){
      // Composite Artist 50 credits count for each credited artist, so a
      // curated new artist inside a duet still earns the full weekly points.
      for(const credit of entryCreditRoles(e,'artist')){
        const name=credit.name;
        const NEW_ARTIST_ALIASES={'(g)i-dle':'i-dle','eslabon armando':'eslabon armado','bizarrap':'bzrp'};
        if(!curated.some(c=>creditNorm(NEW_ARTIST_ALIASES[c.toLowerCase()]||c)===creditNorm(name)))continue;
        const key=creditNorm(name);
        if(!years[year][key]){
          years[year][key]={
            position:0,
            name,
            artist:name,
            peak:e.position||999,
            weeks:0,
            weeksAt1:0,
            totalUnits:0,chartPerformance:0,
            kind:'artist'
          };
        }
        const entry=years[year][key];
        entry.weeks+=1;entry.chartPerformance+=goatHistoricalPerformance(e.position,'artist');
        if((e.position||999)<entry.peak)entry.peak=e.position;
        entry.weeksAt1+=(Number(e.position)===1?1:0);
        entry.totalUnits+=metricNumber(e.points??e.units??0);
      }
    }
  }

  const entriesByYear={};
  for(const [year,items] of Object.entries(years)){
    entriesByYear[year]=Object.values(items)
      .sort((a,b)=>b.totalUnits-a.totalUnits||a.peak-b.peak)
      .slice(0,full?undefined:10)
      .map((e,i)=>({...e,position:i+1}));

  }

  return {
    years:Object.keys(entriesByYear).sort().reverse(),
    entriesByYear,
    kind:'artist',
    title:'Year-End New Artists'
  };
}
// Combined artist charts: sum the published weekly song and album metrics.
const combinedArtistSources={streams:['streamingSongs','topStreamingAlbums'],sales:['digitalSongsSales','topAlbumSales']};
async function combinedArtistPeriods(metric,period='all'){
  const sources=combinedArtistSources[metric];
  const datasets=await Promise.all(sources.map(loadOfficialPeriodWeekly));
  const weekly=new Map();
  for(const data of datasets)for(const date of data.dates){
    if(date<PERIOD_FIRST_WEEK)continue;
    if(!weekly.has(date))weekly.set(date,new Map());
    const group=weekly.get(date);
    for(const e of data.entriesByDate[date]||[]){
      const value=metricNumber(e[metric]);
      if(!(value>0))continue;
      for(const credit of entryCreditRoles(e,data.kind)){
        const name=credit.name,key=creditNorm(name);
        if(!group.has(key))group.set(key,{name,artist:name,value:0,leadValue:0,featuredValue:0});
        const row=group.get(key);row.value+=value;
        if(credit.role==='featured')row.featuredValue+=value;else row.leadValue+=value;
      }
    }
  }
  const periods=new Map();
  for(const [date,group] of [...weekly].sort((a,b)=>a[0].localeCompare(b[0]))){
    const bucket=period==='year'?yecYear(date):period==='decade'?String(Math.floor(Number(date.slice(0,4))/10)*10):'all';
    if(!periods.has(bucket))periods.set(bucket,new Map());
    const aggregate=periods.get(bucket);
    const ranked=[...group.values()].sort((a,b)=>b.value-a.value||a.name.localeCompare(b.name));
    for(const [i,e] of ranked.entries()){
      const key=creditNorm(e.name),pos=i+1;
      if(!aggregate.has(key))aggregate.set(key,{name:e.name,artist:e.name,kind:'artist',peak:pos,weeks:0,weeksAt1:0,totalMetric:0,totalUnits:0,chartPerformance:0,positionPerformance:0});
      const x=aggregate.get(key);
      x.peak=Math.min(x.peak,pos);x.weeks++;if(pos===1)x.weeksAt1++;
      x.totalMetric+=e.value;x.totalUnits+=e.value;x.chartPerformance+=e.value;x.positionPerformance+=goatHistoricalPerformance(pos,'artist');
    }
  }
  return Object.fromEntries([...periods].map(([key,group])=>[key,[...group.values()].sort((a,b)=>b.totalMetric-a.totalMetric||b.weeks-a.weeks||a.peak-b.peak).map((e,i)=>({...e,position:i+1}))]));
}
async function computeTopArtistsYec(limit=true){
  const data=await loadOfficialPeriodWeekly('artists');
  const years=new Map();
  for(const date of data.dates){
    const year=yecYear(date);
    if(!years.has(year))years.set(year,new Map());
    const group=years.get(year);
    for(const e of data.entriesByDate[date]||[]){
      const units=metricNumber(e.points??e.units);
      // Composite Artist 50 credits earn the full Artist Points for each credited
      // artist; protected group names stay one entity.
      for(const credit of entryCreditRoles(e,'artist')){
        const name=credit.name,key=creditNorm(name);
        if(!group.has(key))group.set(key,{name,artist:name,totalUnits:0,weeks:0,peak:e.position||100,weeksAt1:0,chartPerformance:0,kind:'artist'});
        const row=group.get(key);row.totalUnits+=units;row.weeks++;row.peak=Math.min(row.peak,e.position||100);row.weeksAt1+=(Number(e.position)===1?1:0);row.chartPerformance+=goatHistoricalPerformance(e.position,'artist');
      }
    }
  }
  const entriesByYear=Object.fromEntries([...years].map(([year,group])=>[year,[...group.values()].sort((a,b)=>b.totalUnits-a.totalUnits||a.name.localeCompare(b.name)).slice(0,limit?50:undefined).map((e,i)=>({...e,position:i+1}))]));
  return {years:Object.keys(entriesByYear).sort().reverse(),entriesByYear,kind:'artist',title:'Top Artists'};
}
async function loadYecExact(chartId){
  if(chartId==='yearEndArtists')return computeTopArtistsYec();
  if(chartId==='yecStreamingArtists'||chartId==='yecSalesArtists'){
    const entriesByYear=await combinedArtistPeriods(chartId==='yecStreamingArtists'?'streams':'sales','year');
    return {years:Object.keys(entriesByYear).sort().reverse(),entriesByYear:Object.fromEntries(Object.entries(entriesByYear).map(([y,rows])=>[y,rows.slice(0,20)])),kind:'artist',title:officialYearEnd[chartId].title};
  }
  if(chartId==='yecHot100Artists')return computeArtistAggregateExact('songs','Daegon 100 - Artists','points',20);
  if(chartId==='yecTop100AlbumsArtists')return computeArtistAggregateExact('albums','Top 100 Albums - Artists','units',20);
  if(chartId==='yecRadioSongsArtists')return computeArtistAggregateExact('radioSongs','Radio Songs - Artists','audience',20);
  if(chartId==='yecArtist50Female')return computeGenderYecExact('FEMALE');
  if(chartId==='yecArtist50Male')return computeGenderYecExact('MALE');
  if(chartId==='yecArtist50DuoGroup')return computeGenderYecExact('GROUP');
  if(chartId==='yearEndNewArtists')return computeNewArtistsExact();
  const cfg=officialYearEnd[chartId];if(!cfg)throw new Error('Unknown Year-End chart');
  return computeYearEndExact(cfg.weeklyId);
}
function goatHistoricalPerformance(position,kind){
  const pos=Math.max(1,Number(position)||1);
  if(kind==='song')return Math.max(1,101-pos);
  if(pos>50)return 0;
  return 100*Math.pow(Math.max(0,(51-pos)/50),1.5);
}
// GOAT Songs uses the exact Points column from the weekly Daegon 100 sheet (column Q).
// Do not recalculate points from Sales, Streams, Airplay or chart position.
function daegonSongWeeklyPoints(entry){
  const value=String(entry.points??'').trim();
  return value===''?0:metricNumber(value);
}
// All GOAT charts are based solely on published weekly spreadsheet rows from 7 January 2017 onward.
const PERIOD_FIRST_WEEK='2017-01-07';
const GOAT_SHEET_START=PERIOD_FIRST_WEEK;
const officialPeriodCache=new Map();
async function loadOfficialPeriodWeekly(id){
  if(officialPeriodCache.has(id))return officialPeriodCache.get(id);
  const job=(async()=>{
    const cfg=charts[id];
    const weekly=await loadWeekly(id);
    const entries=Object.fromEntries(Object.entries(weekly.entriesByDate).map(([d,list])=>[d,[...list]]));
    // One work, one row per week: source duplicates (same title and lead
    // credit, e.g. expectations twice on 26/12/2026) keep the best position
    // instead of summing twice into period totals.
    for(const d of Object.keys(entries)){
      const byKey=new Map();
      for(const e of entries[d]){
        const lead=(typeof countedCreditNames==='function'?countedCreditNames(e)[0]:e.artist)||e.artist;
        const k=creditNorm(e.name)+'|'+creditNorm(cfg.kind==='artist'?e.name:lead);
        const prev=byKey.get(k);
        if(!prev||e.position<prev.position)byKey.set(k,e);
      }
      entries[d]=[...byKey.values()].sort((a,b)=>a.position-b.position);
    }
    const dates=Object.keys(entries).filter(d=>d>=PERIOD_FIRST_WEEK).sort();
    return {kind:cfg.kind,dates,entriesByDate:Object.fromEntries(dates.map(d=>[d,entries[d]]))};
  })();
  officialPeriodCache.set(id,job);
  try{return await job}catch(err){officialPeriodCache.delete(id);throw err}
}
async function computeGoatExact(chartId){
  if(generatedGoatCache.has(chartId))return generatedGoatCache.get(chartId);
  const job=(async()=>{
    const cfg=officialGoat[chartId]||officialGoat.goatSongs;
    if(cfg.combined){
      const periods=await combinedArtistPeriods(cfg.combined);
      return {entries:(periods.all||[]).slice(0,20),kind:'artist',title:cfg.title};
    }
    const data=await loadOfficialPeriodWeekly(cfg.weeklyId);
    const aggregated=Object.create(null);
    const meta=cfg.category?await loadExactArtistMetadata():null;
    for(const date of data.dates){
      if(date<GOAT_SHEET_START)continue;
      for(const e of data.entriesByDate[date]||[]){
       const creditList=cfg.kind==='artist'?entryCreditRoles(e,data.kind):[{name:e.name,role:'lead'}];
       for(const credit of creditList){
        const name=credit.name;
        if(!name)continue;
        if(cfg.category&&confirmedArtistCategory(meta,name)!==cfg.category)continue;
        const artist=cfg.kind==='artist'?name:e.artist;
        const key=(name+'||'+artist).toLowerCase();
        if(!aggregated[key])aggregated[key]={
          position:0,name,artist,peak:e.position,weeks:0,weeksAt1:0,
          chartPerformance:0,totalUnits:0,totalStreams:0,totalSales:0,totalAudience:0,totalPoints:0,leadWeeks:0,featuredWeeks:0,kind:cfg.kind
        };
        const x=aggregated[key];
        const pos=Number(e.position)||999;
        x.weeks++;
        x.peak=Math.min(x.peak||999,pos||999);
        if(pos===1)x.weeksAt1++;
        const isDaegon100=chartId==='goatSongs';
        const weeklyPoints=isDaegon100?daegonSongWeeklyPoints(e):metricNumber(e.points);
        x.chartPerformance+=cfg.metric?metricNumber(e[cfg.metric]):goatHistoricalPerformance(pos,cfg.kind);
        // GOAT Songs is ranked by accumulated Daegon 100 Points; other GOAT charts are unchanged.
        x.totalUnits+=metricNumber(e.units);
        x.totalStreams+=metricNumber(e.streams);
        x.totalSales+=metricNumber(e.sales);
        x.totalAudience+=metricNumber(e.audience);
        x.totalPoints+=weeklyPoints;
        if(credit.role==='featured')x.featuredWeeks++;else x.leadWeeks++;
       }
      }
    }
    const entries=Object.values(aggregated)
      .sort((a,b)=>(chartId==='goatSongs'?b.totalPoints-a.totalPoints:b.chartPerformance-a.chartPerformance)||b.weeks-a.weeks||b.weeksAt1-a.weeksAt1||a.peak-b.peak)
      .slice(0,chartId==='goatSongs'?undefined:chartId==='goatRadioArtists'?20:500)
      .map((e,i)=>({...e,position:i+1}));
    return {entries,kind:cfg.kind,title:cfg.title};
  })();
  generatedGoatCache.set(chartId,job);
  try{return await job}catch(err){generatedGoatCache.delete(chartId);throw err}
}

