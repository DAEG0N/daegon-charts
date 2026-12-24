# Regras originais do Apps Script: Daegon 100 e Radio Songs

Fonte: prints enviados por Adilson em 24/12/2026 do projeto Apps Script
`gerarcharts`, arquivos `newhot100.gs` (função `gerarHot100SongsFinal`,
linhas 1 a 269) e `newradio.gs` (função `gerarTop40RadioChartFinal`,
linhas 1 a 164). A transcrição preserva nomes, constantes, comentários e
ordem do código visível. Quebras de linhas longas foram normalizadas.
Nenhum trecho substantivo ficou ilegível; os únicos glifos incertos são
os emojis de certificação e as setas de movimento, transcritos pelo
significado já publicado no site.

## Leitura das regras

### Radio Songs (`newradio.gs`)

- Entrada única: aba `Base` (`artist`, `track`, `date`, `scrobbles`).
  Cada data é alinhada à quinta-feira da semana; publicação no sábado.
- Pool contínuo de toda música já vista: plays da semana entram no
  `stock`; spins contínuos são 25% do stock e saem dele.
- Audiência interna: ganho `spins × 10`, audiência natural
  `0,90 × anterior + ganho`, teto interno 1000 (100M no site).
  Estabilidade no topo: quem estava no teto e continua acima dele só
  permanece se o ganho passar de 300 interno (spins acima de 30);
  senão cai para `max(0, 0,90 × anterior − ganho)`.
- Candidata quem tem audiência interna acima de 1 (0,1M). Fila de
  espera: no máximo 3 músicas por artista, e música fora do chart na
  semana anterior é pulada se o artista tinha 3 músicas fortes
  (audiência interna acima de 500, ou 50M) na semana anterior.
- `retiredSongs` existe, mas nada adiciona músicas a esse conjunto.

### Daegon 100 (`newhot100.gs`)

- Entradas: abas `Base` e `Top 40 Radio`. Quinta alinhada, sábado
  publicado (o comentário diz quinta + 2, o código soma 3 dias).
- Sales = plays da semana × 1000; Streams = soma rolante de 4 semanas
  × 1000; Airplay = audiência publicada do rádio; Points =
  `(3·Sales + 2·Streams + Airplay) / 1000`; Units = Sales + Streams.
- Candidatas: quem tem plays na semana, quem está na janela rolante de
  4 semanas e quem tem só Airplay na semana. Ignora se os três zerados.
- Certificação por Total Units acumulado só nas semanas chartadas, na
  escala interna: prata 200 mil, ouro 400 mil, platina a cada 600 mil,
  diamante a cada 6 milhões.
- Recorrência e reentradas: mais de 20 semanas, fora na semana anterior
  e sem atividade real na semana, não entra (na prática toda candidata
  tem atividade, então esta regra não dispara). Reentrada com mais de
  52 semanas só com pontos para o top 25 proposto; com mais de 20, só
  top 50 proposto. `proposedRank` avança só para quem entra.
- Peak, semanas, semanas no nº 1, última semana, NEW/RE e variações
  percentuais de sales, streams, airplay e points como no código.

A implementação fica em `chart_automation/radio.py` e
`chart_automation/generate.py`. O pool do rádio é carregado de
`data/charts/state/radio-pool.json` (semeado por `seed_radio_pool.py`
repetindo o histórico congelado, com a ressalva de que a Base bruta não
está no repositório) e carregado adiante inteiro no estado do gerador.

## `newhot100.gs` transcrito

