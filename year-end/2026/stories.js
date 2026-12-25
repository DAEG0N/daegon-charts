(function(root){
'use strict';
const W=1080,H=1920,DURATION=7200;
const INK='#111111',ORANGE='#ff7200',PAPER='#f3eee4',MUTED='#c3bdb4';
const META={songs:{label:'DAEGON 100',noun:'Songs',metric:'POINTS',kind:'song'},albums:{label:'TOP 100 ALBUMS',noun:'Albums',metric:'UNITS',kind:'album'},artists:{label:'ARTIST 50',noun:'Artists',metric:'ARTIST POINTS',kind:'artist'}};
const num=v=>Number(v||0).toLocaleString('en-US',{maximumFractionDigits:1});
// Album units are internal thousands: 1 = 1,000 and 1,000 = 1M.
const metricNum=(v,metric)=>{
 const n=Number(v||0);
 if(metric!=='UNITS')return num(n);
 const actual=n*1000,a=Math.abs(actual);
 if(a>=1e9)return (actual/1e9).toLocaleString('en-US',{maximumFractionDigits:3})+'B';
 if(a>=1e6)return (actual/1e6).toLocaleString('en-US',{maximumFractionDigits:3})+'M';
 return actual.toLocaleString('en-US',{maximumFractionDigits:0});
};
const entry=(e,id)=>({...e,kind:META[id].kind});
const assetKey=e=>[e.kind,e.name,e.artist].join('|').toLowerCase();
function buildDeck(series,newRows,complete){
 const result=[],available=Object.keys(META).filter(id=>series[id]?.rows?.length);
 if(!available.length)return result;
 const top=available.map(id=>entry(series[id].rows[0],id));
 result.push({id:'opening',type:'intro',label:'The Year in Motion',entries:top});
 for(const id of available){
  const data=series[id],m=META[id],rows=data.rows.slice(0,5).map(e=>entry(e,id)),date=data.dates.at(-1);
  result.push({id:id+'-top',type:'collage',label:'Top '+rows.length+' '+m.noun,kicker:m.label,entries:rows,date,metric:m.metric});
  result.push({id:id+'-leader',type:'leader',label:'No. 1 '+m.noun.slice(0,-1)+(complete?'':' (to date)'),kicker:m.label,entries:[rows[0]],date,metric:m.metric});
 }
 if(newRows?.length){
  const rows=newRows.slice(0,5).map(e=>entry(e,'artists'));
  result.push({id:'new-artists',type:'collage',label:'Class of 2026',kicker:'TOP NEW ARTISTS',entries:rows,date:series.artists.dates.at(-1),metric:'ARTIST POINTS'});
 }
 const song=series.songs;
 if(song?.records?.no1weeks){
  const rec=song.records.no1weeks;
  result.push({id:'number-ones',type:'record',label:'Most weeks at No. 1',kicker:'DAEGON 100 / MOST WEEKS AT NO. 1',entries:[entry(rec.entry,'songs')],value:rec.value,unit:'WEEKS AT NO. 1',shared:rec.ties>1,date:song.dates.at(-1)});
 }
 result.push({id:'closing',type:'outro',label:'2026, on record',entries:top});
 return result;
}
const clamp=(n,a=0,b=1)=>Math.max(a,Math.min(b,n));
const ease=x=>1-Math.pow(1-clamp(x),3);
function rect(c,x,y,w,h,col){c.fillStyle=col;c.fillRect(x,y,w,h)}
function text(c,str,x,y,size,col=PAPER,weight=800,align='left',limit=950){
 c.font=weight+' '+size+'px Arial, Helvetica, sans-serif';c.fillStyle=col;c.textAlign=align;c.textBaseline='top';
 c.fillText(String(str),x,y,limit);c.textAlign='left';
}
function fit(c,str,x,y,w,max,min=24,col=PAPER,weight=800){
 let s=max;c.font=weight+' '+s+'px Arial, Helvetica, sans-serif';while(c.measureText(str).width>w&&s>min){s-=2;c.font=weight+' '+s+'px Arial, Helvetica, sans-serif'}
 text(c,str,x,y,s,col,weight,'left',w);return s;
}
function wrapped(c,str,x,y,w,max,maxLines=3,col=PAPER){
 const words=String(str).split(/\s+/);let size=max,lines=[];
 function split(){lines=[];let line='';c.font='900 '+size+'px Arial, Helvetica, sans-serif';
 for(const word of words){const trial=line?line+' '+word:word;if(line&&c.measureText(trial).width>w){lines.push(line);line=word}else line=trial}if(line)lines.push(line)}
 split();while((lines.length>maxLines||lines.some(l=>c.measureText(l).width>w))&&size>30){size-=3;split()}
 if(lines.length>maxLines)lines=[...lines.slice(0,maxLines-1),lines.slice(maxLines-1).join(' ')];
 lines.forEach((l,i)=>text(c,l,x,y+i*size*.99,size,col,900,'left',w));
 return y+lines.length*size*.99;
}
function reveal(c,p,delay,fn,dx=0,dy=60){
 const a=ease((p-delay)/.15);if(a<=0)return;
 c.save();c.globalAlpha*=a;c.translate(dx*(1-a),dy*(1-a));fn();c.restore();
}
function poly(c,points,color){c.fillStyle=color;c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath();c.fill()}
let textureLayer=null;
function texture(c){
 if(root?.document){
  if(!textureLayer){textureLayer=root.document.createElement('canvas');textureLayer.width=W;textureLayer.height=H;drawTexture(textureLayer.getContext('2d'))}
  c.drawImage(textureLayer,0,0);return;
 }
 drawTexture(c);
}
function drawTexture(c){
 c.save();c.globalAlpha=.10;let n=1987;
 for(let i=0;i<1800;i++){n=(n*16807)%2147483647;const x=n%W;n=(n*16807)%2147483647;const y=n%H;rect(c,x,y,i%13===0?3:1,i%7===0?3:1,i%2?PAPER:INK)}c.restore();
}
function background(c,light,p){
 rect(c,0,0,W,H,light?PAPER:INK);
 const glow=c.createLinearGradient(0,0,W,H);glow.addColorStop(0,light?'#e1d5c4':'#26211d');glow.addColorStop(.7,light?PAPER:INK);glow.addColorStop(1,light?'#efc493':'#321b0b');rect(c,0,0,W,H,glow);
 c.save();c.globalAlpha=light?.17:.19;c.strokeStyle=light?INK:ORANGE;c.lineWidth=2;
 for(let i=-4;i<13;i++){c.beginPath();c.moveTo(-120+i*125,0);c.lineTo(700+i*125,H);c.stroke()}c.restore();
 const offset=50*Math.sin(p*2*Math.PI);
 poly(c,[[W-120+offset,0],[W,0],[W,H],[W-280+offset,H]],light?'#e9dbc6':'#1d1813');
 rect(c,0,0,W,20,ORANGE);texture(c);
}
function stamp(c,x,y,size,light){
 rect(c,x,y,size,size,ORANGE);c.save();c.translate(x+size*.50,y+size*.49);c.transform(1,0,-.22,1,0,0);text(c,'D',0,-size*.40,size*.80,INK,900,'center',size*.8);c.restore();
}
function header(c,s,complete,light){
 const fg=light?INK:PAPER;
 stamp(c,60,105,76,light);text(c,'DAEGON CHARTS',156,107,37,fg,900);
 text(c,'YEAR-END / 2026',156,151,26,light?'#62564a':MUTED,700);
 const label=complete?'OFFICIAL':'PREVIEW';
 rect(c,817,108,202,62,light?INK:ORANGE);text(c,label,918,125,29,light?PAPER:INK,900,'center',180);
 rect(c,60,215,960,2,light?'#bbb0a1':'#51463a');
}
function footer(c,s,complete,light){
 const fg=light?INK:PAPER;
 rect(c,60,1728,960,2,light?'#b7ac9e':'#665746');
 text(c,complete?'2026 YEAR-END':'2026 / PROVISIONAL RESULTS',60,1753,30,fg,900);
 const detail=s.date?'DATA THROUGH '+s.date:'PUBLISHED 2026 CHART WEEKS';
 text(c,detail,60,1799,25,light?'#60564b':MUTED,700);
 text(c,'DAEGONCHARTS.COM.BR',60,1842,25,light?'#60564b':MUTED,700);
}
function artwork(c,e,x,y,w,h,assets,rot=0,p=1,rank=null){
 const asset=assets.get(assetKey(e)),im=asset?.image;
 c.save();c.translate(x+w/2,y+h/2);c.rotate(rot);c.translate(-w/2,-h/2);
 rect(c,12,14,w,h,'rgba(0,0,0,.45)');rect(c,-7,-7,w+14,h+14,PAPER);
 c.save();c.beginPath();c.rect(0,0,w,h);c.clip();
 if(im&&im.complete&&im.naturalWidth){
  const scale=Math.max(w/im.naturalWidth,h/im.naturalHeight)*(1+.035*p),iw=im.naturalWidth*scale,ih=im.naturalHeight*scale;
  c.drawImage(im,(w-iw)/2,(h-ih)/2,iw,ih);
 }else{
  const g=c.createLinearGradient(0,0,w,h);g.addColorStop(0,'#3a3028');g.addColorStop(1,'#161616');rect(c,0,0,w,h,g);
  c.strokeStyle='#ff7200';c.lineWidth=4;c.beginPath();c.arc(w*.5,h*.45,w*.30,0,Math.PI*2);c.stroke();
  const initials=String(e.name||'?').split(/\s+/).slice(0,2).map(x=>x[0]).join('').toUpperCase();
  text(c,initials,w/2,h*.30,w*.21,ORANGE,900,'center',w*.7);
  text(c,(!asset||asset.done)?'ARTWORK UNAVAILABLE':'LOADING ARTWORK',w/2,h*.80,w*.06,MUTED,700,'center',w*.9);
 }
 c.restore();
 if(rank!==null){const size=Math.max(66,Math.min(w*.25,102));rect(c,-7,-7,size,size,ORANGE);text(c,String(rank),size/2-7,4,size*.69,INK,900,'center',size*.82)}
 c.restore();
}
const layouts={
 editorial:[[64,425,420,420,-.055],[535,410,450,450,.055],[104,735,290,290,.075],[405,780,275,275,-.05],[700,755,290,290,.045]],
 mosaic:[[62,408,520,520,0],[603,408,415,245,0],[603,674,415,245,0],[62,949,466,148,0],[549,949,469,148,0]],
 film:[[65,435,300,300,-.035],[390,435,300,300,.03],[715,435,300,300,-.035],[225,765,300,300,.035],[550,765,300,300,-.035]]
};
function collage(c,s,p,assets,theme){
 const light=theme==='film',fg=light?INK:PAPER,muted=light?'#66594a':MUTED;
 reveal(c,p,.015,()=>{text(c,s.kicker,60,257,31,light?'#9b3b00':ORANGE,900);fit(c,s.label.toUpperCase(),60,300,960,105,52,fg)},0,55);
 const layout=layouts[theme]||layouts.editorial;
 if(theme==='film')reveal(c,p,.04,()=>{
  for(const y of [407,1090]){rect(c,60,y,960,32,INK);for(let x=74;x<1000;x+=76)rect(c,x,y+8,39,16,PAPER)}
 });
 s.entries.forEach((e,i)=>{const [x,y,w,h,r]=layout[i];reveal(c,p,.07+i*.045,()=>artwork(c,e,x,y,w,h,assets,r,p,i+1),i%2?110:-110,75)});
 reveal(c,p,.28,()=>{
  rect(c,60,1140,960,4,ORANGE);
  s.entries.forEach((e,i)=>{
   const y=1162+i*108;rect(c,60,y+95,960,1,light?'#b7ac9e':'#55473c');
   text(c,String(i+1).padStart(2,'0'),61,y+9,51,light?'#9b3b00':ORANGE,900);
   fit(c,e.name,155,y,700,44,25,fg);
   if(e.kind!=='artist')fit(c,e.artist||'',155,y+50,680,28,20,muted,700);
   text(c,metricNum(e.totalUnits,s.metric),1018,y+14,32,fg,800,'right',190);
   text(c,s.metric,1018,y+51,21,muted,700,'right',190);
  });
 },0,45);
}
function hero(c,s,p,assets){
 const e=s.entries[0],record=s.type==='record';
 reveal(c,p,.01,()=>{fit(c,s.kicker,60,260,960,34,25,ORANGE);text(c,record?'RECORD':'NO. 1',60,307,155,PAPER,900,'left',960)},0,55);
 poly(c,[[0,560],[W,408],[W,1240],[0,1400]],ORANGE);
 reveal(c,p,.10,()=>{artwork(c,e,157,494,766,766,assets,-.045,p);rect(c,60,1140,188,126,INK);text(c,record?'#1':'2026',154,1170,58,PAPER,900,'center',165)},-120,170);
 reveal(c,p,.27,()=>{
  const end=wrapped(c,e.name,60,1300,960,83,2,PAPER);
  const sub=e.kind==='artist'?'':e.artist||'';
  if(sub)fit(c,sub,60,end+9,960,45,26,MUTED,700);
  const y=Math.max(1538,Math.min(1580,end+(sub?76:35)));
  fit(c,record?num(s.value):metricNum(e.totalUnits,s.metric),60,y,960,95,48,ORANGE);
  text(c,record?s.unit+(s.shared?' / SHARED RECORD':''):s.metric,64,y+103,30,PAPER,800,'left',950);
 },0,60);
}
function opener(c,s,p,assets,outro){
 const entries=s.entries;
 reveal(c,p,.015,()=>{
  text(c,outro?'THE CHARTS THAT MADE IT':'ONE YEAR. EVERY CHART.',60,267,35,ORANGE,900);
  text(c,'20',42,322,380,PAPER,900,'left',970);
  text(c,'26',479,570,380,ORANGE,900,'left',550);
 },-50,65);
 entries.forEach((e,i)=>{
  const n=entries.length,x=n===1?305:75+i*(n===2?480:320),y=862+(i===1?105:0);
  reveal(c,p,.13+i*.07,()=>artwork(c,e,x,y,n===1?470:305,n===1?470:305,assets,(i-1)*.13,p),i%2?100:-100,90);
 });
 reveal(c,p,.32,()=>{
  rect(c,60,1310,960,5,ORANGE);
  text(c,outro?'THE YEAR':'THE YEAR',60,1352,117,PAPER,900,'left',960);
  text(c,outro?'ON RECORD.':'IN MOTION.',60,1474,117,ORANGE,900,'left',960);
  text(c,outro?'SEE THE FULL YEAR-END CHARTS':'THE 2026 YEAR-END EXPERIENCE',65,1634,31,PAPER,700,'left',950);
 },0,60);
}
function paint(c,s,elapsed,assets,theme,complete){
 const p=clamp(elapsed/DURATION),light=s.type==='collage'&&theme==='film';
 c.save();c.clearRect(0,0,W,H);background(c,light,p);header(c,s,complete,light);
 if(s.type==='collage')collage(c,s,p,assets,theme);
 else if(s.type==='leader'||s.type==='record')hero(c,s,p,assets);
 else opener(c,s,p,assets,s.type==='outro');
 footer(c,s,complete,light);c.restore();
}
// Only draw CORS-readable artwork: every canvas remains exportable.
function createAssetCache(resolveImage){
 const map=new Map();
 function request(e){
  const key=assetKey(e);if(map.has(key))return map.get(key).promise;
  const obj={image:null,promise:null,done:false};map.set(key,obj);
  obj.promise=(async()=>{
   if(typeof resolveImage!=='function')return;
   let url;try{url=await Promise.race([resolveImage(e,{kind:e.kind}),new Promise(r=>setTimeout(()=>r(''),12000))])}catch{return}
   if(typeof url!=='string'||!/^https?:\/\//i.test(url))return;
   await new Promise(resolve=>{
    const im=new Image();im.crossOrigin='anonymous';let finished=false;
    const finish=ok=>{if(finished)return;finished=true;clearTimeout(timer);if(ok)obj.image=im;resolve()};
    const timer=setTimeout(()=>finish(false),9000);
    im.onload=()=>finish(true);im.onerror=()=>finish(false);im.src=url;
   });
  })().finally(()=>{obj.done=true});return obj.promise;
 }
 async function prepare(entries){await Promise.all(entries.map(request))}
 return {map,prepare};
}
function download(blob,name){
 const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
}
function availableRecorder(){
 if(!root.MediaRecorder||!root.HTMLCanvasElement?.prototype?.captureStream)return null;
 return ['video/mp4;codecs=avc1.42001f','video/mp4','video/webm;codecs=vp9','video/webm;codecs=vp8','video/webm'].find(x=>MediaRecorder.isTypeSupported(x))||'';
}
function mount(host,{series,newRows,complete,resolveImage}){
 const deck=buildDeck(series,newRows,complete);
 if(!deck.length){host.textContent='Stories will be generated when published chart data is available.';return}
 const cache=createAssetCache(resolveImage);
 const match=window.matchMedia('(prefers-reduced-motion: reduce)');
 let index=0,theme='editorial',playing=false,elapsed=DURATION*.70,last=0,frame=0,exporting=false,disposed=false,seen=false;
 host.innerHTML='<div class="ys-studio"><div class="ys-viewer"><div class="ys-progress" aria-label="Story progress"></div><div class="ys-stage"><canvas width="1080" height="1920" role="img" aria-label="Daegon Charts story"></canvas><button type="button" class="ys-touch ys-touch-back" aria-label="Previous story"></button><button type="button" class="ys-touch ys-touch-next" aria-label="Next story"></button><button type="button" class="ys-start">▶ Play stories</button></div><div class="ys-controls"><button type="button" data-ys="prev" aria-label="Previous story">‹</button><button type="button" data-ys="play">▶ Play</button><button type="button" data-ys="next" aria-label="Next story">›</button><button type="button" data-ys="restart" aria-label="Restart stories">↻</button><button type="button" data-ys="expand" aria-label="Full screen">⛶</button></div></div><div class="ys-editor"><div class="ys-intro"><span class="ys-overline">9:16 / 1080 × 1920</span><h3 data-ys-title></h3><p data-ys-caption></p></div><label for="ys-story">Choose a story</label><select id="ys-story"></select><label for="ys-layout">Collage style</label><div class="ys-layout" role="group" aria-label="Collage style"><button type="button" data-layout="editorial" aria-pressed="true"><span class="ys-swatch ed"></span>Editorial</button><button type="button" data-layout="mosaic" aria-pressed="false"><span class="ys-swatch mo"></span>Mosaic</button><button type="button" data-layout="film" aria-pressed="false"><span class="ys-swatch fi"></span>Film strip</button></div><p class="ys-hint">Select a collage layout to regenerate the Top Songs, Albums, Artists or New Artists story.</p><div class="ys-downloads"><button type="button" class="ym-btn" data-ys="png">Download PNG</button><button type="button" class="ym-btn ym-outline" data-ys="video">Export video</button></div><p class="ys-hint">Full-resolution image or silent animated video. Use in Instagram Stories and other vertical formats.</p><p class="ys-feedback" role="status"></p></div></div>';
 const q=s=>host.querySelector(s),qa=s=>[...host.querySelectorAll(s)],canvas=q('canvas'),c=canvas.getContext('2d');
 if(!c){host.textContent='Your browser does not support canvas stories.';return}
 const sel=q('#ys-story'),title=q('[data-ys-title]'),caption=q('[data-ys-caption]'),feedback=q('.ys-feedback'),start=q('.ys-start');
 const progress=q('.ys-progress');const bars=deck.map((s,i)=>{const b=document.createElement('button');b.type='button';b.setAttribute('aria-label',s.label);b.innerHTML='<span></span>';b.onclick=()=>go(i);progress.append(b);return b});
 deck.forEach((s,i)=>{const o=document.createElement('option');o.value=String(i);o.textContent=s.label;sel.append(o)});
 const recorderType=availableRecorder();if(recorderType===null){q('[data-ys="video"]').disabled=true;q('[data-ys="video"]').title='Video export is unavailable in this browser.'}
 function draw(){if(disposed||!host.isConnected)return;paint(c,deck[index],match.matches?DURATION*.7:elapsed,cache.map,theme,complete);
  bars.forEach((b,i)=>{b.firstElementChild.style.width=(i<index?100:i===index?elapsed/DURATION*100:0)+'%';b.setAttribute('aria-current',i===index?'step':'false')});
 }
 function describe(s){return s.entries.map((e,i)=>(s.type==='collage'?'#'+(i+1)+' ':'')+e.name+(e.kind!=='artist'&&e.artist?' - '+e.artist:'')).join(' · ')}
 function prepare(s){cache.prepare(s.entries).then(()=>{if(!disposed&&host.isConnected)draw()})}
 function sync(){
  const s=deck[index];sel.value=String(index);title.textContent=s.label;caption.textContent=describe(s);canvas.setAttribute('aria-label',s.label+': '+describe(s)+(complete?'':' (provisional)'));
  q('[data-ys="prev"]').disabled=index===0;q('[data-ys="next"]').disabled=index===deck.length-1;
  q('[data-ys="play"]').textContent=playing?'Ⅱ Pause':'▶ Play';
  if(!exporting)feedback.textContent='';
  start.hidden=seen;prepare(s);const next=deck[index+1];if(next)prepare(next);draw();
 }
 function stop(){playing=false;cancelAnimationFrame(frame);frame=0;last=0;q('[data-ys="play"]').textContent='▶ Play'}
 function tick(t){
  if(!host.isConnected){dispose();return}if(!playing)return;
  if(last)elapsed+=Math.max(0,t-last);last=t;
  if(elapsed>=DURATION){if(index===deck.length-1){elapsed=DURATION;stop();draw();return}index++;elapsed=0;sync()}
  draw();frame=requestAnimationFrame(tick);
 }
 function play(){if(exporting)return;if(playing){stop();return}seen=true;start.hidden=true;if(elapsed>=DURATION){if(index===deck.length-1)index=0;elapsed=0}else if(elapsed===DURATION*.7)elapsed=0;
  playing=true;last=0;sync();frame=requestAnimationFrame(tick)}
 function go(i){if(exporting)return;index=clamp(i,0,deck.length-1);elapsed=playing?0:DURATION*.7;seen=true;sync()}
 function dispose(){disposed=true;stop();observer.disconnect();document.removeEventListener('visibilitychange',onVisibility);document.removeEventListener('keydown',onEscape)}
 const onVisibility=()=>{if(document.hidden&&playing)stop()};
 document.addEventListener('visibilitychange',onVisibility);
 const viewer=q('.ys-viewer'),expand=q('[data-ys="expand"]');
 function toggleExpand(force){
  const active=typeof force==='boolean'?force:!viewer.classList.contains('ys-expanded');
  viewer.classList.toggle('ys-expanded',active);expand.textContent=active?'×':'⛶';expand.setAttribute('aria-label',active?'Exit full screen':'Full screen');expand.setAttribute('aria-pressed',String(active));
 }
 const onEscape=e=>{if(e.key==='Escape'&&viewer.classList.contains('ys-expanded'))toggleExpand(false)};
 expand.onclick=()=>toggleExpand();document.addEventListener('keydown',onEscape);
 const observer=new MutationObserver(()=>{if(!host.isConnected)dispose()});observer.observe(document.body,{childList:true,subtree:true});
 start.onclick=play;q('[data-ys="play"]').onclick=play;q('[data-ys="prev"]').onclick=()=>go(index-1);q('[data-ys="next"]').onclick=()=>go(index+1);
 q('.ys-touch-back').onclick=()=>go(index-1);q('.ys-touch-next').onclick=()=>go(index+1);
 q('[data-ys="restart"]').onclick=()=>{stop();index=0;elapsed=0;seen=true;sync();play()};
 sel.onchange=()=>go(Number(sel.value));
 qa('[data-layout]').forEach(b=>b.onclick=()=>{if(exporting)return;theme=b.dataset.layout;qa('[data-layout]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));if(deck[index].type!=='collage'){const i=deck.findIndex(s=>s.type==='collage');if(i>=0)go(i)}else draw()});
 q('.ys-viewer').addEventListener('keydown',e=>{if(e.key==='ArrowLeft'){e.preventDefault();go(index-1)}if(e.key==='ArrowRight'){e.preventDefault();go(index+1)}});
 function lock(on){exporting=on;qa('button,select').forEach(b=>{if(b!==start)b.disabled=on});if(!on){q('[data-ys="video"]').disabled=recorderType===null;sync()}}
 function exportName(s,ext){return 'daegon-2026-'+s.id+(s.type==='collage'?'-'+theme:'')+(complete?'':'-preview')+'.'+ext}
 async function ready(s){feedback.textContent='Preparing artwork…';await cache.prepare(s.entries);if(disposed)throw new Error('Story closed');const missing=s.entries.filter(e=>!cache.map.get(assetKey(e))?.image).length;return missing?' '+missing+' image(s) unavailable for export; typographic placeholders used.':''}
 q('[data-ys="png"]').onclick=async()=>{
  if(exporting)return;stop();seen=true;start.hidden=true;lock(true);const s=deck[index];let message='';
  try{const warning=await ready(s);const out=document.createElement('canvas');out.width=W;out.height=H;paint(out.getContext('2d'),s,DURATION*.8,cache.map,theme,complete);
   const blob=await new Promise((res,rej)=>out.toBlob(b=>b?res(b):rej(new Error('PNG export failed')),'image/png'));download(blob,exportName(s,'png'));message='PNG generated.'+warning;
  }catch(e){message='Could not export PNG. Please try again.'}finally{if(!disposed){lock(false);feedback.textContent=message}}
 };
 q('[data-ys="video"]').onclick=async()=>{
  if(exporting||recorderType===null)return;stop();seen=true;start.hidden=true;lock(true);const s=deck[index];let stream,recorder,raf=0,message='';
  try{
   const warning=await ready(s),out=document.createElement('canvas');out.width=W;out.height=H;const oc=out.getContext('2d');paint(oc,s,0,cache.map,theme,complete);
   stream=out.captureStream(30);recorder=new MediaRecorder(stream,{...(recorderType?{mimeType:recorderType}:{}),videoBitsPerSecond:6000000});
   const chunks=[],done=new Promise((res,rej)=>{recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};recorder.onerror=()=>rej(new Error('Recording failed'));recorder.onstop=()=>res(new Blob(chunks,{type:recorder.mimeType||recorderType||'video/webm'}))});
   recorder.start();const t0=performance.now();
   await Promise.all([done,new Promise(resolve=>{
    const step=t=>{const n=Math.min(DURATION,t-t0);if(disposed||recorder.state==='inactive'){resolve();if(recorder.state==='recording')recorder.stop();return}
     paint(oc,s,n,cache.map,theme,complete);feedback.textContent='Rendering video… '+Math.round(n/DURATION*100)+'%';
     if(n>=DURATION){recorder.stop();resolve()}else raf=requestAnimationFrame(step)};
    raf=requestAnimationFrame(step);
   })]).then(([blob])=>{if(!blob.size)throw new Error('Empty video');if(!disposed)download(blob,exportName(s,blob.type.includes('mp4')?'mp4':'webm'))});
   message='Animated video generated.'+warning;
  }catch(e){message='Video export failed in this browser. Try Download PNG or another browser.'}finally{
   cancelAnimationFrame(raf);if(recorder?.state==='recording')recorder.stop();stream?.getTracks().forEach(t=>t.stop());if(!disposed){lock(false);feedback.textContent=message}
  }
 };
 sync();
}
const api={buildDeck,paint,mount,layouts};
if(typeof module!=='undefined'&&module.exports)module.exports=api;
if(root)root.DaegonYecStories=api;
})(typeof window!=='undefined'?window:null);
