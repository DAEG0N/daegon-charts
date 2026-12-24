#!/usr/bin/env python3
"""Exporta o historico publicado dos charts do daegon-charts para JSON congelado.

Somente leitura da fonte. Nao publica nada e nao altera a planilha.

Fontes (uma das duas):
  1. Conector Google Sheets (padrao): le as abas dos charts em lotes via
     /opt/hatch/bin/hatch_gws_cli. O ID da planilha NUNCA fica neste arquivo
     nem nos JSONs gerados; ele vem da variavel de ambiente DAEGON_SHEETS_ID.
  2. --source-dir DIR: JSONs locais no formato {"header": [...], "rows": [[...]]}
     com os nomes Hot_100_Songs.json, Top_100_Albums.json etc. (dump completo,
     nao apenas a cauda recente).

Saida (padrao: ../../data/charts em relacao a este script):
  history/<slug>/<ano>.json   semanas e entradas por chart e ano
  state/<slug>.json           acumulados por item ate a ultima semana oficial
  state.json                  indice do estado inicial
  building.json               exemplo provisorio da semana em formacao
  manifest.json               catalogo de charts, datas, arquivos e contagens
  validation.json             resultado das validacoes executadas
  README.md                   formato, decisoes e ponto de extensao 2000-2017

Uso:
  DAEGON_SHEETS_ID=<id> python3 export_history.py
  python3 export_history.py --source-dir /caminho/dos/jsons
  python3 export_history.py --out /caminho/data/charts
"""
import argparse
import datetime as dt
import json
import os
import pathlib
import re
import subprocess
import sys
import unicodedata
from collections import Counter, defaultdict

FORMAT_VERSION = 1
EXPECTED_FIRST = dt.date(2017, 6, 24)
EXPECTED_LAST = dt.date(2026, 12, 19)
NEXT_CHART_DATE = dt.date(2026, 12, 26)      # ultima semana feita com planilha
FIRST_AUTOMATIC_DATE = dt.date(2027, 1, 2)   # primeira semana automatica

# slug -> especificacao da aba e das colunas (indices 0-based na linha da aba)
CHARTS = {
    "daegon-100": {
        "title": "Daegon 100", "tab": "Hot 100 Songs", "size": 100, "kind": "song",
        "cols": {"date": 0, "rank": 1, "movement": 2, "title": 3, "artist": 4,
                 "album": 5, "last_week": 6, "peak": 7, "weeks": 8, "weeks_at_1": 9},
        "metrics": {"sales": 10, "streams": 12, "airplay": 14},
        "points": 16, "units": 18, "totals": {"units": 19}, "certification": 20,
    },
    "top-100-albums": {
        "title": "Top 100 Albums", "tab": "Top 100 Albums", "size": 100, "kind": "album",
        "cols": {"date": 0, "rank": 1, "movement": 2, "title": 3, "artist": 4,
                 "last_week": 5, "peak": 6, "weeks": 7, "weeks_at_1": 8},
        "metrics": {"sales": 9, "streams": 10},
        "units": 11, "totals": {"units": 12}, "certification": 13,
    },
    "artist-50": {
        "title": "Artist 50", "tab": "Top 50 Artists", "size": 50, "kind": "artist",
        "cols": {"date": 0, "rank": 1, "movement": 2, "artist": 3,
                 "last_week": 4, "peak": 5, "weeks": 6, "weeks_at_1": 7},
        "metrics": {"sales": 8, "streams": 10},
        "units": 12, "totals": {"sales": 9, "streams": 11, "units": 13},
    },
    "radio-songs": {
        "title": "Radio Songs", "tab": "Top 40 Radio", "size": 40, "kind": "song",
        "cols": {"date": 0, "rank": 1, "movement": 2, "title": 3, "artist": 4,
                 "last_week": 5, "peak": 6, "weeks": 7, "weeks_at_1": 8},
        "metrics": {"spins": 9, "audience": 10},
    },
    "streaming-songs": {
        "title": "Streaming Songs", "tab": "Streaming Songs", "size": 50, "kind": "song",
        "cols": {"date": 0, "rank": 1, "movement": 2, "title": 3, "artist": 4,
                 "album": 5, "last_week": 6, "peak": 7, "weeks": 8, "weeks_at_1": 9},
        "metrics": {"streams": 10}, "totals": {"streams": 11},
    },
    "digital-songs-sales": {
        "title": "Digital Songs Sales", "tab": "Digital Songs Sales", "size": 50, "kind": "song",
        "cols": {"date": 0, "rank": 1, "movement": 2, "title": 3, "artist": 4,
                 "last_week": 5, "peak": 6, "weeks": 7, "weeks_at_1": 8},
        "metrics": {"sales": 9}, "totals": {"sales": 10},
    },
    "top-streaming-albums": {
        "title": "Top Streaming Albums", "tab": "Top Streaming Albums", "size": 50, "kind": "album",
        "cols": {"date": 0, "rank": 1, "movement": 2, "title": 3, "artist": 4,
                 "last_week": 5, "peak": 6, "weeks": 7, "weeks_at_1": 8},
        "metrics": {"streams": 9}, "totals": {"streams": 10},
    },
    "top-album-sales": {
        "title": "Top Album Sales", "tab": "Top Album Sales", "size": 50, "kind": "album",
        "cols": {"date": 0, "rank": 1, "movement": 2, "title": 3, "artist": 4,
                 "last_week": 5, "peak": 6, "weeks": 7, "weeks_at_1": 8},
        "metrics": {"sales": 9}, "totals": {"sales": 10},
    },
}