```javascript
function gerarHot100SongsFinal() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const input = ss.getSheetByName('Base');
  const radioSheet = ss.getSheetByName('Top 40 Radio');
  const outName = 'Hot 100 Songs';

  if (!input || !radioSheet) {
    SpreadsheetApp.getUi().alert('Erro: Verifique se as abas "Base" e "Top 40 Radio" existem.');
    return;
  }

  // --- Mapeamento e utilitários ---
  const data = input.getDataRange().getValues();
  const H = data[0].map(h => String(h).toLowerCase());
  const C = {
    artist: H.indexOf('artist'),
    track: H.indexOf('track'),
    album: H.indexOf('album'),
    date: H.indexOf('date'),
    scrobbles: H.indexOf('scrobbles')
  };

  const key = (a, t) => `${String(a || '').toLowerCase().trim()}|${String(t || '').toLowerCase().trim()}`;
  const isDate = d => d instanceof Date && !isNaN(d.getTime());
  const parseDate = (value) => {
    if (value instanceof Date && !isNaN(value)) return new Date(value);
    try { const d = new Date(value); if (!isNaN(d.getTime())) return d; }
    catch(e) {}
    return null;
  };

  // Alinha para quinta-feira da mesma semana; pubDate = sábado (quinta + 2)
  const alignThu = d0 => { const d = new Date(d0); d.setHours(0,0,0,0); const diff = (4 - d.getDay() + 7) % 7; d.setDate(d.getDate() + diff); return d; };
  const pubSat = thu => { const p = new Date(thu); p.setDate(p.getDate() + 3); p.setHours(0,0,0,0); return p; };

  const pct = (cur, prev) => (prev > 0 ? (cur - prev) / prev : 0);
  const certify = (units) => {
    if (units >= 6000000) return '💎'.repeat(Math.floor(units / 6000000));
    if (units >= 600000) return '💿'.repeat(Math.floor(units / 600000));
    if (units >= 400000) return '📀';
    if (units >= 200000) return '🥈';
    return '-';
  };

  // --- Carrega Top 40 Radio (Airplay via Audience) ---
  const radioData = radioSheet.getDataRange().getValues();
  const radioHeader = radioData[0].map(h => String(h).toLowerCase());
  const RC = {
    date: radioHeader.indexOf('chart date'),
    track: radioHeader.indexOf('song'),
    artist: radioHeader.indexOf('artist'),
    audience: radioHeader.indexOf('audience')
  };

  const radioMap = new Map();
  for (let i = 1; i < radioData.length; i++) {
    const row = radioData[i];
    const date = row[RC.date];
    const artist = String(row[RC.artist] || '').toLowerCase().trim();
    const track = String(row[RC.track] || '').toLowerCase().trim();
    const audience = Number(row[RC.audience]) || 0;
    if (!isDate(date) || !artist || !track) continue;
    radioMap.set(`${date.getTime()}|${artist}|${track}`, audience);
  }

  // --- Agrupa Base por semanas ---
  const weekBuckets = new Map();
  const originalNames = new Map();
  for (let i = 1; i < data.length; i++) {
    const d = parseDate(data[i][C.date]);
    if (!isDate(d)) continue;
    const artist = String(data[i][C.artist] || '').trim();
    const track = String(data[i][C.track] || '').trim();
    const album = C.album !== -1 ? String(data[i][C.album] || '').trim() : '-';
    if (!artist || !track) continue;
    const plays = (C.scrobbles !== -1) ? (Number(data[i][C.scrobbles]) || 1) : 1;
    const ts = alignThu(d).getTime();
    if (!weekBuckets.has(ts)) weekBuckets.set(ts, new Map());
    const k = key(artist, track);
    weekBuckets.get(ts).set(k, (weekBuckets.get(ts).get(k) || 0) + plays);
    if (!originalNames.has(k)) originalNames.set(k, { artist, track, album });
  }

  const weeks = Array.from(weekBuckets.keys()).sort((a,b)=>a-b).map(ts => new Date(ts));

  // --- Setup output ---
  let out = ss.getSheetByName(outName);
  if (!out) out = ss.insertSheet(outName);
  out.clear();

  const header = [
    'Date','Rank','Dif','Song','Artist','Album','LW','Peak','Weeks','Weeks at #1',
    'Sales','Dif','Streams','Dif','Airplay','Dif','Points','Dif','Units','Total Units','Certification'
  ];
  out.appendRow(header);

  // --- Loop por semanas ---
  const songHist = {};
  let lastWeekPos = {}, lastSales = {}, lastStreams = {}, lastAir = {}, lastPoints = {};
  const winMaps = [], roll4 = new Map();
  const rows = [];
  const weeksAtOne = {};

  for (let wi = 0; wi < weeks.length; wi++) {
    const weekEnd = weeks[wi];
    const pubDate = pubSat(weekEnd);
    const weekMap = weekBuckets.get(weekEnd.getTime()) || new Map();

    // rolling 4-weeks streams
    if (winMaps.length === 4) {
      const old = winMaps.shift();
      old.forEach((v, k) => {
        const nxt = (roll4.get(k) || 0) - v;
        if (nxt > 0) roll4.set(k, nxt);
        else roll4.delete(k);
      });
    }
    winMaps.push(weekMap);
    weekMap.forEach((v, k) => roll4.set(k, (roll4.get(k) || 0) + v));

    // monta candidatos
    const candidates = [];
    const keysSet = new Set([...weekMap.keys(), ...roll4.keys()]);

    // Adiciona também quem tem apenas Airplay na semana atual (mesmo sem vendas/streams recentes)
    radioMap.forEach((val, rKey) => {
      const parts = rKey.split('|');
      if (Number(parts[0]) === pubDate.getTime()) {
        const k = key(parts[1], parts[2]);
        keysSet.add(k);
      }
    });

    keysSet.forEach(k => {
      const names = originalNames.get(k);
      if (!names) return;
      const sales = (weekMap.get(k) || 0) * 1000;
      const streams = (roll4.get(k) || 0) * 1000;
      const radioKey = `${pubDate.getTime()}|${names.artist.toLowerCase()}|${names.track.toLowerCase()}`;
      const air = radioMap.get(radioKey) || 0;

      // Se todos os critérios estiverem zerados de fato, ignora
      if (sales === 0 && streams === 0 && air === 0) return;

      // ⭐ Aplicação dos pesos
      const points = ((sales * 3) + (streams * 2) + (air * 1)) / 1000;
      const units = sales + streams;

      candidates.push({ key: k, artist: names.artist, track: names.track, album: names.album, sales, streams, air, points, units, pubDate });
    });

    candidates.sort((a,b) => b.points - a.points);

    // --- Filtragem por Recorrência e Reentradas ---
    const weeklyTop = [];
    let proposedRank = 1;

    for (const c of candidates) {
      const hist = songHist[c.key];
      const prevWeeks = hist ? hist.weeks : 0;
      const wasInChartLastWeek = lastWeekPos[c.key] !== undefined;

      // Mudança aqui: Verifica se a música tem ATIVIDADE REAL na semana (seja em Sales, Streams ou Airplay)
      const temAtividadeNaSemana = (c.sales > 0 || c.streams > 0 || c.air > 0);

      // Regra 1: Se tem mais de 20 semanas, ficou fora do top 50 na semana anterior E não possui atividade nenhuma, não entra.
      if (prevWeeks > 20 && !wasInChartLastWeek && !temAtividadeNaSemana) {
        continue;
      }

      // Regra 2: Controle de Reentradas (Músicas que saíram do chart e tentam voltar)
      if (prevWeeks > 0 && !wasInChartLastWeek) {
        if (prevWeeks > 52 && proposedRank > 25) {
          continue; // Mais de 52 semanas: só reentra se atingir pontos para o Top 25
        }
        if (prevWeeks > 20 && proposedRank > 50) {
          continue; // Mais de 20 semanas: só reentra se atingir pontos para o Top 50
        }
      }

      weeklyTop.push(c);
      proposedRank++;
      if (weeklyTop.length === 100) break;
    }
    // ------------------------------------------------------------------

    const thisWeekPos = {}, thisSales = {}, thisStreams = {}, thisAir = {}, thisPoints = {};
    weeklyTop.forEach((it, idx) => {
      const pos = idx + 1, k = it.key;
      let dif, lastWeekVal = '-';
      const hadBefore = (songHist[k]?.weeks || 0) > 0;
      if (lastWeekPos[k] !== undefined) {
        lastWeekVal = lastWeekPos[k];
        if (pos < lastWeekVal) dif = '↑';
        else if (pos > lastWeekVal) dif = '↓';
        else dif = '0';
      } else {
        dif = hadBefore ? 'RE' : 'NEW';
      }

      if (pos === 1) weeksAtOne[k] = (weeksAtOne[k] || 0) + 1;
      if (!songHist[k]) songHist[k] = { peak: pos, weeks: 1, totalUnits: it.units };
      else {
        songHist[k].weeks += 1;
        if (pos < songHist[k].peak) songHist[k].peak = pos;
        songHist[k].totalUnits += it.units;
      }

      thisWeekPos[k] = pos; thisSales[k] = it.sales; thisStreams[k] = it.streams; thisAir[k] = it.air; thisPoints[k] = it.points;
      const salesDiff = pct(it.sales, lastSales[k]);
      const streamsDiff = pct(it.streams, lastStreams[k]);
      const airDiff = pct(it.air, lastAir[k]);
      const pointsDiff = pct(it.points, lastPoints[k]);
      const weeksAtOneValue = weeksAtOne[k] || '';

      rows.push([
        new Date(it.pubDate), pos, dif, it.track, it.artist, it.album,
        lastWeekVal,
        songHist[k].peak, songHist[k].weeks, weeksAtOneValue,
        it.sales, salesDiff, it.streams, streamsDiff, it.air, airDiff,
        Math.round(it.points), pointsDiff, Math.round(it.units), Math.round(songHist[k].totalUnits), certify(Math.round(songHist[k].totalUnits))
      ]);
    });

    lastWeekPos = thisWeekPos;
    lastSales = thisSales; lastStreams = thisStreams; lastAir = thisAir; lastPoints = thisPoints;
  }

  // grava resultado
  if (rows.length) {
    out.getRange(2, 1, rows.length, header.length).setValues(rows);
    out.setFrozenRows(1);
    out.getRange(1, 1, 1, header.length)
      .setBackground('#1a73e8')
      .setFontColor('#fff')
      .setFontWeight('bold')
      .setHorizontalAlignment('center');
    out.getRange(2, 1, rows.length, out.getLastColumn()).setHorizontalAlignment('center');
    out.getRange(2, 4, rows.length, 3).setHorizontalAlignment('left');
    out.getRange(2, 2, rows.length, 1).setFontWeight('bold');
    out.getRange(2, 19, rows.length, 1).setFontWeight('bold');
    out.getRange(2, 1, rows.length, 1).setNumberFormat('dd/mm/yyyy');
    out.getRange(2, 11, rows.length, 1).setNumberFormat('#,##0');
    out.getRange(2, 13, rows.length, 1).setNumberFormat('#,##0');
    out.getRange(2, 15, rows.length, 1).setNumberFormat('#,##0');
    out.getRange(2, 17, rows.length, 1).setNumberFormat('#,##0');
    out.getRange(2, 19, rows.length, 1).setNumberFormat('#,##0');
    out.getRange(2, 20, rows.length, 1).setNumberFormat('#,##0');
    const pctFmt = '+0.0%;-0.0%;0.0%';
    out.getRange(2, 12, rows.length, 1).setNumberFormat(pctFmt);
    out.getRange(2, 14, rows.length, 1).setNumberFormat(pctFmt);
    out.getRange(2, 16, rows.length, 1).setNumberFormat(pctFmt);
    out.getRange(2, 18, rows.length, 1).setNumberFormat(pctFmt);
    out.getRange(1, 11, rows.length + 1, 2).setBackground('#FFF9C4');
    out.getRange(1, 13, rows.length + 1, 2).setBackground('#C8E6C9');
    out.getRange(1, 15, rows.length + 1, 2).setBackground('#BBDEFB');
    out.getRange(1, 17, rows.length + 1, 2).setBackground('#E1BEE7');
    out.getRange(1, 19, rows.length + 1, 2).setBackground('#CFD8DC');
    out.getRange(1, 21, rows.length + 1, 1).setBackground('#CFD8DC');

    const difRange = out.getRange(2, 3, rows.length, 1);
    const difRules = [
      SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo('↑').setFontColor('#006100').setBold(true).setRanges([difRange]).build(),
      SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo('↓').setFontColor('#9C0006').setBold(true).setRanges([difRange]).build(),
      SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo('0').setFontColor('#000000').setBold(true).setRanges([difRange]).build(),
      SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo('RE').setFontColor('#000000').setBold(true).setRanges([difRange]).build(),
      SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo('NEW').setFontColor('#0000FF').setBold(true).setRanges([difRange]).build(),
    ];
    out.setConditionalFormatRules(difRules);
  }
}
```

