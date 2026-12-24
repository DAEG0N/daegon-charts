"""Radio Songs, original Apps Script rule (``newradio.gs``).

Recovered from Adilson's screenshots of ``gerarTop40RadioChartFinal`` on
24/12/2026. Every song ever seen stays in a continuous pool:

- weekly plays are added to ``stock``;
- continuous spins are 25% of the stock and leave the stock;
- internal audience gain is ``spins * 10`` and natural audience is
  ``0.90 * previous audience + gain``;
- internal audience is capped at 1000 (100M displayed), with the
  original top-stability rule when a song was already at the ceiling;
- candidates have internal audience above 1 (0.1M displayed);
- at most three songs per artist chart, and a song absent last week is
  held back when its artist already had three strong songs (internal
  audience above 500, i.e. 50M) in last week's chart.

Audience is stored in millions in this package. The Apps Script internal
scale is audience_m * 10, its sheet display is internal * 100, and the
site scale in millions is sheet display / 1000.
"""
from __future__ import annotations

import copy
from datetime import timedelta

SPINS_MODEL_STATUS = "original_apps_script_newradio"
SPINS_MODEL_NOTE = (
    "Original Apps Script rule (newradio.gs): continuous stock pool, "
    "spins = 25% of stock, audience = previous*0.90 + spins*10 with "
    "the 100M ceiling/stability rule and the three-per-artist queue.")

STOCK_SPIN_RATE = 0.25
AUDIENCE_DECAY = 0.90
AUDIENCE_CAP_M = 100.0
CANDIDATE_MIN_AUDIENCE_M = 0.1       # internal audience > 1
STRONG_AUDIENCE_M = 50.0             # internal audience > 500
CEILING_KEEP_GAIN_SPINS = 30.0       # internal gain > 300
MAX_SONGS_PER_ARTIST = 3


def new_pool_entry(song="", artist="", album=""):
    return {
        "song": song, "artist": artist, "album": album,
        "stock": 0.0, "audience": 0.0, "spins": 0.0,
        "was_at_ceiling": False,
        "peak": None, "weeks": 0, "weeks_at_1": 0,
        "last_rank": None, "last_date": None, "ever_charted": False,
    }


def normalize_pool_entry(entry):
    """Accept current and legacy {audience, spins} state entries."""
    if not isinstance(entry, dict):
        entry = {}
    out = new_pool_entry(entry.get("song") or entry.get("title") or "",
                         entry.get("artist") or "",
                         entry.get("album") or "")
    out.update({key: entry[key] for key in out if key in entry})
    out["stock"] = float(entry.get(
        "stock", 3.0 * float(entry.get("spins") or 0.0)) or 0.0)
    out["audience"] = float(entry.get("audience") or 0.0)
    out["spins"] = float(entry.get("spins") or 0.0)
    out["was_at_ceiling"] = bool(entry.get(
        "was_at_ceiling", out["audience"] >= AUDIENCE_CAP_M))
    out["peak"] = int(entry["peak"]) if entry.get("peak") else None
    out["weeks"] = int(entry.get("weeks") or 0)
    out["weeks_at_1"] = int(entry.get(
        "weeks_at_1", entry.get("weeks_at_number_one", 0)) or 0)
    out["last_rank"] = (int(entry["last_rank"])
                        if entry.get("last_rank") else None)
    out["ever_charted"] = bool(entry.get(
        "ever_charted", out["weeks"] > 0))
    return out