def parse_number(raw):
    """Numero pt-BR da planilha: '28.000' -> 28000, '178.500' -> 178500,
    '1.234,5' -> 1234.5, '-' / '' -> None."""
    if raw is None:
        return None
    s = str(raw).strip().replace("%", "")
    if s in ("", "-", "—"):
        return None
    if "," in s:
        s = s.replace(".", "").replace(",", ".")
    elif re.fullmatch(r"-?\d{1,3}(\.\d{3})+", s):
        s = s.replace(".", "")
    try:
        v = float(s)
    except ValueError:
        return None
    return int(v) if v == int(v) else v


def parse_int(raw):
    v = parse_number(raw)
    return int(v) if v is not None else None


def parse_date(raw):
    return dt.datetime.strptime(str(raw).strip(), "%d/%m/%Y").date()


def cell(row, idx):
    return row[idx].strip() if idx is not None and idx < len(row) and row[idx] is not None else ""


def norm_key(title, artist):
    def n(s):
        s = unicodedata.normalize("NFKC", s or "").casefold()
        return re.sub(r"\s+", " ", s).strip()
    return n(title) + "\u0000" + n(artist)


# ---------------------------------------------------------------- fonte
def fetch_tab_sheets(sid, tab, last_col_letter):
    """Le a aba inteira em lotes de 8000 linhas (somente leitura)."""
    def get(rng):
        for attempt in range(3):
            p = subprocess.run(
                ["/opt/hatch/bin/hatch_gws_cli", "sheets", "spreadsheets",
                 "values", "get", "--params",
                 json.dumps({"spreadsheetId": sid, "range": rng})],
                capture_output=True, text=True)
            if p.returncode == 0:
                return json.loads(p.stdout).get("values", [])
            if attempt == 2:
                raise RuntimeError(f"falha ao ler {tab} {rng}: {p.stderr[:200]}")
    rows, start = [], 2  # linha 1 e o cabecalho
    while True:
        end = start + 7999
        batch = get(f"'{tab}'!A{start}:{last_col_letter}{end}")
        rows.extend(batch)
        print(f"  {tab}: linhas {start}-{end} (+{len(batch)})", flush=True)
        if len(batch) < 8000:
            return rows
        start = end + 1