## `newradio.gs` transcrito

```javascript
function gerarTop40RadioChartFinal() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const input = ss.getSheetByName('Base');
  const outName = 'Top 40 Radio';
  if (!input) return;

  const safeStr = (v) => String(v || '').trim();
  const key = (a, t) => `${safeStr(a).toLowerCase()}|${safeStr(t).toLowerCase()}`;

  const alignThu = d0 => {
    const d = new Date(d0);
    if (isNaN(d.getTime())) return null;
    d.setHours(0,0,0,0);
    const diff = (4 - d.getDay() + 7) % 7;
    d.setDate(d.getDate() + diff);
    return d.getTime();
  };

  const data = input.getDataRange().getValues();
  const headers = data[0].map(h => safeStr(h).toLowerCase());
  const col = {
    artist: headers.indexOf('artist'),
    track: headers.indexOf('track'),
    date: headers.indexOf('date'),
    scrobbles: headers.indexOf('scrobbles')
  };

  const weekBuckets = new Map();
  const originalNames = new Map();

  for (let i = 1; i < data.length; i++) {
    const ts = alignThu(data[i][col.date]);
    if (!ts) continue;
    const k = key(data[i][col.artist], data[i][col.track]);
    const plays = Number(data[i][col.scrobbles]) || 0;
    if (!weekBuckets.has(ts)) weekBuckets.set(ts, new Map());
    weekBuckets.get(ts).set(k, (weekBuckets.get(ts).get(k) || 0) + plays);
    if (!originalNames.has(k)) originalNames.set(k, { artist: data[i][col.artist], track: data[i][col.track] });
  }

  const sortedWeeks = Array.from(weekBuckets.keys()).sort();
  const songPool = new Map();
  const retiredSongs = new Set();
  let lastWeekPos = new Map();
  const allRows = [];

  sortedWeeks.forEach(ts => {
    const weekMap = weekBuckets.get(ts);
    const pubDate = new Date(ts);
    pubDate.setDate(pubDate.getDate() + 3);

    // 1. Abastecer estoque
    weekMap.forEach((plays, k) => {
      if (retiredSongs.has(k)) return;
      if (!songPool.has(k)) {
        songPool.set(k, { stock: 0, accumulatedAudience: 0, weeksAtChart: 0, weeksAtNumberOne: 0, peak: 999, everCharted: false, wasAtCeiling: false });
      }
      songPool.get(k).stock += plays;
    });

    // 2. Cálculo da Audiência com a Nova Regra de Estabilidade no Topo
    const currentWeekCandidates = [];
    songPool.forEach((stats, k) => {
      if (retiredSongs.has(k)) return;

      const weeklySpins = stats.stock * 0.25;
      stats.stock -= weeklySpins;
      stats.lastSpins = weeklySpins;

      let currentGain = weeklySpins * 10;
      const naturalAudience = (stats.accumulatedAudience * 0.90) + currentGain;

      if (stats.wasAtCeiling) {
        if (naturalAudience > 1000) {
          // Se o ganho for maior que 30.000 (300 interno), a música permanece com 100.000 (1000 interno)
          if (currentGain > 300) {
            stats.accumulatedAudience = 1000;
            stats.wasAtCeiling = true;
          } else {
            stats.accumulatedAudience = Math.max(0, (stats.accumulatedAudience * 0.90) - currentGain);
            stats.wasAtCeiling = false;
          }
        } else {
          stats.accumulatedAudience = naturalAudience;
          stats.wasAtCeiling = false;
        }
      } else {
        if (naturalAudience >= 1000) {
          stats.accumulatedAudience = 1000;
          stats.wasAtCeiling = true;
        } else {
          stats.accumulatedAudience = naturalAudience;
          stats.wasAtCeiling = false;
        }
      }

      if (stats.accumulatedAudience > 1) {
        currentWeekCandidates.push({ key: k, audience: stats.accumulatedAudience });
      }
    });

    // 3. Ranking com Fila de Espera
    currentWeekCandidates.sort((a, b) => b.audience - a.audience);
    const finalTop40 = [];
    const artistCounter = new Map();
    const thisWeekPos = new Map();
    const strongHitsCount = new Map();

    lastWeekPos.forEach((pos, k) => {
      const stats = songPool.get(k);
      if (stats && stats.accumulatedAudience > 500) {
        const art = originalNames.get(k).artist.toLowerCase();
        strongHitsCount.set(art, (strongHitsCount.get(art) || 0) + 1);
      }
    });

    for (let cand of currentWeekCandidates) {
      if (finalTop40.length >= 40) break;
      const artistName = originalNames.get(cand.key).artist.toLowerCase();
      const wasInChart = lastWeekPos.has(cand.key);
      if ((strongHitsCount.get(artistName) || 0) >= 3 && !wasInChart) continue;
      if ((artistCounter.get(artistName) || 0) >= 3) continue;

      finalTop40.push(cand);
      artistCounter.set(artistName, (artistCounter.get(artistName) || 0) + 1);
    }

    // 4. Montar Linhas
    finalTop40.forEach((item, idx) => {
      const pos = idx + 1;
      const stats = songPool.get(item.key);
      const name = originalNames.get(item.key);
      const lw = lastWeekPos.get(item.key);

      stats.weeksAtChart++;
      stats.peak = Math.min(stats.peak, pos);
      if (pos === 1) stats.weeksAtNumberOne++;
      let diffLabel = lw === undefined ? (stats.everCharted ? "RE" : "NEW") : (lw - pos > 0 ? `${lw - pos}` : (lw - pos < 0 ? `${Math.abs(lw - pos)}` : "0"));
      thisWeekPos.set(item.key, pos);
      stats.everCharted = true;

      const displayAudience = Math.round(stats.accumulatedAudience * 100);
      allRows.push([pubDate, pos, diffLabel, name.track, name.artist, lw || '-', stats.peak, stats.weeksAtChart, stats.weeksAtNumberOne || '', Math.round(stats.lastSpins), displayAudience]);
    });

    lastWeekPos = thisWeekPos;
  });

  // --- Saida e Criação do Cabeçalho Modificado ---
  let out = ss.getSheetByName(outName) || ss.insertSheet(outName);
  out.clear();

  // Aqui a primeira coluna foi alterada para 'Chart Date' de acordo com o pedido
  const header = ['Chart Date', 'Rank', 'Diff', 'Song', 'Artist', 'LW', 'Peak', 'Wks', 'Weeks at #1', 'Spins', 'Audience'];
  out.appendRow(header);

  if (allRows.length > 0) {
    out.getRange(2, 1, allRows.length, 11).setValues(allRows);
    out.setFrozenRows(1);
    out.getRange(1, 1, 1, 11).setBackground('#1A237E').setFontColor('#FFFFFF').setFontWeight('bold');
    out.getRange(2, 1, allRows.length, 1).setNumberFormat('dd/mm/yyyy');
    out.getRange(2, 10, allRows.length, 2).setNumberFormat('#,##0');
  }
}
```


