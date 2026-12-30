/* Daegon portal module: Song, album and artist detail routes.
   Classic script, loaded in order after chart-app.js; top-level names are
   shared across portal modules. See assets/portal/README.md. */
'use strict';
// Individual profiles: lightweight primary paint, independently updated chart components.
const DC_DETAIL_CHARTS={
  songs:{title:'Daegon 100',size:100,metric:'Points',field:'points'},
  albums:{title:'Top 100 Albums',size:100,metric:'Units',field:'units'},
  artists:{title:'Artist 50',size:50,metric:'Artist Points',field:'points'},
  digitalSongsSales:{title:'Digital Songs Sales',size:50,metric:'Sales',field:'sales'},
  streamingSongs:{title:'Streaming Songs',size:50,metric:'Streams',field:'streams'},
  topMusicVideos:{title:'Top Music Videos',size:50,metric:'Streams',field:'streams'},
  radioSongs:{title:'Radio Songs',size:40,metric:'Audience',field:'audience'},
  topAlbumSales:{title:'Top Album Sales',size:50,metric:'Sales',field:'sales'},
  topStreamingAlbums:{title:'Top Streaming Albums',size:50,metric:'Streams',field:'streams'}
};
function ensureDetailStyle(){
  if(document.getElementById('dc-individual-v4'))return;
  const style=document.createElement('style');style.id='dc-individual-v4';
  style.textContent="/* Profile design: artwork-led, high contrast, responsive, native Daegon identity. */\n.dc-detail-page{--detail-accent:#f47b20;--detail-ink:var(--foreground,#191919);--detail-sub:var(--muted-foreground,#65656b);--detail-line:var(--border,#dedee2);--detail-panel:var(--card,#fff);--detail-wash:var(--muted,#f0f0f0);width:100%;max-width:1120px;margin:0 auto;padding:0 0 42px;display:grid;gap:18px;min-width:0;color:var(--detail-ink);font-variant-numeric:tabular-nums}\n.dc-detail-page *{box-sizing:border-box}\n.dc-detail-page :is(button,a,select){touch-action:manipulation}\n.dc-detail-page :is(button,a,select):focus-visible{outline:2px solid var(--detail-accent);outline-offset:3px}\n.dc-detail-page button{font-family:inherit;cursor:pointer}\n.dc-detail-hero{position:relative;isolation:isolate;overflow:hidden;border-radius:26px;background:#1b1b1d;color:#fff;min-width:0;box-shadow:0 14px 38px #0002}\n.dc-detail-backdrop{position:absolute;inset:0;overflow:hidden;z-index:-2;background:radial-gradient(ellipse at 12% 2%,#6c351b88,transparent 65%),linear-gradient(130deg,#45312d,#19191c 65%)}\n.dc-detail-backdrop img{position:absolute;width:100%;height:100%;object-fit:cover;filter:blur(42px) saturate(.95);transform:scale(1.24);opacity:0;transition:opacity .55s ease}\n.dc-detail-hero.dc-art-ready .dc-detail-backdrop img{opacity:.75}\n.dc-detail-hero::before{content:\"\";position:absolute;z-index:-1;inset:0;background:linear-gradient(90deg,#0d0d12a8 0%,#10101370 42%,#101013d4 100%),linear-gradient(0deg,#101014bc,transparent 72%);pointer-events:none}\n.dc-detail-hero-top{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:16px 22px 0}\n.dc-detail-back,.dc-detail-hero-chart{color:#fff!important;text-decoration:none!important;display:inline-flex;align-items:center;gap:9px;min-height:44px;font-size:12px;font-weight:750}\n.dc-detail-back{padding:0 11px 0 2px}.dc-detail-back i{font-size:15px}\n.dc-detail-hero-chart{padding:0 12px;border:1px solid #ffffff28;border-radius:999px;background:#10101324;white-space:nowrap}\n.dc-detail-hero-chart:hover,.dc-detail-back:hover{color:#ffd7bd!important}\n.dc-detail-hero-grid{display:grid;grid-template-columns:minmax(190px,275px) minmax(0,1fr);gap:clamp(24px,4vw,52px);align-items:center;padding:24px 32px 40px}\n.dc-detail-art{position:relative;aspect-ratio:1;width:100%;min-width:0;overflow:hidden;border-radius:12px;background:linear-gradient(135deg,#64524e,#262629);box-shadow:0 14px 35px #0007;display:flex;align-items:center;justify-content:center}\n.dc-detail-art i{font-size:52px;color:#ffffff60}\n.dc-detail-art-img{position:absolute;inset:0;display:block;width:100%;height:100%;object-fit:cover;opacity:0;transition:opacity .42s ease}\n.dc-detail-art-img.loaded{opacity:1}\n.dc-detail-identity{min-width:0;display:flex;flex-direction:column;align-items:flex-start;gap:10px}\n.dc-detail-eyebrow{font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.18em;color:#ffb785;display:flex;align-items:center;gap:8px}\n.dc-detail-eyebrow::before{content:\"\";height:2px;width:20px;background:#ff9e5f;border-radius:2px}\n.dc-detail-title{margin:0!important;color:#fff!important;font-size:clamp(34px,4.6vw,64px)!important;font-weight:700!important;line-height:1.02!important;letter-spacing:-.035em!important;overflow-wrap:anywhere;text-transform:none!important;max-width:100%;text-wrap:balance}\n.dc-detail-title.long{font-size:clamp(30px,4vw,52px)!important;line-height:1.05!important;letter-spacing:-.03em!important}\n.dc-detail-credit{font-size:clamp(16px,2vw,21px);font-weight:550;line-height:1.4;color:#f1f0f0}\n.dc-detail-credit a{color:#fff!important;text-decoration:none!important}.dc-detail-credit a:hover{text-decoration:underline!important}\n.dc-detail-release{color:#ffffffb0;font-size:13px;line-height:1.4;overflow-wrap:anywhere}\n.dc-detail-status{display:flex;flex-wrap:wrap;align-items:center;gap:8px;color:#fff;font-size:13px}\n.dc-detail-rank-chip{display:inline-flex;align-items:center;gap:6px;color:#fff!important;background:#ffffff13;border:1px solid #ffffff20;padding:7px 10px;border-radius:999px;text-decoration:none!important;font-weight:600}\n.dc-detail-rank-chip.live{background:#ff7d251c;border-color:#ff9e5f70;color:#ffd4b8!important}\n.dc-detail-rank-chip small{color:inherit;opacity:.85;font-size:11px;font-weight:550}\n.dc-detail-cert{display:flex;align-items:center;gap:12px;color:#fff;margin:3px 0;min-width:0}.dc-detail-cert[hidden]{display:none}\n.dc-detail-disc{width:46px;height:46px;flex:none;border-radius:50%;position:relative;background:repeating-radial-gradient(circle at center,#ffffff13 0 1px,#00000011 2px 3px,transparent 4px 5px),conic-gradient(from 35deg,#bd8428,#ffe6a4,#b07b24,#d7af58,#fff1b5,#bd8428);box-shadow:0 1px 5px #0007,inset 0 0 0 1px #ffffff26}\n.dc-detail-disc::after{content:\"\";position:absolute;width:30%;height:30%;top:35%;left:35%;border-radius:50%;background:radial-gradient(circle,#d5caba 0 15%,#494747 18% 100%);box-shadow:0 0 0 1px #fff4}\n.dc-detail-cert.platinum .dc-detail-disc,.dc-detail-cert.silver .dc-detail-disc{background:repeating-radial-gradient(circle,#ffffff16 0 1px,#00000016 2px 3px,transparent 4px 5px),conic-gradient(from 45deg,#84919c,#f2f7f9,#818996,#d5e0e5,#fff,#84919c)}\n.dc-detail-cert.diamond .dc-detail-disc{background:repeating-radial-gradient(circle,#ffffff20 0 1px,#00000016 2px 3px,transparent 4px 5px),conic-gradient(from 45deg,#85c4de,#e8f8ff,#96afcf,#e6f6ff,#b8e3f8,#85c4de)}\n.dc-detail-cert strong{display:block;font-size:16px;line-height:1.25;font-weight:650}.dc-detail-cert small{display:block;font-size:12px;color:#f4f1eeb5;margin-top:3px}\n.dc-detail-actions{display:flex;align-items:center;flex-wrap:wrap;gap:8px;margin-top:5px}\n.dc-detail-action{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:44px;padding:0 15px;border:1px solid #ffffff35;border-radius:999px;background:#ffffff13;color:#fff;font-weight:600;font-size:13px;transition:transform .16s,background .2s,border-color .2s}\n.dc-detail-action:hover{background:#ffffff25}.dc-detail-action:active{transform:scale(.96)}.dc-detail-action.active{background:#f47b20;border-color:#f47b20;color:#101012}\n.dc-detail-panel{border-radius:20px;border:1px solid var(--detail-line);background:var(--detail-panel);padding:22px;min-width:0;overflow:hidden}\n.dc-detail-panel-head{display:flex;justify-content:space-between;align-items:center;gap:16px;margin-bottom:16px;min-width:0}\n.dc-detail-panel h2{font-size:clamp(19px,2.2vw,23px);line-height:1.2;font-weight:650;letter-spacing:-.02em;text-transform:none!important;margin:0!important;color:var(--detail-ink)}\n.dc-detail-panel-note{margin:5px 0 0;color:var(--detail-sub);font-size:12.5px;line-height:1.5}\n.dc-detail-highlight-grid{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:12px}\n.dc-detail-highlight{min-width:0;border:1px solid var(--detail-line);border-radius:15px;padding:18px 20px;background:var(--detail-wash);display:flex;flex-direction:column;gap:6px;justify-content:center;min-height:92px;text-decoration:none!important;color:var(--detail-ink)!important}\n.dc-detail-highlight.peak{border-color:#f47b2060;background:linear-gradient(115deg,#f47b2018,transparent 90%),var(--detail-panel)}\n.dc-detail-highlight .dc-detail-metric-label{font-size:12px}\n.dc-detail-highlight strong{font-size:clamp(26px,3vw,34px);letter-spacing:-.02em;line-height:1.1;overflow-wrap:anywhere;font-weight:600}\n.dc-detail-highlight .dc-detail-date-value{font-size:clamp(20px,2.6vw,27px);letter-spacing:-.02em}\n.dc-detail-highlight.peak strong,.dc-detail-metric.accent strong{color:#c75d10}\nhtml.dark .dc-detail-highlight.peak strong,html.dark .dc-detail-metric.accent strong{color:#ff9f5a}\n.dc-detail-highlight small,.dc-detail-metric small{color:var(--detail-sub);font-size:11.5px;line-height:1.45;display:block}\n.dc-detail-highlight:hover{border-color:var(--detail-accent)}\n.dc-detail-metrics-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:1px;background:var(--detail-line);border:1px solid var(--detail-line);border-radius:14px;overflow:hidden}\n.dc-detail-metric{background:var(--detail-panel);padding:16px 14px;min-width:0;display:flex;flex-direction:column;gap:5px;min-height:76px;justify-content:center}\n.dc-detail-metric-label{font-size:11px;font-weight:600;letter-spacing:.02em;color:var(--detail-sub);line-height:1.35}\n.dc-detail-metric strong{font-size:clamp(21px,2.4vw,27px);font-weight:600;line-height:1.12;letter-spacing:-.02em;color:var(--detail-ink);overflow-wrap:anywhere}\n.dc-detail-metric strong.dc-detail-compact-value{font-size:clamp(18px,2vw,23px)}\n.dc-detail-totals-grid{grid-template-columns:repeat(3,minmax(0,1fr))}.dc-detail-artist-totals{grid-template-columns:repeat(4,minmax(0,1fr))}\n.dc-detail-totals-grid .dc-detail-metric{min-height:82px}\n.dc-detail-data-note{font-size:11px;color:var(--detail-sub);line-height:1.5;margin:12px 0 0}\n.dc-detail-period-list{display:grid}\n.dc-detail-period-row{display:flex;justify-content:space-between;align-items:baseline;gap:16px;padding:11px 2px;border-bottom:1px solid var(--detail-line);color:var(--detail-ink)!important;text-decoration:none!important;min-height:44px}\n.dc-detail-period-row:last-child{border-bottom:0}\n.dc-detail-period-row span{font-size:13.5px;font-weight:550;color:var(--detail-sub)}\n.dc-detail-period-row span b{color:var(--detail-ink);font-weight:650}\n.dc-detail-period-row strong{font-size:19px;font-weight:600;letter-spacing:-.015em;white-space:nowrap}\n.dc-detail-period-row strong.no1{color:#c75d10}\nhtml.dark .dc-detail-period-row strong.no1{color:#ff9f5a}\n.dc-detail-period-row:hover span b{color:var(--detail-accent)}\n.dc-detail-chart-select{color:var(--detail-ink);border:1px solid var(--detail-line);background:var(--detail-wash);padding:10px 24px 10px 12px;border-radius:10px;font-size:12px;font-weight:600;min-height:44px;max-width:100%;font-family:inherit}\n.dc-detail-chart-select-label{display:flex;flex-direction:column;gap:4px;min-width:0;color:var(--detail-sub);font-size:10px;font-weight:650}\n.dc-detail-chart-top{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 15px}\n.dc-detail-chart-chip{font-size:11px;padding:5px 9px;border-radius:999px;background:var(--detail-wash);border:1px solid var(--detail-line);color:var(--detail-sub);font-weight:550;line-height:1.4}\n.dc-detail-chart-chip b{color:var(--detail-ink);font-weight:650}\n.dc-detail-tabs{display:flex;gap:5px;background:var(--detail-wash);border:1px solid var(--detail-line);border-radius:12px;padding:4px;margin-bottom:16px}\n.dc-detail-tab{min-width:0;flex:1;min-height:42px;border:1px solid transparent;border-radius:9px;white-space:nowrap;padding:8px 6px;font-size:12.5px;font-weight:550;background:transparent;color:var(--detail-sub);transition:background .17s,color .17s,transform .17s}\n.dc-detail-tab.active{font-weight:650;background:var(--detail-panel);border-color:var(--detail-line);color:var(--detail-ink);box-shadow:0 2px 8px #0001}.dc-detail-tab.active::before{content:\"\";display:inline-block;width:6px;height:6px;border-radius:50%;background:var(--detail-accent);margin-right:6px;vertical-align:1px}\n.dc-detail-tab:active{transform:scale(.97)}\n.dc-detail-run-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(58px,1fr));gap:7px;min-width:0}\n.dc-detail-run-cell,.dc-detail-run-gap{display:flex;min-width:0;min-height:56px;align-items:center;justify-content:center;flex-direction:column;gap:5px;border-radius:10px;border:1px solid var(--detail-line);background:var(--detail-wash);color:var(--detail-ink)!important;text-decoration:none!important;padding:8px 3px;text-align:center;line-height:1.1}\n.dc-detail-run-cell strong{font-size:17px;line-height:1;font-weight:600;letter-spacing:-.01em}.dc-detail-run-cell time{font-size:9.5px;color:var(--detail-sub);font-weight:500;white-space:nowrap}\n.dc-detail-run-cell.rank-top10{border-color:#f47b2050;background:#f47b2015}.dc-detail-run-cell.rank-top10 strong{color:#c65e12}html.dark .dc-detail-run-cell.rank-top10 strong{color:#ffab70}\n.dc-detail-run-cell.rank-no1{background:#ff9b50;border-color:#ff9b50}.dc-detail-run-cell.rank-no1 strong,.dc-detail-run-cell.rank-no1 time{color:#241407!important}\n.dc-detail-run-cell:hover{border-color:var(--detail-accent);transform:translateY(-1px)}\n.dc-detail-run-gap{font-size:9.5px;color:var(--detail-sub)!important;gap:6px;border-style:dashed}.dc-detail-run-gap b{font-size:10px;font-weight:600}\n.dc-detail-run-legend{display:flex;flex-wrap:wrap;align-items:center;gap:12px;margin:14px 0 0;color:var(--detail-sub);font-size:11px;line-height:1.45}\n.dc-detail-run-legend span{display:inline-flex;align-items:center;gap:5px}.dc-detail-run-legend i{height:9px;width:9px;border-radius:2px;background:var(--detail-wash);border:1px solid var(--detail-line)}.dc-detail-run-legend i.no1{background:#ff9b50;border-color:#ff9b50}.dc-detail-run-legend i.top10{background:#f47b202b;border-color:#f47b2088}\n.dc-detail-more{width:100%;margin:15px 0 0;min-height:44px;border-radius:10px;border:1px solid var(--detail-line);color:var(--detail-ink);background:var(--detail-wash);font-size:13px;font-weight:600}.dc-detail-more:hover{border-color:var(--detail-accent)}\n.dc-detail-empty{min-height:100px;padding:22px 12px;text-align:center;color:var(--detail-sub);font-size:13px;display:flex;align-items:center;justify-content:center;flex-direction:column;gap:10px;line-height:1.45}.dc-detail-empty i{color:var(--detail-accent)}\n.dc-detail-graph{min-width:0}.dc-detail-graph svg{width:100%;height:auto;display:block;overflow:visible;color:var(--detail-sub)}\n.dc-detail-graph svg text{font:600 12px system-ui,sans-serif;fill:currentColor}.dc-detail-graph .grid-line{stroke:var(--detail-line);stroke-width:1;stroke-dasharray:3 4}\n.dc-detail-graph .chart-line{stroke:var(--detail-accent);stroke-width:2.8;stroke-linecap:round;stroke-linejoin:round;fill:none;vector-effect:non-scaling-stroke}\n.dc-detail-graph .point{fill:var(--detail-accent);stroke:var(--detail-panel);stroke-width:2}.dc-detail-graph .selected-line{stroke:var(--detail-accent);stroke-dasharray:3 4;opacity:.65}\n.dc-detail-graph-caption{font-size:11px;color:var(--detail-sub);margin:0 0 12px;line-height:1.45}\n.dc-detail-graph-controls{display:grid;grid-template-columns:44px 1fr 44px;align-items:center;gap:8px;margin-top:12px}\n.dc-detail-graph-controls button{height:44px;border:1px solid var(--detail-line);background:var(--detail-wash);border-radius:10px;color:var(--detail-ink)}.dc-detail-graph-controls button:disabled{opacity:.35;cursor:default}\n.dc-detail-graph-readout{display:flex;justify-content:center;align-items:center;gap:10px;text-decoration:none!important;color:var(--detail-ink)!important;border-radius:10px;background:var(--detail-wash);min-width:0;min-height:44px;font-size:12px;font-weight:600;text-align:center}.dc-detail-graph-readout strong{font-size:18px;font-weight:600;color:var(--detail-accent)}\n.dc-detail-history{width:100%;border-collapse:collapse;font-size:13px;table-layout:auto}.dc-detail-history th,.dc-detail-history td{text-align:left;border-bottom:1px solid var(--detail-line);padding:13px 8px;vertical-align:middle;white-space:nowrap}.dc-detail-history th{font-size:10.5px;color:var(--detail-sub);font-weight:600;text-transform:uppercase;letter-spacing:.035em}\n.dc-detail-history td:first-child a{display:flex;align-items:center;gap:6px;text-decoration:none!important;color:var(--detail-ink)!important;font-weight:700}.dc-detail-history td:last-child,.dc-detail-history th:last-child{text-align:right}.dc-detail-history .rank{font-weight:600;font-size:15px}.dc-detail-history .rank.no1{color:#c75d10}html.dark .dc-detail-history .rank.no1{color:#ff9f5a}\n.dc-detail-move.up{color:#198754}.dc-detail-move.down{color:#d94b4b}html.dark .dc-detail-move.up{color:#61c68d}html.dark .dc-detail-move.down{color:#ff9393}\n.dc-detail-track-summary,.dc-detail-artist-summary{grid-template-columns:repeat(3,minmax(0,1fr));margin-bottom:12px}\n.dc-detail-track-list{display:grid;gap:8px}.dc-detail-track-row{display:flex;align-items:center;gap:12px;min-width:0;padding:12px;border:1px solid var(--detail-line);border-radius:12px;background:var(--detail-panel)}\n.dc-detail-track-row .dc-detail-track-copy{flex:1;min-width:0}.dc-detail-track-title{font-size:15px;font-weight:650;color:var(--detail-ink)!important;text-decoration:none!important;line-height:1.3;overflow-wrap:anywhere;display:inline-block}.dc-detail-track-title:hover{color:var(--detail-accent)!important}\n.dc-detail-track-row small,.dc-detail-artist-row small{display:block;font-size:11px;color:var(--detail-sub);line-height:1.4;margin-top:4px;overflow-wrap:anywhere}\n.dc-detail-track-stat{text-align:right;flex:none;min-width:40px;font-size:11px;color:var(--detail-sub)}.dc-detail-track-stat b{display:block;font-size:18px;color:var(--detail-ink);letter-spacing:-.015em;font-weight:600}\n.dc-detail-track-toggle{width:44px;min-height:44px;flex:none;border-radius:9px;border:1px solid var(--detail-line);background:var(--detail-wash);color:var(--detail-ink)}.dc-detail-track-toggle[aria-expanded=\"true\"]{background:#f47b2017;border-color:#f47b2055;color:var(--detail-accent)}\n.dc-detail-track-body{border:1px solid var(--detail-line);border-radius:10px;padding:12px;margin-top:5px}\n.dc-detail-track-art{width:48px;aspect-ratio:1;flex:none;position:relative;background:var(--detail-wash);border-radius:7px;overflow:hidden;display:flex;align-items:center;justify-content:center;color:var(--detail-sub)}.dc-detail-track-art img{display:block;position:absolute;inset:0;width:100%;height:100%;object-fit:cover}\n.dc-detail-artist-row{display:grid;grid-template-columns:48px minmax(0,1fr) 66px 66px;gap:12px;align-items:center;border-bottom:1px solid var(--detail-line);padding:13px 0;color:var(--detail-ink)}.dc-detail-artist-row .dc-detail-track-copy{min-width:0}.dc-detail-artist-row .dc-detail-track-stat{text-align:center}\n.dc-detail-report{display:flex;justify-content:space-between;align-items:center;gap:16px;background:linear-gradient(120deg,#1b1b1d,#3d261d);border:1px solid #ffffff20;border-radius:17px;padding:22px 24px;color:#fff!important;text-decoration:none!important}.dc-detail-report small{display:block;font-size:11px;letter-spacing:.09em;text-transform:uppercase;color:#f4a66f;font-weight:700;margin-bottom:5px}.dc-detail-report strong{font-size:19px;letter-spacing:-.02em;font-weight:650}.dc-detail-report span{font-size:13px;font-weight:600;white-space:nowrap}\n@media(max-width:700px){\n .dc-detail-page{gap:12px;padding-bottom:24px}\n .dc-detail-hero{border-radius:20px}.dc-detail-hero-top{padding:9px 13px 0}\n .dc-detail-hero-chart,.dc-detail-back{font-size:11px}.dc-detail-hero-chart{padding:0 9px;min-height:40px}\n .dc-detail-hero-grid{grid-template-columns:minmax(0,1fr);justify-items:center;gap:19px;padding:12px 15px 26px}\n .dc-detail-art{width:min(58vw,220px);border-radius:9px}\n .dc-detail-hero::before{background:linear-gradient(0deg,#101013ef 0%,#101013af 49%,#1010135c 100%)}.dc-detail-backdrop img{filter:blur(30px) saturate(.9)}\n .dc-detail-identity{align-items:center;text-align:center;width:100%;gap:7px}.dc-detail-eyebrow{font-size:10px;letter-spacing:.16em}.dc-detail-eyebrow::before{width:14px}\n .dc-detail-title{font-size:clamp(30px,8.2vw,44px)!important;line-height:1.01!important}.dc-detail-title.long{font-size:clamp(28px,7.7vw,41px)!important;line-height:1.07!important}\n .dc-detail-credit{font-size:17px}.dc-detail-release{font-size:12px}.dc-detail-status,.dc-detail-actions{justify-content:center}.dc-detail-cert{text-align:left}.dc-detail-disc{width:40px;height:40px}.dc-detail-action{min-height:44px;padding:0 14px}\n .dc-detail-panel{border-radius:17px;padding:18px 16px}.dc-detail-panel-head{margin-bottom:13px;gap:10px;align-items:flex-start}.dc-detail-panel h2{font-size:20px}\n .dc-detail-highlight-grid{gap:8px;margin-bottom:8px}.dc-detail-highlight{min-height:84px;padding:14px 14px;border-radius:12px}.dc-detail-highlight strong{font-size:28px}.dc-detail-highlight .dc-detail-date-value{font-size:19px;line-height:1.15;letter-spacing:-.02em}.dc-detail-highlight small{font-size:10px}\n .dc-detail-metrics-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.dc-detail-track-summary,.dc-detail-artist-summary{grid-template-columns:repeat(3,minmax(0,1fr))}\n .dc-detail-metric{padding:14px 12px;min-height:72px;gap:5px}.dc-detail-metric strong{font-size:23px}.dc-detail-metric strong.dc-detail-compact-value{font-size:20px}.dc-detail-totals-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.dc-detail-totals-grid .dc-detail-metric:last-child{grid-column:span 2}.dc-detail-artist-totals .dc-detail-metric:last-child{grid-column:span 1}\n .dc-detail-chart-select{font-size:11px;max-width:155px;min-height:44px;padding:8px 22px 8px 9px}\n .dc-detail-run-grid{grid-template-columns:repeat(auto-fill,minmax(50px,1fr));gap:6px}.dc-detail-run-cell,.dc-detail-run-gap{min-height:52px;padding:8px 2px}.dc-detail-run-cell strong{font-size:16px}.dc-detail-run-cell time{font-size:9px}\n .dc-detail-history th,.dc-detail-history td{padding:11px 4px;font-size:11px}.dc-detail-history th{font-size:9px;letter-spacing:0}.dc-detail-history .rank{font-size:14px}\n .dc-detail-graph svg text{font-size:17px}.dc-detail-graph-readout{font-size:11px;gap:6px}\n .dc-detail-track-row{padding:10px 8px;gap:7px}.dc-detail-track-title{font-size:14px}.dc-detail-track-row small,.dc-detail-artist-row small{font-size:10px}\n .dc-detail-track-stat{min-width:34px;font-size:10px}.dc-detail-track-stat b{font-size:17px}.dc-detail-track-toggle{width:38px}\n .dc-detail-artist-row{grid-template-columns:40px minmax(0,1fr) 41px 43px;gap:8px;padding:12px 0}.dc-detail-artist-row .dc-detail-track-art{width:40px}.dc-detail-artist-row .dc-detail-track-title{font-size:13px}\n .dc-detail-report{border-radius:15px;padding:16px}.dc-detail-report strong{font-size:18px}.dc-detail-report span{font-size:11px}\n}\n@media(max-width:370px){.dc-detail-panel-head{flex-wrap:wrap}.dc-detail-chart-select{max-width:100%}.dc-detail-highlight .dc-detail-date-value{font-size:18px}.dc-detail-artist-row{grid-template-columns:34px minmax(0,1fr) 37px 39px;gap:5px}.dc-detail-artist-row .dc-detail-track-art{width:34px}.dc-detail-report{flex-wrap:wrap}}\n@media(prefers-reduced-motion:reduce){.dc-detail-page *{animation:none!important;transition:none!important;scroll-behavior:auto!important}}\n\n.dc-feat-badge{display:inline-block;font-size:9px;font-weight:800;letter-spacing:.14em;padding:2px 6px;border-radius:4px;background:#ff6d00;color:#16100a;vertical-align:1px}\n.dc-detail-artist-row small a{color:inherit;font-weight:700;text-decoration:none}\n.dc-detail-artist-row small a:hover{color:var(--detail-accent)}\n.dc-awards-panel[hidden]{display:none}\n.dc-awards-panel{animation:dc-awards-in .45s cubic-bezier(.22,1,.36,1) both;padding:34px 30px 26px}\n@keyframes dc-awards-in{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}\n.dc-awards-head{text-align:center;margin-bottom:26px}\n.dc-awards-eyebrow{font-size:11px;font-weight:800;text-transform:uppercase;letter-spacing:.22em;color:var(--detail-accent);margin-bottom:10px}\n.dc-awards-head h2{font-size:clamp(23px,3.2vw,33px);font-weight:700;letter-spacing:-.03em;line-height:1.15;text-wrap:balance}\n.dc-awards-head p{margin:10px 0 0;color:var(--detail-sub);font-size:13px;line-height:1.55}\n.dc-awards-summary{display:flex;justify-content:center;gap:clamp(40px,9vw,110px);padding:24px 0 26px;margin-bottom:8px;border-top:1px solid var(--detail-line);border-bottom:1px solid var(--detail-line)}\n.dc-awards-total{text-align:left;display:flex;flex-direction:column;gap:2px}\n.dc-awards-total span{font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.18em;color:var(--detail-sub)}\n.dc-awards-total strong{font-size:clamp(34px,4.2vw,48px);line-height:1.08;font-weight:600;letter-spacing:-.03em;color:var(--detail-ink)}\n.dc-awards-total.wins strong{color:#c75d10}\nhtml.dark .dc-awards-total.wins strong{color:#ff9f5a}\n.dc-awards-table{width:100%;border-collapse:collapse;font-size:14px}\n.dc-awards-table th{text-align:left;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.14em;color:var(--detail-sub);padding:14px 14px 12px 0;border-bottom:1px solid var(--detail-line);white-space:nowrap}\n.dc-awards-table td{text-align:left;vertical-align:top;padding:18px 14px 18px 0;border-bottom:1px solid var(--detail-line);line-height:1.5;overflow-wrap:anywhere}\n.dc-awards-table th:last-child,.dc-awards-table td:last-child{padding-right:0}\n.dc-awards-year-cell{font-weight:650;white-space:nowrap}\n.dc-awards-year-cell a{color:var(--detail-ink)!important;text-decoration:none!important;display:inline-flex;align-items:center;gap:6px;min-height:44px}\n.dc-awards-year-cell a:hover{color:var(--detail-accent)!important}\n.dc-awards-year-cell a i{font-size:10px;color:var(--detail-sub)}\n.dc-awards-cat{font-weight:600}\n.dc-awards-artists{color:var(--detail-sub)}\n.dc-awards-title{font-weight:600}\n.dc-awards-result{white-space:nowrap;color:var(--detail-sub);font-size:13px}\n.dc-awards-result.winner{color:#c75d10;font-weight:700}\nhtml.dark .dc-awards-result.winner{color:#ff9f5a}\n.dc-awards-result.winner::before{content:\"\";display:inline-block;width:8px;height:8px;border-radius:50%;background:#ff6d00;margin-right:8px;vertical-align:1px}\n.dc-awards-all{display:flex;justify-content:center;margin-top:24px}\n.dc-awards-all a{display:inline-flex;align-items:center;gap:8px;min-height:44px;padding:0 20px;border:1px solid var(--detail-line);border-radius:999px;color:var(--detail-ink)!important;text-decoration:none!important;font-size:13px;font-weight:700}\n.dc-awards-all a:hover{border-color:var(--detail-accent);color:var(--detail-accent)!important}\n@media(max-width:700px){\n .dc-awards-panel{padding:26px 16px 20px}\n .dc-awards-summary{gap:56px;padding:20px 0 22px}\n .dc-awards-table thead{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}\n .dc-awards-table,.dc-awards-table tbody,.dc-awards-table tr,.dc-awards-table td{display:block;width:100%}\n .dc-awards-table tr{position:relative;padding:16px 0 14px;border-bottom:1px solid var(--detail-line)}\n .dc-awards-table td{border-bottom:0;padding:0 84px 0 0}\n .dc-awards-table td.dc-awards-year-cell{padding-right:84px;margin-bottom:2px}\n .dc-awards-year-cell a{min-height:0}\n .dc-awards-cat{font-size:15px}\n .dc-awards-artists{font-size:13px;margin-top:2px}\n .dc-awards-title{font-size:14px;margin-top:2px;color:var(--detail-sub);font-weight:500}\n .dc-awards-table td.dc-awards-result{position:absolute;top:18px;right:0;width:auto;padding:0;text-align:right}\n}\n@media(prefers-reduced-motion:reduce){.dc-awards-panel{animation:none}}\n\n.dc-artist-tabs{position:relative;display:flex;gap:4px;background:var(--detail-wash);border:1px solid var(--detail-line);border-radius:14px;padding:4px}\n\n.dc-artist-tab-indicator{position:absolute;top:4px;bottom:4px;left:4px;width:calc(50% - 6px);border-radius:10px;background:var(--detail-panel);border:1px solid var(--detail-line);box-shadow:0 2px 8px #0001;transition:transform .32s cubic-bezier(.22,1,.36,1)}\n\n.dc-artist-tabs[data-active=awards] .dc-artist-tab-indicator{transform:translateX(calc(100% + 4px))}\n\n.dc-artist-tab{position:relative;z-index:1;flex:1;min-height:44px;border:0;border-radius:10px;background:transparent;color:var(--detail-sub);font-size:14px;font-weight:600;letter-spacing:.01em}\n\n.dc-artist-tab[aria-selected=true]{color:var(--detail-ink);font-weight:700}\n\n.dc-artist-tab[aria-selected=true]::before{content:\"\";display:inline-block;width:6px;height:6px;border-radius:50%;background:var(--detail-accent);margin-right:7px;vertical-align:2px}\n\n.dc-artist-tabpanel{display:grid;gap:18px;min-width:0}\n\n.dc-artist-tabpanel[hidden]{display:none}\n\n.dc-awards-role{display:block;font-size:12px;color:var(--detail-sub);font-weight:500;margin-top:2px}\n\n@media(max-width:700px){.dc-artist-tabpanel{gap:12px}}\n\n@media(prefers-reduced-motion:reduce){.dc-artist-tab-indicator{transition:none}}\n\n";
  document.head.appendChild(style);
}
function detailWeekDistance(a,b){return Math.round((Date.parse(a+'T00:00:00Z')-Date.parse(b+'T00:00:00Z'))/604800000)}
function detailRunInfo(data,slug,kind,id){
  const dates=[...(data?.dates||[])].sort(),runs=[];
  for(const date of dates){const e=(data.entriesByDate[date]||[]).find(x=>entitySlugMatches(x,kind,slug));if(e)runs.push({...e,date})}
  return detailSummarize(runs,id,dates);
}
function detailSummarize(runs,id,dates){
  const sorted=[...runs].sort((a,b)=>a.date.localeCompare(b.date));
  const peak=sorted.length?Math.min(...sorted.map(x=>Number(x.position)||999)):null;
  return {id,runs:sorted,dates:dates||sorted.map(x=>x.date),first:sorted[0],last:sorted.at(-1),peak,peakEntry:sorted.find(x=>Number(x.position)===peak),weeks:sorted.length,
    no1:sorted.filter(x=>Number(x.position)===1).length,top5:sorted.filter(x=>Number(x.position)<=5).length,top10:sorted.filter(x=>Number(x.position)<=10).length};
}
function detailValue(v){const s=String(v??'').trim();return s&&s!=='-'&&s!=='—'&&/\d/.test(s)?metricNumber(s):null}
function detailSum(runs,field){const valid=runs.map(r=>detailValue(r[field])).filter(v=>v!==null);return valid.length?valid.reduce((n,v)=>n+v,0):null}
function detailTotal(runs,totalField,weeklyField){for(let i=runs.length-1;i>=0;i--){const n=detailValue(runs[i][totalField]);if(n!==null)return n}return detailSum(runs,weeklyField)}
function detailNumber(n,type='salesUnits'){if(n===null||n===undefined)return '—';if(type===true||type==='streams'||type==='audience')return fmtStreams(n);if(type==='points')return fmtNum(n);return fmtSalesUnits(n)}
function detailMetric(label,value,note='',accent=false,full=''){
  const str=String(value??'—');
  return '<div class="dc-detail-metric'+(accent?' accent':'')+'"><span class="dc-detail-metric-label">'+esc(label)+'</span><strong class="'+(str.length>7?'dc-detail-compact-value':'')+'"'+(full?' aria-label="'+escAttr(full)+'" title="'+escAttr(full)+'"':'')+'>'+esc(str)+'</strong>'+(note?'<small>'+esc(note)+'</small>':'')+'</div>';
}
function detailLink(path,label,cls=''){return '<a class="'+escAttr(cls)+'" href="'+appHref(path)+'" data-portal-link="'+escAttr(path)+'">'+label+'</a>'}
function detailStatus(info){
  if(!info.last)return '';
  const active=info.last.date===info.dates.at(-1),path=chartPath(info.id,info.last.date);
  return detailLink(path,'<strong>#'+Number(info.last.position)+'</strong> <small>'+esc(active?'Current position':('Last charted · '+fmtShort(info.last.date)))+'</small> <i class="fas fa-arrow-up-right-from-square" aria-hidden="true"></i>','dc-detail-rank-chip'+(active?' live':''));
}
function detailHero(found,kind,info){
  const title=String(found.name||''),credit=kind==='artist'?'':artistLink(found.artist||'');
  const back=kind==='artist'?'/artists':kind==='album'?'/chart/daegon-albums-100':'/chart/daegon-100';
  const backTitle=kind==='artist'?'All artists':kind==='album'?'Albums chart':'Daegon 100';
  const chartTitle=DC_DETAIL_CHARTS[info.id].title;
  const album=kind==='song'&&found.album&&found.album!=='-'&&found.album!=='—'&&found.album.toLowerCase()!=='single'?'<div class="dc-detail-release">From <strong>'+esc(found.album)+'</strong></div>':'';
  return '<section class="dc-detail-hero"><div class="dc-detail-backdrop" aria-hidden="true"></div>'+
    '<div class="dc-detail-hero-top">'+detailLink(back,'<i class="fas fa-arrow-left" aria-hidden="true"></i> '+esc(backTitle),'dc-detail-back')+
    detailLink(chartPath(info.id,info.dates.at(-1)),esc(chartTitle)+' <i class="fas fa-chevron-right" aria-hidden="true"></i>','dc-detail-hero-chart')+'</div>'+
    '<div class="dc-detail-hero-grid"><div class="dc-detail-art"><i class="fas '+iconFor(kind)+'" aria-hidden="true"></i></div>'+
    '<div class="dc-detail-identity"><div class="dc-detail-eyebrow">'+esc(labelFor(kind))+'</div>'+
    '<h1 class="dc-detail-title'+(title.length>37?' long':'')+'">'+esc(title)+'</h1>'+
    (credit?'<div class="dc-detail-credit">'+credit+'</div>':'')+album+
    '<div class="dc-detail-status">'+detailStatus(info)+'</div>'+
    (kind==='artist'?'':'<div class="dc-detail-cert" data-detail-cert hidden aria-live="polite"><div class="dc-detail-disc" aria-hidden="true"></div><div><strong data-cert-title></strong><small data-cert-units></small></div></div>')+
    '<div class="dc-detail-actions"><button type="button" class="dc-detail-action" data-detail-favorite="'+escAttr(kind+':'+title)+'" aria-pressed="false"><i class="far fa-star" aria-hidden="true"></i><span>Favorite</span></button>'+
    '<button type="button" class="dc-detail-action" data-detail-share><i class="fas fa-share-alt" aria-hidden="true"></i><span>Share</span></button></div></div></div></section>';
}
function detailHydrateHero(page,entry,kind){
  const hero=page.querySelector('.dc-detail-hero'),art=hero?.querySelector('.dc-detail-art'),back=hero?.querySelector('.dc-detail-backdrop');
  if(!art||!back)return;
  const artwork=window.DaegonArtwork;
  const request=artwork?artwork.resolve(entry,{kind},resolveImage):resolveImage(entry,{kind});
  Promise.resolve(request).then(url=>{
    if(!hero.isConnected||!/^https:\/\//i.test(String(url||'')))return;
    const img=new Image();img.alt=kind==='artist'?entry.name:'Artwork for '+entry.name;img.className='dc-detail-art-img';img.decoding='async';img.fetchPriority='high';
    img.onload=()=>{
      if(!hero.isConnected)return;
      img.classList.add('loaded');hero.classList.add('dc-art-ready');
      art.querySelector('i')?.remove();
      const bg=new Image();bg.alt='';bg.setAttribute('aria-hidden','true');bg.decoding='async';bg.src=url;back.appendChild(bg);
    };
    img.onerror=()=>img.remove();img.src=url;art.appendChild(img);
  }).catch(()=>{});
}
function detailBindActions(page,title){
  const fav=page.querySelector('[data-detail-favorite]'),share=page.querySelector('[data-detail-share]');
  if(fav){
    const key='dc:fav:'+fav.dataset.detailFavorite;
    const sync=()=>{let on=false;try{on=localStorage.getItem(key)==='1'}catch{}fav.classList.toggle('active',on);fav.setAttribute('aria-pressed',String(on));fav.innerHTML='<i class="'+(on?'fas':'far')+' fa-star" aria-hidden="true"></i><span>'+(on?'Saved':'Favorite')+'</span>'};
    sync();fav.onclick=()=>{try{localStorage.setItem(key,localStorage.getItem(key)==='1'?'0':'1')}catch{}sync()};
  }
  if(share)share.onclick=async()=>{
    try{
      if(navigator.share){await navigator.share({title,url:location.href});return}
      if(navigator.clipboard?.writeText)await navigator.clipboard.writeText(location.href);
      else{const input=document.createElement('textarea');input.value=location.href;input.style.position='fixed';input.style.opacity='0';document.body.appendChild(input);input.select();const ok=document.execCommand('copy');input.remove();if(!ok)throw Error('Copy unavailable')}
      share.querySelector('span').textContent='Link copied';setTimeout(()=>{if(share.isConnected)share.querySelector('span').textContent='Share'},2200);
    }catch(e){if(e?.name!=='AbortError'){share.querySelector('span').textContent='Try again';setTimeout(()=>{if(share.isConnected)share.querySelector('span').textContent='Share'},2200)}}
  };
}
function detailOverview(info){
  const peak=info.peakEntry,first=info.first;
  const highlight=(label,display,sub,entry,cls='')=>{
    const inner='<span class="dc-detail-metric-label">'+esc(label)+'</span><strong class="'+(cls==='date'?'dc-detail-date-value':'')+'">'+esc(display)+'</strong><small>'+esc(sub)+'</small>';
    return entry?detailLink(chartPath(info.id,entry.date),inner,'dc-detail-highlight '+cls):'<div class="dc-detail-highlight '+cls+'">'+inner+'</div>';
  };
  return '<section class="dc-detail-panel"><div class="dc-detail-panel-head"><div><h2>Chart performance</h2><p class="dc-detail-panel-note">'+esc(DC_DETAIL_CHARTS[info.id].title)+'</p></div></div>'+
    '<div class="dc-detail-highlight-grid">'+highlight('Peak position',info.peak===null?'—':'#'+info.peak,peak?'First reached '+fmtShort(peak.date):'No chart entry',peak,'peak')+
    highlight('Chart debut',first?fmtShort(first.date):'—',first?'Entered at #'+first.position:'No chart entry',first,'date')+'</div>'+
    '<div class="dc-detail-metrics-grid">'+detailMetric('Weeks on chart',fmtNum(info.weeks))+detailMetric('Weeks at No. 1',fmtNum(info.no1),'',info.no1>0)+detailMetric('Weeks in top 5',fmtNum(info.top5))+detailMetric('Weeks in top 10',fmtNum(info.top10))+'</div></section>';
}
// Year-End and GOAT positions on the individual page, from the same exact
// period computation the Year-End and GOAT pages publish, main chart only:
// Daegon 100 for songs, Top 100 Albums for albums, Top Artists for artists.
const DETAIL_PERIOD_CHARTS={
  song:{yec:'yearEndSongs',goat:'goatSongs',yecTitle:'Daegon 100',goatTitle:'Greatest Daegon 100 Songs'},
  album:{yec:'yearEndAlbums',goat:'goatAlbums',yecTitle:'Top 100 Albums',goatTitle:'Greatest Top 100 Albums'},
  artist:{yec:'yearEndArtists',goat:'goatArtists',yecTitle:'Top Artists',goatTitle:'Greatest Artist 50'}
};
function detailPeriodPanel(){
  return '<section class="dc-detail-panel" data-detail-period hidden><div class="dc-detail-panel-head"><div><h2>Year-End &amp; All-Time</h2><p class="dc-detail-panel-note" data-detail-period-note></p></div></div><div class="dc-detail-period-list" data-detail-period-list></div></section>';
}
function detailPeriodMatch(row,kind,found){
  if(!row)return false;
  if(kind==='artist')return creditNorm(row.name)===creditNorm(found.name);
  return creditNorm(row.name)===creditNorm(found.name)&&creditNorm(row.artist||'')===creditNorm(found.artist||'');
}
async function detailLoadPeriod(page,kind,found,live){
  const host=page.querySelector('[data-detail-period]');if(!host)return;
  const cfg=DETAIL_PERIOD_CHARTS[kind];if(!cfg)return;
  const [yec,goat]=await Promise.allSettled([loadYecExact(cfg.yec),computeGoatExact(cfg.goat)]);
  if(!live())return;
  const rows=[];
  if(yec.status==='fulfilled'){
    const years=Object.keys(yec.value.entriesByYear||{}).sort().reverse();
    for(const year of years){
      const row=(yec.value.entriesByYear[year]||[]).find(r=>detailPeriodMatch(r,kind,found));
      if(row)rows.push({label:'<b>'+esc(year)+'</b> Year-End · '+esc(cfg.yecTitle),position:row.position,path:'/year-end/'+cfg.yec+'?year='+encodeURIComponent(year)});
    }
  }
  if(goat.status==='fulfilled'){
    const row=(goat.value.entries||[]).find(r=>detailPeriodMatch(r,kind,found));
    if(row)rows.push({label:'<b>GOAT</b> · '+esc(cfg.goatTitle),position:row.position,path:'/goat/'+cfg.goat});
  }
  if(!rows.length)return;
  host.querySelector('[data-detail-period-note]').textContent=rows.length===1?'Official period position':'Official period positions';
  host.querySelector('[data-detail-period-list]').innerHTML=rows.map(r=>
    detailLink(r.path,'<span>'+r.label+'</span><strong class="'+(r.position===1?'no1':'')+'">#'+r.position+'</strong>','dc-detail-period-row')
  ).join('');
  host.hidden=false;
  bindLinks();
}
function detailSetCert(page,cert,units){
  const box=page.querySelector('[data-detail-cert]');if(!box)return;
  if(!cert){box.hidden=true;return}
  const name=String(cert);box.classList.remove('gold','platinum','diamond','silver');
  box.classList.add(/diamond/i.test(name)?'diamond':/platinum/i.test(name)?'platinum':/silver/i.test(name)?'silver':'gold');
  box.querySelector('[data-cert-title]').textContent=name;
  box.querySelector('[data-cert-units]').textContent=units===null?'Daegon certification':fmtSalesUnits(units)+' total units';
  box.hidden=false;
}
function detailTotalsPanel(kind){
  const metrics=kind==='artist'
    ?detailMetric('Units','…','Songs + albums',true)+detailMetric('Sales','…','Songs + albums')+detailMetric('Streaming','…','Songs + albums')+detailMetric('Total Artist Points','…','Artist 50 only')
    :detailMetric(kind==='song'?'Total points':'Total units','…','Loading totals')+detailMetric('Sales','…')+detailMetric('Streams','…');
  return '<section class="dc-detail-panel"><div class="dc-detail-panel-head"><div><h2>Consumption totals</h2><p class="dc-detail-panel-note">Cumulative figures in the Daegon chart archive</p></div></div><div class="dc-detail-metrics-grid dc-detail-totals-grid'+(kind==='artist'?' dc-detail-artist-totals':'')+'" data-detail-totals aria-live="polite">'+metrics+'</div><p class="dc-detail-data-note" data-detail-total-note>Totals reflect available chart records, not global consumption.</p></section>';
}
// Artist consumption totals: Sales, Streaming and Units are the sum of the
// artist's credited songs (Daegon 100) plus credited albums (Top 100
// Albums), lead, duet and featured credits at full value. Each distinct
// work counts once per charted week, even if the artist holds more than
// one role on it. Artist Points stay separate, from the Artist 50 only.
function detailArtistConsumptionTotals(songsData,albumsData,artistName){
  const target=creditNorm(artistName),totals={sales:0,streams:0,units:0,songs:0,albums:0};
  const add=(data,kind)=>{
    const works=new Set(),seenWeeks=new Set();
    for(const date of data?.dates||[])for(const e of data.entriesByDate[date]||[]){
      if(!entryCreditRoles(e,kind).some(c=>creditNorm(c.name)===target))continue;
      const base=typeof creditBaseTitle==='function'?creditBaseTitle(e.name):e.name;
      const leads=countedCreditNames(e).map(creditNorm).sort().join('&');
      const work=creditNorm(base)+'|'+leads,weekKey=date+'|'+work;
      if(seenWeeks.has(weekKey))continue;
      seenWeeks.add(weekKey);works.add(work);
      totals.sales+=detailValue(e.sales)||0;
      totals.streams+=detailValue(e.streams)||0;
      totals.units+=detailValue(e.units)||0;
    }
    return works.size;
  };
  totals.songs=add(songsData,'song');
  totals.albums=add(albumsData,'album');
  return totals;
}
function detailOfficialTotals(runs,kind){
  const units=detailTotal(runs,'totalUnits','units'),points=kind==='song'?detailSum(runs,'points'):null;
  const reportedCert=[...runs].reverse().map(e=>String(e.certification??'').trim()).find(v=>v&&v!=='-'&&v!=='—'&&v!=='0'&&v.toLowerCase()!=='none');
  let cert='';
  if(kind!=='artist'){
    const calculated=units!==null&&typeof certification==='function'?certification(units*1000,kind):'';
    // Source certifications are often icons (e.g. 💿💿). Translate them into readable tiers.
    if(reportedCert&&/[A-Za-z]/.test(reportedCert))cert=reportedCert;
    else if(reportedCert){
      const diamonds=(reportedCert.match(/💎/gu)||[]).length,discs=(reportedCert.match(/💿/gu)||[]).length;
      cert=calculated||(diamonds?(diamonds>1?diamonds+'x ':'')+'Diamond':discs?(discs>1?discs+'x ':'')+'Platinum':reportedCert.includes('📀')?'Gold':reportedCert.includes('🥈')?'Silver':reportedCert);
    }else cert=calculated;
  }
  return {units,points,cert,sales:detailTotal(runs,'totalSales','sales'),streams:detailTotal(runs,'totalStreams','streams')};
}
function detailEmpty(text,icon='fa-circle-info'){return '<div class="dc-detail-empty"><i class="fas '+icon+'" aria-hidden="true"></i><span>'+esc(text)+'</span></div>'}
function detailRunCells(info,limit){
  const runs=info.runs.slice(-limit),dates=new Set(info.dates||[]);let html='';
  for(let i=0;i<runs.length;i++){
    const r=runs[i];
    if(i){
      const prev=runs[i-1],gap=detailWeekDistance(r.date,prev.date)-1;
      if(gap>0){
        let out=0,missing=0;const start=Date.parse(prev.date+'T00:00:00Z');
        for(let j=1;j<=gap;j++){const d=new Date(start+j*604800000).toISOString().slice(0,10);if(dates.has(d))out++;else missing++}
        if(out)html+='<span class="dc-detail-run-gap" title="'+out+' published week'+(out===1?'':'s')+' outside chart"><b>OUT</b><span>'+out+' wk'+(out===1?'':'s')+'</span></span>';
        if(missing)html+='<span class="dc-detail-run-gap" title="'+missing+' week'+(missing===1?'':'s')+' unavailable in archive"><b>GAP</b><span>'+missing+' wk'+(missing===1?'':'s')+'</span></span>';
      }
    }
    const pos=Number(r.position),cls=pos===1?' rank-no1':pos<=10?' rank-top10':'';
    html+=detailLink(chartPath(info.id,r.date),'<strong>'+pos+'</strong><time datetime="'+escAttr(r.date)+'">'+esc(r.date.slice(8,10)+'/'+r.date.slice(5,7)+'/'+r.date.slice(2,4))+'</time>','dc-detail-run-cell'+cls);
  }
  return '<div class="dc-detail-run-grid">'+html+'</div>';
}
function detailChartLegend(){return '<div class="dc-detail-run-legend"><span><i class="no1"></i>No. 1</span><span><i class="top10"></i>Top 10</span><span><i></i>Charted</span><span>OUT = off chart · GAP = missing archive</span></div>'}
function detailMove(r,i,runs,dates){
  if(!i)return {text:'NEW',cls:''};
  const p=runs[i-1],gap=detailWeekDistance(r.date,p.date);
  if(gap!==1)return {text:dates.has(new Date(Date.parse(r.date+'T00:00:00Z')-604800000).toISOString().slice(0,10))?'RE':'—',cls:''};
  const n=Number(p.position)-Number(r.position);return {text:n>0?'↑ '+n:n<0?'↓ '+Math.abs(n):'—',cls:n>0?' up':n<0?' down':''};
}
function detailHistoryRows(info,limit){
  const def=DC_DETAIL_CHARTS[info.id],dates=new Set(info.dates||[]),rows=info.runs.map((r,i)=>({r,i})).reverse().slice(0,limit);
  return '<table class="dc-detail-history"><thead><tr><th>Chart week</th><th>Rank</th><th>Move</th><th>'+esc(def.metric)+'</th></tr></thead><tbody>'+rows.map(({r,i})=>{
    const move=detailMove(r,i,info.runs,dates),value=info.officialPending?null:detailValue(r[def.field]),streams=def.field==='streams'?'streams':def.field==='points'?'points':def.field==='audience'?'audience':'salesUnits';
    return '<tr><td>'+detailLink(chartPath(info.id,r.date),esc(fmtShort(r.date))+' <i class="fas fa-chevron-right" aria-hidden="true"></i>')+'</td><td class="rank'+(Number(r.position)===1?' no1':'')+'">#'+Number(r.position)+'</td><td class="dc-detail-move'+move.cls+'">'+esc(move.text)+'</td><td>'+esc(detailNumber(value,streams))+'</td></tr>';
  }).join('')+'</tbody></table>';
}
function detailGraph(info,selected){
  const rows=info.runs,def=DC_DETAIL_CHARTS[info.id],width=680,height=244,left=48,right=16,top=18,bottom=34;
  const start=Date.parse(rows[0].date+'T00:00:00Z'),end=Date.parse(rows.at(-1).date+'T00:00:00Z'),span=Math.max(1,end-start),plotW=width-left-right,plotH=height-top-bottom;
  const X=r=>rows.length===1?left+plotW/2:left+(Date.parse(r.date+'T00:00:00Z')-start)/span*plotW;
  const Y=r=>top+(Number(r.position)-1)/(def.size-1)*plotH;
  const p=rows[Math.max(0,Math.min(rows.length-1,selected))],x=X(p),y=Y(p);
  let path='';rows.forEach((r,i)=>{path+=(i&&detailWeekDistance(r.date,rows[i-1].date)===1?'L':'M')+X(r).toFixed(2)+' '+Y(r).toFixed(2)+' '});
  const ticks=[1,10,...(def.size===100?[25,50,75]:def.size===50?[25]:[20,30]),def.size];
  const labels=[...new Set(ticks)].sort((a,b)=>a-b).map(rank=>{const yy=Y({position:rank});return '<line class="grid-line" x1="'+left+'" x2="'+(width-right)+'" y1="'+yy+'" y2="'+yy+'"/><text x="'+(left-8)+'" y="'+(yy+4)+'" text-anchor="end">#'+rank+'</text>'}).join('');
  const dates='<text x="'+left+'" y="'+(height-6)+'">'+esc(fmtShort(rows[0].date))+'</text>'+(rows.length>1?'<text x="'+(width-right)+'" text-anchor="end" y="'+(height-6)+'">'+esc(fmtShort(rows.at(-1).date))+'</text>':'');
  const singles=rows.map((r,i)=>((!i||detailWeekDistance(r.date,rows[i-1].date)>1)&&(!rows[i+1]||detailWeekDistance(rows[i+1].date,r.date)>1))?'<circle cx="'+X(r)+'" cy="'+Y(r)+'" r="3" fill="var(--detail-accent)"/>':'').join('');
  return '<div class="dc-detail-graph" data-detail-graph><p class="dc-detail-graph-caption">No. 1 is at the top. Gaps indicate weeks outside the chart or unavailable in the archive.</p><svg viewBox="0 0 '+width+' '+height+'" role="img" aria-label="'+escAttr(def.title+' rank over time')+'" data-detail-graph-svg>'+labels+'<path class="chart-line" d="'+path+'"/>'+singles+'<line class="selected-line" x1="'+x+'" x2="'+x+'" y1="'+top+'" y2="'+(height-bottom)+'"/><circle class="point" cx="'+x+'" cy="'+y+'" r="6"/>'+dates+'</svg>'+
    '<div class="dc-detail-graph-controls"><button type="button" data-graph-prev aria-label="Previous chart week" '+(selected===0?'disabled':'')+'><i class="fas fa-chevron-left" aria-hidden="true"></i></button>'+
    detailLink(chartPath(info.id,p.date),'<span>'+esc(fmtShort(p.date))+'</span><strong>#'+p.position+'</strong> <i class="fas fa-arrow-up-right-from-square" aria-hidden="true"></i>','dc-detail-graph-readout')+
    '<button type="button" data-graph-next aria-label="Next chart week" '+(selected===rows.length-1?'disabled':'')+'><i class="fas fa-chevron-right" aria-hidden="true"></i></button></div></div>';
}
function detailTrajectoryPanel(ids){
  return '<section class="dc-detail-panel" data-detail-trajectory><div class="dc-detail-panel-head"><div><h2>Trajectory</h2><p class="dc-detail-panel-note">Explore the weekly chart history</p></div>'+
    (ids.length>1?'<label class="dc-detail-chart-select-label">Chart<select class="dc-detail-chart-select" data-detail-chart-select aria-label="Select chart">'+ids.map(id=>'<option value="'+id+'">'+esc(DC_DETAIL_CHARTS[id].title)+'</option>').join('')+'</select></label>':'')+
    '</div><div class="dc-detail-chart-top" data-detail-run-summary></div><div class="dc-detail-tabs" role="group" aria-label="Chart history view"><button type="button" data-detail-tab="run" class="dc-detail-tab active" aria-pressed="true">Chart run</button><button type="button" data-detail-tab="graph" class="dc-detail-tab" aria-pressed="false">Graph</button><button type="button" data-detail-tab="history" class="dc-detail-tab" aria-pressed="false">History</button></div><div data-detail-run-content aria-live="polite"></div></section>';
}
function detailBindTrajectory(page,ids,lookup,ensure){
  const panel=page.querySelector('[data-detail-trajectory]');let selected=ids[0],tab='run',runLimit=60,historyLimit=16,graphIndex=null;
  const summary=panel.querySelector('[data-detail-run-summary]'),content=panel.querySelector('[data-detail-run-content]');
  const draw=()=>{
    if(!page.isConnected)return;
    const result=lookup(selected),info=result?.info;
    panel.querySelectorAll('[data-detail-tab]').forEach(b=>{const on=b.dataset.detailTab===tab;b.classList.toggle('active',on);b.setAttribute('aria-pressed',String(on))});
    if(!result||result.status==='loading'){summary.innerHTML='';content.innerHTML=detailEmpty('Loading '+DC_DETAIL_CHARTS[selected].title+'…','fa-circle-notch fa-spin');return}
    if(result.status==='error'){summary.innerHTML='';content.innerHTML=detailEmpty('Could not load this chart.')+'<button class="dc-detail-more" type="button" data-detail-retry>Try again</button>';content.querySelector('[data-detail-retry]').onclick=()=>ensure(selected,true);return}
    if(!info?.runs.length){summary.innerHTML='';content.innerHTML=detailEmpty('No archived entries on this chart.');return}
    summary.innerHTML=[['Peak','#'+info.peak],['Weeks',info.weeks],['No. 1',info.no1],['Top 5',info.top5],['Top 10',info.top10]].map(([l,v])=>'<span class="dc-detail-chart-chip">'+l+' <b>'+v+'</b></span>').join('');
    if(tab==='run'){
      content.innerHTML=detailRunCells(info,runLimit)+detailChartLegend()+(info.runs.length>runLimit?'<button type="button" class="dc-detail-more" data-detail-run-more>Show '+Math.min(60,info.runs.length-runLimit)+' earlier weeks ('+Math.min(runLimit,info.runs.length)+' of '+info.runs.length+')</button>':'');
      const b=content.querySelector('[data-detail-run-more]');if(b)b.onclick=()=>{runLimit+=60;draw()};
    }else if(tab==='history'){
      content.innerHTML=detailHistoryRows(info,historyLimit)+(info.runs.length>historyLimit?'<button type="button" class="dc-detail-more" data-detail-history-more>Show older weeks</button>':'');
      const b=content.querySelector('[data-detail-history-more]');if(b)b.onclick=()=>{historyLimit+=16;draw()};
    }else{
      if(graphIndex===null)graphIndex=info.runs.length-1;
      graphIndex=Math.max(0,Math.min(info.runs.length-1,graphIndex));
      content.innerHTML=detailGraph(info,graphIndex);
      content.querySelector('[data-graph-prev]').onclick=()=>{graphIndex--;draw()};
      content.querySelector('[data-graph-next]').onclick=()=>{graphIndex++;draw()};
      content.querySelector('[data-detail-graph-svg]').addEventListener('click',e=>{
        const svg=e.currentTarget,box=svg.getBoundingClientRect(),u=Math.max(0,Math.min(1,((e.clientX-box.left)/Math.max(1,box.width)*680-48)/616));
        const a=Date.parse(info.first.date),b=Date.parse(info.last.date),target=a+(b-a)*u;
        let best=0,delta=Infinity;info.runs.forEach((r,i)=>{const d=Math.abs(Date.parse(r.date)-target);if(d<delta){delta=d;best=i}});graphIndex=best;draw();
      });
    }
    bindLinks();
  };
  panel.querySelectorAll('[data-detail-tab]').forEach(b=>b.onclick=()=>{tab=b.dataset.detailTab;draw()});
  const select=panel.querySelector('[data-detail-chart-select]');if(select)select.onchange=()=>{selected=select.value;runLimit=60;historyLimit=16;graphIndex=null;draw();ensure(selected)};
  draw();return draw;
}
function detailMount(kind,found,info,ids,extra){
  ensureDetailStyle();setMode(true);
  portalEl.innerHTML=shellHtml('<main class="dc-detail-page">'+detailHero(found,kind,info)+detailOverview(info)+detailPeriodPanel()+detailTotalsPanel(kind)+detailTrajectoryPanel(ids)+(extra||'')+'</main>');
  const page=portalEl.querySelector('.dc-detail-page');
  setMeta(kind==='artist'?found.name+' - chart history':found.name+' - '+(found.artist||''),found.name+' chart history on Daegon Charts.',entityPath(found,kind));
  bindLinks();detailBindActions(page,found.name);detailHydrateHero(page,found,kind);
  const periodStamp=routeEpoch;
  detailLoadPeriod(page,kind,found,()=>periodStamp===routeEpoch&&page.isConnected).catch(()=>{});
  return page;
}
function detailAlbumTracks(data,found){
  const tracks=new Map(),albumKey=slugify(found.name),artistKey=slugify(found.artist);
  for(const date of data.dates||[])for(const e of data.entriesByDate[date]||[]){
    if(!e.album||slugify(e.album)!==albumKey||slugify(e.artist)!==artistKey)continue;
    const k=itemKey(e);let track=tracks.get(k);if(!track){track={...e,runs:[]};tracks.set(k,track)}track.runs.push({...e,date});
  }
  return [...tracks.values()].map(t=>({...t,info:detailSummarize(t.runs,'songs',data.dates)})).sort((a,b)=>a.info.first.date.localeCompare(b.info.first.date)||a.info.peak-b.info.peak||a.name.localeCompare(b.name));
}
function detailDrawAlbumTracks(page,tracks){
  const host=page.querySelector('[data-detail-album-tracks]');if(!host)return;let limit=10;const expanded=new Set(),draw=()=>{
    if(!host.isConnected)return;
    if(!tracks.length){host.innerHTML='<div class="dc-detail-panel-head"><h2>Charted tracks</h2></div>'+detailEmpty('No tracks from this album appear in the Daegon 100 archive.');return}
    host.innerHTML='<div class="dc-detail-panel-head"><div><h2>Charted tracks</h2><p class="dc-detail-panel-note">Songs from this album on the Daegon 100</p></div></div>'+
      '<div class="dc-detail-metrics-grid dc-detail-track-summary">'+detailMetric('Entries',tracks.length)+detailMetric('No. 1 hits',tracks.filter(t=>t.info.peak===1).length)+detailMetric('Top 10 hits',tracks.filter(t=>t.info.peak<=10).length)+'</div><div class="dc-detail-track-list">'+tracks.slice(0,limit).map((t,i)=>{
        const open=expanded.has(i),z=t.info;
        return '<div><div class="dc-detail-track-row"><div class="dc-detail-track-copy">'+detailLink(entityPath(t,'song'),esc(t.name),'dc-detail-track-title')+'<small>Debut '+esc(fmtShort(z.first.date))+' · Peak '+esc(fmtShort(z.peakEntry.date))+(z.no1?' · '+z.no1+' weeks at No. 1':'')+'</small></div>'+
          '<div class="dc-detail-track-stat"><b>#'+z.peak+'</b>Peak</div><div class="dc-detail-track-stat"><b>'+z.weeks+'</b>Weeks</div><button type="button" class="dc-detail-track-toggle" data-track-expand="'+i+'" aria-label="Chart run for '+escAttr(t.name)+'" aria-expanded="'+open+'"><i class="fas fa-chevron-'+(open?'up':'down')+'" aria-hidden="true"></i></button></div>'+
          (open?'<div class="dc-detail-track-body">'+detailRunCells(z,z.runs.length)+detailChartLegend()+'</div>':'')+'</div>';
      }).join('')+'</div>'+(tracks.length>limit?'<button type="button" class="dc-detail-more" data-detail-tracks-more>Show more tracks ('+Math.min(limit,tracks.length)+' of '+tracks.length+')</button>':'');
    host.querySelectorAll('[data-track-expand]').forEach(b=>b.onclick=()=>{const i=Number(b.dataset.trackExpand);expanded.has(i)?expanded.delete(i):expanded.add(i);draw()});
    const more=host.querySelector('[data-detail-tracks-more]');if(more)more.onclick=()=>{limit+=10;draw()};bindLinks();
  };draw();
}
async function renderItemDetailExact(kind,slug,found,primaryData){
  const routeStamp=routeEpoch,ids=kind==='song'?['songs','streamingSongs','digitalSongsSales','radioSongs','topMusicVideos']:['albums','topStreamingAlbums','topAlbumSales'];
  const primary=detailRunInfo(primaryData,slug,kind,ids[0]);primary.officialPending=true;
  const entry={...found,...primary.last,album:primary.last?.album||found.album||''};
  const results=new Map([[ids[0],{status:'ready',info:primary}]]),jobs=new Map();let official=null,officialDone=false;
  const extra=kind==='album'?'<section class="dc-detail-panel" data-detail-album-tracks><div class="dc-detail-panel-head"><h2>Charted tracks</h2></div>'+detailEmpty('Loading tracks…','fa-circle-notch fa-spin')+'</section>':'';
  const page=detailMount(kind,entry,primary,ids,extra);
  // The published running total is already present in the primary sheet; show the award immediately.
  const rawTotal=primary.runs.some(r=>detailValue(r.totalUnits)!==null);
  if(rawTotal){const initial=detailOfficialTotals(primary.runs,kind);detailSetCert(page,initial.cert,initial.units)}
  const live=()=>routeStamp===routeEpoch&&page.isConnected;
  const pendingValue=(id,field,streams='salesUnits')=>{
    const result=results.get(id);if(!result||result.status==='loading')return '…';
    if(result.status!=='ready')return '—';
    return detailNumber(detailSum(result.info.runs,field),streams);
  };
  const updateTotals=()=>{
    if(!live())return;
    const v=official,units=officialDone?detailNumber(v?.units):'…',points=officialDone?detailNumber(v?.points,'points'):'…';
    const required=kind==='song'?['streamingSongs','digitalSongsSales','radioSongs']:['topStreamingAlbums','topAlbumSales'];
    const status=required.some(id=>results.get(id)?.status==='error')||officialDone&&!official;
    page.querySelector('[data-detail-totals]').innerHTML=(kind==='song'?detailMetric('Total points',points,'Sum of published weekly points',true):'')+
      detailMetric('Total units',units,'Published cumulative units',kind==='album')+
      detailMetric('Sales',pendingValue(kind==='song'?'digitalSongsSales':'topAlbumSales','sales'),'Charted weeks only')+
      detailMetric('Streams',pendingValue(kind==='song'?'streamingSongs':'topStreamingAlbums','streams','streams'),'Charted weeks only')+
      (kind==='song'?detailMetric('Radio audience',pendingValue('radioSongs','audience','audience'),'Sum of weekly audience'):'');
    page.querySelector('[data-detail-total-note]').textContent=status?'Some totals could not be loaded. Select the affected chart in Trajectory to retry.':'Sales, streams and radio audience use the component chart records; totals reflect charted weeks, not global consumption.';
    if(official)detailSetCert(page,official.cert,official.units);
  };
  let refresh=()=>{};
  function ensure(id,retry=false){
    if(results.get(id)?.status==='ready'||jobs.has(id))return jobs.get(id)||Promise.resolve();
    if(results.get(id)?.status==='error'&&!retry)return Promise.resolve();
    results.set(id,{status:'loading'});refresh();updateTotals();
    const job=loadWeekly(id).then(data=>{results.set(id,{status:'ready',info:detailRunInfo(data,slug,kind,id)})}).catch(()=>{results.set(id,{status:'error'})}).finally(()=>{jobs.delete(id);if(live()){refresh();updateTotals()}});
    jobs.set(id,job);return job;
  }
  refresh=detailBindTrajectory(page,ids,id=>results.get(id),ensure);updateTotals();
  requestAnimationFrame(()=>requestAnimationFrame(()=>{
    if(!live())return;
    loadOfficialPeriodWeekly(ids[0]).then(data=>{
      const source=detailRunInfo(data,slug,kind,ids[0]).runs;
      official=detailOfficialTotals(source,kind);
      const byDate=new Map(source.map(r=>[r.date,r]));
      for(const r of primary.runs){const original=byDate.get(r.date);r.points=original?.points??'';r.units=original?.units??''}
      primary.officialPending=false;
    }).catch(()=>{}).finally(()=>{officialDone=true;updateTotals();if(live())refresh()});
    ids.slice(1).forEach(id=>ensure(id));
    if(kind==='album')loadWeekly('songs').then(data=>{if(live())detailDrawAlbumTracks(page,detailAlbumTracks(data,entry))}).catch(()=>{if(live())page.querySelector('[data-detail-album-tracks]').innerHTML='<div class="dc-detail-panel-head"><h2>Charted tracks</h2></div>'+detailEmpty('Could not load track history.')});
  }));
}
function detailAwardsHtml(record,artistName){
  const years=[...new Set(record.entries.map(e=>e.year))];
  const first=Math.min(...years),last=Math.max(...years);
  const rows=record.entries.map(e=>{
    const winner=e.status==='Winner';
    const artists=artistLink(e.artist)+(e.feature?' feat. '+joinCreditNames(splitCreditNames(e.feature).map(x=>artistLink(x))):'');
    const item=String(e.item??'').trim();
    const hasTitle=!!item&&item!=='-'&&item!=='\u2014';
    return '<tr>'+
      '<td class="dc-awards-year-cell">'+detailLink('/awards/'+e.year,e.year+' <i class="fas fa-chevron-right" aria-hidden="true"></i>')+'</td>'+
      '<td class="dc-awards-cat">'+esc(e.category)+(e.role?'<span class="dc-awards-role">'+esc(e.role)+'</span>':'')+'</td>'+
      '<td class="dc-awards-artists"'+(hasTitle?'':' colspan="2"')+'>'+artists+'</td>'+
      (hasTitle?'<td class="dc-awards-title">\u201C'+esc(item)+'\u201D</td>':'')+
      '<td class="dc-awards-result'+(winner?' winner':'')+'">'+(winner?'Winner':'Nominated')+'</td></tr>';
  }).join('');
  return '<div class="dc-awards-head"><div class="dc-awards-eyebrow">Daegon Awards</div>'+
    '<h2>All Daegon Awards and Nominations: '+esc(artistName)+'</h2>'+
    '<p>Wins and nominations across the '+(first===last?first:first+'\u2013'+last)+' editions. Select a year to see every nominee.</p></div>'+
    '<div class="dc-awards-summary">'+
    '<div class="dc-awards-total wins"><span>Wins</span><strong>'+record.wins+'</strong></div>'+
    '<div class="dc-awards-total"><span>Nominations</span><strong>'+record.nominations+'</strong></div></div>'+
    '<table class="dc-awards-table"><caption class="dc-awards-eyebrow" style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap">Daegon Awards wins and nominations for '+esc(artistName)+'</caption>'+
    '<thead><tr><th scope="col">Year</th><th scope="col">Category</th><th scope="col">Artists</th><th scope="col">Title</th><th scope="col">Result</th></tr></thead>'+
    '<tbody>'+rows+'</tbody></table>'+
    '<div class="dc-awards-all">'+detailLink('/awards','All editions <i class="fas fa-arrow-right" aria-hidden="true"></i>')+'</div>';
}
function detailLoadArtistAwards(page,artistName,live){
  const host=page.querySelector('[data-detail-awards]');
  if(!host||typeof awardAll!=='function'||typeof awardForArtist!=='function')return;
  awardAll().then(editions=>{
    if(!live()||!host.isConnected)return;
    const record=awardForArtist(editions,artistName);
    host.innerHTML=record.nominations?detailAwardsHtml(record,artistName)
      :'<div class="dc-awards-head"><div class="dc-awards-eyebrow">Daegon Awards</div><h2>Daegon Awards</h2><p>No Daegon Awards nominations yet for '+esc(artistName)+'.</p></div>';
    host.hidden=false;
    bindLinks();
  }).catch(()=>{if(host.isConnected){host.innerHTML='<div class="dc-awards-head"><div class="dc-awards-eyebrow">Daegon Awards</div><h2>Daegon Awards</h2><p>Awards could not be loaded right now.</p></div>';host.hidden=false}});
}
/* Artist page tabs: Charts and Awards, sliding indicator, full tab
   keyboard support. Hero stays above; every existing panel is preserved,
   charts content in the Charts panel, awards in the Awards panel. */
function detailArtistTabs(page){
  const hero=page.querySelector('.dc-detail-hero');
  const awardsHost=page.querySelector('[data-detail-awards]');
  if(!hero||!awardsHost||page.querySelector('.dc-artist-tabs'))return;
  const tablist=document.createElement('div');
  tablist.className='dc-artist-tabs';tablist.setAttribute('role','tablist');
  tablist.setAttribute('aria-label','Artist sections');tablist.dataset.active='charts';
  tablist.innerHTML='<span class="dc-artist-tab-indicator" aria-hidden="true"></span>'+
    '<button type="button" role="tab" id="dc-tab-charts" class="dc-artist-tab" aria-selected="true" aria-controls="dc-panel-charts">Charts</button>'+
    '<button type="button" role="tab" id="dc-tab-awards" class="dc-artist-tab" aria-selected="false" aria-controls="dc-panel-awards" tabindex="-1">Awards</button>';
  const chartsPanel=document.createElement('div');
  chartsPanel.className='dc-artist-tabpanel';chartsPanel.id='dc-panel-charts';
  chartsPanel.setAttribute('role','tabpanel');chartsPanel.setAttribute('aria-labelledby','dc-tab-charts');
  const awardsPanel=document.createElement('div');
  awardsPanel.className='dc-artist-tabpanel';awardsPanel.id='dc-panel-awards';
  awardsPanel.setAttribute('role','tabpanel');awardsPanel.setAttribute('aria-labelledby','dc-tab-awards');
  awardsPanel.hidden=true;
  const rest=[...page.children].filter(el=>el!==hero);
  hero.after(tablist,chartsPanel,awardsPanel);
  for(const el of rest)(el===awardsHost?awardsPanel:chartsPanel).appendChild(el);
  awardsHost.hidden=false;
  if(!awardsHost.innerHTML)awardsHost.innerHTML='<div class="dc-awards-head"><div class="dc-awards-eyebrow">Daegon Awards</div><h2>Daegon Awards</h2><p>Loading awards\u2026</p></div>';
  const tabs=[...tablist.querySelectorAll('[role=tab]')];
  const select=(tab,focus)=>{
    const awards=tab.id==='dc-tab-awards';
    tablist.dataset.active=awards?'awards':'charts';
    tabs.forEach(t=>{const on=t===tab;t.setAttribute('aria-selected',String(on));t.tabIndex=on?0:-1});
    chartsPanel.hidden=awards;awardsPanel.hidden=!awards;
    if(focus)tab.focus();
  };
  tabs.forEach((tab,i)=>{
    tab.onclick=()=>select(tab,false);
    tab.onkeydown=e=>{
      let j=null;
      if(e.key==='ArrowRight')j=(i+1)%tabs.length;
      else if(e.key==='ArrowLeft')j=(i-1+tabs.length)%tabs.length;
      else if(e.key==='Home')j=0;
      else if(e.key==='End')j=tabs.length-1;
      if(j!==null){e.preventDefault();select(tabs[j],true)}
    };
  });
}
async function renderArtistDetailExact(slug,found,primaryData){
  const stamp=routeEpoch,id='artists',artistName=found.name,primary=detailRunInfo(primaryData,slug,'artist',id);primary.officialPending=true;
  const defs=[['songs','song'],['albums','album'],['streamingSongs','song'],['digitalSongsSales','song'],['radioSongs','song'],['topStreamingAlbums','album'],['topAlbumSales','album'],['topMusicVideos','song']];
  const extra='<section class="dc-detail-panel dc-awards-panel" data-detail-awards hidden aria-label="Daegon Awards"></section>'+'<section class="dc-detail-panel" data-detail-artist-catalog><div class="dc-detail-panel-head"><div><h2>Chart history</h2><p class="dc-detail-panel-note">Songs, including featured credits, and albums ranked by their highest position</p></div><label class="dc-detail-chart-select-label">Chart<select class="dc-detail-chart-select" data-artist-select aria-label="Artist catalog chart">'+defs.map(([x])=>'<option value="'+x+'">'+esc(DC_DETAIL_CHARTS[x].title)+'</option>').join('')+'</select></label></div><div data-artist-catalog-body aria-live="polite">'+detailEmpty('Loading chart entries…','fa-circle-notch fa-spin')+'</div></section>'+
    detailLink('/year-end/2026?artist='+encodeURIComponent(artistName),'<div><small>Year in Motion 2026</small><strong>Artist Report 2026</strong></div><span>View report <i class="fas fa-arrow-right" aria-hidden="true"></i></span>','dc-detail-report');
  const page=detailMount('artist',found,primary,[id],extra),live=()=>stamp===routeEpoch&&page.isConnected;
  detailArtistTabs(page);
  const refreshTrajectory=detailBindTrajectory(page,[id],()=>({status:'ready',info:primary}),()=>{});
  detailLoadArtistAwards(page,artistName,live);
  let active='songs',limit=10;const groups=new Map(),pending=new Map();
  let credits=null,creditJob=null;
  const body=page.querySelector('[data-artist-catalog-body]');
  function build(data,chartId,catalog){
    const kind=defs.find(x=>x[0]===chartId)[1],map=new Map(),target=creditNorm(artistName);
    for(const date of data.dates||[])for(const e of data.entriesByDate[date]||[]){
      const main=isMainCredit(e,artistName),apple=kind==='song'&&catalog?appleCreditForEntry(e,artistName,catalog,date):null;
      const collaborator=!!apple&&!main&&(apple.collaborators||[]).some(n=>creditNorm(n)===target);
      // Featured credits from the title count as chart entries for the
      // featured artist, alongside their lead songs.
      const featured=kind==='song'&&!main&&isFeaturedOn(e,artistName);
      if(!main&&!collaborator&&!featured)continue;
      const k=itemKey(e);let x=map.get(k);if(!x){x={...e,apple,kind,role:main?'lead':'featured',first:date,peakDate:date,weeks:0,peak:Infinity,no1:0};map.set(k,x)}
      if(main)x.role='lead';
      if(!x.apple&&apple)x.apple=apple;
      const p=Number(e.position)||999;x.weeks++;if(p<x.peak){x.peak=p;x.peakDate=date}if(p===1)x.no1++;
    }
    return [...map.values()].sort((a,b)=>a.peak-b.peak||b.weeks-a.weeks||a.name.localeCompare(b.name));
  }
  function draw(){
    if(!live())return;
    const group=groups.get(active);
    if(!group||group.status==='loading'){body.innerHTML=detailEmpty('Loading '+DC_DETAIL_CHARTS[active].title+'…','fa-circle-notch fa-spin');return}
    if(group.status==='error'){body.innerHTML=detailEmpty('Could not load chart history.')+'<button type="button" class="dc-detail-more" data-artist-retry>Try again</button>';body.querySelector('[data-artist-retry]').onclick=()=>ensure(active,true);return}
    const items=group.items;
    const leadCount=items.filter(x=>x.role!=='featured').length,featCount=items.length-leadCount;
    const titlesNote=featCount?leadCount+' lead · '+featCount+' featured':'Lead credits only';
    body.innerHTML='<div class="dc-detail-metrics-grid dc-detail-artist-summary">'+detailMetric('No. 1 hits',items.filter(x=>x.peak===1).length,featCount?'Including featured':'',true)+detailMetric('Charted titles',items.length,titlesNote)+detailMetric('Top 10 hits',items.filter(x=>x.peak<=10).length,featCount?'Including featured':'')+'</div>'+
      (items.length?items.slice(0,limit).map(e=>{
        const kind=e.kind,featured=e.role==='featured';
        const credit=featured
          ?'<span class="dc-feat-badge">FEAT.</span> '+artistLink(e.artist)
          :(kind==='song'?appleCreditHtml(e.artist,e.apple):artistLink(e.artist));
        return '<div class="dc-detail-artist-row"><div class="dc-detail-track-art" data-portal-image data-kind="'+kind+'" data-name="'+escAttr(e.name)+'" data-artist="'+escAttr(e.artist)+'" data-album="'+escAttr(e.album||'')+'"><i class="fas '+iconFor(kind)+'" aria-hidden="true"></i></div>'+
          '<div class="dc-detail-track-copy">'+detailLink(entityPath(e,kind),esc(e.name),'dc-detail-track-title')+'<small>'+credit+' · Debut '+esc(fmtShort(e.first))+'<br>Peak '+esc(fmtShort(e.peakDate))+(e.no1?' · '+e.no1+' weeks at No. 1':'')+'</small></div>'+
          '<div class="dc-detail-track-stat"><b>#'+e.peak+'</b>Peak</div><div class="dc-detail-track-stat"><b>'+e.weeks+'</b>Weeks</div></div>';
      }).join(''):detailEmpty('No archived titles on this chart.'))+(items.length>limit?'<button type="button" class="dc-detail-more" data-catalog-more>Show more ('+Math.min(limit,items.length)+' of '+items.length+')</button>':'');
    const more=body.querySelector('[data-catalog-more]');if(more)more.onclick=()=>{limit+=10;draw()};
    bindLinks();hydratePortalImages();
  }
  function ensure(chartId,retry=false){
    if(groups.get(chartId)?.status==='ready'||pending.has(chartId))return pending.get(chartId)||Promise.resolve();
    if(groups.get(chartId)?.status==='error'&&!retry)return Promise.resolve();
    groups.set(chartId,{status:'loading'});draw();
    const job=loadWeekly(chartId).then(data=>{
      groups.set(chartId,{status:'ready',data,items:build(data,chartId,credits)});draw();
      if(defs.find(x=>x[0]===chartId)[1]==='song'&&credits===null){
        if(!creditJob)creditJob=loadAppleArtistCreditCatalog(artistName).then(v=>{credits=v||[];if(credits.length){for(const [key,group] of groups)if(group.status==='ready'&&defs.find(x=>x[0]===key)[1]==='song')group.items=build(group.data,key,credits);draw()}}).catch(()=>{credits=[]});
      }
    }).catch(()=>{groups.set(chartId,{status:'error'});draw()}).finally(()=>pending.delete(chartId));pending.set(chartId,job);return job;
  }
  page.querySelector('[data-artist-select]').onchange=e=>{active=e.target.value;limit=10;draw();ensure(active)};
  requestAnimationFrame(()=>requestAnimationFrame(()=>{
    if(!live())return;
    ensure(active);
    Promise.all([loadOfficialPeriodWeekly('artists'),loadOfficialPeriodWeekly('songs'),loadOfficialPeriodWeekly('albums')]).then(([data,songsData,albumsData])=>{
      if(!live())return;
      const officialRuns=detailRunInfo(data,slug,'artist','artists').runs;
      const v=detailOfficialTotals(officialRuns,'artist');
      const c=detailArtistConsumptionTotals(songsData,albumsData,artistName);
      const byDate=new Map(officialRuns.map(r=>[r.date,r]));for(const r of primary.runs){r.units=byDate.get(r.date)?.units??'';r.points=byDate.get(r.date)?.points??''}
      primary.officialPending=false;refreshTrajectory();
      page.querySelector('[data-detail-totals]').innerHTML=detailMetric('Units',detailNumber(c.units),'Songs + albums',true,fmtMetricFull('units',c.units)+' units')+detailMetric('Sales',detailNumber(c.sales),'Songs + albums',false,fmtMetricFull('sales',c.sales)+' sales')+detailMetric('Streaming',detailNumber(c.streams,'streams'),'Songs + albums',false,fmtMetricFull('streams',c.streams)+' streams')+detailMetric('Total Artist Points',detailNumber(v.units,'points'),'Artist 50 only');
      page.querySelector('[data-detail-total-note]').textContent='Sales, Streaming and Units sum every credited song and album (lead, duet and featured), each distinct work counted once per charted week: '+c.songs+' songs + '+c.albums+' albums. Artist Points are separate and come only from the Artist 50.';
    }).catch(()=>{if(live())page.querySelector('[data-detail-totals]').innerHTML=detailMetric('Units','—','Could not load totals')+detailMetric('Sales','—')+detailMetric('Streaming','—')+detailMetric('Total Artist Points','—')});
  }));
}
/* Credited-only artist page: songwriters and producers from the Daegon
   Awards credits who have no chart entries still get their own page,
   with only the Awards tab. No photo is guessed for them; the hero
   shows their initial in the site pattern instead. */
function renderCreditedArtistPage(slug,name){
  ensureDetailStyle();setMode(true);
  if(!document.getElementById('dc-credited-style')){
    const style=document.createElement('style');style.id='dc-credited-style';
    style.textContent='.dc-credited-initial{font-size:clamp(64px,14vw,104px);font-weight:700;color:#ffffffd9;line-height:1}'
      +'.dc-artist-tabs.dc-tabs-single .dc-artist-tab-indicator{width:calc(100% - 8px)}'
      +'.dc-artist-tabs.dc-tabs-single[data-active=awards] .dc-artist-tab-indicator{transform:none}';
    document.head.appendChild(style);
  }
  const initial=esc((name.trim()[0]||'?').toUpperCase());
  const hero='<section class="dc-detail-hero"><div class="dc-detail-backdrop" aria-hidden="true"></div>'
    +'<div class="dc-detail-hero-top">'+detailLink('/awards','<i class="fas fa-arrow-left" aria-hidden="true"></i> Daegon Awards','dc-detail-back')+'</div>'
    +'<div class="dc-detail-hero-grid"><div class="dc-detail-art" role="img" aria-label="'+escAttr(name)+'"><span class="dc-credited-initial" aria-hidden="true">'+initial+'</span></div>'
    +'<div class="dc-detail-identity"><div class="dc-detail-eyebrow">Songwriter, Producer &amp; Director</div>'
    +'<h1 class="dc-detail-title'+(name.length>24?' long':'')+'">'+esc(name)+'</h1>'
    +'<div class="dc-detail-release">Daegon Awards credited artist</div></div></div></section>';
  const tablist='<div class="dc-artist-tabs dc-tabs-single" role="tablist" aria-label="Artist sections" data-active="awards">'
    +'<span class="dc-artist-tab-indicator" aria-hidden="true"></span>'
    +'<button type="button" role="tab" id="dc-tab-awards" class="dc-artist-tab" aria-selected="true" aria-controls="dc-panel-awards">Awards</button></div>';
  const panel='<div class="dc-artist-tabpanel" id="dc-panel-awards" role="tabpanel" aria-labelledby="dc-tab-awards">'
    +'<section class="dc-detail-panel dc-awards-panel" data-detail-awards aria-label="Daegon Awards">'
    +'<div class="dc-awards-head"><div class="dc-awards-eyebrow">Daegon Awards</div><h2>Daegon Awards</h2><p>Loading awards\u2026</p></div></section></div>';
  portalEl.innerHTML=shellHtml('<main class="dc-detail-page">'+hero+tablist+panel+'</main>');
  const page=portalEl.querySelector('.dc-detail-page');
  setMeta(name+' - Daegon Awards',name+' Daegon Awards wins and nominations on Daegon Charts.','/artist/'+slug);
  bindLinks();
  const stamp=routeEpoch;
  detailLoadArtistAwards(page,name,()=>stamp===routeEpoch&&page.isConnected);
  window.scrollTo(0,0);
}
async function renderDetail(kind,slug){
  const stamp=routeEpoch;loading(labelFor(kind),kind);
  const data=await loadWeekly(chartIdForKind(kind));if(stamp!==routeEpoch)return;
  let found=null;for(let i=data.dates.length-1;i>=0&&!found;i--)found=(data.entriesByDate[data.dates[i]]||[]).find(e=>entitySlugMatches(e,kind,slug));
  if(!found&&kind!=='artist'){
    // Songs and albums that only charted on a component chart (Digital
    // Songs Sales, Top Album Sales, streaming or radio) still resolve:
    // Stats links to them, and the detail page already loads every
    // component chart for its trajectory panel.
    try{
      const componentIds=kind==='song'?['streamingSongs','digitalSongsSales','radioSongs']:['topStreamingAlbums','topAlbumSales'];
      const datasets=await Promise.all(componentIds.map(id=>loadWeekly(id).catch(()=>null)));
      if(stamp!==routeEpoch)return;
      for(const chartData of datasets){
        if(!chartData||found)continue;
        for(let i=chartData.dates.length-1;i>=0&&!found;i--)found=(chartData.entriesByDate[chartData.dates[i]]||[]).find(e=>entitySlugMatches(e,kind,slug));
      }
    }catch{}
  }
  if(!found&&kind==='artist'){
    // Artists without an Artist 50 entry still get a page when they are
    // credited on charted songs or albums, lead or featured, on any
    // chart. The most frequent written form of the name becomes the
    // page name.
    try{
      const ids=['songs','albums','streamingSongs','radioSongs','digitalSongsSales','topStreamingAlbums','topAlbumSales','topMusicVideos'];
      const datasets=await Promise.all(ids.map(id=>loadWeekly(id).catch(()=>null)));
      if(stamp!==routeEpoch)return;
      const variants=new Map();
      const consider=name=>{
        if(!name||slugify(name)!==slug)return;
        variants.set(name,(variants.get(name)||0)+1);
      };
      ids.forEach((id,ix)=>{
        const chartData=datasets[ix];if(!chartData)return;
        for(const date of chartData.dates||[])for(const e of chartData.entriesByDate[date]||[]){
          for(const name of countedCreditNames(e))consider(name);
          if(charts[id]?.kind==='song')for(const name of featuredArtistsFromTitle(e.name))consider(name);
        }
      });
      const best=[...variants.entries()].sort((a,b)=>b[1]-a[1])[0];
      if(best)found={name:best[0],artist:best[0]};
    }catch{}
  }
  if(!found&&kind==='artist'&&typeof awardLoadCredits==='function'){
    // Credited songwriters and producers without chart entries get an
    // Awards-only artist page instead of a 404.
    try{
      await awardLoadCredits();if(stamp!==routeEpoch)return;
      /* A credited real name or spelling variant (Alvaro Lafuente
         Calvo) redirects to the artist page (guitarricadelafuente)
         instead of opening a duplicate credited page. */
      const aliasArtist=(typeof awardAliasForSlug==='function')?awardAliasForSlug(slug):null;
      if(aliasArtist){
        const target=(typeof awardSlug==='function'?awardSlug(aliasArtist):slugify(aliasArtist));
        if(target&&target!==slug){
          try{history.replaceState({},'',appHref('/artist/'+target))}catch{}
          return renderDetail(kind,target);
        }
      }
      const creditedName=(typeof awardCreditedPeople==='function'?awardCreditedPeople():[])
        .find(name=>slugify(name)===slug||(typeof awardSlug==='function'&&awardSlug(name)===slug));
      if(creditedName){renderCreditedArtistPage(slug,creditedName);return}
    }catch{}
  }
  if(!found){renderNotFound();return}
  if(kind==='artist')return renderArtistDetailExact(slug,found,data);
  return renderItemDetailExact(kind,slug,found,data);
}


