"""Frozen chart history (data/charts/) and accumulated chart state.

The historical export (2017-2026) is produced separately and dropped into
data/charts/. This module consumes it tolerantly, because the exact export
shape is owned by that export step. Preferred format:

data/charts/manifest.json
{
  "format": "daegon-chart-history/v1",
  "weeks": [{"chart_date": "2026-12-26", "file": "2026-12-26.json",
             "status": "official"}, ...],
  "state": {
    "as_of": "2026-12-26",
    "charts": {
      "daegon_100": {"entries": [
        {"key": "song title|artist", "title": "...", "artist": "...",
         "peak": 1, "weeks": 29, "weeks_at_1": 18, "total_units": 3567,
         "last_rank": 1, "last_date": "2026-12-26"}]},
      "top_100_albums": {...}, "artist_50": {...}
    },
    "radio": [{"song": "...", "artist": "...", "audience": 97.39,
               "spins": 12, "stock": 36.0, "was_at_ceiling": false,
               "peak": 1, "weeks": 29, "weeks_at_1": 23,
               "last_rank": 1, "last_date": "2026-12-19",
               "ever_charted": true}],  # full continuous radio pool
    "presale_consumed": [{"album": "...", "artist": "...",
                          "chart_date": "2026-08-08"}],
    "albums_seen": [{"album": "...", "artist": "..."}]
  }
}

Tolerated variations: weeks as plain date strings; state entries as a
{key: {...}} mapping; alternative field names (weeks_at_number_one,
totalUnits, lw, ...); totals nested under "totals"; a missing manifest
(week files named YYYY-MM-DD.json are scanned and state is derived from
the latest week's entries); a missing state (derived the same way).
Anything unrecognized is ignored with a warning, never a crash: a partial
history must not block generation, but the warnings say what was missing.

The frozen-history export layout is also consumed directly: a manifest
cataloguing charts[] with dates[] and state_file per chart, accumulated
items in state/<slug>.json (slugs with hyphens: daegon-100,
top-100-albums, artist-50, radio-songs) and weekly entries in
history/<slug>/<year>.json. In that layout totals and audience are in
sheet scale (x1000) and are converted to millions here; the continuous
radio pool comes from state/radio-pool.json when present (seeded by
replaying the frozen history), otherwise from the latest radio week.
Generated weeks land in
generated/YYYY-MM-DD.json and the generator state in
manifest["generator_state"], preserving the export catalog untouched.
"""
from __future__ import annotations

import json
import re
from datetime import date, timedelta
from pathlib import Path

from .rules import norm, parse_date

MANIFEST_FORMAT = "daegon-chart-history/v1"
CHARTS_WITH_STATE = ("daegon_100", "top_100_albums", "artist_50")
WEEK_FILE_RE = re.compile(r"^(\d{4}-\d{2}-\d{2})\.json$")


def _pick(mapping, *names, default=None):
    for name in names:
        if isinstance(mapping, dict) and mapping.get(name) not in (None, ""):
            return mapping[name]
    return default


def _num(value, default=0):
    try:
        return float(str(value).replace(",", "."))
    except (TypeError, ValueError):
        return default


def entry_key(title, artist):
    return (norm(title), norm(artist)) if artist else norm(title)


