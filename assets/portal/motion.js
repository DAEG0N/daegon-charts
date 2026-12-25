/* Daegon Motion: scroll reveal, FLIP rows, sliding indicators, live counters.
   Self-contained IIFE; loads after router.js. See assets/portal/README.md. */
/* ============================================================
   Daegon Motion v3 — revelação ao rolar, progresso de leitura,
   header reativo, troca de tema suave e barra de carregamento
   nas páginas que ainda não tinham DaegonMotion.
   Sem JS ou sem IntersectionObserver, nada fica escondido.
   ============================================================ */
(function(){
'use strict';
var root=document.documentElement;
var reduced=false,finePointer=false;
try{reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches}catch(e){}
try{finePointer=window.matchMedia('(hover: hover) and (pointer: fine)').matches}catch(e){}
root.classList.add('dc-motion');

/* Barra de progresso de leitura */
var progressBar=document.createElement('div');
progressBar.id='dcScrollProgress';
progressBar.setAttribute('aria-hidden','true');
document.body.appendChild(progressBar);
var scrollTicking=false;
function onScroll(){
  if(scrollTicking)return;
  scrollTicking=true;
  requestAnimationFrame(function(){
    scrollTicking=false;
    var max=document.documentElement.scrollHeight-window.innerHeight;
    var ratio=max>0?Math.min(1,Math.max(0,window.scrollY/max)):0;
    progressBar.style.transform='scaleX('+ratio+')';
    root.classList.toggle('dc-scrolled',window.scrollY>8);
    updateParallax();
  });
}
window.addEventListener('scroll',onScroll,{passive:true});
window.addEventListener('resize',onScroll,{passive:true});
onScroll();

/* Revelação ao rolar: só esconde o que está abaixo da dobra */
var REVEAL_SELECTOR=[
  '.portal-hero','.portal-section','.portal-card','.portal-row','.portal-panel','.portal-no1',
  '.ref-home-section','.ref-side-section','.ref-top-card','.ref-first-card','.ref-beat-card',
  '.ref-home-no1','.aw2-card','.aw2-category','.aw-artist-card','.battle-card','.yec-browser-card',
  '.orig-period-card','.orig-record-row','.orig-top5','.dc-detail-panel','.dc-detail-hero',
  '.dc-detail-highlight','.beat-ref-article','.editorial-block','.dropouts',
  'main .card','main .orig-about-section','main .orig-about-card'
].join(',');
var observer=null;
if(!reduced&&typeof IntersectionObserver!=='undefined'){
  observer=new IntersectionObserver(function(entries){
    var batch=0;
    entries.forEach(function(entry){
      if(!entry.isIntersecting)return;
      observer.unobserve(entry.target);
      var el=entry.target;
      el.style.transitionDelay=Math.min(batch*45,225)+'ms';
      batch++;
      requestAnimationFrame(function(){el.classList.add('dc-in')});
      setTimeout(function(){
        el.classList.remove('dc-reveal','dc-in');
        el.style.transitionDelay='';
      },1250);
    });
  },{rootMargin:'0px 0px -6% 0px',threshold:0.04});
}
function scanReveal(scope,animateVisible){
  if(!scope||!scope.querySelectorAll)return;
  var nodes=[];
  if(scope.matches&&scope.matches(REVEAL_SELECTOR))nodes.push(scope);
  scope.querySelectorAll(REVEAL_SELECTOR).forEach(function(el){nodes.push(el)});
  var visibleBatch=0;
  nodes.forEach(function(el){
    if(el.dataset.dcRevealSeen)return;
    el.dataset.dcRevealSeen='1';
    if(reduced||!observer)return;
    var rect=el.getBoundingClientRect();
    if(rect.top>window.innerHeight*0.94){
      el.classList.add('dc-reveal');
      observer.observe(el);
    }else if(animateVisible&&el.animate){
      el.animate(
        [{opacity:0,transform:'translateY(16px) scale(.995)'},{opacity:1,transform:'translateY(0) scale(1)'}],
        {duration:540,delay:Math.min(visibleBatch*50,250),easing:'cubic-bezier(.22,1,.36,1)',fill:'backwards'}
      );
      visibleBatch++;
    }
  });
}
/* Conteúdo que entra depois (home, Awards, detalhes, artigos) */
if(typeof MutationObserver!=='undefined'){
  var pendingRoots=[],scanQueued=false;
  var queueScan=function(node){
    pendingRoots.push(node);
    if(scanQueued)return;
    scanQueued=true;
    requestAnimationFrame(function(){
      scanQueued=false;
      var roots=pendingRoots;pendingRoots=[];
      roots.forEach(function(r){if(r.isConnected)scanReveal(r,true)});
      flipScan();scanIndicators();scanCounters();
    });
  };
  new MutationObserver(function(mutations){
    mutations.forEach(function(m){
      m.addedNodes.forEach(function(node){
        if(node.nodeType!==1)return;
        /* Fora da UI do site (ex.: DOM oculto do gerador de imagens) não anima */
        if(node.closest&&!node.closest('.page,.portal-page,main'))return;
        queueScan(node);
      });
    });
  }).observe(document.body,{childList:true,subtree:true});
}

/* Troca de tema com transição suave de cores */
document.addEventListener('click',function(e){
  if(e.target.closest&&e.target.closest('#themeToggle,.theme-btn')){
    root.classList.add('dc-theme-anim');
    setTimeout(function(){root.classList.remove('dc-theme-anim')},560);
  }
},true);

/* ---- Daegon Motion v3: continuidade entre estados ---- */

/* Parallax mínimo da capa do nº 1 (desktop, ponteiro fino) */
var no1Img=null;
function updateParallax(){
  if(reduced||!finePointer||window.innerWidth<768)return;
  if(!no1Img||!no1Img.isConnected){
    no1Img=document.querySelector('.chart-list .cover.one .artwork-slot img,.chart-list .cover.artist-one .artwork-slot img');
  }
  if(!no1Img)return;
  var r=no1Img.getBoundingClientRect();
  if(r.bottom<-80||r.top>window.innerHeight+80)return;
  var offset=Math.max(-6,Math.min(6,((r.top+r.height/2)-window.innerHeight/2)*-0.014));
  no1Img.style.setProperty('--dc-parallax',offset.toFixed(1)+'px');
}

/* FLIP das linhas: snapshot no clique (antes do render), deslize depois.
   Só linhas perto da viewport; quem fica não reanima; quem entra surge;
   quem sai vira fantasma rápido quando não há rolagem no meio. */
var flipPending=null;
function chartFlipKey(el){
  var parts=(el.getAttribute('data-key')||'').split('|');
  return parts.length>2?parts.slice(2).join('|'):parts.join('|');
}
function homeFlipKey(el){
  var t=el.querySelector('.ref-top-title'),sub=el.querySelector('.ref-top-sub');
  return ((t?t.textContent:'')+'|'+(sub?sub.textContent:'')).trim().toLowerCase();
}
function captureRows(list,keyFn){
  var map={},count=0,ghosts=0;
  list.forEach(function(el){
    if(count>=40)return;
    var rect=el.getBoundingClientRect();
    if(rect.bottom<-240||rect.top>window.innerHeight+240)return;
    var key=keyFn(el);
    if(!key||map[key])return;
    var clone=null;
    if(ghosts<8&&rect.bottom>0&&rect.top<window.innerHeight){
      clone=el.cloneNode(true);
      clone.removeAttribute('id');
      clone.querySelectorAll('[id]').forEach(function(n){n.removeAttribute('id')});
      clone.setAttribute('aria-hidden','true');
      ghosts++;
    }
    map[key]={x:rect.left+window.scrollX,y:rect.top+window.scrollY,
      vx:rect.left,vy:rect.top,w:rect.width,h:rect.height,clone:clone};
    count++;
  });
  return map;
}
function captureFlip(){
  if(reduced)return;
  var chart=document.querySelectorAll('#content .chart-card[data-key]:not(.skeleton-card)');
  var home=document.querySelectorAll('.ref-top-grid .ref-top-card');
  if(!chart.length&&!home.length)return;
  flipPending={at:Date.now(),scrollY:window.scrollY,
    chart:captureRows(chart,chartFlipKey),home:captureRows(home,homeFlipKey)};
}
document.addEventListener('click',function(e){
  if(!e.target.closest)return;
  if(e.target.closest('#prevBtn,#nextBtn,#prevBtnBottom,#nextBtnBottom,'+
    '.week-picker-option,[data-filter],#colorToggle,.chart-nav button,'+
    '.mobile-chart-menu button,[data-home-tab],.run-jump')){
    captureFlip();
  }
},true);
function applyFlip(list,snap,keyFn,pending){
  var newKeys={},near=[];
  list.forEach(function(el){
    var key=keyFn(el);
    if(key)newKeys[key]=1;
    var rect=el.getBoundingClientRect();
    if(rect.bottom>-160&&rect.top<window.innerHeight+160)near.push({el:el,key:key,rect:rect});
  });
  var enterIdx=0;
  near.slice(0,28).forEach(function(item){
    var old=snap[item.key];
    item.el.style.animation='none';
    if(old){
      var dx=old.x-(item.rect.left+window.scrollX);
      var dy=old.y-(item.rect.top+window.scrollY);
      if(Math.abs(dx)<=2&&Math.abs(dy)<=2)return; /* ficou: continuidade */
      if(Math.abs(dy)<=2600&&Math.abs(dx)<=1200&&item.el.animate){
        item.el.classList.add('dc-flipping');
        var anim=item.el.animate(
          [{transform:'translate('+dx+'px,'+dy+'px)'},{transform:'translate(0,0)'}],
          {duration:480,easing:'cubic-bezier(.22,1,.36,1)'});
        var done=function(){item.el.classList.remove('dc-flipping')};
        if(anim)anim.onfinish=done;
        setTimeout(done,620);
        var rank=item.el.querySelector('.rank-num,.m-rank-num,.ref-rank-badge');
        if(rank&&rank.animate){
          rank.animate([{transform:'scale(1.18)'},{transform:'scale(1)'}],
            {duration:420,delay:70,easing:'cubic-bezier(.22,1,.36,1)'});
        }
        return;
      }
    }
    if(item.el.animate){
      item.el.animate(
        [{opacity:0,transform:'translateY(14px) scale(.995)'},
         {opacity:1,transform:'translateY(0) scale(1)'}],
        {duration:420,delay:Math.min(enterIdx*22,176),
         easing:'cubic-bezier(.22,1,.36,1)',fill:'backwards'});
      enterIdx++;
    }
  });
  /* Saídas: fantasma curto, só sem rolagem entre captura e render */
  if(Math.abs(window.scrollY-pending.scrollY)<4){
    var ghosts=0;
    Object.keys(snap).forEach(function(key){
      var old=snap[key];
      if(ghosts>=6||newKeys[key]||!old.clone)return;
      var c=old.clone;
      c.className+=' dc-flip-ghost';
      c.style.left=old.vx+'px';c.style.top=old.vy+'px';
      c.style.width=old.w+'px';c.style.height=old.h+'px';
      document.body.appendChild(c);
      ghosts++;
      if(c.animate){
        var a=c.animate(
          [{opacity:1,transform:'translateY(0) scale(1)'},
           {opacity:0,transform:'translateY(12px) scale(.99)'}],
          {duration:260,easing:'cubic-bezier(.22,1,.36,1)',fill:'forwards'});
        if(a)a.onfinish=function(){c.remove()};
        setTimeout(function(){c.remove()},460);
      }else{c.remove()}
    });
  }
}
function flipScan(){
  if(reduced||!flipPending)return;
  if(Date.now()-flipPending.at>8000){flipPending=null;return}
  var pending=flipPending,did=false;
  var chart=document.querySelectorAll('#content .chart-card[data-key]:not(.skeleton-card)');
  var home=document.querySelectorAll('.ref-top-grid .ref-top-card');
  if(chart.length&&Object.keys(pending.chart).length){
    applyFlip(chart,pending.chart,chartFlipKey,pending);did=true;
  }
  if(home.length&&Object.keys(pending.home).length){
    applyFlip(home,pending.home,homeFlipKey,pending);did=true;
  }
  if(did)flipPending=null;
}

/* Indicador deslizante do item ativo. Sobrevive a re-render do
   contêiner guardando o retângulo anterior e deslizando dele. */
var INDICATOR_GROUPS=[
  {sel:'.chart-nav',key:'chart-nav',item:'button'},
  {sel:'.ref-home-tabs',key:'home-tabs',item:'button'},
  {sel:'.dc-detail-tabs',key:'detail-tabs',item:'button'},
  {sel:'.beat-ref-tabs',key:'beat-tabs',item:'a'}
];
var indicatorPrev={},indicatorQueued=false,indicatorInstant=false;
function relRect(host,item){
  var hr=host.getBoundingClientRect(),ir=item.getBoundingClientRect();
  return {x:ir.left-hr.left+host.scrollLeft,y:ir.top-hr.top+host.scrollTop,
    w:ir.width,h:ir.height};
}
function placeIndicator(ind,r){
  ind.style.width=r.w+'px';ind.style.height=r.h+'px';
  ind.style.transform='translate3d('+r.x+'px,'+r.y+'px,0)';
}
function scanIndicators(instant){
  if(instant)indicatorInstant=true;
  if(indicatorQueued)return;
  indicatorQueued=true;
  requestAnimationFrame(function(){
    indicatorQueued=false;
    var useInstant=indicatorInstant;indicatorInstant=false;
    INDICATOR_GROUPS.forEach(function(group){
      document.querySelectorAll(group.sel).forEach(function(host){
        if(!host.getBoundingClientRect().width)return;
        var active=host.querySelector(group.item+'.active');
        if(!active){host.classList.remove('dc-indicator-ready');return}
        var ind=null;
        for(var i=0;i<host.children.length;i++){
          if(host.children[i].classList.contains('dc-slide-indicator')){ind=host.children[i];break}
        }
        var created=false;
        if(!ind){
          ind=document.createElement('span');
          ind.className='dc-slide-indicator';
          ind.setAttribute('aria-hidden','true');
          host.insertBefore(ind,host.firstChild);
          host.classList.add('dc-slide-host');
          created=true;
        }
        var r=relRect(host,active);
        var prev=indicatorPrev[group.key];
        if(created&&prev&&!reduced&&!useInstant&&
           (Math.abs(prev.x-r.x)>2||Math.abs(prev.y-r.y)>2)){
          placeIndicator(ind,prev);
          host.classList.add('dc-indicator-ready');
          requestAnimationFrame(function(){placeIndicator(ind,r)});
        }else if(created||useInstant||reduced){
          host.classList.add('dc-indicator-instant');
          placeIndicator(ind,r);
          requestAnimationFrame(function(){
            host.classList.remove('dc-indicator-instant');
            host.classList.add('dc-indicator-ready');
          });
        }else{
          placeIndicator(ind,r);
          host.classList.add('dc-indicator-ready');
        }
        indicatorPrev[group.key]=r;
      });
    });
  });
}
window.addEventListener('resize',function(){scanIndicators(true)},{passive:true});

/* Números vivos: contam ao entrar na tela ou ao trocar de valor,
   com a mesma formatação e o valor final exato. */
var COUNTER_SELECTOR='.dc-detail-metric strong,'+
  '.dc-detail-highlight strong:not(.dc-detail-date-value),'+
  '.orig-summary-value,.dc-detail-track-stat b';
var activeCounters=0,counterObserver=null;
function parseCount(text){
  var m=/^()([0-9][0-9,]*(?:\.[0-9]+)?)([^0-9·\/]{0,12})$/.exec(text.trim());
  if(!m)return null;
  var raw=m[2],value=parseFloat(raw.replace(/,/g,''));
  if(!isFinite(value)||value<2)return null;
  return {prefix:m[1],value:value,
    decimals:raw.indexOf('.')>=0?raw.split('.')[1].length:0,
    grouped:raw.indexOf(',')>=0||value>=1000,suffix:m[3]};
}
function formatCount(p,v){
  var n=p.decimals?v.toFixed(p.decimals):String(Math.round(v));
  if(p.grouped){
    var parts=n.split('.');
    parts[0]=parts[0].replace(/\B(?=(\d{3})+(?!\d))/g,',');
    n=parts.join('.');
  }
  return p.prefix+n+p.suffix;
}
function animateCounter(el,parsed,finalText,from){
  if(activeCounters>=20){el.textContent=finalText;el.dataset.dcCountDone='1';return}
  activeCounters++;
  el.dataset.dcCounting='1';
  var token=(parseInt(el.dataset.dcCountToken||'0',10)+1);
  el.dataset.dcCountToken=String(token);
  var duration=Math.min(950,620+Math.log10(parsed.value)*90);
  var start=null;
  function step(now){
    if(el.dataset.dcCountToken!==String(token)){activeCounters--;return}
    if(start===null)start=now;
    var t=Math.min(1,(now-start)/duration);
    var eased=1-Math.pow(1-t,4);
    el.textContent=t>=1?finalText:formatCount(parsed,from+(parsed.value-from)*eased);
    if(t<1){requestAnimationFrame(step)}
    else{
      el.dataset.dcCounting='';el.dataset.dcCountDone='1';activeCounters--;
    }
  }
  requestAnimationFrame(step);
}
if(!reduced&&typeof IntersectionObserver!=='undefined'){
  counterObserver=new IntersectionObserver(function(entries){
    entries.forEach(function(entry){
      if(!entry.isIntersecting)return;
      counterObserver.unobserve(entry.target);
      var el=entry.target,parsed=parseCount(el.dataset.dcCountFinal||'');
      if(parsed&&!el.dataset.dcCountDone){
        animateCounter(el,parsed,el.dataset.dcCountFinal,
          parseFloat(el.dataset.dcCountFrom||'0'));
      }
    });
  },{threshold:0.3});
}
function scanCounters(){
  if(reduced)return;
  document.querySelectorAll(COUNTER_SELECTOR).forEach(function(el){
    if(el.dataset.dcCounting)return;
    var text=el.textContent.trim();
    if(el.dataset.dcCountFinal===text)return;
    var parsed=parseCount(text);
    var from=parseFloat(el.dataset.dcCountFrom||'0');
    el.dataset.dcCountFinal=text;
    el.dataset.dcCountDone='';
    if(!parsed){el.dataset.dcCountFrom='0';return}
    el.dataset.dcCountFrom=String(parsed.value);
    var rect=el.getBoundingClientRect();
    if(!counterObserver||(rect.bottom>0&&rect.top<window.innerHeight)){
      animateCounter(el,parsed,text,from===parsed.value?0:from);
    }else{
      counterObserver.observe(el);
    }
  });
}

/* DaegonMotion: completa nas páginas sem a v1 e amplia a existente */
var existing=window.DaegonMotion;
if(existing&&existing.begin&&existing.reveal){
  var originalReveal=existing.reveal;
  existing.reveal=function(el){
    originalReveal(el);
    scanReveal(el||document.body,true);
  };
}else{
  var serial=0,timers=[];
  var loadBar=document.createElement('div');
  loadBar.id='dcLoadBar';
  loadBar.setAttribute('aria-hidden','true');
  document.body.appendChild(loadBar);
  var clearTimers=function(){timers.forEach(clearTimeout);timers=[]};
  var setWidth=function(n){loadBar.style.transform='scaleX('+n+')'};
  window.DaegonMotion={
    begin:function(){
      var id=++serial;clearTimers();
      root.classList.add('dc-loading');setWidth(.09);
      [[200,.35],[650,.62],[1600,.82],[5000,.92]].forEach(function(step){
        timers.push(setTimeout(function(){if(id===serial)setWidth(step[1])},step[0]));
      });
      return id;
    },
    current:function(id){return id===serial},
    finish:function(id){
      if(id!==serial)return;
      clearTimers();setWidth(1);
      timers.push(setTimeout(function(){
        if(id!==serial)return;
        root.classList.remove('dc-loading');
        timers.push(setTimeout(function(){if(id===serial)setWidth(0)},220));
      },180));
    },
    reveal:function(el){scanReveal(el||document.body,true)}
  };
}

/* Primeira varredura: visível não some, abaixo da dobra revela ao rolar */
scanReveal(document.body,false);
scanIndicators();scanCounters();
})();