def load_rows(source_dir):
    """Retorna {slug: [linhas brutas sem cabecalho]}."""
    out = {}
    if source_dir:
        for slug, spec in CHARTS.items():
            name = spec["tab"].replace(" ", "_") + ".json"
            data = json.loads((pathlib.Path(source_dir) / name).read_text())
            out[slug] = data["rows"]
            print(f"  {spec['tab']}: {len(out[slug])} linhas locais")
        return out
    sid = os.environ.get("DAEGON_SHEETS_ID", "").strip()
    if not sid:
        sys.exit("Defina DAEGON_SHEETS_ID ou use --source-dir. "
                 "O ID nao fica gravado em nenhum arquivo gerado.")
    for slug, spec in CHARTS.items():
        last_idx = max(list(spec["cols"].values()) + list(spec["metrics"].values())
                       + list(spec.get("totals", {}).values())
                       + [spec.get("points", 0), spec.get("units", 0),
                          spec.get("certification", 0)])
        letter = chr(ord("A") + last_idx) if last_idx < 26 else "Z"
        out[slug] = fetch_tab_sheets(sid, spec["tab"], letter)
    return out


# ---------------------------------------------------------------- transformacao
def to_entry(spec, row):
    c = spec["cols"]
    e = {"rank": parse_int(cell(row, c["rank"]))}
    if "title" in c:
        e["title"] = cell(row, c["title"])
    e["artist"] = cell(row, c["artist"])
    if "album" in c and cell(row, c["album"]):
        e["album"] = cell(row, c["album"])
    movement = cell(row, c["movement"])
    if movement:
        e["movement"] = movement
    lw = parse_int(cell(row, c["last_week"]))
    e["last_week"] = lw if lw else None
    e["peak"] = parse_int(cell(row, c["peak"]))
    e["weeks"] = parse_int(cell(row, c["weeks"]))
    w1 = parse_int(cell(row, c["weeks_at_1"])) or 0
    if w1:
        e["weeks_at_1"] = w1
    metrics = {}
    for name, idx in spec["metrics"].items():
        v = parse_number(cell(row, idx))
        if v is not None:
            metrics[name] = v
    if metrics:
        e["metrics"] = metrics
    if "points" in spec:
        v = parse_number(cell(row, spec["points"]))
        if v is not None:
            e["points"] = v
    if "units" in spec:
        v = parse_number(cell(row, spec["units"]))
        if v is not None:
            e["units"] = v
    totals = {}
    for name, idx in spec.get("totals", {}).items():
        v = parse_number(cell(row, idx))
        if v is not None:
            totals[name] = v
    if totals:
        e["totals"] = totals
    if "certification" in spec:
        cert = cell(row, spec["certification"])
        if cert and cert not in ("-", "—"):
            e["certification"] = cert
    return e


def build_chart(spec, rows):
    """Agrupa por data; retorna (semanas ordenadas, problemas de parse)."""
    weeks = {}
    problems = []
    for i, row in enumerate(rows):
        if not row or not cell(row, spec["cols"]["date"]):
            continue
        try:
            date = parse_date(cell(row, spec["cols"]["date"]))
            entry = to_entry(spec, row)
        except Exception as exc:  # linha inesperada: registra, nao inventa
            problems.append({"row_offset": i, "error": str(exc), "row": row[:6]})
            continue
        if entry["rank"] is None or not entry["artist"]:
            problems.append({"row_offset": i, "error": "rank/artista vazio", "row": row[:6]})
            continue
        weeks.setdefault(date, []).append(entry)
    ordered = []
    for date in sorted(weeks):
        entries = sorted(weeks[date], key=lambda e: e["rank"])
        ordered.append({"date": date.isoformat(), "entries": entries})
    return ordered, problems


