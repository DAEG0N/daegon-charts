(function(root){
'use strict';
// Progressive enhancement: data, anchors and controls are readable without animation.
const REVEAL=[
 '.ym-hero-top','.ym-year','.ym-hero-copy','.ym-hero-footer',
 '.ym-section-head','.ym-overview-card','.ym-winner','.ym-leader','.ym-new',
 '.ym-bar-row','.ym-genre','.ym-genre-entry','.ym-record','.ym-summary','.ym-race-top','.ym-race-controls',
 '.ym-range-labels','.ym-report-control','.ym-report-header','.ym-report-grid>div',
 '.ym-report-actions','.ym-history-grid','.ym-history-head','.ym-history-cards>article',
 '.ym-crown','.ym-more','.ym-footer','.ys-studio'
].join(',');
const clamp=(n,min=0,max=1)=>Math.max(min,Math.min(max,n));
const ease=t=>1-Math.pow(1-clamp(t),3);
function readingProgress(top,height,viewport,header=0){
 const span=Math.max(1,height-viewport+header);
 return clamp((header-top)/span);
}
function counterValue(target,progress){return Math.round(Math.max(0,target)*ease(progress))}
function mount(page,{fmtNum,isActive=()=>true}={}){
 const win=page.ownerDocument.defaultView,doc=page.ownerDocument;
 const slot=page.querySelector('.ym-nav-slot'),band=page.querySelector('.ym-nav-band'),nav=page.querySelector('.ym-jump'),progress=page.querySelector('.ym-reading-fill');
 if(!slot||!band||!nav||!progress)return {restoreAnchor(){}};
 const format=typeof fmtNum==='function'?fmtNum:(n=>n.toLocaleString('en-US'));
 const reduced=win.matchMedia('(prefers-reduced-motion: reduce)');
 const header=doc.querySelector('.site-header');
 const known=new WeakSet(),counts=new WeakSet(),pending=new Set(),jobs=new Map();
 const links=[...nav.querySelectorAll('a[href^="#"]')];
 const chapters=links.map(link=>({link,section:page.querySelector(link.getAttribute('href'))})).filter(c=>c.section);
 let scheduled=0,closed=false,lastActive=null,initialHash=win.location.hash;
 let revealObserver=null,countObserver=null,mutation=null,resize=null;
 const alive=()=>!closed&&page.isConnected&&isActive();
 function finishCount(el){
  const job=jobs.get(el);if(!job)return;
  win.cancelAnimationFrame(job.frame);el.textContent=job.final;el.classList.remove('ym-counting');jobs.delete(el);
 }
 function count(el,instant=false){
  if(counts.has(el))return;counts.add(el);
  const amount=Number(el.dataset.ymCount),final=el.textContent;
  if(instant||reduced.matches||!Number.isFinite(amount)||amount<=0||!final.trim())return;
  // Keep the final value in the accessibility tree and reserve its exact width.
  const end=doc.createElement('span'),visual=doc.createElement('span');
  end.className='ym-count-end';end.textContent=final;
  visual.className='ym-count-visual';visual.setAttribute('aria-hidden','true');
  visual.textContent=format(0);
  el.replaceChildren(end,visual);el.classList.add('ym-counting');
  const job={final,frame:0};jobs.set(el,job);
  const start=win.performance.now(),duration=amount<20?560:880;
  function tick(now){
   if(!alive()||!el.isConnected||reduced.matches){finishCount(el);return}
   const p=clamp((now-start)/duration);visual.textContent=format(counterValue(amount,p));
   if(p<1)job.frame=win.requestAnimationFrame(tick);else finishCount(el);
  }
  job.frame=win.requestAnimationFrame(tick);
 }
 function reveal(el,instant=false,delay=0){
  if(!pending.has(el))return;
  pending.delete(el);revealObserver?.unobserve(el);
  el.style.setProperty('--ym-reveal-delay',instant?'0ms':delay+'ms');
  el.dataset.ymReveal=instant?'instant':'shown';
 }
 function appear(el){
  if(known.has(el))return;known.add(el);
  if(reduced.matches||!revealObserver){el.dataset.ymReveal='instant';return}
  const rect=el.getBoundingClientRect();
  // Hash navigation and late data must never hide content already passed above the screen.
  if(rect.bottom<0){el.dataset.ymReveal='instant';return}
  el.dataset.ymReveal='pending';pending.add(el);revealObserver.observe(el);
 }
 function observeCount(el){
  if(counts.has(el)||!countObserver)return;
  if(reduced.matches||el.getBoundingClientRect().bottom<0){count(el,true);return}
  countObserver.observe(el);
 }
 function register(scope){
  if(!scope||scope.nodeType!==1)return;
  if(scope.matches(REVEAL))appear(scope);
  scope.querySelectorAll(REVEAL).forEach(appear);
  if(scope.matches('[data-ym-count]'))observeCount(scope);
  scope.querySelectorAll('[data-ym-count]').forEach(observeCount);
 }
 if('IntersectionObserver' in win){
  revealObserver=new win.IntersectionObserver(entries=>{
   let i=0;
   for(const e of entries.filter(e=>e.isIntersecting).sort((a,b)=>a.boundingClientRect.top-b.boundingClientRect.top||a.boundingClientRect.left-b.boundingClientRect.left)){
    // A small stagger for siblings entering together. Never serialise a long page.
    reveal(e.target,false,Math.min(i++*58,180));
   }
  },{threshold:0.08,rootMargin:'0px 0px -4% 0px'});
  countObserver=new win.IntersectionObserver(entries=>{
   for(const e of entries)if(e.isIntersecting){
    countObserver.unobserve(e.target);count(e.target);
   }
  },{threshold:0.3,rootMargin:'0px 0px -5% 0px'});
 }
 function currentHeader(){return Math.max(0,Math.round(header?.getBoundingClientRect().bottom||0))}
 function scrollUpdate(){
  scheduled=0;if(!alive()){dispose();return}
  const h=currentHeader(),pageRect=page.getBoundingClientRect(),slotRect=slot.getBoundingClientRect();
  const bandHeight=band.offsetHeight||46;
  const pinned=slotRect.top<=h&&pageRect.bottom>h+bandHeight;
  page.style.setProperty('--ym-header-offset',h+'px');
  page.style.setProperty('--ym-anchor-offset',(h+bandHeight+18)+'px');
  slot.style.minHeight=bandHeight+'px';
  band.style.setProperty('--ym-nav-top',h+'px');
  band.style.setProperty('--ym-nav-left',slotRect.left+'px');
  band.style.setProperty('--ym-nav-width',slotRect.width+'px');
  band.classList.toggle('ym-pinned',pinned);
  progress.style.transform='scaleX('+readingProgress(pageRect.top,pageRect.height,win.innerHeight,h).toFixed(4)+')';
  const boundary=h+bandHeight+Math.min(win.innerHeight*.19,150);
  let active=null;
  for(const c of chapters){if(c.section.getBoundingClientRect().top<=boundary)active=c;else break}
  if(active!==lastActive){
   lastActive=active;
   for(const c of chapters){
    if(c===active)c.link.setAttribute('aria-current','location');else c.link.removeAttribute('aria-current');
   }
   if(active&&nav.scrollWidth>nav.clientWidth){
    const r=active.link.getBoundingClientRect(),n=nav.getBoundingClientRect();
    if(r.left<n.left||r.right>n.right)nav.scrollTo({left:Math.max(0,nav.scrollLeft+(r.left+r.width/2)-(n.left+n.width/2)),behavior:reduced.matches?'auto':'smooth'});
   }
  }
 }
 function schedule(){if(!scheduled&&!closed)scheduled=win.requestAnimationFrame(scrollUpdate)}
 function scrollToHash(hash,{smooth=false}={}){
  if(!hash||!/^#[a-z\d-]+$/i.test(hash))return false;
  const target=page.querySelector(hash);if(!target)return false;
  // Compute the anchor offset now even before the nav reaches its pinned position.
  const offset=currentHeader()+(band.offsetHeight||46)+18;
  const y=Math.max(0,win.scrollY+target.getBoundingClientRect().top-offset);
  win.scrollTo({top:y,left:0,behavior:smooth&&!reduced.matches?'smooth':'auto'});
  schedule();return true;
 }
 function restoreAnchor(){
  if(!initialHash)return;
  const hash=initialHash;initialHash='';
  if(hash)win.requestAnimationFrame(()=>{if(alive())scrollToHash(hash)});
 }
 function onAnchor(e){
  const a=e.target.closest('a[href^="#"]');if(!a||!page.contains(a)||e.defaultPrevented||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
  const hash=a.getAttribute('href');if(!scrollToHash(hash,{smooth:true}))return;
  e.preventDefault();initialHash='';
  // Avoid triggering the SPA's popstate route reload when moving between sections.
  if(win.location.hash!==hash)win.history.replaceState(win.history.state,'',win.location.pathname+win.location.search+hash);
 }
 function onFocus(e){
  const el=e.target.closest('[data-ym-reveal="pending"]');if(el)reveal(el,true);
 }
 function onReduced(){
  if(!reduced.matches)return;
  for(const el of [...pending])reveal(el,true);
  for(const el of [...jobs.keys()])finishCount(el);
  page.querySelectorAll('[data-ym-count]').forEach(el=>count(el,true));
  schedule();
 }
 function dispose(){
  if(closed)return;closed=true;win.cancelAnimationFrame(scheduled);
  revealObserver?.disconnect();countObserver?.disconnect();mutation?.disconnect();resize?.disconnect();
  for(const el of [...pending])reveal(el,true);
  for(const el of [...jobs.keys()])finishCount(el);
  band.classList.remove('ym-pinned');
  win.removeEventListener('scroll',schedule);win.removeEventListener('resize',schedule);
  page.removeEventListener('click',onAnchor);page.removeEventListener('focusin',onFocus);
  reduced.removeEventListener?.('change',onReduced);
 }
 register(page);
 // Watch only additions to the special page, including asynchronously loaded chart cards.
 // The owning portal also tells us when SPA navigation has removed this page.
 mutation=new win.MutationObserver(records=>{
  if(!alive()){dispose();return}
  for(const record of records){
   for(const removed of record.removedNodes)if(removed.nodeType===1){
    for(const el of [...pending])if(removed===el||removed.contains(el)){
     // A reused race row may have been moved; leave it observed if still connected.
     if(!page.contains(el)){pending.delete(el);known.delete(el);revealObserver?.unobserve(el)}
    }
    for(const el of [...jobs.keys()])if((removed===el||removed.contains(el))&&!page.contains(el))finishCount(el);
    if(countObserver&&!page.contains(removed)){
     if(removed.matches('[data-ym-count]'))countObserver.unobserve(removed);
     removed.querySelectorAll('[data-ym-count]').forEach(el=>{if(!page.contains(el))countObserver.unobserve(el)});
    }
   }
   for(const node of record.addedNodes)if(node.nodeType===1&&page.contains(node))register(node);
  }
  schedule();
 });
 mutation.observe(page.closest('.portal-page')||page.parentElement.parentElement||page,{childList:true,subtree:true});
 if('ResizeObserver' in win){
  resize=new win.ResizeObserver(schedule);resize.observe(page);resize.observe(band);if(header)resize.observe(header);
 }
 win.addEventListener('scroll',schedule,{passive:true});win.addEventListener('resize',schedule,{passive:true});
 page.addEventListener('click',onAnchor);page.addEventListener('focusin',onFocus);
 reduced.addEventListener?.('change',onReduced);
 schedule();
 return {restoreAnchor,dispose};
}
const api={mount,readingProgress,counterValue};
if(typeof module!=='undefined'&&module.exports)module.exports=api;
if(root)root.DaegonYecMotion=api;
})(typeof window!=='undefined'?window:null);
