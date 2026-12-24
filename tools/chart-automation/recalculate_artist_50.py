#!/usr/bin/env python3
"""Recalculate the full Artist 50 history with Artist Points (55/35/10).

Reads the frozen Daegon 100, Top 100 Albums and Radio Songs history in
data/charts/, snapshots the legacy units-based Artist 50 under
data/charts/legacy/, and rewrites history/artist-50/, state/artist-50.json
and the artist-50 section of building.json. Also writes the sheet rows and
a before/after comparison to the study folder given as argv[1].
"""
from __future__ import annotations

import json
import sys
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(Path(__file__).resolve().parent))
from chart_automation.credits import artist_points, credit_norm  # noqa: E402

DATA = ROOT / "data" / "charts"


def load_weeks(slug):
    weeks = {}
    for path in sorted((DATA / "history" / slug).glob("*.json")):
        for week in json.loads(path.read_text())["weeks"]:
            weeks[week["date"]] = week["entries"]
    return weeks


def main():
    out_dir = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT
    songs = load_weeks("daegon-100")
    albums = load_weeks("top-100-albums")
    radio = load_weeks("radio-songs")
    legacy = load_weeks("artist-50")
    dates = sorted(legacy)

    # 1. Legacy snapshot by year, documented, before replacing anything.
    # Guard: never snapshot an already-recalculated series as "legacy".
    sample = json.loads((DATA / "history" / "artist-50" /
                         "2026.json").read_text())
    legacy_dir = DATA / "legacy"
    if sample.get("methodology") == "artist-points-55-35-10":
        print("history already recalculated; legacy snapshot kept as is")
    else:
        by_year_legacy = defaultdict(list)
        for d in dates:
            by_year_legacy[d[:4]].append({"date": d, "entries": legacy[d]})
        out = legacy_dir / "artist-50-units"
        out.mkdir(parents=True, exist_ok=True)
        for year, weeks in by_year_legacy.items():
            (out / ("%s.json" % year)).write_text(json.dumps({
                "format_version": 1, "chart": "artist-50",
                "title": "Artist 50 (legacy, units formula)",
                "year": int(year),
                "formula": "Units = Sales (7d) + Streaming (28d) / 2",
                "weeks": weeks}, ensure_ascii=False,
                separators=(",", ":")))
        (legacy_dir / "README.md").write_text(
            "# Artist 50 legado (fórmula de units)\n\n"
            "`artist-50-units/<ano>.json` guarda o histórico completo do "
            "Artist 50 na fórmula antiga, Units = Sales (7d) + Streaming "
            "(28d) / 2, de %s a %s (%d semanas), como publicado antes do "
            "recálculo de 24/12/2026.\n\n"
            "A série oficial passou a ser Artist Points (0 a 100): músicas "
            "peso 55 pelos pontos do Daegon 100, álbuns peso 35 pelas units "
            "do Top 100 Albums, rádio peso 10 pela audiência do Radio Songs, "
            "cada componente normalizado pelo maior da semana, featured com "
            "metade. Recalculo: `tools/chart-automation/"
            "recalculate_artist_50.py`. Estes arquivos são arquivo morto de "
            "consulta, não alimentam o site nem o gerador. A planilha também "
            "guarda a aba duplicada 'Top 50 Artists (legacy units)'.\n"
            % (dates[0], dates[-1], len(dates)))

    # 2. Recalculate every week.
    state = {}  # norm -> dict
    prev_rank = {}
    new_weeks = {}
    sheet_rows = [[
        "Chart Date", "Rank", "Dif", "Artist", "Last Week", "Peak",
        "Weeks", "Weeks at #1", "Songs Points", "Albums Points",
        "Radio Points", "Artist Points", "Total Artist Points", ""]]
    for date in dates:
        rows = artist_points(
            [(e["title"], e["artist"], e["points"]) for e in songs[date]],
            [(e["title"], e["artist"], e["units"])
             for e in albums.get(date, [])],
            [(e["title"], e["artist"], e["metrics"]["audience"])
             for e in radio[date]])[:50]
        entries = []
        ranks = {}
        for rank, row in enumerate(rows, 1):
            key = credit_norm(row["artist"])
            ranks[key] = rank
            st = state.setdefault(key, {
                "artist": row["artist"], "peak": rank, "peak_date": date,
                "weeks": 0, "weeks_at_1": 0, "first_date": date,
                "last_date": date, "last_rank": rank, "total_points": 0.0})
            st["artist"] = row["artist"]
            st["weeks"] += 1
            if rank < st["peak"]:
                st["peak"], st["peak_date"] = rank, date
            if rank == 1:
                st["weeks_at_1"] += 1
            st["last_date"], st["last_rank"] = date, rank
            st["total_points"] += row["points"]
            last_week = prev_rank.get(key)
            if last_week is None:
                movement = "NEW" if st["weeks"] == 1 else "RE"
            elif rank < last_week:
                movement = "▲"
            elif rank > last_week:
                movement = "▼"
            else:
                movement = "0"
            entry = {
                "rank": rank, "artist": row["artist"],
                "movement": movement, "last_week": last_week,
                "peak": st["peak"], "weeks": st["weeks"],
                "metrics": {
                    "songs_points": round(row["songs_points"], 1),
                    "albums_points": round(row["albums_points"], 1),
                    "radio_points": round(row["radio_points"], 1)},
                "points": round(row["points"], 1),
                "totals": {"points": round(st["total_points"], 1)},
            }
            if st["weeks_at_1"]:
                entry["weeks_at_1"] = st["weeks_at_1"]
            entries.append(entry)
            d, m, y = date[8:10], date[5:7], date[:4]
            sheet_rows.append([
                "%s/%s/%s" % (d, m, y), rank, movement, row["artist"],
                last_week or 0, st["peak"], st["weeks"],
                st["weeks_at_1"] or "",
                round(row["songs_points"], 1),
                round(row["albums_points"], 1),
                round(row["radio_points"], 1),
                round(row["points"], 1),
                round(st["total_points"], 1), ""])
        new_weeks[date] = entries
        prev_rank = ranks

    # Validation: contiguous ranks, no duplicates, study anchors.
    for date, entries in new_weeks.items():
        assert [e["rank"] for e in entries] == list(
            range(1, len(entries) + 1)), date
        assert len({credit_norm(e["artist"]) for e in entries}) == len(
            entries), date
    last = new_weeks[dates[-1]]
    assert last[0]["artist"] == "Ariana Grande" and last[0]["points"] == 100.0
    assert [e["artist"] for e in last[:5]] == [
        "Ariana Grande", "Slayyyter", "Olivia Rodrigo", "Jão", "ADÉLA"], last[:5]

    # 3. Rewrite frozen history by year.
    by_year = defaultdict(list)
    for date in dates:
        by_year[date[:4]].append({"date": date, "entries": new_weeks[date]})
    for year, weeks in by_year.items():
        payload = {"format_version": 1, "chart": "artist-50",
                   "title": "Artist 50", "year": int(year),
                   "methodology": "artist-points-55-35-10",
                   "weeks": weeks}
        (DATA / "history" / "artist-50" / ("%s.json" % year)).write_text(
            json.dumps(payload, ensure_ascii=False, separators=(",", ":")))

    # 4. Accumulated state.
    items = sorted(state.values(), key=lambda s: credit_norm(s["artist"]))
    state_payload = {
        "format_version": 1, "chart": "artist-50", "title": "Artist 50",
        "methodology": "artist-points-55-35-10",
        "as_of": dates[-1], "next_chart_date": "2026-12-26",
        "first_automatic_date": "2027-01-02",
        "items": [{
            "artist": s["artist"], "peak": s["peak"],
            "peak_date": s["peak_date"], "weeks": s["weeks"],
            "weeks_at_1": s["weeks_at_1"], "first_date": s["first_date"],
            "last_date": s["last_date"], "last_rank": s["last_rank"],
            "totals": {"points": round(s["total_points"], 1)},
        } for s in items],
    }
    (DATA / "state" / "artist-50.json").write_text(
        json.dumps(state_payload, ensure_ascii=False,
                   separators=(",", ":")))

    # 5. Building example: artist section from the recalculated last week.
    building_path = DATA / "building.json"
    building = json.loads(building_path.read_text())
    for chart in building["charts"]:
        if chart["chart"] == "artist-50":
            chart["entries"] = [{
                "position": e["rank"], "artist": e["artist"],
                "last_week": e["rank"], "movement": 0, "peak": e["peak"],
                "weeks": e["weeks"],
                **({"weeks_at_1": e["weeks_at_1"]}
                   if e.get("weeks_at_1") else {}),
                "components": e["metrics"], "points": e["points"],
            } for e in last]
    building_path.write_text(json.dumps(
        building, ensure_ascii=False, separators=(",", ":")))

    # 6. Manifest counts for artist-50.
    manifest_path = DATA / "manifest.json"
    manifest = json.loads(manifest_path.read_text())
    for chart in manifest["charts"]:
        if chart["slug"] == "artist-50":
            chart["weeks"] = len(dates)
            chart["entries"] = sum(len(v) for v in new_weeks.values())
            chart["methodology"] = "artist-points-55-35-10"
            chart["legacy_snapshot"] = \
                "legacy/artist-50-units/"
    manifest_path.write_text(json.dumps(
        manifest, ensure_ascii=False, separators=(",", ":")))

    # 7. Sheet rows + comparison for the owner.
    out_dir.mkdir(parents=True, exist_ok=True)
    (out_dir / "artist-50-sheet-rows.json").write_text(
        json.dumps(sheet_rows, ensure_ascii=False))

    def summarize(weeks_map, points_field):
        agg = {}
        for date in dates:
            for e in weeks_map[date]:
                key = credit_norm(e["artist"])
                a = agg.setdefault(key, {"artist": e["artist"], "peak": 99,
                                         "weeks": 0, "weeks_at_1": 0})
                a["artist"] = e["artist"]
                a["peak"] = min(a["peak"], e["rank"])
                a["weeks"] += 1
                a["weeks_at_1"] += 1 if e["rank"] == 1 else 0
        return agg

    old_agg = summarize(legacy, "units")
    new_agg = summarize(new_weeks, "points")
    changes = []
    for key in set(old_agg) | set(new_agg):
        o, n = old_agg.get(key), new_agg.get(key)
        changes.append({
            "artist": (n or o)["artist"],
            "old_peak": o["peak"] if o else None,
            "new_peak": n["peak"] if n else None,
            "old_weeks": o["weeks"] if o else 0,
            "new_weeks": n["weeks"] if n else 0,
            "old_weeks_at_1": o["weeks_at_1"] if o else 0,
            "new_weeks_at_1": n["weeks_at_1"] if n else 0,
        })
    report = {
        "weeks": len(dates), "first_date": dates[0], "last_date": dates[-1],
        "entries": sum(len(v) for v in new_weeks.values()),
        "legacy_entries": sum(len(v) for v in legacy.values()),
        "artists_new": len(new_agg), "artists_legacy": len(old_agg),
        "last_week_top10": [(e["artist"], e["points"]) for e in last[:10]],
        "biggest_peak_gains": sorted(
            [c for c in changes if c["old_peak"] and c["new_peak"]],
            key=lambda c: c["new_peak"] - c["old_peak"])[:15],
        "biggest_peak_losses": sorted(
            [c for c in changes if c["old_peak"] and c["new_peak"]],
            key=lambda c: c["old_peak"] - c["new_peak"])[:15],
        "biggest_weeks_gains": sorted(
            changes, key=lambda c: c["old_weeks"] - c["new_weeks"])[:15],
        "biggest_weeks_losses": sorted(
            changes, key=lambda c: c["new_weeks"] - c["old_weeks"])[:15],
        "weeks_at_1_changes": sorted(
            [c for c in changes
             if c["old_weeks_at_1"] != c["new_weeks_at_1"]],
            key=lambda c: c["old_weeks_at_1"] - c["new_weeks_at_1"])[:20],
        "new_number_ones": [c for c in changes
                            if c["new_weeks_at_1"] and not c["old_weeks_at_1"]],
        "lost_number_ones": [c for c in changes
                             if c["old_weeks_at_1"] and not c["new_weeks_at_1"]],
        "only_new": sorted([c["artist"] for c in changes
                            if not c["old_weeks"]])[:50],
        "only_legacy_count": sum(1 for c in changes if not c["new_weeks"]),
    }
    (out_dir / "artist-50-recalculo-comparacao.json").write_text(
        json.dumps(report, ensure_ascii=False, indent=1))
    print(json.dumps({k: report[k] for k in (
        "weeks", "entries", "legacy_entries", "artists_new",
        "artists_legacy", "last_week_top10", "only_legacy_count")},
        ensure_ascii=False))
    print("sheet rows", len(sheet_rows))


if __name__ == "__main__":
    main()
