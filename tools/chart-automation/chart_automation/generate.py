"""Generate one official chart week, or the provisional "building" chart.

Official week: tracking Friday-Thursday, chart dated the Saturday after
the close. Sales = scrobbles in the 7 tracking days, streaming = scrobbles
in the rolling 28 days ending at the close, 1 scrobble = 1M. Album
pre-sale (pre-release scrobbles of the album's tracks, including former
singles now linked to the album) is added to Sales in the album's first
chart week only; album streaming counts post-release scrobbles only.

Building chart: same math on partial windows (sales since Friday,
streaming = last 28 days up to today), marked provisional, never mutates
state and never consumes pre-sale. Radio and Daegon 100 follow the
original Apps Script rules (newradio.gs / newhot100.gs): continuous
radio stock pool with ceiling and queue, airplay-only Daegon candidates,
and the recurrent/re-entry gates.

Validations (official): Saturday chart date, aggregates covering the
close, non-empty pools, no repeated week, contiguous ranks, no duplicate
entries, points/units recomputed. A failed validation raises
GenerationError and nothing is written by the CLI.
"""
from __future__ import annotations

from datetime import datetime, timedelta

from . import radio as radio_module
from .aggregate import earliest_album_play
from .credits import artist_points, credit_norm
from .rules import (SALES_DAYS, STREAMING_DAYS, TZ, album_artist_units,
                    cert_album, cert_song, close_datetime, norm, song_points,
                    song_units, streaming_window, tracking_window,
                    week_containing)

WEEK_FORMAT = "daegon-chart-week/v1"
BUILDING_FORMAT = "daegon-building-chart/v1"
CHART_SIZES = {"daegon_100": 100, "top_100_albums": 100, "artist_50": 50,
               "streaming_songs": 50, "digital_songs_sales": 50,
               "top_streaming_albums": 50, "top_album_sales": 50,
               "radio_songs": 40}
# Pre-sale follows updatealbum.gs: added only in the album debut week
# (first week with post-release plays), whatever its age.


class GenerationError(ValueError):
    pass


def _observe_metadata(aggregates, registry):
    detections = []
    for track, artist, album in aggregates.combos:
        detection = registry.observe(track, artist, album)
        if detection:
            detections.append(detection)
    return detections


def _presale_eligible(aggregates, registry, history, sales_start, sales_end):
    eligible = set()
    for akey, info in registry.albums.items():
        rdate = info["release_date"]
        if not rdate or rdate > sales_end:
            continue
        if akey in history.presale_consumed or registry.is_single(akey):
            continue
        debut_day = earliest_album_play(aggregates, registry, akey,
                                        not_before=rdate)
        if debut_day is not None and sales_start <= debut_day <= sales_end:
            eligible.add(akey)
    return eligible