def advance_radio(pool, sales_by_key, display_by_key, chart_date,
                  size=40, mutate=True):
    """Advance the original radio pool by one chart week.

    pool: track key -> state dict (see new_pool_entry). When mutate is
    false (building chart) the pool is deep-copied first and the input
    is left untouched; chart statistics are still projected on the copy.
    sales_by_key: track key -> plays in the tracking week (Sales 7d).
    display_by_key: track key -> (song, artist, album), used only for
    songs entering the pool for the first time, as in the Apps Script.
    Returns (ranked, airplay, pool_after). Ranked rows are dicts with
    key, audience (millions), continuous spins and display names.
    Airplay maps only the charted top 40, exactly as gerarHot100SongsFinal
    read the published Top 40 Radio sheet.
    """
    pool = pool if mutate else copy.deepcopy(pool)
    for key, state in list(pool.items()):
        pool[key] = normalize_pool_entry(state)
    for key, plays in sales_by_key.items():
        if key not in pool:
            song, artist, album = display_by_key.get(
                key, (key[0], key[1], ""))
            pool[key] = new_pool_entry(song, artist, album)
        pool[key]["stock"] += float(plays or 0.0)

    candidates = []
    for key, state in pool.items():
        spins = state["stock"] * STOCK_SPIN_RATE
        state["stock"] -= spins
        state["spins"] = spins
        gain_m = spins  # internal gain spins*10, in millions
        natural = state["audience"] * AUDIENCE_DECAY + gain_m
        if state["was_at_ceiling"]:
            if natural > AUDIENCE_CAP_M:
                if spins > CEILING_KEEP_GAIN_SPINS:
                    state["audience"] = AUDIENCE_CAP_M
                    state["was_at_ceiling"] = True
                else:
                    state["audience"] = max(
                        0.0, state["audience"] * AUDIENCE_DECAY - gain_m)
                    state["was_at_ceiling"] = False
            else:
                state["audience"] = natural
                state["was_at_ceiling"] = False
        elif natural >= AUDIENCE_CAP_M:
            state["audience"] = AUDIENCE_CAP_M
            state["was_at_ceiling"] = True
        else:
            state["audience"] = natural
            state["was_at_ceiling"] = False
        if state["audience"] > CANDIDATE_MIN_AUDIENCE_M:
            candidates.append(key)

    # Original sort is by audience only; JavaScript's sort is stable, so
    # ties keep pool insertion order. Python's sort does the same.
    candidates.sort(key=lambda key: -pool[key]["audience"])

    previous_date = chart_date - timedelta(days=7)
    last_week = {key for key, state in pool.items()
                 if state["last_date"] == previous_date
                 and state["last_rank"]}
    strong = {}
    for key in last_week:
        state = pool[key]
        if state["audience"] > STRONG_AUDIENCE_M:
            artist = state["artist"].lower()
            strong[artist] = strong.get(artist, 0) + 1

    ranked = []
    artist_count = {}
    for key in candidates:
        if len(ranked) >= size:
            break
        artist = pool[key]["artist"].lower()
        if strong.get(artist, 0) >= MAX_SONGS_PER_ARTIST \
                and key not in last_week:
            continue
        if artist_count.get(artist, 0) >= MAX_SONGS_PER_ARTIST:
            continue
        ranked.append(key)
        artist_count[artist] = artist_count.get(artist, 0) + 1

    rows = []
    for rank, key in enumerate(ranked, 1):
        state = pool[key]
        lw = state["last_rank"] if key in last_week else None
        state["weeks"] += 1
        state["peak"] = rank if state["peak"] is None else min(
            state["peak"], rank)
        if rank == 1:
            state["weeks_at_1"] += 1
        state["last_rank"] = rank
        state["last_date"] = chart_date
        state["ever_charted"] = True
        rows.append({
            "key": key, "rank": rank,
            "song": state["song"], "artist": state["artist"],
            "album": state["album"], "lw": lw,
            "audience": state["audience"], "spins": state["spins"],
            "peak": state["peak"], "weeks": state["weeks"],
            "weeks_at_1": state["weeks_at_1"],
        })
    airplay = {row["key"]: row["audience"] for row in rows}
    return rows, airplay, pool


def pool_to_entries(pool):
    """Serializable full pool, preserving insertion order."""
    entries = []
    for key, state in pool.items():
        state = normalize_pool_entry(state)
        entries.append({
            "key": "%s|%s" % key,
            "song": state["song"], "artist": state["artist"],
            "album": state["album"],
            "stock": round(state["stock"], 6),
            "audience": round(state["audience"], 6),
            "spins": round(state["spins"], 6),
            "was_at_ceiling": state["was_at_ceiling"],
            "peak": state["peak"], "weeks": state["weeks"],
            "weeks_at_1": state["weeks_at_1"],
            "last_rank": state["last_rank"],
            "last_date": state["last_date"].isoformat()
            if state["last_date"] else None,
            "ever_charted": state["ever_charted"],
        })
    return entries