class ChartState:
    """Peak / weeks / weeks-at-1 / totals per chart entry, rolled forward
    from the frozen history."""

    def __init__(self):
        self.items = {}  # key -> dict(peak, weeks, weeks1, total_units,
        #                              last_rank, last_date)

    def seed(self, key, peak, weeks, weeks1, total_units, last_rank,
             last_date):
        current = self.items.get(key)
        if current is None or (last_date and
                               (current["last_date"] is None
                                or last_date >= current["last_date"])):
            self.items[key] = {
                "peak": int(peak) if peak else None,
                "weeks": int(weeks or 0),
                "weeks1": int(weeks1 or 0),
                "total_units": _num(total_units),
                "last_rank": int(last_rank) if last_rank else None,
                "last_date": last_date,
            }

    def apply(self, key, rank, chart_date, units_increment):
        """Register one charted week; returns (last_week_rank, state)."""
        state = self.items.get(key)
        if state is None:
            state = {"peak": rank, "weeks": 0, "weeks1": 0,
                     "total_units": 0.0, "last_rank": None, "last_date": None}
            self.items[key] = state
        last_week = state["last_rank"] if (
            state["last_date"] == chart_date - timedelta(days=7)) else None
        state["weeks"] += 1
        state["peak"] = rank if state["peak"] is None else min(
            state["peak"], rank)
        if rank == 1:
            state["weeks1"] += 1
        state["total_units"] += units_increment
        state["last_rank"], state["last_date"] = rank, chart_date
        return last_week, state

    def peek(self, key, chart_date):
        """(last_week_rank, state-or-None) without mutating (building)."""
        state = self.items.get(key)
        if state is None:
            return None, None
        last_week = state["last_rank"] if (
            state["last_date"] == chart_date - timedelta(days=7)) else None
        return last_week, state

    def to_entries(self, display):
        """Serializable entries; display(key) -> (title, artist)."""
        entries = []
        for key, state in self.items.items():
            title, artist = display(key)
            entries.append({
                "key": "%s|%s" % key if isinstance(key, tuple) else key,
                "title": title, "artist": artist,
                "peak": state["peak"], "weeks": state["weeks"],
                "weeks_at_1": state["weeks1"],
                "total_units": round(state["total_units"], 3),
                "last_rank": state["last_rank"],
                "last_date": state["last_date"].isoformat()
                if state["last_date"] else None,
            })
        return entries


class History:
    def __init__(self):
        self.weeks = []            # sorted official chart dates (date)
        self.state = {name: ChartState() for name in CHARTS_WITH_STATE}
        self.radio_pool = {}       # track key -> original radio state
        self.radio_prev = {}       # legacy alias: charted pool subset
        self.presale_consumed = set()  # album keys
        self.albums_seen = set()       # album keys that already charted
        self.warnings = []
        self.manifest = None

    @property
    def last_week(self):
        return self.weeks[-1] if self.weeks else None

    def has_week(self, chart_date):
        return chart_date in self.weeks


EXPORT_SLUGS = {"daegon_100": "daegon-100",
                "top_100_albums": "top-100-albums",
                "artist_50": "artist-50"}


def _seed_state_entries(history, chart_name, entries, as_of,
                        totals_scale=1.0):
    if isinstance(entries, dict):
        entries = [dict(value, key=key) if isinstance(value, dict) else value
                   for key, value in entries.items()]
    for entry in entries or []:
        if not isinstance(entry, dict):
            continue
        title = _pick(entry, "title", "song", "album", "artist", "name")
        artist = _pick(entry, "artist") if chart_name != "artist_50" else None
        if chart_name == "artist_50":
            title = _pick(entry, "artist", "title", "name")
        if not title:
            raw_key = _pick(entry, "key")
            if raw_key and "|" in str(raw_key):
                title, artist = str(raw_key).split("|", 1)
            elif raw_key:
                title = raw_key
            else:
                continue
        totals = entry.get("totals") if isinstance(
            entry.get("totals"), dict) else {}
        total_units = _pick(entry, "total_units", "totalUnits",
                            default=totals.get("points", totals.get("units", 0)))
        last_date = parse_date(_pick(entry, "last_date", "lastDate",
                                     default=as_of))
        history.state[chart_name].seed(
            entry_key(title, artist),
            _pick(entry, "peak", "peak_position"),
            _pick(entry, "weeks", "weeks_on_chart", default=0),
            _pick(entry, "weeks_at_1", "weeks_at_number_one", "weeksAt1",
                  default=0),
            _num(total_units) * totals_scale,
            _pick(entry, "last_rank", "lastRank", "rank", "lw"),
            last_date)
        if chart_name == "top_100_albums":
            history.albums_seen.add(entry_key(title, artist))