def _build_charts(aggregates, registry, history, chart_date,
                  sales_start, sales_end, stream_start, stream_end,
                  provisional):
    warnings = list(aggregates.warnings)
    aggregates.remap_canonical_albums(registry)
    detections = _observe_metadata(aggregates, registry)
    metrics = aggregates.metrics(sales_start, sales_end,
                                 stream_start, stream_end)
    tracks, artists = metrics["track"], metrics["artist"]
    eligible = _presale_eligible(aggregates, registry, history,
                                 sales_start, sales_end)
    albums = aggregates.album_metrics(
        registry, sales_start, sales_end, stream_start, stream_end,
        presale_eligible=eligible)
    for akey, values in albums.items():
        info = registry.info(akey)
        if info is None:
            album_name, artist_name = aggregates.display_album.get(
                akey, (akey[0], akey[1]))
            registry.queue_review(
                "unknown_release", artist=artist_name, album=album_name,
                detail="charting album not in registry; confirm type and "
                       "release date")
        elif not info["type"]:
            registry.queue_review(
                "unknown_release_type", artist=info["artist"],
                album=info["album"],
                detail="release type unknown; counted as album")
        if values["presale"]:
            warnings.append(
                "pre-sale applied: %s - %s +%dM sales (first chart week)"
                % (aggregates.display_album.get(akey, akey)[1],
                   aggregates.display_album.get(akey, akey)[0],
                   values["presale"]))
    if eligible and aggregates.first_date and \
            aggregates.first_date > stream_start:
        warnings.append(
            "aggregates start %s, after the streaming window start %s; "
            "pre-sale/streaming may be undercounted, seed the collector "
            "with a longer lookback" % (aggregates.first_date, stream_start))

    display_by_key = {}
    for key in tracks:
        title, artist, album = aggregates.display_track.get(
            key, (key[0], key[1], ""))
        artist = registry.canonical_artist(title, artist)
        title = registry.canonical_track(title, artist.split(' & ')[0])
        display_by_key[key] = (title, artist, album)
    radio_ranked, airplay, radio_pool_after = radio_module.advance_radio(
        history.radio_pool,
        {key: sales for key, (sales, _streaming) in tracks.items()
         if sales},
        display_by_key, chart_date,
        size=CHART_SIZES["radio_songs"], mutate=not provisional)
    if not provisional:
        history.radio_pool = radio_pool_after
        history.radio_prev = {
            key: {"audience": state["audience"], "spins": state["spins"]}
            for key, state in radio_pool_after.items()}
    first_order = aggregates.first_scrobble_order(sales_start, sales_end)

    def song_entry(rank, key, sales, streaming):
        air = airplay.get(key, 0.0)
        points = song_points(sales, streaming, air)
        units = song_units(sales, streaming)
        title, artist, album = aggregates.display_track.get(
            key, display_by_key.get(key, (key[0], key[1], "")))
        artist = registry.canonical_artist(title, artist)
        title = registry.canonical_track(title, artist.split(' & ')[0])
        if provisional:
            lw, state = history.state["daegon_100"].peek(key, chart_date)
            peak = min(state["peak"], rank) if state and state["peak"] else rank
            weeks = state["weeks"] if state else 0
            weeks1 = state["weeks1"] if state else 0
            total = (state["total_units"] if state else 0.0) + units
        else:
            lw, state = history.state["daegon_100"].apply(
                key, rank, chart_date, units)
            peak, weeks, weeks1, total = (state["peak"], state["weeks"],
                                          state["weeks1"],
                                          state["total_units"])
        return {"rank": rank, "key": "%s|%s" % key, "song": title,
                "artist": artist, "album": album, "lw": lw, "peak": peak,
                "weeks": weeks, "weeks_at_1": weeks1, "sales": sales,
                "streams": streaming, "airplay": round(air, 3),
                "points": round(points), "units": units,
                "total_units": round(total, 3),
                "certification": cert_song(total)}

    song_pool = [(key, sales, streaming)
                 for key, (sales, streaming) in tracks.items()
                 if sales or streaming]
    # newhot100.gs also admits songs with only Airplay this week, even
    # with no sales or rolling streams. Their display names come from
    # the radio pool; sales/streams are zero by construction here.
    pooled = {key for key, _sales, _streaming in song_pool}
    for row in radio_ranked:
        key = row["key"]
        if key not in pooled and airplay.get(key, 0.0):
            song_pool.append((key, 0, 0))
            display_by_key.setdefault(
                key, (row["song"], row["artist"], row["album"]))
    song_pool.sort(key=lambda item: (
        -song_points(item[1], item[2], airplay.get(item[0], 0.0)),
        -item[2], -item[1], first_order.get(item[0], ""), item[0]))

    # Original recurrent/re-entry gates. proposed_rank advances only
    # for songs that actually enter, so a barred re-entry does not
    # consume a slot or push later candidates down.
    daegon_candidates = []
    proposed_rank = 1
    for key, sales, streaming in song_pool:
        if len(daegon_candidates) >= CHART_SIZES["daegon_100"]:
            break
        _lw, prior = history.state["daegon_100"].peek(key, chart_date)
        prev_weeks = prior["weeks"] if prior else 0
        was_last_week = _lw is not None
        has_activity = bool(sales or streaming or airplay.get(key, 0.0))
        if prev_weeks > 20 and not was_last_week and not has_activity:
            continue
        if prev_weeks > 0 and not was_last_week:
            if prev_weeks > 52 and proposed_rank > 25:
                continue
            if prev_weeks > 20 and proposed_rank > 50:
                continue
        daegon_candidates.append((key, sales, streaming))
        proposed_rank += 1
    daegon_100 = [song_entry(rank, key, sales, streaming)
                  for rank, (key, sales, streaming) in enumerate(
                      daegon_candidates, 1)]

    def album_entry(rank, key, values):
        sales = values["sales"] + values["presale"]
        streaming = values["streaming"]
        units = album_artist_units(sales, streaming)
        album, artist = aggregates.display_album.get(key, (key[0], key[1]))
        artist = registry.canonical_album_artist(album, artist)
        if provisional:
            lw, state = history.state["top_100_albums"].peek(key, chart_date)
            peak = min(state["peak"], rank) if state and state["peak"] else rank
            weeks = state["weeks"] if state else 0
            weeks1 = state["weeks1"] if state else 0
            total = (state["total_units"] if state else 0.0) + units
        else:
            lw, state = history.state["top_100_albums"].apply(
                key, rank, chart_date, units)
            peak, weeks, weeks1, total = (state["peak"], state["weeks"],
                                          state["weeks1"],
                                          state["total_units"])
        entry = {"rank": rank, "key": "%s|%s" % key, "album": album,
                "artist": artist, "lw": lw, "peak": peak, "weeks": weeks,
                "weeks_at_1": weeks1, "sales": sales,
                "presale": values["presale"], "streaming": streaming,
                "units": units, "total_units": round(total, 3),
                "certification": cert_album(total)}
        counted = registry.canonical_album_counted_credits(album, artist)
        if counted:
            entry["counted_credits"] = counted
        return entry

    def album_display_name(akey):
        info = registry.info(akey)
        if info:
            return info["album"]
        return aggregates.display_album.get(akey, (akey[0], akey[1]))[0]

    def album_tie_key(name):
        # Approximate JS localeCompare: accents collate with base letters.
        import unicodedata
        decomposed = unicodedata.normalize("NFKD", name)
        stripped = "".join(c for c in decomposed
                           if not unicodedata.combining(c))
        return stripped.casefold()

    # Original tie-break: units, then album name (localeCompare).
    album_pool = sorted(
        albums.items(),
        key=lambda kv: (-album_artist_units(
            kv[1]["sales"] + kv[1]["presale"], kv[1]["streaming"]),
            album_tie_key(album_display_name(kv[0])), kv[0][1]))
    top_albums = [album_entry(rank, key, values)
                  for rank, (key, values) in enumerate(
                      album_pool[:CHART_SIZES["top_100_albums"]], 1)]

    radio_rows = []
    for row in radio_ranked:
        key = row["key"]
        title, artist = row["song"], row["artist"]
        artist = registry.canonical_artist(title, artist)
        title = registry.canonical_track(title, artist.split(' & ')[0])
        radio_rows.append({
            "rank": row["rank"], "key": "%s|%s" % key, "song": title,
            "artist": artist, "album": row["album"], "lw": row["lw"],
            "peak": row["peak"], "weeks": row["weeks"],
            "weeks_at_1": row["weeks_at_1"],
            "spins": round(row["spins"]),
            "audience": round(row["audience"], 3)})


    # Artist 50 (Artist Points 55/35/10) derives from the three charts
    # above, never from raw artist consumption: songs weight 55 by
    # Daegon 100 points, albums 35 by Top 100 Albums units, radio 10 by
    # Radio Songs audience, each normalized by the week's largest artist
    # total, featured credits at half. Only artists present in at least
    # one of the three charts can rank. Radio audience here is in
    # millions, matching the frozen history scale ratio.
    def artist_entry(rank, row):
        key = credit_norm(row["artist"])
        points = round(row["points"], 1)
        if provisional:
            lw, state = history.state["artist_50"].peek(key, chart_date)
            peak = min(state["peak"], rank) if state and state["peak"] else rank
            weeks = state["weeks"] if state else 0
            weeks1 = state["weeks1"] if state else 0
            total = (state["total_units"] if state else 0.0) + points
        else:
            lw, state = history.state["artist_50"].apply(
                key, rank, chart_date, points)
            peak, weeks, weeks1, total = (state["peak"], state["weeks"],
                                          state["weeks1"],
                                          state["total_units"])
        return {"rank": rank, "key": key, "artist": row["artist"],
                "lw": lw, "peak": peak, "weeks": weeks,
                "weeks_at_1": weeks1, "points": points,
                "components": {
                    "songs_points": round(row["songs_points"], 1),
                    "albums_points": round(row["albums_points"], 1),
                    "radio_points": round(row["radio_points"], 1)},
                "total_points": round(total, 1)}

    artist_pool = artist_points(
        [(row["song"], row["artist"], row["points"]) for row in daegon_100],
        [(row["album"], " & ".join(row.get("counted_credits") or [row["artist"]]), row["units"]) for row in top_albums],
        [(row["song"], row["artist"], row["audience"])
         for row in radio_rows])
    artist_50 = [artist_entry(rank, row)
                 for rank, row in enumerate(
                     artist_pool[:CHART_SIZES["artist_50"]], 1)]

    def component_songs(pool, metric_index, field):
        ranked = sorted(pool, key=lambda item: (
            -item[metric_index],
            first_order.get(item[0], "") if field == "sales" else "",
            -item[3 - metric_index], item[0]))
        rows = []
        for rank, (key, sales, streaming) in enumerate(
                ranked[:CHART_SIZES["streaming_songs"]], 1):
            title, artist, _ = aggregates.display_track.get(
                key, (key[0], key[1], ""))
            artist = registry.canonical_artist(title, artist)
            title = registry.canonical_track(title, artist.split(' & ')[0])
            rows.append({"rank": rank, "key": "%s|%s" % key, "song": title,
                         "artist": artist,
                         field: sales if field == "sales" else streaming})
        return rows

    def component_albums(field):
        ranked = sorted(album_pool, key=lambda kv: (
            -(kv[1]["sales"] + kv[1]["presale"]) if field == "sales"
            else -kv[1]["streaming"], kv[0]))
        rows = []
        for rank, (key, values) in enumerate(
                ranked[:CHART_SIZES["top_streaming_albums"]], 1):
            album, artist = aggregates.display_album.get(key, (key[0], key[1]))
            artist = registry.canonical_album_artist(album, artist)
            row = {"rank": rank, "key": "%s|%s" % key, "album": album,
                   "artist": artist,
                   field: (values["sales"] + values["presale"])
                   if field == "sales" else values["streaming"]}
            counted = registry.canonical_album_counted_credits(album, artist)
            if counted:
                row["counted_credits"] = counted
            rows.append(row)
        return rows

    charts = {
        "daegon_100": daegon_100,
        "top_100_albums": top_albums,
        "artist_50": artist_50,
        "streaming_songs": component_songs(song_pool, 2, "streams"),
        "digital_songs_sales": component_songs(song_pool, 1, "sales"),
        "top_streaming_albums": component_albums("streams"),
        "top_album_sales": component_albums("sales"),
        "radio_songs": radio_rows,
    }
    presale_applied = [key for key, values in albums.items()
                       if values["presale"]]
    albums_charted = [key for key, _ in
                      album_pool[:CHART_SIZES["top_100_albums"]]]
    return (charts, warnings, detections, presale_applied,
            albums_charted, radio_pool_after)