/* Artist line fit (2026-12-25): when every credited artist does not fit
   on one line, shrink that line's font until it fits whole, without
   growing the row. Only nowrap artist lines are touched, only when
   they overflow, with a legibility floor. */
(function(){
'use strict';
var SELECTOR='.m-artist,.orig-period-artist,.exact-mobile-artist,.orig-top5-artist,.orig-summary-artist,.orig-record-artist,.ref-on-artist';
var MIN_PX=7.5;
function fitOne(el){
  el.style.removeProperty('font-size');
  var cs=window.getComputedStyle(el);
  if(cs.whiteSpace!=='nowrap')return;
  var avail=el.clientWidth;
  if(!avail)return;
  var base=parseFloat(cs.fontSize);
  if(!base||el.scrollWidth<=avail+1)return;
  var size=Math.max(MIN_PX,Math.floor(base*(avail/el.scrollWidth)*10)/10);
  el.style.setProperty('font-size',size+'px','important');
  /* Second pass for rounding and link spacing. */
  if(el.scrollWidth>avail+1&&size>MIN_PX){
    size=Math.max(MIN_PX,Math.floor(size*(avail/el.scrollWidth)*10)/10);
    el.style.setProperty('font-size',size+'px','important');
  }
}
var queued=false;
function fitAll(){
  queued=false;
  var els=document.querySelectorAll(SELECTOR);
  for(var i=0;i<els.length;i++)fitOne(els[i]);
}
function queue(){
  if(queued)return;
  queued=true;
  requestAnimationFrame(fitAll);
}
if(typeof MutationObserver!=='undefined'){
  new MutationObserver(queue).observe(document.body,{childList:true,subtree:true});
}
window.addEventListener('resize',queue,{passive:true});
window.addEventListener('orientationchange',queue,{passive:true});
if(document.fonts&&document.fonts.ready)document.fonts.ready.then(queue);
queue();
})();