def build_state(spec, weeks):
    """Acumulados por item ate a ultima semana. weeks/weeks_at_1/peak usam o
    valor publicado (autoritativo) confrontado com a contagem do historico."""
    items = {}
    for week in weeks:
        date = week["date"]
        for e in week["entries"]:
            title = e.get("title", "")
            key = norm_key(title, e["artist"])
            it = items.get(key)
            if it is None:
                it = {"artist": e["artist"], "first_date": date,
                      "counted_weeks": 0, "counted_weeks_at_1": 0,
                      "observed_peak": e["rank"], "peak_date": date,
                      "published_peak": e["peak"], "totals": {}}
                if title:
                    it = {"title": title, **it}
                items[key] = it
            it["artist"] = e["artist"]
            if title:
                it["title"] = title
            if e.get("album"):
                it["album"] = e["album"]
            it["counted_weeks"] += 1
            if e["rank"] == 1:
                it["counted_weeks_at_1"] += 1
            if e["rank"] < it["observed_peak"]:
                it["observed_peak"] = e["rank"]
                it["peak_date"] = date
            if e["peak"] is not None:
                it["published_peak"] = min(it["published_peak"] or e["peak"], e["peak"])
            it["last_date"] = date
            it["last_rank"] = e["rank"]
            it["published_weeks"] = e["weeks"]
            it["published_weeks_at_1"] = e.get("weeks_at_1", 0)
            for k, v in e.get("totals", {}).items():
                it["totals"][k] = v
            if e.get("certification"):
                it["certification"] = e["certification"]
    out, discrepancies = [], 0
    for it in items.values():
        weeks_val = it["published_weeks"] if it["published_weeks"] is not None \
            else it["counted_weeks"]
        if it["published_weeks"] is not None and \
                it["published_weeks"] != it["counted_weeks"]:
            discrepancies += 1
        rec = {}
        if "title" in it:
            rec["title"] = it["title"]
        rec["artist"] = it["artist"]
        if it.get("album"):
            rec["album"] = it["album"]
        rec["peak"] = min(it["observed_peak"], it["published_peak"] or it["observed_peak"])
        rec["peak_date"] = it["peak_date"]
        rec["weeks"] = weeks_val
        rec["weeks_at_1"] = max(it["published_weeks_at_1"], it["counted_weeks_at_1"])
        rec["first_date"] = it["first_date"]
        rec["last_date"] = it["last_date"]
        rec["last_rank"] = it["last_rank"]
        if it["totals"]:
            rec["totals"] = it["totals"]
        if it.get("certification"):
            rec["certification"] = it["certification"]
        out.append(rec)
    out.sort(key=lambda r: (r.get("title", ""), r["artist"]))
    return out, discrepancies


def validate(slug, spec, weeks, problems):
    dates = [dt.date.fromisoformat(w["date"]) for w in weeks]
    seen, dups = set(), 0
    rank_gaps, size_counter = [], Counter()
    for w in weeks:
        ranks = [e["rank"] for e in w["entries"]]
        size_counter[len(ranks)] += 1
        if ranks != list(range(1, len(ranks) + 1)):
            rank_gaps.append(w["date"])
        for r in ranks:
            if (w["date"], r) in seen:
                dups += 1
            seen.add((w["date"], r))
    saturdays = []
    d = dates[0]
    while d <= dates[-1]:
        saturdays.append(d)
        d += dt.timedelta(days=7)
    missing = [d.isoformat() for d in saturdays if d not in set(dates)]
    return {
        "chart": slug,
        "weeks": len(weeks),
        "entries": sum(len(w["entries"]) for w in weeks),
        "first_date": dates[0].isoformat(),
        "last_date": dates[-1].isoformat(),
        "all_dates_are_saturdays": all(d.weekday() == 5 for d in dates),
        "non_saturday_dates": [d.isoformat() for d in dates if d.weekday() != 5],
        "duplicate_date_rank": dups,
        "weeks_with_rank_gaps": rank_gaps,
        "entry_counts_per_week": {str(k): v for k, v in sorted(size_counter.items())},
        "missing_saturdays_between_first_and_last": missing,
        "parse_problems": problems[:20],
        "parse_problem_count": len(problems),
        "last_week_number_one": weeks[-1]["entries"][0] if weeks[-1]["entries"] else None,
    }


