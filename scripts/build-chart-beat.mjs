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

// Social sharing image (og:image), 1200x630, Daegon identity. The PNG is
// embedded as base64 because the publishing route used for this repository
// only carries UTF-8 text; the workflow commits the decoded file under
// data/chart-beat/, which is the path it already publishes. Regenerate the
// artwork and replace this block to update the image.
const OG_IMAGE_PNG_BASE64=[
  'iVBORw0KGgoAAAANSUhEUgAABLAAAAJ2CAIAAADAIuwLAACHW0lEQVR42u3dd3QU1eP38dmWXmkpBEIaPfTee2+hN0VRVEREKYr6',
  'tStWLChNEMSCoIgK0nvvvYZOCBCSQHrd9vyR37OOm2Szyc4mW96vw/GYzWZ29s7d2fuZe+demX6qAAAAAABwQnKKAAAAAAAIhAAA',
  'AAAAAiEAAAAAgEAIAAAAACAQAgAAAAAIhAAAAAAAAiEAAAAAgEAIAAAAACAQAgAAAAAIhAAAAAAAAiEAAAAAgEAIAAAAACAQAgAA',
  'AAAIhAAAAACAciLz9PSkFAAAAADACdFDCAAAAAAEQgAAAAAAgRAAAAAAQCAEAAAAABAIAQAAAAAEQgAAAAAAgRAAAAAAQCAEAAAA',
  'ABAIAQAAAAAEQgAAAAAAgRAAAAAAQCAEAAAAABAIAQAAAAAEQgAAAAAAgRAAAAAAQCAEAAAAABAIAQAAAAAEQgAAAAAAgRAAAAAA',
  'QCAEAAAAABAIAQAAAAAEQgAAAAAAgRAAAAAAQCAEAAAAAAIhAAAAAIBACAAAAAAgEAIAAAAACIQAAAAAAAIhAAAAAIBACAAAAAAg',
  'EAIAAAAACIQAAAAAAAIhAAAAAIBACAAAAAAgEAIAAAAACIQAAAAAAAIhAAAAAIBACAAAAAAgEAIAAAAACIQAAAAAAAIhAAAAAIBA',
  'CAAAAAAgEAIAAAAACIQAAAAAAAIhAAAAAIBACAAAAAAgEAIAAAAAgZAiAAAAAAACIQAAAACAQAgAAAAAIBACAAAAAAiEAAAAAAAC',
  'IQAAAACAQAgAAAAAIBACAAAAAAiEAAAAAAACIQAAAACAQAgAAAAAIBACAAAAAAiEAAAAAAACIQAAAACAQAgAAAAAIBACAAAAAAiE',
  'AAAAAABpKJ35zWdOzKIGFOa1zJNCAAAAAJwBPYQAAAAAQCAEAAAAABAIAQAAAAAEQgAAAAAAgRAAAAAAQCAEAAAAABAIAQAAAAAE',
  'QgAAAAAAgRAAAAAAQCAEAAAAABAIAQAAAAAEQgAAAAAAgRAAAAAAQCAEAAAAABAIAQAAAAAEQgAAAAAAgRAAAAAAQCAEAAAAABAI',
  'AQAAAAAEQgAAAAAAgRAAAAAAQCAEAAAAABAIAQAAAAAEQgAAAAAgEAIAAAAACIQAAAAAAAIhAAAAAMCBKSkCCXkt8yzLMZALbgp9',
  'FTehuqcuwkfftLKubYC2QSWdjAIFAAAAQCB0bBqdkKmTZaqFWxmKAwnCj4IgCEKQhz4mTDOxjqaun44iAgAAAGANDBm1UfezZQsu',
  'qFqsdR+xze3sIw4TAAAAAAKh89l0R9Hhb/eZh12yNBQGAAAAAAKhk9HphUUXVR3+dr+cyvECAAAAQCB0PlfT5N3+cTuQoKAoAAAA',
  'ABAInU56vixmq9uRRDIhAAAAAAKh88nWCCO3u97OZE0KAAAAAARC5/MwV/bkbjetnpIAAAAAQCB0PkcT5QsvqigHAAAAAJZgYfry',
  '9kXb/MG1/l1BQqsXMvJlNzJkhx8o1t5U3swwdyzohydVYyM1lVzpKAQAAABQRvQQljcfF32A+7//gj30dfx0fWto322Rf2Z49ned',
  '8vzNy3gZatmCC3QSAgAAACAQOsbBkAljIzUHBueEeevMef7Sy0q1jmIDAAAAQCB0FDW99H/3zvNxKbmfMDlXtuseS1AAAAAAIBA6',
  'kHAf3Xst8s155sY4AiEAAAAAAqFjmVBbE+BecifhwQcEQgAAAAAEQseikgvDwjUlPu1SijxXS2kBAAAAIBA6lk5BJUc9vSDcTOcg',
  'AgAAACAQOpb6fmatP5GQI6OsAAAAABAIHUqAh1lrSqTlEwgBAAAAEAgdi5t588Xkcw8hAAAAAAKhgzFz0XklxxAAAAAAgdDBJOea',
  'NRbUW6WnrAAAAAAQCB3KtTSzjk41dwIhAAAAAAKhYzFz0flwHwIhAAAAAAKhY/nzVsmBsKaXniGjAAAAAAiEDmVDnOJSSslHp3U1',
  '5hgFAAAAQCB0IGn5slcOu5rzzF4hBEIAAAAABEJHkamWjdzuejuz5ClG3RTCgFACIQAAAIAyUlIENuVAguKFAy5XzZtfdES4hhsI',
  'AQAAABAI7UZ6vuxBzr+9f3q9kKOV3cmUnUiWr7+tPJpobp+tQiZMb6SmPAEAAAAQCO3G9EMu0w+5WL6diXXVUb46yhMAAABAmXEP',
  'oV0K8dS/25zuQQAAAAAEQiejkgsruub5uHD3IAAAAAACoTORCcKCDnksPwgAAACAQOhcFDJhQce8MZEaigIAAACA5ZhUxm74ueqX',
  'dc5jJXoAAAAABELn0jNE+037vBBP7hsEAAAAQCB0GtGVdG82y+9Xk45BAAAAAARC5+CpFPrU0DxRR9MlWCujOAAAAAAQCB2STBBc',
  'FYKfqz7IQ1/LWxddSdemmq5VNa2bgrIBAAAAQCC0E5kTsygEAAAAAPaCZScAAAAAgEAIAAAAACAQAgAAAAAIhAAAAAAAAiEAAAAA',
  'gEAIAAAAACAQAgAAAAAIhAAAAAAAAiEAAAAAgEAIAAAAACAQAgAAAAAIhAAAAAAAAiEAAAAAgEAIAAAAACAQAgAAAAAIhAAAAAAA',
  'AiEAAAAAgEAIAAAAACAQAgAAAAAIhAAAAAAAAiEAAAAAgEAIAAAAACAQAgAAAAAEQRAEmaenJ6UAAAAAAE6IHkIAAAAAIBACAAAA',
  'AAiEAAAAAAACIQAAAACAQAgAAAAAIBACAAAAAAiEAAAAAAACIQAAAACAQAgAAAAAIBACAAAAAAiEAAAAAAACIQAAAACAQAgAAAAA',
  'IBACAAAAAAiEAAAAAAACIQAAAACAQAgAAAAAIBACAAAAAAiEAAAAAAACIQAAAACAQAgAAAAAIBACAAAAAAiEAAAAAAACIQAAAAAQ',
  'CAEAAAAABEIAAAAAAIEQAAAAAEAgBAAAAAAQCAEAAAAABEIAAAAAAIEQAAAAAEAgBAAAAAAQCAEAAAAABEIAAAAAAIEQAAAAAEAg',
  'BAAAAAAQCAEAAAAABEIAAAAAAIEQAAAAAEAgBAAAAAAQCAEAAAAABEIAAAAAAIEQAAAAAEAgBAAAAAAQCAEAAAAABEIAAAAAAIEQ',
  'AAAAAAiEFAEAAAAAEAgBAAAAAARCAAAAAACBEAAAAABAIAQAAAAAEAgBAAAAAARCAAAAAACBEAAAAABAIAQAAAAAEAgBAAAAAARC',
  'AAAAAACBEAAAAABAIAQAAAAAEAgBAAAAAARCAAAAAACBEAAAAABAIAQAAAAAEAgBAAAAAARCAAAAAACBEAAAAABAIAQAAAAAEAgB',
  'AAAAAARCAAAAAACBEAAAAAAIhAAAAAAAAiEAAAAAgEAIAAAAACAQAgAAAAAIhAAAAAAAAiEAAAAAgEAIAAAAACAQAgAAAAAIhAAA',
  'AAAAAiEAAAAAgEAIAAAAACAQAgAAAAAIhAAAAAAAAiEAAAAAgEAIAAAAACAQAgAAAAAIhAAAAAAAAiEAAAAAgEAIAAAAACAQAgAA',
  'AAAIhAAAAAAAAiEAAAAAgEAIAAAAAM5OSREAKFFgYEDDBg2iIiNCQ0NDQqoHBAT4+/l5+3h7engolUq5XJ6vVqvz8zMzs1JTU5OS',
  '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',
  'mUwWM3gQx7TUZ3Yfn6lTnne89xUzeJCrq2tp/+rN/72uUDjaV/3L01605TtsFQrFtKkvOPanrHFlXUyYQ/UqVHHTs36dNQwK1VZI',
  '0pYJ5bfQhb3zUAqtqjn1qNEOgToJ74VOzZO9sN+1wW8erx912XRHcTNDnqURdHohXyck5siOJ8mXXlaO3O7W8HeP365LPEM+dZ5A',
  'iH99+P570ua34eU7v6jY0KExHNDSeuaZp318vK208YsXLy1Y9N3Tz0zu0r1X3QaNQ0IjAquH1gyLataiTcywkW+9/d6Wrdtyc3Ot',
  '8dJeXl5du3YuXau9UXSvng64fom3t9dztr1U/cgRw0OqV3fgT9msxg44Nun5Bgy4kt6oiovZzDVqvjbVnLpnqXlVyfLwnUxZx3Vu',
  'P1xRakvqn47Pkk3c4zrjsJR3QAxgYdUyYeFSx1SjRsikpyd+8+0CSbZWtWqVjh3aV9R7adwoOiI8/PqNGxxWM3l4eJRtaKVpWq32',
  '11W/Lf5uSeyVq4V/m5ubG3/3bvzduwcOHlr03RJvb6/hw4a+8Pxkyec47d61y+bNW81//ssvvWi9oj577tzu3XtPnT5z7dq1xKTk',
  'rMxMjVbr5uZWpUrl0Jo1G9Sv3759265dOlvpfr+nnnzim28XZGZm2mY9VKmUU55/7rU33nTIT1ktb/2gUGs1tW9myLbcUR5OlF9O',
  'ld/PlmXkyzR6wUOpD/TQ1/HVt66m7VNDa6VhUQ38dU2r6E4lc7FYMtXc9V2CK6yF2rSKLtJXdy2NA1qyhs69snkDiU4pWr0warvb',
  'zYxSVLnFF1VB7vqZEl1iq++vC3DXP8hh3lgCYQWZ8OTTmzZvKe63CoXCw8O9UqVKIdWr164d1bRJkw4d2ln18vnUF57/YcWPGRkS',
  'NBaHDB5UsSPuhsYM/mzul9QxM40YNlTywYTnzp+fMvWly5djzXx+Rkbm8h9+/OWXX6c8/9yMGS9LuBBiu3ZtzX9yzZo1+vTuZaVs',
  'vGjxd1euXiv82+zs7Li47Li4O/v2H1j03RJfH5/x48e+8PxzlStXlnY3fHy8x44Z9d2S7222Ko4fN+ared88eJDoeJ+yp+taZZ76',
  'vfcVH59W7buvKHxhPVMtu5Ymu5YmbIhTvHVcaFFVN6txfn8rXAsfHaE5lewiQCLDwjQVuyrJyHDtnFM2HQjH7HBbf7vkNoZMEDxU',
  '+ppe+lZVdcPCNN2knhc0zNupA2GYtzS3m667pTz7qNT1bc4pl5gwrVQzNrcO0K67RcAhENokrVabkZGZkZF5+3bcgYOHlgs/CoLQ',
  'KDr6sfFjRo4Y7u7uLvkr+vn6PvnEhHnfzJcgjw2p4Kk+Y2w7EJq+FlD+Hn98nLQb/Hvd+hdefDkvr9RLV+er1V9+/c3hI0dX/rzC',
  '09NTkp2JjIjw9vYy80rHxCcmyOUSt4QuX459bsrUixcvmfn8tPT0+QsWrVy56tNP5gweNFDanXliwmNLli7T62103ghXV9fJzz37',
  'zrvvO9j5XCUXxks9J2GWRnjpoOuv18z9Uj6eJB+13a1niHZBhzxpJw4ZXEvz6hECoWQqfKrPEeGaOadUDlCSekHIUssupcgupchX',
  'XFE2r6Jb0DGvgXRd5YGFPkdey6T52sqcmFWeyblsqrlLcxrZfb8se5ivE74+p5rXPk+SfWhWWbfuFuee0mEUQUU6e+7crFdfb96q',
  '3Q8rfrJGk+7piU+qVJZm/lq1Qps3b1axBRUZEdEoOpoKY4769etFN2wo4QbX/LH22ckvlCENGhw6fOTZyZLNLyKTyWrXNmuFeqVS',
  'KfkyjNt37OzTf5D5adAgJTV10rPPf/rZXMk/Gq1atrDlCvnE4+MrVarkYJ+y7tW1VdykPGM/zJX13uBufho02Bav6PC3+0lJR3iG',
  'eOobME2fRMK8da0q+s60KF9dk8oOeEBPJMu7rXc/kCBZQPJzceoZWX0kevtJZZ1A4I+bCrVE9bQeZzACoT1KTk5+Zfbrg2OGJyQ8',
  'kHbLgYEBffv0sXAjli8/eOvWbcvfy9ChQ6gq5pB2UtbDR46+9PJMnc7Sc+vWbdtXrf5dsjZWrVrmPK1Txw5Vq1aRNg0+8eTT2dnZ',
  'Zd7C5198JXkmHDFimC1XSA8Pj2efedrBPmXSzmKXpZYN2Ox2+mEZv44f5Mj6b3I781DKb/PeNZiVQRqjIiwtyVLdi1UcR508Nksj',
  'PL7LNT1fmiG5bs697ISLRKeQyq5l/MO0fNnJZGmOQZQvq62UGkNGbcXhI0d79e3/688/NmhQX8LNjh0zat36fyo2iX39zbczpr9k',
  '4Q2TMUMGvff+h5YnE4fXt28fqTaVnp7x3OQX8tXS3Of92dwvRo4YJskAzuDgIHOeNmjgAAkL9vLl2EnPPm95aXz+xVfh4WHDhw2V',
  'asf69+3z6uw3tFrbbcE/PfHJBQsWpaWnO8i3plzoEyJlaT+91/XcI4s+Fxlq2YhtbkdicvxdpWkGtQ3QCoJKgA0ksc/PqGY3ya/h',
  'ZdGRHR6u+d8xF50jNpIf5MiWxyqnRUvwPeXkGUKnFyS5L7pNNe3y2DKGixcOuARKMXJVTVOx9OghtCEJCQ+GDh9V5DQVZda5U0dL',
  'prJoFB0dFRlp0RlWr9+2fUeppoUsUlBgYJvWragkptWqFVo7KlKqrc35+JN79+9LtbU7d+IPHDgoyaYq+fuXfGqTy/v2kWw6mfz8',
  '/EnPTs7KkuY+kFmvvi5Jt3mBypUrt2zR3Jarpbe3lzWmva0oLapq/Vwlazr+fFUpyU1B97JlM6Wbur1NNR0z9FmuSWVdbV+LWqZ6',
  'Qdh8R7EhztJr98Ee+nYBDtvru/GONN1Kuc7dL56tkeZDHxOmKfP1i0sp8l33FJb/25+gEEAgtGspqaljxz+empYm1QYVCkXvXmVf',
  'hM3y7sETJ04mJiZt3LRZgrNMzGBqSEn5v5NUm4qLu/PTz79Iu3s7du6SZDte3l4lPqdxo2h/M3KjmeZ9u6DIxTbKJisra/br/5Ow',
  'YLt27WLjNfOZZ56WalahCtc1SLKLz1ka4a3jkqW4364rpRo46u+qr+XNNXZLWd49eDRR/iBHtk6KSwYjHHdBwsup0lT7lDynvgzy',
  'SJr5XAQPpbCqe26gB4M27QxDRm1OXNydmbNmL/1uoVQb7Nmj+8pfV5flaoFcHjPE0hvStm7fIQjCocNHHj16ZOHcEoMGDnj9jTfV',
  'apbZLVbbNq2l2tTiJUslL+pjJ04mJSVbvp2cnJwSn9OpU0fJviYfPZq/YJG0RbFz1+79Bw52aN9OogsBHT/6+FNbrpn+fn4Tn5wg',
  '1cqoFatdoGT9CMtjVYnSLZalF4T5F1TfdZKmWdewkv5mhtUL89fuuYKDksskuNd08x2lIAgHEhQPc2WVLZvHaGiYduZhxxxKlypR',
  'kEvIdupAeD9bVtNLmhTXuLLuxNCchReVf95UXkqV68iGBEKUzbr1/+zYObJ7t66SbK19+3ZyubwMd9+1a9smKDDQwlfftGmzIAha',
  'rXbrth2jR42wsE3ZtUuXrdu2U0OKI9XQwXy1es0ff0q+e8eOHW/QqGn5FEXrVi2l2tT3y1dINVhUbN4386UKhNENG7q7u5uTkyvQ',
  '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',
  'azfdcbpjPT5KE+WrH7LFNUPN4hNll5gjW3Vdueq6UhAEuUwI8dRX99QFeuirueuruemruv/f/1Rz11d113uWY+BoVVW3iMNDIHQY',
  'w4fGSLWpS5cumX6CJIu8y+XyS+crIEUMjRlSsYHwrbff23/gYMU3Va9ckWpTfXv3+nret3acjUu6AmK+wYMGLv/BWvOmDB48SKpN',
  'Xbl6rQILfMWKnyY/OykkxO6nIyrR+UeSBcJ+NbWvHZV+D9sGSNPdk82oC7NJssi7XCbcGptdATsfoXHCQCgIQutq2pXd82K2umkY',
  'XSgFnV6Iy5TFZRZblzyVQkEyDHDXV3XTV3XXh3jq6vvrmlTWuUpdARtX5qASCB2Fj4/3qJEjpNqa6YUBvb29evXsYb9l1ad3Tw8P',
  'j/Kfc9/gdlzc+QsXKrwcbty4kZeX5+rqavmmmjVrWjsqsmIzhiXOnZfscLRt09pKo0aVSuXYMaOke8vnK7DA89Xqjz+d++28Lx3+',
  'zJyUK7uXLQuWYtGICB9d8yq6E8lSjmsK99HV9pWmJVQ+PSdjdrhZvsz6wFDtr91zK6pKeKv0fWrYcXruV1PjqXTNcsr83zVY+0pj',
  '9ZxTKtqc5SBLI9zMkN0sNOreUyn0q6l5KVotYYoL99HJZYKO27RLgyG2NurZZyZ5e3tJsim9Xn/8+AkTTxjQv58kKaKieHh49O7V',
  'gzqjVmvOnD0r1daeeeZp+y2K5OTk+wkJkmxKJpM9O8kqRTFk8CAJl7U4feZsxZb5mj/WxsZecYYP2rFEya5mT6on8fTo4yIla9c/',
  'ymMonXkf5FpaN3vuYPNUCn1rOm938MzG+WGsAVPRQfH3G8qO69w/PCnZbHYquRDoThwkENq/WrVCp06ZLNXWzl+4kJaebuIJw6SY',
  'X7RiDbX/tyCJ4ydOSbWpMaNGhYXVMvGE56e8WC2oRqn+zftmfrkVxZEjx6Ta1GPjx5kuijJwdXV9ddYMqbaWkZFZ4WFMp9N9+NHH',
  'zvAp25sg2ffm6AiNhI1RL5X+6bqStezvZxMIzeIAy7uPDHfeQOgiF15twrJ1FU+nFz46rfr1mmTjFqsRCEuJIaM2R6VSzp/3lZub',
  'm1Qb3LVrj4nfBgRU69Chvb0XWreuXf39/FJSU5288hw8eOj5556Rqh5+POeD0WMf0+ulOavKZLI+fXqXX1EcOjRk8ECpiuLzTz8e',
  'MWqsTidZ233WjJdDQ2tKtbVDhw9X1BSjYpu3bDt+/ESLFs0d+1O2S7rZVpRy4dM2+SO2SXO2n9VYXdlNsjbQrQwCYckCPfSdg+x+',
  'qsqeIVp/V32Ks/YJj4rQvHnMJSnXeSu8v6t+5wBpBl1/d0m58GLZh+AuvKgaI9EwB9b1KS16CG2LTCb79OOPWrZsIWUrbes2E78d',
  'PGigXG731UClUkqybIa9O3DwkIQrcHTt0vmZp5+SamsDB/SvHRVZbkWxY+cuCbfWsUP76S+9KN31iy5TX3hewt3buWu3jdTA9z/8',
  'yOE/ZVfS5DelC0t9a2gn1pHgM9uqmu6laMk6OlLzZMm5BMKSDQ3TyO2/nFRyaZbNsN+3PyrCqedQSsuX1fLWRflK8K+fZWs8XkiR',
  'rDnqTocXgdCOD4Zc/tGH748bO1rCbd69d+/EiZMmnjBMurlMKxYr1AuCkJWVdfjIEQk3+M7b/+vTp5fl26lVK/TTjz8sz6K4cyf+',
  '0qXLEm7wlVkzJJkDplmzpksWL5TJpGxFbtq0xUZq4KHDR0q19oydWndLyrbG523z2lu2UESol35lt1yFdHVKwmaZY3OYIDEi3KkT',
  '0eBaTr0ioU4vxGVK85FvH6i1ZJyChN+LKs5hBEI75e/vv2L50olPTpB2s7/9/oeJIX/h4WFNmzR2jAJs17ZNYGAAFWnDxk0Sbk2h',
  'UCxbsnjM6JGWbKRxo+h1f/5RqVKl8m61r/9H2g1+9cXnL06dYkmW69ql85rVK6WaL6rAsWPHpZpBRxIffvSJVMOMbdaam1IGQhe5',
  'sKZn2TNhpK9uY7+cQA8py/x4Em2DkhXME+sY76VDkDbIo8I+tmN2uHkt8zT9z+8Hz1orPbr94/7OCZcb6RLXz1bVtF4qpx5heDlV',
  'mizmIheeseBO5jp+kn2g8p064xMI7ZNMJhs2dMi+3Tt69+op7Zb1ev0vK3818YRhDjQXi0wmi5FuVTf79c+GjRLe6iYIglKp/PrL',
  'ud/O+9LP17fU3w0q1YtTp2xY/1eFZPXf/1greTL53+uzf/zh+6DAwFIXhYvL7Fdn/frLj15eXtLu0m+//2FTNfDChYtr//zbsT9l',
  'p5LllyTtQ/NW6df3yX2mXqmXeogJ0+wZmBvqJXE9P5zIqvQlGxXhOE1OmSAMt+1OQo1OSM6VHU2Uf35G1Wyt+zsnXCRcVEAhE1pW',
  'deq5Rs88lOwj/1Kj/DDvMh6boWGSVcIMpgoqbWOPIqhAPj7eQwYNmvT0xDp1altj+1u3bY+Lu2MqEDrKeNH/O5UMjVm4eEn5v+6K',
  '5UvL+RU/m/vlZ59/UeSvEhOT9uzd17VLZ2lfceSI4b169VywcPFPP698+PBhic/39/cfMXzos5OerlGjwhYrj4u7s3fv/s6dO0q7',
  '2d69enbs0H7Z8hXLlq+Iv3u3xOe7u7sPHxrz0rSp1iiKrKystX/9ZWufxE8++3zwoAFKpSN/v3wfq/y8Tb6EG3SRC1+0zR8doZlz',
  'ymXnPUWJjd3W1bSvN1V3ry59JlHrhD33uVhsTiB0qGGWI8M135y3jxX5NDrh8zOqpBzZ/A55Um0zupJu1z3nvQ5yNFGyj7ynUljd',
  'I7fPRrfSLl0T4aObXF+yGJfIXdAEQpvl4uLi7e1drVrVsFq1GjSo36Z1qzatW6tUVjwE875dYOK3TRo3Cg8Pc6QSbtwoOiI8/PqN',
  'G05e0376eaXkgVAQBD9f39dnvzJrxvSDBw/t3b///PkLt27fTk5Ozs7Okclknh4egUGBYWG1mjRu3KF92+bNmikUFf/l+t3S7yUP',
  'hIIgeHh4vDBl8pTnnztx4uSeffvPnD174/qNBw8Sc3JyNFqtm5tbJX//0NCa9erVbd+ubdcunT08PKz0Blf/tiYjI9PWauCtW7d/',
  '/uXXJyY85sCfsp+vKt9urvaWephZq2q6v3rn3smUbb6jPJQov5Qiv5cty8iXafSCh1If6KGv46tvXU3bv6ZWwrFVRg4kKNLzaUuV',
  'oFkVXYSPQ/UpNa2ii/TVXUuzm2sBK64oe4Zoh9SSJpbX9nPqHsJDiXK1TrL77ur763YOyJ2w2/XMQ3O3GO6j+6t3rodELWKdXojP',
  '5KoWgbCizk3l3k1k2q7de44dO27iCUOHDnG8ozA0ZvBnc7908qq4ecvWe/fvS7jouZhKpezcuaM1UpY1bN+xMzb2ipV64GUyWYsW',
  'zStwlQWNRrNg0WLbLPm5X341auRwd3d3R/2UZaplSy4ppzeyyrCkGl76SfXUk+pVzFtbc4OGQclGOuK8lCPDtXNO2VMz+t0TKqkC',
  'YU1Pp76HMEst25+g6Bos2YiDSF/d3kE5K68pF15QnX1kqlK5KYQn66jfbq6W8DbOmxnyXO4hLCUCtGPS6XTvfTDHxBMUCkXMYAec',
  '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',
  'cvYho+fOnRP/WK9evRL/pGnTpoUflMlkjRo1KvFvjbZv9OoAAAAAUJ6cfVKZc+fOiS/Jh4SE+Pj4pKenlzYQFjx+8OBBE39YtWrV',
  'gIAA8SNnz56lCqKcjR8/nkIAAABAAWfvIbxx40ZOTo74kbp165p4vpeXl3iIqVh0dLT4dsTCjLoHExISEhMTqYIAAAAACIQVQ6vV',
  'Xrp0yURsM9KoUaPiUp+Xl1dkZKSJvzW6gZDuQQAAAAAVi3UIhXPnzjVr1szMQGg0XjQ2NrZOnTqGH5s0aXLlypXi/rZ+/fpGr2vi',
  'hRQKRWhoaEhIiK+vr1KpzMvLS05OvnnzZlJSUhneo7RbczBeXl7169cPDAwUBOHRo0dXr1598OBBcU/29/evX79+lSpV9Hp9cnJy',
  'bGzsw4cPK2S3VSpVaGhoUFCQr6+vSqXSaDRpaWn379+/efOm5DMVGeqPn5+fQqHIzc199OjRrVu3TBSULbyKUqmsXbt2zZo13dzc',
  'cnJyEhISYmNjc3NzS1vOYWFhwcHBPj4+BXuVlJR0/fp1m5rrpTwrg72cZDjp2WxhcmgAgEBoi4FQ/KOJ2wjlcrl45picnJw1a9a8',
  '8cYb4kD422+/FfkqwcHB/v7+hh81Gs3FixeLfGbVqlX79+/ftm1bT0/Pwr+Nj4/fsWPH7t271Wq1Oe9O2q0VRy6XT58+vUmTJuIH',
  't23btmLFChN/1aNHjyeeeMLwY0pKyrRp03Q6nYk/kclkX3/9daVKlQyPLF26dPfu3SXuYZGrsfv4+IwcObJDhw5KpdIo5//yyy83',
  'btwQPxgUFDRmzJimTZvKZDLx4+fPn1+5cmVcXJz5r1uqnSz8tFq1avXv37958+YuLi6Ff5ubm3v48OH169cXl6NKtUuVKlUaMGBA',
  '+/bti6w/CQkJe/bs2bZtW2lTlrVfxcXFZcCAAb169fLy8hI/rlarDxw48Mcff5gT5wIDAwcNGtS6dWtXV9fCv71+/frGjRuPHj2q',
  '1+tLVc7169fv2bNnvXr1vLy81q5du3bt2qFDhxpNLmrw/vvvG/6/4MnSVgZJlO0k4+LismDBAjc3N8MjJa76o1AoFixYIH6VH374',
  'Yfv27dKe9Mw/cOVzBnNzc1u8eLFCoTA88sknnxR3PfGrr76qUqWKmR/w+fPn+/r6Gn789ddfN2zY4LTfRwBAIHRqCQkJDx8+rFy5',
  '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',
  'jUv11OkzX3719eYt20xvoXnzZq/OmtG5U0eZTGb0q5MnT33x1byt27YX97ehoTU/+ejDbl27iB/Mycn5dsGiL7+a5+rqauY6iq1a',
  'tnx11vQOHdoX3odDh4989vkX+w8cLPxXhRd5U+fnvzh1ypTnn/P09DQ8rtPp1v7511vvvJ+cnFzcG2nSuNErs2Z069pFLjfuvr55',
  '89b3y39Y8ePPeXl5JR4OlUr5/OTnpk553sfHW7wDf/617s233y1uB8p8EItc5q5tm9bTXnyhVcsWXl5eBQVu9LR/39r/Pzqfzf3y',
  's8+/MFyemDn9pZghg9zd3Y2er9Ppdu7a/fEnn589V+poZGEJl62GFFlELirV+++9PWL4MPGmzp479/L0V86dP/9/gc3f/4P33h4+',
  'bKj4OWfOnntp+swLFy5a8pF3UalmzZw++blnXFxcxI//s2HjG/97+35CQtkOMQAAgH2RidvrTqtRdPRvq36uVKlSkb/dsXPX5Oen',
  'Xrl83kSgGj405ssvPnN1dTXxKit/XT3zldkajaaIwyCTvT77lRenTincyBZbs/bPl6fPKtxYb9Gi+apffhInH7Ft23dMeWGa6f03',
  'fx8WL1n69jvv63Q6E23lho2bLVm8sG2b1kVuIT4+fvDQEXfuxBfegVdmzXh52tTCQUXs+o0bTz71zOXLsSZ2oH5008ULv+3YoX2R',
  'W7h7797gmOFxccbZzJKDWDgtTH520iuzZhgVeHGB0MAQCLt367pk8QIvLy8TT9ZqtW+9896SpcvM/bRbUMIW1pDC771t+84rf14R',
  'Flar8BZyc3NHjh53+MjRkOrV//zjt9DQmoWfk5OTM3zU2GPHjpv53o1evU696EULv+3apXORT05KSh42crTpOlbcIQYAALAv3EMo',
  'VK5c+ZeffiguDRY0zd94/VUTW+jTu+f8b782HSQEQRg7ZtScD94r8lcfz/lg2osvmG5nFySWFcuXGnVeBQcF/fLj8uLSoCAIPXt0',
  'N73/BeZ88J45+/DspKe/+uJz089ZOP+b4tKgIAghISHLv/9OoVAYPf7Be+/MeHma6awiCEJEePj6v9fWqVPbxHPmf/NVcWlQEITq',
  'wcE/LFtitAOWH0SxpyY+IY4KpVU7KvKHZUtMp0FBEBQKxYfvvzs0ZrCZm7WwhCWsIYIgfL9kUZFpUBAENze3JYsX+vv7L1+2pMg0',
  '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',
  'B0988gnxI6an5SwVo00NHxZjNCvm/8Xd8ePEP4oXZ7eQhQexDIwWKqgV+u9ViU4dO9y8dtnw7/yZk+LhmgWOnzgp/tHLy8vwnMT7',
  'd8T/PD09LS/hCq8hZiryvRdpzOhRRv2ZgiA0io4ePixG/Mh+0fqfAAAABEIHtP6fDRqNaClqleq3X3/p0b2bXC4vSGJdu3T+fdVK',
  'E2udpWf85569zz/5OCjw/2YmrFq1ykcfvj/xyQkmduCPP/8UzwTj6+Pzz7q1fXr3NIxgDAoMnP/NV0Z9L3+vW1/wP9u2b7+fkCD+',
  '1SuzZmxY9+fzk58dPmzos5OeXrtm9Ttvv2m6ELZu3SYeGqdSKX9ftbJ3r56GQmjbpvWff/zm7f3vVCtJScnr1v8j1VHYum1bvGge',
  'VKVSuWrlTwMH9BcXwnvvviVe0kDavGHhQSyDBw/+c9TmfTV33NjRMUMG1a1b59jx4+Jb77y9vT58/12V6j+d+ZOf+09AzVeri5tP',
  'SJISrvAaIjkXler3VSt79uhe8Bbkcnmvnj1WrfxRPHI4Ly/Plt8CAACAJGQmLqI7ia+++HzsGOMRlZmZmcnJDytXrlzQxtXr9TKZ',
  'TPyEakH/N4Zw5c8rjNKaXq+/e/euTC4PDgoy+qsCYZF1xRNIzn511vSXXjR6Tl5e3r17993c3QzJxGDL1m2PTZho+HHM6JFffzm3',
  'pPiRGBBQrcj9LzBo4ICl3xmvxp6VlZWUlOxfyd/Xx8foV1OnTRcv4Z14/46JN1jA09Pz5rXLxe3DgP79li1dbPQn2dnZDx4kuru7',
  'BwYGGP0qJTW1XYcuDx8+lGQHLD+I5uyA2Ndfzh0zuohu58/mfvnZ51/M/fyTx8aNFT8ef/fu7t17k5KTPT082rdra1gyvsDuPXtH',
  'jh5nek8sLGELa4iZRWThc8z/lfiT/vDho8qVKxWeWnbh4iVvv/NemQ8xAACAXZBTBB/M+TgpKdnoQS8vr1q1Qg09Hj/9srK4P/9u',
  'yffGIVsmCwkJqR4cXBAkSmw1fvHFVwcPHTZ60NXVNSysVuE0+PDhw9mv/U/8yKrVv//193oT289Xq198abrpfVi3/p/vl/1QOEHV',
  'qhVauK3/66rfjNr6lvtnw8bCJenh4REWVqtwVslXq59+ZrIhq1jO8oNYWgsWLjKxpN4HH3xktPRlSPXq48eNeXna1GcmPWWUBtVq',
  'TcENpVYt4QqvIdL6+ZdfDZ/00NCahdPgnTvxn8/9gtMjAAAgEDq+5OTkMeMef/ToUXFP2L1n74cffmzitwsXLynut1qt9sWXZpje',
  'gXy1euz4Cf9s2Fjirt5PSBgxapzRzId6vf6FqdMMDVwj6ekZE5546uix4yVu/PX/vTXvm/mGuxNNZCczV4cvrTfffvezuV/qdDrT',
  'T0tIeDBi5Jh9+/ZL+NKWH8TSir1y9fkpLxY3zjMlNTVm2Miz586VuJ2cnJxJz04+eep0OZRwhdcQCb3/wZw9e/YV99sHDxLHjn+8',
  'nNc+AQAAIBBWmLPnznXv2XfT5i3GUS0/f94388c/9oSJzhxBEN5+573X3ngzJTXV6PGLFy8NHT5q/T8bStyB7OzsiU8/+/gTE4tb',
  'TS4tPX3Bou86d+lx/sKFIiPl9JmvDI4ZvvbPv+/dv6/RaHJzcy9fjv3m2wVtO3TasXOXOYWg1+s/mPPx4Jjh+w8cLPIJh48cHTZi',
  '9P/eeqfERFE2er3+s8+/6NNv4LbtO4p8ibv37n32+RcdOnc9dPiI5K9u+UEsrXXr/+nQudt3S76/cvVa4WR49969vv0HvfraG7FX',
  'rhb553l5eb+v+aNT1x4bN20unxKu8BoioXy1etxjE775dkHhj/aGjZt69elfXLEDAAA4GO4h/I+QkJB2bdsEBwdptdq4uDt79+4r',
  'nBCK4+7u3r5d2zp1aru5uiYlJZ86feb8hQsldqcUVq1a1aZNmoSG1vTx9tZotQ+TH8ZeuXr69GnTodQ0Hx/va7H/mUDf6B5CI4GB',
  'AS1btKhRI8TD3T0nN/fOnfiTJ08ZLUZnVf7+/i1bNA8PC/Py8szLz09IeHDu/PnY2CtlKM9SkeogSqtmzRqNoqOrBwd7e3tptNqU',
  'lNRr166dOn0mOzu7okq4wmuIhDWtU8cOoaE15XL5vXv3Dx46LJ59BwAAgEAImzZrxstRUVGGH+cvWHjmbBHjDBs0qL9r+7/9n/lq',
  'dUjNcEoPAAAAcHJKisCu+fj6DBk80PCji4vqyaeeMerkkclkRrOYGk1YAgAAAMA5cQ+hffv997XiH/v17fPH76v69O4ZEFBNoVD4',
  '+Hh37tzxt19/GTigv/hp27Ztp+gAAAAAMGTU7i349uvhw4aa//zMzMwOnbrdu3+fogMAAACcHD2Edm/Wq68fM2NViQJarfaFF18m',
  'DQIAAAAQBEHh4uJCKdg1tVq99s+/fX19GzduVLCKenEePEh8+pnJ27bvoNAAAAAACAwZdSQR4eFPPvF4//59qwcHG/3q/IULv//+',
  'x48/r8zKyqKgAAAAABAIHVZwUFBERLifn59er09KSrpy5ar5qykCAAAAIBACAAAAABwck8oAAAAAAIEQAAAAAEAgBAAAAAAQCAEA',
  'AAAABEIAAAAAAIEQAAAAAEAgBAAAAAAQCAEAAAAABEIAAAAAAIEQAAAAAEAgBAAAAAAQCAEAAAAABEIAAAAAAIEQAAAAAEAgBAAA',
  'AAAQCAEAAAAABEIAAAAAAIEQAAAAAEAgBAAAAAAQCAEAAAAABEIAAAAAAIEQAAAAAEAgBAAAAAAQCAEAAACAQAgAAAAAIBACAAAA',
  'AAiEAAAAAAACIQAAAACAQAgAAAAAIBACAAAAAAiEAAAAAAACIQAAAACAQAgAAAAAIBACAAAAAAiEAAAAAAACIQAAAACAQAgAAAAA',
  'IBACAAAAAAiEAAAAAAACIQAAAACAQAgAAAAAIBACAAAAAAiEAAAAAAACIQAAAACAQAgAAAAAIBACAAAAAAiEAAAAAEAgpAgAAAAA',
  'gEAIAAAAACAQAgAAAAAIhAAAAAAAAiEAAAAAgEAIAAAAALBz/w9JmGAKmM9nlAAAAABJRU5ErkJggg==',
].join('');
async function writeOgImage(dir){
  try{
    const archiveDir=path.join(dir,'chart-beat');
    await fs.mkdir(archiveDir,{recursive:true});
    await fs.writeFile(path.join(archiveDir,'og-image.png'),Buffer.from(OG_IMAGE_PNG_BASE64,'base64'));
  }catch(e){console.error('og-image write failed:',e.message);}
}