## updatealbum.gs (Top 100 Albums)

Transcribed from the five screenshots sent 24/12/2026 (lines 1-338;
sheet-writing/formatting lines condensed, rules verbatim). The original
has two entry points: `gerarAlbumChartUltimaSemana` (latest week only)
and `gerarAlbumChartHistoricoCompleto` (every week, scanning all
records for each week, which is why it is slow).

Constants: Base, Releases, Top 100 Albums, Última Semana - Albums,
chart size 100. `TERMOS_LIMPEZA` is the ordered regex list removing
edition terms: (deluxe), [deluxe], (deluxe version), (digital deluxe),
(expanded), (super deluxe), (special edition), (bonus version),
(bonus edition), (complete edition), (the moonlight edition),
(3am edition), (international...), [platinum edition], (remaster),
(YYYY remaster), [clean], [explicit], (the complete collection),
(without dialogue), ": the deluxe edition", ": guest list edition",
": the double album", bare "deluxe edition", (standard/retail/tour/
anniversary/collector's/target/walmart/japan/uk/australian/version
edition), (clean/explicit version). `limparNomeAlbum` applies them in
order, collapses double spaces and trims. Key is cleaned album +
artist, lowercased.

`certify(total)` in sheet scale: diamond per 10,000,000; one disc per
1,000,000 from 1,000,000; one disc from 500,000; else empty.

Releases criteria: cleaned album + artist -> {type, releaseDate};
later rows overwrite earlier ones. Base records: date, artist, cleaned
album, plays; invalid/zero rows dropped.

Per record: if criteria type is exactly "single" (case-insensitive),
skip. If releaseDate exists and record date is before it, add plays to
preReleasePlays and skip (never enters weekly Sales or Streaming).
Otherwise record counts; debutWeeks[key] is the earliest chart week
(Thursday close) with a post-release record.

Per week: aggregate all records up to week end; Sales = plays in that
week x1000, Streaming = plays in the 28 days ending at the close
x1000. If debutWeeks[key] is this week, Sales += preReleasePlays x1000.
Filter sales>0 or streaming>0, Units = Sales + floor(Streaming/2),
sort by units descending, tie by album name localeCompare, top 100.
Publication date is close + 2 days (Saturday).

History version accumulates weeks, peak, weeks at No. 1, totalUnits
(charted weeks only), lastRank (null when absent, giving NEW/RE),
and writes every week. The automation keeps the same accumulated
state incrementally instead of regenerating all weeks.