def dump(path, obj):
    path.parent.mkdir(parents=True, exist_ok=True)
    text = json.dumps(obj, ensure_ascii=False, separators=(",", ":"))
    path.write_text(text + "\n", encoding="utf-8")
    return path.stat().st_size


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--source-dir", help="JSONs locais completos (alternativa ao Sheets)")
    ap.add_argument("--out", help="diretorio data/charts de saida")
    args = ap.parse_args()
    here = pathlib.Path(__file__).resolve()
    out = pathlib.Path(args.out).resolve() if args.out else \
        (here.parent / ".." / ".." / "data" / "charts").resolve()
    out.mkdir(parents=True, exist_ok=True)
    generated_at = dt.datetime.now(dt.timezone(dt.timedelta(hours=-3))).isoformat(timespec="seconds")

    raw = load_rows(args.source_dir)
    manifest_charts, validations, state_index = [], {}, {}
    last_weeks = {}

    for slug, spec in CHARTS.items():
        weeks, problems = build_chart(spec, raw[slug])
        if not weeks:
            sys.exit(f"{slug}: nenhuma semana lida")
        last_weeks[slug] = weeks[-1]
        val = validate(slug, spec, weeks, problems)
        validations[slug] = val

        by_year = defaultdict(list)
        for w in weeks:
            by_year[w["date"][:4]].append(w)
        files = []
        for year in sorted(by_year):
            rel = f"history/{slug}/{year}.json"
            size = dump(out / rel, {
                "format_version": FORMAT_VERSION, "chart": slug,
                "title": spec["title"], "year": int(year),
                "weeks": by_year[year]})
            files.append({"path": rel, "year": int(year),
                          "weeks": len(by_year[year]),
                          "entries": sum(len(w["entries"]) for w in by_year[year]),
                          "bytes": size})

        state_items, discrepancies = build_state(spec, weeks)
        val["state_items"] = len(state_items)
        val["items_published_weeks_differs_from_counted"] = discrepancies
        state_rel = f"state/{slug}.json"
        state_size = dump(out / state_rel, {
            "format_version": FORMAT_VERSION, "chart": slug, "title": spec["title"],
            "as_of": weeks[-1]["date"],
            "next_chart_date": NEXT_CHART_DATE.isoformat(),
            "first_automatic_date": FIRST_AUTOMATIC_DATE.isoformat(),
            "items": state_items})
        state_index[slug] = {"path": state_rel, "items": len(state_items),
                             "bytes": state_size, "as_of": weeks[-1]["date"]}

        manifest_charts.append({
            "slug": slug, "title": spec["title"], "kind": spec["kind"],
            "size": spec["size"], "source_tab": spec["tab"],
            "first_date": weeks[0]["date"], "last_date": weeks[-1]["date"],
            "weeks": len(weeks),
            "entries": sum(len(w["entries"]) for w in weeks),
            "dates": [w["date"] for w in weeks],
            "history_files": files,
            "state_file": state_rel, "state_items": len(state_items),
        })
        print(f"{slug}: {len(weeks)} semanas, "
              f"{sum(len(w['entries']) for w in weeks)} entradas, "
              f"{weeks[0]['date']}..{weeks[-1]['date']}, estado {len(state_items)} itens")

    # building de exemplo: ultima oficial como base, marcado provisorio
    building_charts = []
    for slug, spec in CHARTS.items():
        base = last_weeks[slug]
        entries = []
        for e in base["entries"]:
            b = {"position": e["rank"]}
            if "title" in e:
                b["title"] = e["title"]
            b["artist"] = e["artist"]
            if e.get("album"):
                b["album"] = e["album"]
            b["last_week"] = e["rank"]
            b["movement"] = 0
            b["peak"] = e["peak"]
            b["weeks"] = e["weeks"]
            if e.get("weeks_at_1"):
                b["weeks_at_1"] = e["weeks_at_1"]
            if e.get("metrics"):
                b["components"] = e["metrics"]
            if "points" in e:
                b["points"] = e["points"]
            if "units" in e:
                b["units"] = e["units"]
            entries.append(b)
        building_charts.append({"chart": slug, "title": spec["title"],
                                "entries": entries})
    building_size = dump(out / "building.json", {
        "format_version": FORMAT_VERSION,
        "status": "example_provisional",
        "provisional": True,
        "note": "Exemplo gerado da ultima semana oficial para a pagina building "
                "funcionar ja. Nao e uma previsao: posicoes e componentes sao os "
                "da semana oficial base. O gerador substitui este arquivo a cada "
                "coleta durante a semana de contagem.",
        "based_on_last_official": EXPECTED_LAST.isoformat(),
        "chart_date": NEXT_CHART_DATE.isoformat(),
        "tracking_window": {"start": "2026-12-18", "end": "2026-12-24",
                            "rule": "sexta a quinta, publica no sabado"},
        "closes_at": "2026-12-24T23:59:59-03:00",
        "publishes_on": NEXT_CHART_DATE.isoformat(),
        "first_automatic_date": FIRST_AUTOMATIC_DATE.isoformat(),
        "generated_at": generated_at,
        "charts": building_charts})

    state_index_size = dump(out / "state.json", {
        "format_version": FORMAT_VERSION,
        "as_of": EXPECTED_LAST.isoformat(),
        "next_chart_date": NEXT_CHART_DATE.isoformat(),
        "first_automatic_date": FIRST_AUTOMATIC_DATE.isoformat(),
        "note": "Acumulados por chart em state/<slug>.json. O gerador rola o "
                "estado aplicando a semana de 2026-12-26 antes de gerar "
                "2027-01-02, sem recontar o historico.",
        "charts": state_index})

    validation_size = dump(out / "validation.json", {
        "format_version": FORMAT_VERSION, "generated_at": generated_at,
        "expected_first_date": EXPECTED_FIRST.isoformat(),
        "expected_last_date": EXPECTED_LAST.isoformat(),
        "charts": validations})

    manifest_size = dump(out / "manifest.json", {
        "format_version": FORMAT_VERSION,
        "generated_at": generated_at,
        "source": "historico publicado dos charts (abas dos charts da planilha "
                  "do site), leitura somente; sem IDs, chaves ou scrobbles brutos",
        "first_date": min(c["first_date"] for c in manifest_charts),
        "last_date": max(c["last_date"] for c in manifest_charts),
        "next_chart_date": NEXT_CHART_DATE.isoformat(),
        "first_automatic_date": FIRST_AUTOMATIC_DATE.isoformat(),
        "state_index": "state.json",
        "building_file": "building.json",
        "validation_file": "validation.json",
        "history_layout": "history/<slug>/<ano>.json",
        "pre_2017_extension": {
            "status": "not_included",
            "range": "2000-2017",
            "reason": "nenhuma aba semanal anterior a 2017-06-24 foi encontrada "
                      "na fonte acessivel em 2026-12-24",
            "extension_point": "adicionar history/<slug>/<ano>.json para anos "
                               "< 2017 no mesmo formato, registrar os arquivos "
                               "em charts[].history_files e recalcular state/ "
                               "com export_history.py; nada no formato atual muda",
        },
        "charts": manifest_charts})

    total = sum(f["bytes"] for c in manifest_charts for f in c["history_files"])
    print(f"historico total: {total} bytes; manifest {manifest_size}; "
          f"building {building_size}; state.json {state_index_size}; "
          f"validation {validation_size}")
    print("OK ->", out)


if __name__ == "__main__":
    main()