def validate_charts(charts, provisional=False):
    """Structural validation; raises GenerationError on any problem."""
    for name, size in CHART_SIZES.items():
        rows = charts.get(name)
        if rows is None:
            raise GenerationError("missing chart %s" % name)
        if not rows and name in ("daegon_100", "top_100_albums",
                                 "artist_50"):
            raise GenerationError(
                "chart %s is empty; refusing to generate an empty week"
                % name)
        if len(rows) > size:
            raise GenerationError("chart %s has %d rows, max %d"
                                  % (name, len(rows), size))
        keys = [row["key"] for row in rows]
        if len(set(keys)) != len(keys):
            raise GenerationError("chart %s has duplicate entries" % name)
        if [row["rank"] for row in rows] != list(range(1, len(rows) + 1)):
            raise GenerationError("chart %s ranks are not contiguous" % name)
    for row in charts["daegon_100"]:
        expected = round(song_points(row["sales"], row["streams"],
                                     row["airplay"]))
        if abs(expected - row["points"]) > 1:
            raise GenerationError(
                "points mismatch for %r: %s != %s"
                % (row["song"], row["points"], expected))
        if row["units"] != song_units(row["sales"], row["streams"]):
            raise GenerationError("units mismatch for %r" % row["song"])
        if row["sales"] < 0 or row["streams"] < 0 or row["airplay"] < 0:
            raise GenerationError("negative metric for %r" % row["song"])
    for row in charts["top_100_albums"]:
        if row["units"] != album_artist_units(row["sales"],
                                              row["streaming"]):
            raise GenerationError("album units mismatch for %r"
                                  % row.get("album"))
    credited = set()
    for name in ("daegon_100", "top_100_albums", "radio_songs"):
        for row in charts[name]:
            from .credits import entry_credit_roles
            title = row.get("song") or row.get("album") or ""
            kind = "album" if name == "top_100_albums" else "song"
            credited.update(credit_norm(n) for n, _ in
                            entry_credit_roles(title, row["artist"], kind))
    for row in charts["artist_50"]:
        if not 0 <= row["points"] <= 100:
            raise GenerationError("artist points out of range for %r"
                                  % row["artist"])
        component_sum = sum(row["components"].values())
        if abs(component_sum - row["points"]) > 0.3:
            raise GenerationError("artist components mismatch for %r"
                                  % row["artist"])
        if credit_norm(row["artist"]) not in credited:
            raise GenerationError(
                "artist %r ranks without presence in Daegon 100, "
                "Top 100 Albums or Radio Songs" % row["artist"])
    for row in charts["radio_songs"]:
        if row["audience"] > 100.0 or row["spins"] < 0:
            raise GenerationError("radio audience/spins out of range for %r"
                                  % row["song"])