def _seed_radio(history, radio_entries, audience_scale=1.0):
    if isinstance(radio_entries, dict):
        radio_entries = [dict(value, key=key)
                         for key, value in radio_entries.items()]
    for entry in radio_entries or []:
        if not isinstance(entry, dict):
            continue
        song = _pick(entry, "song", "title", "track")
        artist = _pick(entry, "artist")
        if not song and entry.get("key") and "|" in str(entry["key"]):
            song, artist = str(entry["key"]).split("|", 1)
        if not song:
            continue
        audience = _num(_pick(entry, "audience", "airplay", default=0)) \
            * audience_scale
        spins = _num(_pick(entry, "spins", default=0))
        key = entry_key(song, artist)
        current = history.radio_pool.get(key, {})
        history.radio_pool[key] = {
            "song": song, "artist": artist or "",
            "album": _pick(entry, "album", default=current.get("album", "")),
            # Legacy state only kept rounded spins; stock after the week
            # is three times continuous spins, the best available seed.
            "stock": _num(_pick(entry, "stock", default=3.0 * spins)),
            "audience": audience,
            "spins": spins,
            "was_at_ceiling": bool(_pick(
                entry, "was_at_ceiling", default=audience >= 100.0)),
            "peak": _pick(entry, "peak", default=current.get("peak")),
            "weeks": int(_num(_pick(
                entry, "weeks", default=current.get("weeks", 0)))),
            "weeks_at_1": int(_num(_pick(
                entry, "weeks_at_1", "weeks_at_number_one",
                default=current.get("weeks_at_1", 0)))),
            "last_rank": _pick(entry, "last_rank", "rank",
                               default=current.get("last_rank")),
            "last_date": parse_date(_pick(
                entry, "last_date", default=current.get("last_date"))),
            "ever_charted": bool(_pick(
                entry, "ever_charted",
                default=int(_num(_pick(entry, "weeks", default=0))) > 0)),
        }
    history.radio_prev = {
        key: {"audience": state["audience"], "spins": state["spins"]}
        for key, state in history.radio_pool.items()}


def _seed_album_refs(history, refs, target):
    for ref in refs or []:
        if isinstance(ref, dict):
            album = _pick(ref, "album", "title")
            artist = _pick(ref, "artist")
            if not album and ref.get("key") and "|" in str(ref["key"]):
                album, artist = str(ref["key"]).split("|", 1)
        elif isinstance(ref, str) and "|" in ref:
            album, artist = ref.split("|", 1)
        else:
            continue
        if album:
            target.add(entry_key(album, artist))


def _derive_from_week_file(history, path, chart_date):
    """Seed state/radio from one generated week file (fallback path)."""
    try:
        payload = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError) as exc:
        history.warnings.append("could not read week file %s: %s"
                                % (path.name, exc))
        return
    charts = payload.get("charts", payload) if isinstance(payload, dict) else {}
    for chart_name in CHARTS_WITH_STATE:
        entries = charts.get(chart_name)
        if isinstance(entries, dict):
            entries = entries.get("entries", [])
        _seed_state_entries(history, chart_name, entries, chart_date)
    radio = charts.get("radio_songs")
    if isinstance(radio, dict):
        radio = radio.get("entries", [])
    _seed_radio(history, radio)
    state_after = payload.get("state_after") if isinstance(payload, dict) else None
    if isinstance(state_after, dict):
        _seed_album_refs(history, state_after.get("presale_consumed"),
                         history.presale_consumed)
        _seed_album_refs(history, state_after.get("albums_seen"),
                         history.albums_seen)