// ===== BEGIN paste-into-build-chart-beat =====
// --- Chart Beat static pre-render -------------------------------------------
// The chart-beat pages are a JS skeleton: without JS (crawlers, first paint,
// fetch failure) they carry almost no editorial text. These helpers render
// the latest edition as plain semantic HTML between markers, reusing the
// portal's own beat-ref-* classes and theme variables, so light/dark keep
// working with no new stylesheet.
//
// Duplication control, without touching the portal: setMode() in
// assets/portal/shell.js always adds .global-site-shell to <body> (portal
// AND weekly routes), and never removes it. So once the portal boots, the
// static section hides and stays hidden across SPA navigation; it only
// reappears if the editorial fetch fails (.portal-empty inside the beat
// page), where it acts as a readable fallback under the error box. Browsers
// without :has() simply keep it visible below the dynamic content.
// The static text is the same editorial the JS renders, never extra copy.
const BEAT_STATIC_START='<!-- CHART-BEAT-STATIC:START v1 (generated by build-chart-beat.mjs; do not edit by hand) -->';
const BEAT_STATIC_END='<!-- CHART-BEAT-STATIC:END -->';
const BEAT_STATIC_CHARTS=[
  {id:'hot100',title:'Daegon 100 Songs'},
  {id:'top100Albums',title:'Top 100 Albums'},
  {id:'artists',title:'Artist 50'},
  {id:'radioSongs',title:'Radio Songs'},
  {id:'streamingSongs',title:'Streaming Songs'},
  {id:'digitalSongsSales',title:'Digital Songs Sales'},
  {id:'topStreamingAlbums',title:'Top Streaming Albums'},
  {id:'topAlbumSales',title:'Top Album Sales'}
];
const BEAT_STATIC_STYLE='<style data-beat-static>'
  +'.beat-static{display:flex;flex-direction:column;gap:24px}'
  +'.beat-static>h1{font-size:clamp(32px,5vw,56px);line-height:1.05;margin:24px 0 0;color:var(--foreground,#1a1a1a)}'
  +'.beat-static-intro{margin:0;max-width:76ch;color:var(--muted-foreground,#6b7280);font-size:15px;line-height:1.7}'
  +'.beat-static-more{margin:8px 0 0;font-size:20px;color:var(--foreground,#1a1a1a)}'
  +'.beat-static-summary h3{margin:0 0 10px;font-size:clamp(18px,2.2vw,24px);line-height:1.3}'
  +'.beat-static-summary h3 a{color:var(--accent,#FF6D00);text-decoration:none}'
  +'.beat-static-summary h3 a:hover{text-decoration:underline}'
  +'.beat-static-nav{display:flex;flex-wrap:wrap;gap:8px;margin:0;padding:0;list-style:none}'
  +'.beat-static-nav a{display:inline-flex;align-items:center;min-height:40px;padding:9px 15px;border:1px solid var(--border,#d4d4d4);border-radius:8px;background:var(--card,#fff);color:var(--foreground,#1a1a1a);font-size:13px;font-weight:800;text-decoration:none}'
  +'.beat-static-nav a:hover{border-color:var(--accent,#FF6D00)}'
  +'body.global-site-shell:not(:has(.beat-ref-page .portal-empty)) .beat-static{display:none!important}'
  +'</style>';