def generate_official_week(chart_date, aggregates, registry, history,
                           allow_partial=False, force_repeat=False):
    """Returns (payload, state_after). Raises GenerationError; on failure
    history state may be partially mutated in memory, so callers must not
    reuse it after an error (the CLI exits)."""
    try:
        sales_start, sales_end = tracking_window(chart_date)  # Saturday check
    except ValueError as exc:
        raise GenerationError(str(exc))
    stream_start, stream_end = streaming_window(chart_date)
    if history.has_week(chart_date) and not force_repeat:
        raise GenerationError(
            "week %s already exists in the frozen history; refusing to "
            "generate a repeated week (use --force only to reproduce it "
            "into a scratch directory)" % chart_date.isoformat())
    if history.last_week and chart_date <= history.last_week \
            and not force_repeat:
        raise GenerationError(
            "chart date %s is not after the last historical week %s"
            % (chart_date, history.last_week))
    if aggregates.last_date is None:
        raise GenerationError("aggregates are empty; refusing an empty week")
    if aggregates.last_date < sales_end and not allow_partial:
        raise GenerationError(
            "aggregates only cover up to %s, but the tracking week closes "
            "%s; collect the full window first (or --allow-partial)"
            % (aggregates.last_date, sales_end))
    if aggregates.total_between(sales_start, sales_end) == 0:
        raise GenerationError(
            "no scrobbles in the tracking week %s..%s; refusing to "
            "generate an empty week" % (sales_start, sales_end))
    (charts, warnings, detections, presale_applied, albums_charted,
     radio_pool_after) = _build_charts(aggregates, registry, history, chart_date,
                      sales_start, sales_end, stream_start, stream_end,
                      provisional=False)
    validate_charts(charts)
    warnings = list(history.warnings) + warnings
    if aggregates.first_date and aggregates.first_date > stream_start:
        warnings.append(
            "aggregates start %s, after streaming window start %s; "
            "streaming may be undercounted"
            % (aggregates.first_date, stream_start))
    for name, size in CHART_SIZES.items():
        if 0 < len(charts[name]) < size:
            warnings.append("chart %s has %d entries (pool smaller than %d)"
                            % (name, len(charts[name]), size))

    def display_for(chart_name):
        def display(key):
            state = history.state[chart_name].items[key]
            if chart_name == "artist_50":
                names = {row["key"]: row["artist"]
                         for row in charts["artist_50"]}
                return (names.get(key)
                        or aggregates.display_artist.get(key, key)), None
            if chart_name == "top_100_albums":
                album, artist = aggregates.display_album.get(
                    key, (key[0], key[1]))
                return album, artist
            title, artist, _ = aggregates.display_track.get(
                key, (key[0], key[1], ""))
            return registry.canonical_track(title, artist), artist
        return display

    # Full continuous pool: off-chart stock/audience must survive to
    # next week, exactly as songPool did inside the Apps Script run.
    radio_state = radio_module.pool_to_entries(radio_pool_after)
    def _pair(key):
        # History may carry bare-string keys for artist-less entries;
        # album keys are (album, artist) pairs everywhere else.
        return key if isinstance(key, tuple) else (key, "")
    presale_consumed = sorted({_pair(k) for k in history.presale_consumed}
                              | {_pair(k) for k in presale_applied})
    albums_seen = sorted({_pair(k) for k in history.albums_seen if k}
                         | {_pair(k) for k in albums_charted})
    state_after = {
        "as_of": chart_date.isoformat(),
        "charts": {name: {"entries": history.state[name].to_entries(
            display_for(name))}
            for name in ("daegon_100", "top_100_albums", "artist_50")},
        "radio": radio_state,
        "presale_consumed": [
            {"album": aggregates.display_album.get(key, (key[0], key[1]))[0],
             "artist": aggregates.display_album.get(key, (key[0], key[1]))[1]}
            for key in presale_consumed],
        "albums_seen": [
            {"album": aggregates.display_album.get(key, (key[0], key[1]))[0],
             "artist": aggregates.display_album.get(key, (key[0], key[1]))[1]}
            for key in albums_seen],
    }
    payload = {
        "format": WEEK_FORMAT,
        "status": "official",
        "chart_date": chart_date.isoformat(),
        "tracking_window": {"start": sales_start.isoformat(),
                            "close": sales_end.isoformat(),
                            "close_at": close_datetime(chart_date).isoformat(),
                            "timezone": "America/Maceio"},
        "streaming_window": {"start": stream_start.isoformat(),
                             "close": stream_end.isoformat()},
        "generated_at": datetime.now(TZ).isoformat(),
        "radio_spins_model": {"status": radio_module.SPINS_MODEL_STATUS,
                              "note": radio_module.SPINS_MODEL_NOTE},
        "detections": detections,
        "review_queue_additions": registry.review_queue,
        "warnings": warnings,
        "state_after": {
            "presale_consumed": [
                {"album": aggregates.display_album.get(k, (k[0], k[1]))[0],
                 "artist": aggregates.display_album.get(k, (k[0], k[1]))[1]}
                for k in presale_applied],
            "albums_seen": [
                {"album": aggregates.display_album.get(k, (k[0], k[1]))[0],
                 "artist": aggregates.display_album.get(k, (k[0], k[1]))[1]}
                for k in albums_charted],
        },
        "charts": charts,
    }
    return payload, state_after


