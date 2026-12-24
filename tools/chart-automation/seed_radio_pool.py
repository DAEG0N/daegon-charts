#!/usr/bin/env python3
"""Seed data/charts/state/radio-pool.json by replaying frozen history.

The original newradio.gs kept a continuous pool (stock, audience,
ceiling flag, chart statistics) for every song ever seen in the Base
tab. The frozen history only publishes charted weeks, so this replay
approximates Base plays with the union of published Daegon 100 and
Digital Songs Sales weekly Sales. Plays below both cutoffs are absent
and credits are the canonicalized frozen ones, so the seed is close
(98.4% of published spins reproduced exactly) but not the lost Base
state itself. From the first automatic week on, the generator carries
the full pool forward in manifest generator_state, so the approximation
only affects the starting stock/audience of off-chart songs.
"""
from __future__ import annotations

import json
import sys
from datetime import date
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from chart_automation import radio as radio_module
from chart_automation.rules import norm

ROOT = Path(__file__).resolve().parent
REPO = ROOT.parent.parent
HISTORY = REPO / "data" / "charts" / "history"
OUT = REPO / "data" / "charts" / "state" / "radio-pool.json"


def weeks(chart):
    out = []
    for path in sorted((HISTORY / chart).glob("*.json")):
        out += json.loads(path.read_text(encoding="utf-8"))["weeks"]
    return sorted(out, key=lambda week: week["date"])


def key(entry):
    return norm(entry["title"]), norm(entry["artist"])


def main():
    sales_by_date = {}
    display = {}
    for chart in ("daegon-100", "digital-songs-sales"):
        for week in weeks(chart):
            bucket = sales_by_date.setdefault(week["date"], {})
            for entry in week["entries"]:
                k = key(entry)
                display.setdefault(
                    k, (entry["title"], entry["artist"],
                        entry.get("album") or ""))
                value = entry["metrics"]["sales"] / 1000
                bucket[k] = max(bucket.get(k, 0), value)

    pool = {}
    radio_weeks = weeks("radio-songs")
    for week in radio_weeks:
        for entry in week["entries"]:
            k = key(entry)
            display.setdefault(k, (entry["title"], entry["artist"], ""))
            if k not in pool:
                pool[k] = radio_module.new_pool_entry(*display[k])
        chart_date = date.fromisoformat(week["date"])
        _rows, _airplay, pool = radio_module.advance_radio(
            pool, sales_by_date.get(week["date"], {}), display, chart_date)

    # Accumulated published statistics are authoritative for peak/weeks.
    state_path = REPO / "data" / "charts" / "state" / "radio-songs.json"
    if state_path.exists():
        payload = json.loads(state_path.read_text(encoding="utf-8"))
        for entry in payload.get("items", []):
            k = key(entry)
            state = pool.setdefault(
                k, radio_module.new_pool_entry(entry["title"],
                                               entry["artist"]))
            state["peak"] = entry.get("peak") or state["peak"]
            state["weeks"] = entry.get("weeks") or state["weeks"]
            state["weeks_at_1"] = (entry.get("weeks_at_1")
                                   or state["weeks_at_1"])
            state["last_rank"] = entry.get("last_rank")
            state["last_date"] = (date.fromisoformat(entry["last_date"])
                                  if entry.get("last_date") else None)
            state["ever_charted"] = True

    # Keep every charted song (statistics and re-entry identity) plus
    # uncharted songs still carrying meaningful stock/audience. The
    # rest would contribute under 0.1M audience and re-enter the pool
    # on their next played week anyway.
    kept = {k: state for k, state in pool.items()
            if state["ever_charted"] or state["audience"] > 0.1
            or state["stock"] > 0.4}
    payload = {
        "format_version": 1,
        "chart": "radio-songs-pool",
        "title": "Radio Songs continuous pool (original newradio.gs)",
        "as_of": radio_weeks[-1]["date"],
        "note": ("Seeded by seed_radio_pool.py replaying the frozen "
                 "history; Base plays approximated by published Daegon "
                 "100 + Digital Songs Sales weekly Sales. The generator "
                 "carries the full pool forward from here."),
        "items": radio_module.pool_to_entries(kept),
    }
    OUT.write_text(json.dumps(payload, ensure_ascii=False, indent=1),
                   encoding="utf-8")
    active = sum(1 for state in kept.values() if state["audience"] > 0.1)
    print("wrote %s: %d pool entries (%d active above 0.1M), as_of %s"
          % (OUT, len(kept), active, payload["as_of"]))


if __name__ == "__main__":
    main()