def _load_export_layout(history, history_dir):
    """Frozen-history export: state/<slug>.json accumulated items (totals
    in sheet scale x1000) + latest radio week for audience/spins.
    Returns the state as-of date, or None if the layout is absent."""
    state_dir = history_dir / "state"
    if not state_dir.is_dir():
        return None
    as_of = None
    loaded = False
    for chart_name, slug in EXPORT_SLUGS.items():
        path = state_dir / (slug + ".json")
        if not path.exists():
            continue
        try:
            payload = json.loads(path.read_text(encoding="utf-8"))
        except ValueError as exc:
            history.warnings.append("could not read %s: %s" % (path, exc))
            continue
        file_as_of = parse_date(payload.get("as_of"))
        as_of = max(as_of, file_as_of) if as_of and file_as_of \
            else (as_of or file_as_of)
        # Artist 50 totals are Artist Points (0-100/week), not sheet
        # scale; song/album totals are x1000 and convert to millions.
        _seed_state_entries(history, chart_name, payload.get("items"),
                            file_as_of,
                            totals_scale=1.0 if chart_name == "artist_50"
                            else 0.001)
        loaded = True
    pool_path = history_dir / "state" / "radio-pool.json"
    if pool_path.exists():
        try:
            payload = json.loads(pool_path.read_text(encoding="utf-8"))
            _seed_radio(history, payload.get("items")
                        or payload.get("entries") or payload.get("pool"))
            pool_as_of = parse_date(payload.get("as_of"))
            if pool_as_of:
                as_of = max(as_of, pool_as_of) if as_of else pool_as_of
        except ValueError as exc:
            history.warnings.append(
                "could not read %s: %s" % (pool_path, exc))
    # Accumulated Radio Songs statistics fill display/peak/weeks for any
    # pool entry seeded from a thinner source.
    radio_state_path = history_dir / "state" / "radio-songs.json"
    if radio_state_path.exists():
        try:
            payload = json.loads(
                radio_state_path.read_text(encoding="utf-8"))
            for entry in payload.get("items", []):
                key = entry_key(entry.get("title"), entry.get("artist"))
                state = history.radio_pool.setdefault(key, {
                    "song": entry.get("title") or "",
                    "artist": entry.get("artist") or "", "album": "",
                    "stock": 0.0, "audience": 0.0, "spins": 0.0,
                    "was_at_ceiling": False})
                for field in ("peak", "weeks", "weeks_at_1", "last_rank"):
                    if not state.get(field) and entry.get(field):
                        state[field] = entry[field]
                if not state.get("last_date"):
                    state["last_date"] = parse_date(entry.get("last_date"))
                state["ever_charted"] = True
        except ValueError as exc:
            history.warnings.append(
                "could not read %s: %s" % (radio_state_path, exc))
    if not history.radio_pool:
        radio_dir = history_dir / "history" / "radio-songs"
        if radio_dir.is_dir():
            year_files = sorted(radio_dir.glob("*.json"))
            if year_files:
                try:
                    payload = json.loads(
                        year_files[-1].read_text(encoding="utf-8"))
                    weeks = payload.get("weeks", [])
                    if weeks:
                        latest = max(weeks, key=lambda w: w.get("date", ""))
                        entries = []
                        for entry in latest.get("entries", []):
                            metrics = entry.get("metrics", {})
                            entries.append({
                                "song": _pick(entry, "title", "song"),
                                "artist": entry.get("artist"),
                                "audience": metrics.get("audience", 0),
                                "spins": metrics.get("spins", 0),
                                "peak": entry.get("peak"),
                                "weeks": entry.get("weeks"),
                                "weeks_at_1": entry.get("weeks_at_1"),
                                "last_rank": entry.get("rank"),
                                "last_date": latest.get("date"),
                                "ever_charted": True})
                        _seed_radio(history, entries, audience_scale=0.001)
                        history.warnings.append(
                            "radio pool seeded only from the latest "
                            "published top 40; state/radio-pool.json is "
                            "missing, so off-chart stock/audience is "
                            "approximate")
                except ValueError as exc:
                    history.warnings.append(
                        "could not read radio history %s: %s"
                        % (year_files[-1], exc))
    return as_of if loaded else None