def generate_building(aggregates, registry, history, now=None):
    """Provisional chart for the tracking week in progress. Sales counts
    scrobbles since Friday; streaming is the rolling last 28 days up to
    today. Airplay projects the original radio pool on partial sales.
    State is not mutated and pre-sale is not consumed."""
    now = now or datetime.now(TZ)
    if now.tzinfo is None:
        now = now.replace(tzinfo=TZ)
    today = now.astimezone(TZ).date()
    sales_start, close, chart_date = week_containing(today)
    if today > close:  # cannot happen, week_containing rolls forward
        raise GenerationError("tracking week already closed")
    stream_end = today
    stream_start = today - timedelta(days=STREAMING_DAYS - 1)
    charts, warnings, detections, _, _, _ = _build_charts(
        aggregates, registry, history, chart_date,
        sales_start, today, stream_start, stream_end, provisional=True)
    validate_charts(charts, provisional=True)
    closes_at = close_datetime(chart_date)
    week_seconds = SALES_DAYS * 24 * 3600
    elapsed = (now - datetime.combine(
        sales_start, datetime.min.time(), tzinfo=TZ)).total_seconds()
    payload = {
        "format": BUILDING_FORMAT,
        "status": "provisional",
        "chart_date": chart_date.isoformat(),
        "tracking_window": {"start": sales_start.isoformat(),
                            "close": close.isoformat(),
                            "close_at": closes_at.isoformat(),
                            "timezone": "America/Maceio"},
        "streaming_window": {"start": stream_start.isoformat(),
                             "close": stream_end.isoformat()},
        "generated_at": now.isoformat(),
        "progress": round(min(1.0, max(0.0, elapsed / week_seconds)), 4),
        "radio_spins_model": {"status": radio_module.SPINS_MODEL_STATUS,
                              "note": radio_module.SPINS_MODEL_NOTE},
        "detections": detections,
        "review_queue_additions": registry.review_queue,
        "warnings": list(history.warnings) + warnings,
        "charts": charts,
    }
    return payload
