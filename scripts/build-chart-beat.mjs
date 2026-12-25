#!/usr/bin/env node
/**
 * Daegon Chart Beat: deterministic, date-bounded editorial reporting from the
 * same eight weekly chart exports used by the public site.
 * INPUT_DIR=/path/to/csvs (optional offline mode), OUTPUT_DIR=data (default).
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';

export const CONFIG = {
  hot100:             {gid:904867620, title:'Daegon 100',            kind:'Song',   slug:'daegon-100',          size:100, metric:'Points',   label:'points',    code:1},
  top100Albums:       {gid:1940039611,title:'Top 100 Albums',       kind:'Album',  slug:'daegon-albums-100',   size:100, metric:'Units',    label:'units',     code:2},
  artists:            {gid:1568177610,title:'Artist 50',            kind:'Artist', slug:'daegon-artists-50',   size:50,  metric:'Artist Points',    label:'points',     code:3},
  radioSongs:         {gid:1681272096,title:'Radio Songs',          kind:'Song',   slug:'radio-songs',         size:40,  metric:'Audience', label:'audience',  code:4},
  streamingSongs:     {gid:626144821, title:'Streaming Songs',      kind:'Song',   slug:'streaming-songs',     size:50,  metric:'Streams',  label:'streams',    code:5},
  digitalSongsSales:  {gid:302176914, title:'Digital Songs Sales',  kind:'Song',   slug:'digital-songs-sales', size:50,  metric:'Sales',    label:'sales',      code:6},
  topStreamingAlbums: {gid:1028545573,title:'Top Streaming Albums', kind:'Album',  slug:'top-streaming-albums',size:50,  metric:'Streams',  label:'streams',    code:7},
  topAlbumSales:      {gid:1111633725,title:'Top Album Sales',      kind:'Album',  slug:'top-album-sales',     size:50,  metric:'Sales',    label:'sales',      code:8}
};
const BASE='https://docs.google.com/spreadsheets/d/1t6_7SOlspmNYrXq8PSfJ74frIdrWwQBFITQ3bQmRzeg/export?format=csv&gid=';
const START='2017-06-24';
const norm=v=>String(v??'').trim().toLowerCase();
const num=v=>{
  let s=String(v??'').trim();
  if(!s||s==='-'||s==='#N/A')return null;
  if(/^[-+]?\d{1,3}(?:\.\d{3})+(?:,\d+)?$/.test(s))s=s.replace(/\./g,'');
  s=s.replace(',','.');
  const n=Number(s);return Number.isFinite(n)?n:null;
};
export function isoDate(v){
  const s=String(v??'').trim(), m=s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  const d=m?`${m[3]}-${m[2].padStart(2,'0')}-${m[1].padStart(2,'0')}`:s.slice(0,10);
  if(!/^\d{4}-\d{2}-\d{2}$/.test(d)||!Number.isFinite(Date.parse(d)))return '';
  return new Date(d).toISOString().slice(0,10)===d?d:'';
}
const dateFmt=d=>new Date(d+'T00:00:00Z').toLocaleDateString('en-US',{month:'long',day:'numeric',year:'numeric',timeZone:'UTC'});
const dateDisplay=d=>d.slice(8,10)+'/'+d.slice(5,7)+'/'+d.slice(0,4);
const days=(a,b)=>(Date.parse(a)-Date.parse(b))/86400000;
const fmt=n=>n.toLocaleString('en-US',{maximumFractionDigits:2});
const ordinal=n=>n+(n%100>=11&&n%100<=13?'th':({1:'st',2:'nd',3:'rd'}[n%10]||'th'));
const q=s=>'“'+s+'”';
const pos=n=>'No. '+n;
const plural=(n,s)=>n===1?s:(s==='entry'?'entries':s+'s');
const pct=(n,p)=>p>0?Math.round((n/p-1)*1000)/10:null;
const join=a=>a.length<2?a.join(''):a.length===2?a.join(' and '):a.slice(0,-1).join(', ')+', and '+a.at(-1);
const keyFor=r=>norm(r.name)+'|'+norm(r.artist);
const nameOf=(r,c)=>c.kind==='Artist'?r.name:q(r.name);
const credited=(r,c)=>c.kind==='Artist'?r.name:r.artist+'’s '+q(r.name);
const metric=(r,c)=>r.metric===null?'':c.label==='audience'?fmt(r.metric)+' in audience':fmt(r.metric)+' '+c.label;
const milestones=[10,20,25,30,40,50,75,100,125,150,175,200,250,300,350,400,450,500,600,700,800,900,1000];
const careerMarks=[5,10,15,20,25,30,40,50,75,100,125,150,175,200,250,300,400,500,600,750,1000];

export function parseCSV(s){
  const rows=[];let row=[],field='',quoted=false;
  for(let i=0;i<s.length;i++){
    const ch=s[i];
    if(ch==='"'){if(quoted&&s[i+1]==='"'){field+='"';i++}else quoted=!quoted;}
    else if(ch===','&&!quoted){row.push(field);field='';}
    else if((ch==='\n'||ch==='\r')&&!quoted){if(ch==='\r'&&s[i+1]==='\n')i++;row.push(field);field='';if(row.some(Boolean))rows.push(row);row=[];}
    else field+=ch;
  }
  if(quoted)throw Error('Unclosed CSV quote');
  row.push(field);if(row.some(Boolean))rows.push(row);
  return rows;
}

export function parseChart(csv,c){
  const rows=parseCSV(csv),h=(rows.shift()||[]).map(v=>norm(v.replace(/^\uFEFF/,'')));
  const ix=(...keys)=>h.findIndex(x=>keys.includes(x));
  const cols={date:ix('date','chart date'),rank:ix('rank'),name:ix(norm(c.kind)),artist:ix('artist'),metric:ix(norm(c.metric)),
    sales:ix('sales'),streams:ix('streams','streaming'),airplay:ix('airplay','audience'),units:ix('units'),album:ix('album'),cert:ix('certification')};
  for(const k of ['date','rank','name','artist','metric'])if(cols[k]<0)throw Error(c.title+': missing '+k+' header');
  const weeks=new Map();
  for(const row of rows){
    const d=isoDate(row[cols.date]), rank=num(row[cols.rank]), name=String(row[cols.name]||'').trim(),artist=String(row[cols.artist]||'').trim();
    if(!d||d<START||!Number.isInteger(rank)||rank<1||rank>c.size||!name||!artist)continue;
    if(new Date(d).getUTCDay()!==6)throw Error(c.title+': non-Saturday date '+d);
    const r={date:d,rank,name,artist,metric:num(row[cols.metric]),sales:num(row[cols.sales]),streams:num(row[cols.streams]),airplay:num(row[cols.airplay]),units:num(row[cols.units]),album:String(row[cols.album]||'').trim(),cert:String(row[cols.cert]||'').trim()};
    r.key=keyFor(r);r.artistKey=norm(artist);
    if(!weeks.has(d))weeks.set(d,[]);
    weeks.get(d).push(r);
  }
  const result=new Map([...weeks].sort((a,b)=>a[0].localeCompare(b[0])));
  if(!result.size)throw Error(c.title+': no chart weeks found');
  for(const [date,rows] of result){
    rows.sort((a,b)=>a.rank-b.rank);
    if(rows[0].rank!==1||new Set(rows.map(r=>r.rank)).size!==rows.length)throw Error(c.title+': missing leader or duplicated ranks '+date);
    if(rows.some(r=>r.metric!==null&&r.metric<0))throw Error(c.title+': negative metric '+date);
    if(new Set(rows.map(r=>r.key)).size!==rows.length){
      // Some source editions list two spellings that normalize to the same identity.
      // Keep published ranks but avoid counting that identity twice in historical totals.
      console.warn(c.title+': duplicate chart identity '+date);
    }
  }
  return result;
}
function newHistory(){return {weeks:0,peak:Infinity,number1:0,streak:0,top5:0,top10:0,first:'',first1:'',last1:'',last:'',lastRank:0,maxMetric:null,maxMetricDate:'',cert:''};}
function newArtist(){return {entries:new Set(),top10:new Set(),top5:new Set(),number1:new Set(),leaderWeeks:0,lastLeader:null,maxCounts:[0,0,0,0],maxCountDates:['','','','']};}
const scoreRecords=()=>({bestMetric:null,bestMetricDate:'',bestMetricName:'',bestDebut:null,bestDebutDate:'',bestDebutName:'',maxLeaderWeeks:0,leaderName:'',leaderDate:'',maxStreak:0,streakName:'',streakDate:'',maxWeeks:0,weeksName:'',weeksDate:'',maxArtistLeaderWeeks:0,artistLeaderName:'',artistLeaderDate:'',maxArtistNo1:0,artistNo1Name:'',artistNo1Date:'',maxSim:[0,0,0,0],simName:['','','',''],simDate:['','','','']});
const thresholds=[5,10,50,Infinity];
function recordPhrase(n,prev,who,date,description){
  if(!prev||n<prev)return '';
  const prior=date&&who?` The previous recorded mark was ${fmt(prev)}, set by ${who} on the chart dated ${dateFmt(date)}.`:'';
  return n>prev?`That sets a new archive record for ${description}.`+prior:`That matches the archive record for ${description}.`+(who&&date?` The mark was also reached by ${who} on ${dateFmt(date)}.`:'');
}
function leadText(r,c,old,adjacent,h,previousDate){
  const subject=credited(r,c);
  if(!previousDate)return subject+' opens the first available edition of '+c.title+' at No. 1, dated '+dateFmt(r.date)+'.';
  if(!old.weeks)return subject+' enters '+c.title+' at No. 1 on the chart dated '+dateFmt(r.date)+', its first appearance in the available archive.';
  if(adjacent&&old.lastRank===1&&old.last===previousDate)return subject+' remains at No. 1 on '+c.title+' for its '+ordinal(h.streak)+' consecutive week (chart dated '+dateFmt(r.date)+').';
  if(!adjacent)return subject+' leads '+c.title+' on the chart dated '+dateFmt(r.date)+', '+(h.number1===1?'reaching No. 1 for the first time in the archive.':'for its '+ordinal(h.number1)+' recorded week at No. 1.');
  if(old.number1)return subject+' returns to No. 1 on '+c.title+' (dated '+dateFmt(r.date)+') for its '+ordinal(h.number1)+' week at the summit.';
  return subject+' reaches No. 1 for the first time on '+c.title+' (dated '+dateFmt(r.date)+'), '+(old.last===previousDate?'rising from '+pos(old.lastRank)+'.':'returning to the ranking at its highest position to date.');
}
function evidenceForDate(all,date){
  const result=new Map();
  for(const [id,weeks] of Object.entries(all)){
    const rows=weeks.get(date);if(!rows)continue;
    const groups=new Map();
    for(const r of rows){if(!groups.has(r.artistKey))groups.set(r.artistKey,[]);groups.get(r.artistKey).push(r);}
    result.set(id,{rows,groups});
  }
  return result;
}
function crossContext(focus,c,id,week){
  const related=[];
  for(const [other,{groups}] of week){
    if(other===id)continue;
    const cfg=CONFIG[other], list=groups.get(focus.artistKey);if(!list?.length)continue;
    const same=cfg.kind===c.kind&&list.find(x=>x.key===focus.key);
    const best=same||list[0];
    if(best.rank>10)continue;
    // Same title on a component chart or the best representative song/album/artist.
    const label=cfg.kind==='Artist'?pos(best.rank)+' on '+cfg.title:nameOf(best,cfg)+' at '+pos(best.rank)+' on '+cfg.title;
    related.push({rank:best.rank,label,id:other,leader:best.rank===1});
  }
  related.sort((a,b)=>a.rank-b.rank);
  if(!related.length)return '';
  const top=related.slice(0,4);
  return 'Across the same dated charts, '+focus.artist+' '+(c.kind==='Artist'?'is represented by ':'also appears with ')+join(top.map(x=>x.label))+'.'+(top.filter(x=>x.leader).length>=2?' The simultaneous No. 1 placements make this a multi-chart leading week.':'');
}
function headline(r,c,old,h,adjacent,prevDate,extra){
  const title=credited(r,c);
  if(!prevDate)return title+' Leads the First '+c.title;
  if(!old.weeks)return title+' Debuts at No. 1 on '+c.title;
  if(h.number1===1)return title+' Reaches No. 1 on '+c.title;
  if(adjacent&&old.last===prevDate&&old.lastRank===1){
    if(extra)return title+' Leads '+c.title+' as '+extra;
    return title+' Spends Its '+ordinal(h.number1)+' Week at No. 1 on '+c.title;
  }
  return title+' Returns to No. 1 on '+c.title;
}
export function generateAll(all){
  const dateSet=[...new Set(Object.values(all).flatMap(w=>[...w.keys()]))].sort();
  const cross=new Map(dateSet.map(d=>[d,evidenceForDate(all,d)]));
  const output={};
  for(const [id, c] of Object.entries(CONFIG)){
    const history=new Map(), artists=new Map(), records=scoreRecords(), articles=[];
    let previousDate='',previousRows=[], previousLeader=null;
    for(const [date,rows] of all[id]){
      const adjacent=!!previousDate&&days(date,previousDate)===7;
      const prev=new Map(previousRows.map(r=>[r.key,r]));
      const precedingComplete=previousRows.length===c.size;
      const before=new Map(), after=new Map(), artistBefore=new Map(), artistCounts=new Map(), seen=new Set();
      for(const r of rows){
        if(seen.has(r.key))continue;seen.add(r.key);
        const old=history.get(r.key)||newHistory();before.set(r.key,{...old});
        const h={...old,weeks:old.weeks+1,peak:Math.min(old.peak,r.rank),number1:old.number1+(r.rank===1?1:0),
          streak:r.rank===1?(adjacent&&old.last===previousDate&&old.lastRank===1?old.streak+1:1):0,
          top5:old.top5+(r.rank<=5?1:0),top10:old.top10+(r.rank<=10?1:0),first:old.first||date,last:date,lastRank:r.rank,
          first1:old.first1||(r.rank===1?date:''),last1:r.rank===1?date:old.last1,
          maxMetric:r.metric!==null&&(old.maxMetric===null||r.metric>old.maxMetric)?r.metric:old.maxMetric,
          maxMetricDate:r.metric!==null&&(old.maxMetric===null||r.metric>old.maxMetric)?date:old.maxMetricDate,
          cert:r.cert&&r.cert!=='-'?r.cert:old.cert};
        history.set(r.key,h);after.set(r.key,h);
        let a=artists.get(r.artistKey);
        if(!a){a=newArtist();artists.set(r.artistKey,a);}
        if(!artistBefore.has(r.artistKey))artistBefore.set(r.artistKey,{entries:a.entries.size,top10:a.top10.size,top5:a.top5.size,number1:a.number1.size,leaderWeeks:a.leaderWeeks,lastLeader:a.lastLeader,maxCounts:[...a.maxCounts],maxCountDates:[...a.maxCountDates]});
        if(!artistCounts.has(r.artistKey))artistCounts.set(r.artistKey,{name:r.artist,rows:[],counts:[0,0,0,0]});
        const ac=artistCounts.get(r.artistKey);ac.rows.push(r);thresholds.forEach((t,i)=>{if(r.rank<=t)ac.counts[i]++;});
        a.entries.add(r.key);if(r.rank<=10)a.top10.add(r.key);if(r.rank<=5)a.top5.add(r.key);
        if(r.rank===1){a.number1.add(r.key);a.leaderWeeks++;a.lastLeader={name:r.name,date};}
      }
      const r=rows[0], old=before.get(r.key),h=after.get(r.key), a=artists.get(r.artistKey),ab=artistBefore.get(r.artistKey),p=prev.get(r.key);
      const firstWeek=!previousDate;
      const currentMax=Math.max(...rows.map(x=>x.metric??-Infinity));
      const currentDebuts=rows.filter(x=>!before.get(x.key)?.weeks&&x.metric!==null).sort((a,b)=>b.metric-a.metric||a.rank-b.rank);
      const bestOpening=currentDebuts[0];
      const paras=[leadText(r,c,old,adjacent,h,previousDate)];
      let editorialHeadline='';
      if(previousDate&&!adjacent)paras[0]+=' The preceding available edition is dated '+dateFmt(previousDate)+'; intervening weeks are not present in the source archive.';
      if(r.metric!==null){
        let line=nameOf(r,c)+(c.kind==='Artist'?' totals ':' posts ')+metric(r,c)+' for this edition.';
        if(adjacent&&p?.metric!==null&&p?.metric!==undefined&&p.metric>0){
          const change=pct(r.metric,p.metric);
          line+=' '+(change===0?'The figure is unchanged from the preceding week.':'The figure '+(change>0?'rises':'falls')+' '+fmt(Math.abs(change))+'% from '+metric(p,c)+' a week earlier.');
        }
        if(c.metric==='Points'){
          const components=[];if(r.sales!==null)components.push(fmt(r.sales)+' in sales');if(r.streams!==null)components.push(fmt(r.streams)+' streams');if(r.airplay!==null)components.push(fmt(r.airplay)+' in airplay');
          if(components.length)line+=' Its chart components include '+join(components)+'.';
        }else if(c.metric==='Units'&&r.sales!==null&&r.streams!==null){line+=' The source also reports '+fmt(r.sales)+' in sales and '+fmt(r.streams)+' in streaming.';}
        if(!firstWeek&&r.metric>0&&records.bestMetric!==null&&r.metric>=records.bestMetric&&r.metric===currentMax){
          line+=' '+recordPhrase(r.metric,records.bestMetric,records.bestMetricName,records.bestMetricDate,'a weekly '+c.label+' figure on '+c.title);
          if(r.metric>records.bestMetric)editorialHeadline=credited(r,c)+' Sets a New '+c.title+' Weekly '+c.metric+' Record';
        }
        if(!firstWeek&&!old.weeks&&r.metric>0&&records.bestDebut!==null&&r.metric>=records.bestDebut&&r===bestOpening){
          line+=' '+recordPhrase(r.metric,records.bestDebut,records.bestDebutName,records.bestDebutDate,'a first-appearance '+c.label+' figure');
          if(r.metric>records.bestDebut&&!editorialHeadline)editorialHeadline=credited(r,c)+' Sets a New '+c.title+' Debut Record';
        }
        paras.push(line);
      }
      if(!firstWeek){
        let line='';
        if(h.number1>1)line=nameOf(r,c)+' has now spent '+h.number1+' of its '+h.weeks+' archived '+plural(h.weeks,'week')+' at No. 1, having first led on '+dateFmt(h.first1)+'.';
        else if(old.weeks)line=nameOf(r,c)+' first appeared on '+dateFmt(h.first)+' and reaches the summit in its '+ordinal(h.weeks)+' recorded chart week.';
        if(c.kind!=='Artist'&&h.number1===1){
          line+=(line?' ':'')+r.artist+' earns '+(a.number1.size===1?'a first':('its '+ordinal(a.number1.size)))+' distinct No. 1 '+c.kind.toLowerCase()+' in the '+c.title+' archive.';
          if(ab.lastLeader)line+=' The artist’s previous leader was '+q(ab.lastLeader.name)+', most recently atop the list on '+dateFmt(ab.lastLeader.date)+'.';
        }
        if(c.kind==='Artist'&&h.number1>1)line+=(line?' ':'')+r.artist+' has logged '+h.weeks+' archived appearances, including '+h.top10+' in the top 10.';
        if(c.kind!=='Artist'&&a.leaderWeeks>1)line+=(line?' ':'')+r.artist+' has accumulated '+a.leaderWeeks+' recorded weeks at the top across '+a.number1.size+' distinct '+plural(a.number1.size,c.kind.toLowerCase())+'.';
        if(!adjacent&&h.streak>1)throw Error('Invalid streak across missing chart week');
        if(h.number1>=records.maxLeaderWeeks&&records.maxLeaderWeeks>=5){
          const rec=recordPhrase(h.number1,records.maxLeaderWeeks,records.leaderName,records.leaderDate,'weeks at No. 1 by a single '+c.kind.toLowerCase());
          if(rec){line+=(line?' ':'')+rec;if(h.number1>records.maxLeaderWeeks)editorialHeadline=credited(r,c)+' Extends the '+c.title+' No. 1 Record to '+h.number1+' Weeks';}
        }else if(milestones.includes(h.number1)){line+=(line?' ':'')+'The run passes a notable leadership milestone: '+h.number1+' recorded weeks at No. 1.';}
        if(h.streak>=records.maxStreak&&records.maxStreak>=5&&h.streak!==h.number1){const rec=recordPhrase(h.streak,records.maxStreak,records.streakName,records.streakDate,'consecutive weeks at No. 1');if(rec)line+=' '+rec;}
        if(c.kind!=='Artist'&&a.leaderWeeks>=records.maxArtistLeaderWeeks&&records.maxArtistLeaderWeeks>=10){const rec=recordPhrase(a.leaderWeeks,records.maxArtistLeaderWeeks,records.artistLeaderName,records.artistLeaderDate,'cumulative No. 1 weeks by an artist');if(rec){line+=' '+rec;if(a.leaderWeeks>records.maxArtistLeaderWeeks&&a.leaderWeeks%5===0)editorialHeadline=r.artist+' Reaches a Record '+a.leaderWeeks+' Weeks at No. 1 on '+c.title;}}
        if(line)paras.push(line);
      }
      if(adjacent&&previousLeader&&previousLeader.key!==r.key){
        const fallen=rows.find(x=>x.key===previousLeader.key), former=history.get(previousLeader.key), prior=before.get(previousLeader.key);
        paras.push(credited(previousLeader,c)+(fallen?' moves from No. 1 to '+pos(fallen.rank):' leaves the published ranking')+' after '+(prior?.streak||former?.streak||1)+' '+plural(prior?.streak||former?.streak||1,'week')+' at No. 1 in its preceding consecutive run.');
      }
      // New top 10s, new peaks, biggest gains, and first/re-entry distinctions.
      const highlights=[];
      for(const x of rows.slice(1)){
        const b=before.get(x.key),n=after.get(x.key);if(!b||!n)continue;
        const prior=prev.get(x.key), gain=adjacent&&prior?prior.rank-x.rank:0;
        if(!b.weeks&&x.rank<=10)highlights.push({weight:80+(11-x.rank),x,text:credited(x,c)+' makes its first archived appearance at '+pos(x.rank)+(x.metric!==null?' with '+metric(x,c):'')+'.'});
        else if(b.weeks&&b.peak>10&&x.rank<=10)highlights.push({weight:85+(11-x.rank),x,text:credited(x,c)+' reaches the top 10 for the first time, '+(adjacent&&prior?'climbing from '+pos(prior.rank)+' to ':'at ')+pos(x.rank)+' in its '+ordinal(n.weeks)+' archived week.'});
        else if(b.weeks&&x.rank<b.peak&&x.rank<=10)highlights.push({weight:73+(11-x.rank)*2+Math.min(gain,15),x,text:credited(x,c)+' '+(adjacent&&prior&&gain>0?'climbs from '+pos(prior.rank)+' to ':'reaches ')+pos(x.rank)+', a new peak after previously reaching '+pos(b.peak)+'.'});
        else if(adjacent&&precedingComplete&&!prior&&b.weeks&&x.rank<=10)highlights.push({weight:64+(11-x.rank),x,text:credited(x,c)+' returns at '+pos(x.rank)+', having previously peaked at '+pos(b.peak)+'.'});
        else if(gain>=10)highlights.push({weight:Math.min(68,35+gain)+(x.rank<=10?10:0),x,text:credited(x,c)+' jumps '+gain+' places from '+pos(prior.rank)+' to '+pos(x.rank)+(x.rank<b.peak?', a new chart peak':'')+'.'});
        if(b.weeks&&milestones.includes(n.weeks))highlights.push({weight:45+Math.min(n.weeks,500)/20+(x.rank<=10?10:0),x,text:credited(x,c)+' marks its '+ordinal(n.weeks)+' appearance, with a career chart peak of '+pos(n.peak)+'.'});
        if(b.weeks&&n.cert&&b.cert!==n.cert&&['hot100','top100Albums'].includes(id))highlights.push({weight:60,x,text:credited(x,c)+' is listed with a '+n.cert+' certification in this edition.'});
      }
      if(!firstWeek&&bestOpening&&bestOpening.key!==r.key&&records.bestDebut!==null&&bestOpening.metric>0&&bestOpening.metric>=records.bestDebut){
        highlights.push({weight:110,x:bestOpening,text:credited(bestOpening,c)+' enters at '+pos(bestOpening.rank)+' with '+metric(bestOpening,c)+'. '+recordPhrase(bestOpening.metric,records.bestDebut,records.bestDebutName,records.bestDebutDate,'a debut '+c.label+' figure')});
      }
      highlights.sort((x,y)=>y.weight-x.weight||x.x.rank-y.x.rank);
      const selected=[];for(const x of highlights){if(!selected.some(y=>y.x.key===x.x.key)){selected.push(x);if(selected.length===3)break;}}
      if(selected.length)paras.push(selected.map(x=>x.text).join(' '));
      // Artist catalog breadth, career thresholds and concurrent entries.
      const careerEvents=[];
      if(!firstWeek&&c.kind!=='Artist'){
        for(const [k, ac] of artistCounts){const art=artists.get(k), b=artistBefore.get(k);
          for(const [field,label] of [['entries','charted '+plural(art.entries.size,c.kind.toLowerCase())],['top10','top 10 '+plural(art.top10.size,c.kind.toLowerCase())],['number1','No. 1 '+plural(art.number1.size,c.kind.toLowerCase())]]){
            const n=art[field].size,previous=b[field],mark=careerMarks.filter(m=>previous<m&&n>=m).at(-1);
            if(mark)careerEvents.push({weight:field==='number1'?100:field==='top10'?80:65,text:ac.name+' reaches '+n+' distinct '+label+' in the archive'+(n>mark?', crossing the '+mark+'-title milestone':'')+'.'});
          }
          for(let i=0;i<thresholds.length;i++){
            if(i===2&&c.size<=50)continue;
            const count=ac.counts[i], min=[2,3,5,5][i],klabel=i===3?'the full chart':'the top '+thresholds[i];
            if(count<min)continue;
            if(count>records.maxSim[i]&&records.maxSim[i]>=min){
              careerEvents.push({weight:98+i,text:ac.name+' places '+count+' '+plural(count,c.kind.toLowerCase())+' in '+klabel+' simultaneously, setting a new archive record (previous: '+records.maxSim[i]+' by '+records.simName[i]+' on '+dateFmt(records.simDate[i])+').'});
            }else if(count> b.maxCounts[i]&&b.maxCounts[i]>=min){
              careerEvents.push({weight:55+i,text:ac.name+' places '+count+' '+plural(count,c.kind.toLowerCase())+' in '+klabel+', a personal best, up from a previous high of '+b.maxCounts[i]+'.'});
            }
          }
        }
      }
      if(!firstWeek&&milestones.includes(h.weeks))careerEvents.push({weight:84,text:credited(r,c)+' reaches '+h.weeks+' recorded chart appearances.'});
      if(!firstWeek&&h.weeks>records.maxWeeks&&records.maxWeeks>=20)careerEvents.push({weight:92,text:credited(r,c)+' sets an archive longevity record with '+h.weeks+' chart appearances, surpassing '+records.maxWeeks+' by '+records.weeksName+' (recorded '+dateFmt(records.weeksDate)+').'});
      careerEvents.sort((x,y)=>y.weight-x.weight);
      if(careerEvents.length)paras.push(careerEvents.slice(0,2).map(x=>x.text).join(' '));
      const crossLine=crossContext(r,c,id,cross.get(date));if(crossLine)paras.push(crossLine);
      // Give the reader a full top 10 with exact positions, not just the leader.
      const top=rows.filter(x=>x.rank>=2&&x.rank<=10);
      if(top.length){
        const topList=top.map(x=>credited(x,c)+' ('+pos(x.rank)+')');
        paras.push('Elsewhere in the top 10, the ranking includes '+join(topList.slice(0,4))+'.'+(topList.length>4?' Completing the top 10 are '+join(topList.slice(4))+'.':''));
      }
      const debutCount=rows.filter(x=>before.get(x.key)?.weeks===0).length,returnCount=adjacent&&precedingComplete?rows.filter(x=>before.get(x.key)?.weeks>0&&!prev.has(x.key)).length:0;
      if(!firstWeek&&rows.length>1&&(debutCount||returnCount))paras.push('Across the '+rows.length+' published positions, '+debutCount+' '+plural(debutCount,'entry')+' '+(debutCount===1?'makes':'make')+' a first archived appearance'+(adjacent&&precedingComplete&&returnCount?' and '+returnCount+' '+plural(returnCount,'entry')+' '+(returnCount===1?'returns':'return')+' after missing the preceding edition':'')+'.');
      if(rows.length<c.size)paras.push('Archive note: '+rows.length+' of '+c.size+' ranked positions are available for this edition; the report covers the published rows only.');
      const standout=selected[0]?.x;let extra='';
      if(standout&&selected[0].weight>=80&&standout.rank<=10){const b=before.get(standout.key);extra=credited(standout,c)+(b.weeks>0&&b.peak>10?' Enters the Top 10':!b.weeks?' Debuts at '+pos(standout.rank):' Reaches '+pos(standout.rank));}
      const title=editorialHeadline||headline(r,c,old,h,adjacent,previousDate,extra);
      let subtitle=(c.kind==='Artist'?r.name:q(r.name))+(h.number1===1?' claims its first archived No. 1': ' logs its '+ordinal(h.number1)+' recorded week at No. 1')+(r.metric!==null?' with '+metric(r,c):'')+'.';
      if(selected[0])subtitle+=' '+selected[0].text;
      articles.push({key:Number(date.replace(/-/g,''))*100+c.code,date:dateDisplay(date),title,subtitle,artist:r.artist,image:'',chartLink:'/chart/'+c.slug+'/'+date,text:paras.join('\n\n'),source:'Daegon Charts weekly archive',editorialVersion:3});
      // Update records only after writing, so comparisons never see future editions.
      for(const x of rows){
        const b=before.get(x.key),n=after.get(x.key);if(!b||!n)continue;
        const who=credited(x,c);
        if(x.metric!==null&&(records.bestMetric===null||x.metric>records.bestMetric)){records.bestMetric=x.metric;records.bestMetricDate=date;records.bestMetricName=who;}
        if(!b.weeks&&x.metric!==null&&(records.bestDebut===null||x.metric>records.bestDebut)){records.bestDebut=x.metric;records.bestDebutDate=date;records.bestDebutName=who;}
        if(n.weeks>records.maxWeeks){records.maxWeeks=n.weeks;records.weeksName=who;records.weeksDate=date;}
        if(n.number1>records.maxLeaderWeeks){records.maxLeaderWeeks=n.number1;records.leaderName=who;records.leaderDate=date;}
        if(n.streak>records.maxStreak){records.maxStreak=n.streak;records.streakName=who;records.streakDate=date;}
      }
      for(const [k,ac] of artistCounts){
        const art=artists.get(k);
        for(let i=0;i<thresholds.length;i++){
          if(ac.counts[i]>art.maxCounts[i]){art.maxCounts[i]=ac.counts[i];art.maxCountDates[i]=date;}
          if(ac.counts[i]>records.maxSim[i]){records.maxSim[i]=ac.counts[i];records.simName[i]=ac.name;records.simDate[i]=date;}
        }
        if(art.leaderWeeks>records.maxArtistLeaderWeeks){records.maxArtistLeaderWeeks=art.leaderWeeks;records.artistLeaderName=ac.name;records.artistLeaderDate=date;}
        if(art.number1.size>records.maxArtistNo1){records.maxArtistNo1=art.number1.size;records.artistNo1Name=ac.name;records.artistNo1Date=date;}
      }
      previousDate=date;previousRows=rows;previousLeader=r;
    }
    output[id]=articles.reverse();
  }
  return output;
}
async function download(id,c){
  if(process.env.INPUT_DIR)return fs.readFile(path.join(process.env.INPUT_DIR,id+'.csv'),'utf8');
  let error;
  for(let n=0;n<3;n++){
    try{const response=await fetch(BASE+c.gid,{signal:AbortSignal.timeout(90000),headers:{'User-Agent':'DaegonChartsEditorial/3.0'}});
      if(!response.ok)throw Error('HTTP '+response.status);
      return await response.text();
    }catch(e){error=e;if(n<2)await new Promise(r=>setTimeout(r,(n+1)*3000));}
  }
  throw Error(c.title+': '+error);
}
export async function main(){
  const dir=process.env.OUTPUT_DIR||'data',manifestPath=path.join(dir,'chart-beat-editorial.json');
  let old;try{old=JSON.parse(await fs.readFile(manifestPath,'utf8'));}catch{}
  const raw=await Promise.all(Object.entries(CONFIG).map(async ([id,c])=>[id,await download(id,c)]));
  const hash=createHash('sha256').update(raw.map(([id,txt])=>id+'\0'+txt).join('\0')).digest('hex');
  if(old?.version===3&&old?.sourceHash===hash&&old?.generatorVersion===3){
    console.log('No new source data. Chart Beat is already current.');return;
  }
  const all=Object.fromEntries(raw.map(([id,txt])=>[id,parseChart(txt,CONFIG[id])]));
  // Prevent partial latest updates and accidental truncation of the archive.
  for(const [id,weeks] of Object.entries(all)){
    const dates=[...weeks.keys()],latest=dates.at(-1),complete=weeks.get(latest);
    if(complete.length!==CONFIG[id].size||complete.some((r,i)=>r.rank!==i+1))throw Error(id+': newest edition '+latest+' is incomplete; publication deferred');
    if(old?.coverage?.[id]&&(dates.length<old.coverage[id].count||latest<old.coverage[id].latest))throw Error(id+': source archive unexpectedly shrank; publication deferred');
  }
  const latestDates=Object.values(all).map(w=>[...w.keys()].at(-1));
  if(new Set(latestDates).size!==1)throw Error('The eight newest editions do not share one chart date; waiting for the complete update');
  const postMap=generateAll(all),manifest={version:3,generatorVersion:3,sourceHash:hash,posts:{},archives:{},coverage:{}};
  const archiveDir=path.join(dir,'chart-beat');await fs.mkdir(archiveDir,{recursive:true});
  for(const [id,posts] of Object.entries(postMap)){
    const dates=[...all[id].keys()];
    manifest.posts[id]=posts.slice(0,3);
    manifest.archives[id]='/data/chart-beat/'+id+'.json';
    manifest.coverage[id]={count:posts.length,first:dates[0],latest:dates.at(-1)};
    await fs.writeFile(path.join(archiveDir,id+'.json'),JSON.stringify(posts)+'\n');
    console.log(id+': '+posts.length+' editions ('+dates[0]+' to '+dates.at(-1)+') | '+posts[0].title);
  }
  // Manifest last: visitors never see a pointer to an archive not yet written.
  await fs.writeFile(manifestPath,JSON.stringify(manifest,null,2)+'\n');
  console.log('Total '+Object.values(postMap).reduce((n,p)=>n+p.length,0)+' articles.');
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)main().catch(e=>{console.error(e);process.exitCode=1;});