def load_history(history_dir):
    """Load manifest + state from data/charts/ (tolerant, see docstring)."""
    history = History()
    history_dir = Path(history_dir)
    manifest_path = history_dir / "manifest.json"
    week_files = {}
    if history_dir.is_dir():
        for folder in (history_dir, history_dir / "generated"):
            if folder.is_dir():
                for path in sorted(folder.glob("*.json")):
                    match = WEEK_FILE_RE.match(path.name)
                    if match:
                        week_files[parse_date(match.group(1))] = path
    manifest_weeks = []
    state = None
    if manifest_path.exists():
        try:
            history.manifest = json.loads(
                manifest_path.read_text(encoding="utf-8"))
        except ValueError as exc:
            history.warnings.append("manifest.json is not valid JSON: %s"
                                    % exc)
            history.manifest = None
    if isinstance(history.manifest, dict):
        for week in history.manifest.get("weeks", []):
            raw = week.get("chart_date") or week.get("date") \
                if isinstance(week, dict) else week
            parsed = parse_date(raw) if raw else None
            if parsed:
                manifest_weeks.append(parsed)
        for week in history.manifest.get("generated_weeks", []):
            raw = week.get("chart_date") if isinstance(week, dict) else week
            parsed = parse_date(raw) if raw else None
            if parsed:
                manifest_weeks.append(parsed)
        # Export catalog: charts[] each with dates[]; the Daegon 100 dates
        # are the official week list.
        for chart in history.manifest.get("charts", []):
            if isinstance(chart, dict) and chart.get("slug") in (
                    "daegon-100", "daegon_100"):
                for raw in chart.get("dates", []):
                    parsed = parse_date(raw)
                    if parsed:
                        manifest_weeks.append(parsed)
        state = history.manifest.get("generator_state") \
            or history.manifest.get("state")
    history.weeks = sorted(set(manifest_weeks) | set(week_files))
    if not history.weeks:
        history.warnings.append(
            "no frozen history found in %s (no manifest weeks, no week "
            "files); peak/weeks/totals start from zero" % history_dir)
    as_of = None
    if isinstance(state, dict) and state.get("charts"):
        as_of = parse_date(state.get("as_of")) or history.last_week
        charts_state = state.get("charts", {})
        for chart_name in CHARTS_WITH_STATE:
            block = charts_state.get(chart_name) \
                or charts_state.get(EXPORT_SLUGS[chart_name])
            entries = block.get("entries") if isinstance(block, dict) else block
            _seed_state_entries(history, chart_name, entries, as_of)
        _seed_radio(history, state.get("radio"))
        _seed_album_refs(history, state.get("presale_consumed"),
                         history.presale_consumed)
        _seed_album_refs(history, state.get("albums_seen"),
                         history.albums_seen)
    else:
        as_of = _load_export_layout(history, history_dir)
    if as_of:
        # Generated week files newer than the state roll it forward.
        for chart_date in sorted(week_files):
            if chart_date > as_of:
                _derive_from_week_file(history, week_files[chart_date],
                                       chart_date)
    elif history.last_week and history.last_week in week_files:
        history.warnings.append(
            "manifest has no accumulated state; deriving peak/weeks/totals/"
            "radio from the latest week file %s"
            % week_files[history.last_week].name)
        _derive_from_week_file(history, week_files[history.last_week],
                               history.last_week)
    return history


def update_manifest(history_dir, chart_date, week_filename, state_after):
    """Record a newly generated official week in manifest.json (atomic).
    state_after comes from generate.generate_official_week. An existing
    export catalog (charts[], history files, ...) is preserved; generated
    weeks and generator state live in their own keys."""
    history_dir = Path(history_dir)
    history_dir.mkdir(parents=True, exist_ok=True)
    manifest_path = history_dir / "manifest.json"
    manifest = {"format": MANIFEST_FORMAT}
    if manifest_path.exists():
        try:
            existing = json.loads(manifest_path.read_text(encoding="utf-8"))
            if isinstance(existing, dict):
                manifest = existing
        except ValueError:
            pass
    generated = []
    seen = set()
    for week in manifest.get("generated_weeks", []):
        raw = week.get("chart_date") if isinstance(week, dict) else week
        if raw and raw not in seen:
            seen.add(raw)
            generated.append(week if isinstance(week, dict)
                             else {"chart_date": raw, "status": "official"})
    if chart_date.isoformat() not in seen:
        generated.append({"chart_date": chart_date.isoformat(),
                          "file": week_filename, "status": "official"})
    generated.sort(key=lambda w: w.get("chart_date", ""))
    manifest["generated_weeks"] = generated
    manifest["generator_state"] = state_after
    if manifest.get("last_date", "") < chart_date.isoformat():
        manifest["last_date"] = chart_date.isoformat()
    tmp = manifest_path.with_suffix(".json.tmp")
    tmp.write_text(json.dumps(manifest, ensure_ascii=False, indent=2),
                   encoding="utf-8")
    tmp.replace(manifest_path)
    return manifest_path