function escBeatHtml(value){
  return String(value??'')
    .replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
    .replace(/"/g,'&quot;').replace(/'/g,'&#39;');
}
function beatStaticIsoDate(value){
  const m=String(value||'').match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  return m?m[3]+'-'+m[2].padStart(2,'0')+'-'+m[1].padStart(2,'0'):'';
}
function beatStaticParagraphs(text){
  const safe=String(text||'').replace(/\r/g,'').trim();
  if(!safe)return '<p>Full article coming soon.</p>';
  return safe.split(/\n\s*\n+/).map(p=>p.trim()).filter(Boolean).map(p=>{
    const content=p.split('\n').map(x=>x.trim()).filter(Boolean).map(escBeatHtml).join(' ');
    return '<p>'+content.replace(/\*\*([^*]+)\*\*/g,'<strong>$1</strong>')+'</p>';
  }).join('\n');
}
function beatStaticChartLink(post){
  const related=String(post?.chartLink||'').trim();
  if(!/^\/chart\//.test(related)&&!/^https:\/\//i.test(related))return '';
  return '<a class="beat-ref-related" href="'+escBeatHtml(related)+'">View the related weekly chart</a>';
}
function beatStaticDateLine(post){
  const iso=beatStaticIsoDate(post?.date);
  const shown=escBeatHtml(post?.date||'');
  return '<div class="beat-ref-date">'+(iso?'<time datetime="'+iso+'">'+shown+'</time>':shown)+'</div>';
}
// Full article, same structure/classes the portal renders dynamically.
function beatStaticArticle(post,heading='h2'){
  if(!post?.title)return '';
  return '<article class="beat-ref-article">'
    +beatStaticDateLine(post)
    +'<'+heading+'>'+escBeatHtml(post.title)+'</'+heading+'>'
    +(post.subtitle?'<p class="beat-ref-deck">'+escBeatHtml(post.subtitle)+'</p>':'')
    +'<div class="beat-ref-text">\n'+beatStaticParagraphs(post.text)+'\n</div>'
    +beatStaticChartLink(post)
    +'</article>';
}
// Headline + deck + links only (main page, charts other than Daegon 100).
function beatStaticSummary(chart,post){
  if(!post?.title)return '';
  return '<article class="beat-ref-article beat-static-summary">'
    +beatStaticDateLine(post)
    +'<h3><a href="/chart-beat/'+chart.id+'">'+escBeatHtml(post.title)+'</a></h3>'
    +(post.subtitle?'<p class="beat-ref-deck">'+escBeatHtml(post.subtitle)+'</p>':'')
    +'<a class="beat-ref-related" href="/chart-beat/'+chart.id+'">Read the '+escBeatHtml(chart.title)+' story</a>'
    +beatStaticChartLink(post)
    +'</article>';
}
function beatStaticLatest(posts,id){
  const list=posts?.[id];
  return Array.isArray(list)?list[0]:undefined;
}
// chartId=null renders the main /chart-beat/ fragment (Daegon 100 in full,
// the other seven as headline + deck). A chart id renders that subpage
// fragment (its latest story in full, plus links to the other charts).
function beatStaticFragment(posts,chartId=null){
  const main=chartId===null;
  const chart=main?BEAT_STATIC_CHARTS[0]:BEAT_STATIC_CHARTS.find(c=>c.id===chartId);
  if(!chart)throw new Error('Unknown Chart Beat chart: '+chartId);
  const lead=beatStaticLatest(posts,chart.id);
  if(!lead?.title)throw new Error('No latest Chart Beat post for '+chart.id);
  const parts=[BEAT_STATIC_START,BEAT_STATIC_STYLE,
    '<section class="beat-ref-page beat-static" aria-label="Chart Beat latest edition">',
    '<h1>'+(main?'Chart Beat':escBeatHtml(chart.title)+' - Chart Beat')+'</h1>',
    '<p class="beat-static-intro">Stories, analysis and insights from the charts. '
      +(main?'The latest Daegon 100 story in full, with headlines from every chart for the week of '
             :'The latest '+escBeatHtml(chart.title)+' story for the week of ')
      +escBeatHtml(lead.date||'')+'.</p>',
    beatStaticArticle(lead)];
  if(main){
    parts.push('<h2 class="beat-static-more">More from this week&rsquo;s charts</h2>');
    for(const other of BEAT_STATIC_CHARTS.slice(1)){
      const summary=beatStaticSummary(other,beatStaticLatest(posts,other.id));
      if(summary)parts.push(summary);
    }
    parts.push('<p class="beat-static-intro">Read every story from this edition in full on the '
      +'<a href="/data/chart-beat/latest.html">latest Chart Beat edition page</a>.</p>');
  }else{
    parts.push('<h2 class="beat-static-more">Chart Beat by chart</h2>',
      '<nav aria-label="Chart Beat categories"><ul class="beat-static-nav">'
      +BEAT_STATIC_CHARTS.filter(c=>c.id!==chart.id)
        .map(c=>'<li><a href="/chart-beat/'+c.id+'">'+escBeatHtml(c.title)+'</a></li>').join('')
      +'</ul></nav>',
      '<p class="beat-static-intro"><a href="/chart-beat/">All Chart Beat stories</a></p>');
  }
  parts.push('</section>',BEAT_STATIC_END);
  return parts.join('\n');
}
// Standalone latest-edition page for data/chart-beat/latest.html: the one
// route the current workflow already commits, so it updates weekly even
// before chart-beat/ is added to its git add line. All eight stories in full.
function beatStaticLatestPage(posts){
  const lead=beatStaticLatest(posts,'hot100');
  if(!lead?.title)throw new Error('No latest Chart Beat post for hot100');
  const articles=BEAT_STATIC_CHARTS.map(chart=>{
    const post=beatStaticLatest(posts,chart.id);
    return post?.title
      ?'<h2 class="beat-static-more">'+escBeatHtml(chart.title)+'</h2>\n'+beatStaticArticle(post,'h3')
      :'';
  }).filter(Boolean).join('\n');
  return '<!DOCTYPE html>\n<html lang="en">\n<head>\n<meta charset="UTF-8">\n'
    +'<meta name="viewport" content="width=device-width, initial-scale=1.0">\n'
    +'<title>Chart Beat: Latest Edition ('+escBeatHtml(lead.date||'')+') | Daegon Charts</title>\n'
    +'<meta name="description" content="The latest Chart Beat stories from every Daegon chart: '
    +escBeatHtml(lead.title)+'">\n'
    +'<meta name="robots" content="index,follow,max-image-preview:large">\n'
    +'<link rel="canonical" href="https://daegoncharts.com.br/data/chart-beat/latest.html">\n'
    +'<link rel="icon" type="image/svg+xml" href="/favicon.svg?v=2">\n'
    +'<style>:root{--background:#e8e8e8;--foreground:#1a1a1a;--card:#ffffff;--muted-foreground:#6b7280;--accent:#FF6D00;--border:#d4d4d4}'
    +'@media(prefers-color-scheme:dark){:root{--background:#1a1a1a;--foreground:#f5f5f5;--card:#0f0f0f;--muted-foreground:#9CA3AF;--border:#2a2a2a}}'
    +'body{margin:0;background:var(--background);color:var(--foreground);font-family:"Daegon Grotesk","Helvetica Neue",Helvetica,Arial,sans-serif}'
    +'main{max-width:896px;margin:0 auto;padding:32px 16px 64px;display:flex;flex-direction:column;gap:24px}'
    +'h1{font-size:clamp(32px,5vw,56px);line-height:1.05;margin:0}'
    +'a{color:var(--accent)}'
    +'.beat-static-more{margin:8px 0 0;font-size:20px}'
    +'.beat-ref-article{padding:26px;background:var(--card);border:1px solid var(--border);border-radius:12px}'
    +'.beat-ref-date{color:var(--muted-foreground);font-size:12px;margin:0 0 8px}'
    +'.beat-ref-article h3{color:var(--accent);font-size:clamp(20px,2.6vw,28px);font-weight:900;line-height:1.25;margin:0 0 14px}'
    +'.beat-ref-deck{margin:-4px 0 18px;max-width:75ch;font-size:clamp(15px,1.65vw,18px);line-height:1.5;font-weight:500;color:var(--muted-foreground)}'
    +'.beat-ref-text{max-width:76ch;font-size:15px;line-height:1.85}'
    +'.beat-ref-text p{margin:0 0 1.15em}'
    +'.beat-ref-related{display:inline-flex;margin:18px 18px 0 0;font-weight:750;font-size:13px;text-decoration:none}'
    +'</style>\n</head>\n<body>\n<main>\n'
    +'<h1>Chart Beat: Latest Edition</h1>\n'
    +'<p>Stories, analysis and insights from the charts, for the week of '+escBeatHtml(lead.date||'')+'. '
    +'Browse the full archive on <a href="/chart-beat/">Chart Beat</a>.</p>\n'
    +articles+'\n</main>\n</body>\n</html>\n';
}
// Idempotent marker replacement. Returns null when the page has not been
// seeded with markers yet, so the generator never guesses an insert point.
function replaceBeatStatic(html,fragment){
  const start=html.indexOf(BEAT_STATIC_START);
  const end=html.indexOf(BEAT_STATIC_END);
  if(start<0||end<start)return null;
  return html.slice(0,start)+fragment+html.slice(end+BEAT_STATIC_END.length);
}
// Writes data/chart-beat/latest.html (already committed by the workflow) and,
// when the seeded markers exist, refreshes chart-beat/index.html and the
// eight chart-beat/<id>/index.html fragments. `dir` is the same OUTPUT_DIR
// main() uses ('data' by default), so the repo root is its parent. Files
// under chart-beat/ only reach production once the workflow also commits
// that folder; until then those writes are discarded with the runner and
// latest.html carries the update. Every file is isolated in its own
// try/catch: one bad page never blocks the others or the editorial itself.
async function writeStaticBeat({posts,dir}){
  const result={latest:false,updated:[],skipped:[]};
  try{
    const archiveDir=path.join(dir,'chart-beat');
    await fs.mkdir(archiveDir,{recursive:true});
    await fs.writeFile(path.join(archiveDir,'latest.html'),beatStaticLatestPage(posts));
    result.latest=true;
  }catch(e){console.error('Chart Beat static latest page failed:',e.message);}
  const root=path.resolve(dir,'..');
  const targets=[['chart-beat/index.html',null],
    ...BEAT_STATIC_CHARTS.map(c=>['chart-beat/'+c.id+'/index.html',c.id])];
  for(const [rel,chartId] of targets){
    try{
      const file=path.join(root,rel);
      const html=await fs.readFile(file,'utf8');
      const next=replaceBeatStatic(html,beatStaticFragment(posts,chartId));
      if(next===null){result.skipped.push(rel+' (no markers)');continue;}
      if(next!==html){await fs.writeFile(file,next);result.updated.push(rel);}
    }catch(e){result.skipped.push(rel+' ('+e.message+')');}
  }
  console.log('Chart Beat static: latest.html '+(result.latest?'written':'FAILED')
    +', fragments updated: '+(result.updated.join(', ')||'none')
    +(result.skipped.length?', skipped: '+result.skipped.join(', '):''));
  return result;
}
// The only entry point main() calls: static pre-render must never fail the
// editorial publication, so nothing throws past this wrapper.
async function writeStaticBeatSafe(posts,dir){
  try{return await writeStaticBeat({posts,dir});}
  catch(e){console.error('Chart Beat static pre-render failed:',e.message);return null;}
}
// --- end Chart Beat static pre-render ---------------------------------------

export async function main(){
  const dir=process.env.OUTPUT_DIR||'data',manifestPath=path.join(dir,'chart-beat-editorial.json');
  await writeOgImage(dir);
  let old;try{old=JSON.parse(await fs.readFile(manifestPath,'utf8'));}catch{}
  const raw=await Promise.all(Object.entries(CONFIG).map(async ([id,c])=>[id,await download(id,c)]));
  const hash=createHash('sha256').update(raw.map(([id,txt])=>id+'\0'+txt).join('\0')).digest('hex');
  if(old?.version===3&&old?.sourceHash===hash&&old?.generatorVersion===3){
    await writeStaticBeatSafe(old.posts,dir);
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
  await writeStaticBeatSafe(manifest.posts,dir);
  console.log('Total '+Object.values(postMap).reduce((n,p)=>n+p.length,0)+' articles.');
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)main().catch(e=>{console.error(e);process.exitCode=1;});
