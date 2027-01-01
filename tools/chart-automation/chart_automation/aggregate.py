"""Scrobble aggregates: the only listening data the generator consumes.

The collector (collector.py) reduces Last.fm scrobbles to daily aggregates
per (track, artist, album-field). No raw scrobble history is stored beyond
these daily counts, which are what sales/streaming/pre-sale math needs.

Aggregates file format ("daegon-scrobble-aggregates/v1"):
{
  "format": "daegon-scrobble-aggregates/v1",
  "generated_at": "2027-01-01T03:00:00-03:00",
  "source": {"kind": "lastfm", "user": "dantaswt"},
  "window": {"from": "<iso>", "to": "<iso>"},   // last fetched window
  "days": [
    {"date": "2026-12-31",                      // America/Maceio local date
     "tracks": [{"track": "...", "artist": "...", "album": "...",
                 "count": 3, "first_at": "<iso, optional>"}]}
  ]
}
A flat {"scrobbles": [{track, artist, album, date|uts, count?}]} or a bare
list of such items is also accepted for local/manual files. An entry with
an empty track and a named album is an album-only play: it counts for the
album (and artist) but never as a song, for reconstructed album plays
whose track attribution is unknown. An album title must never be
invented as a track title to carry such plays.

Album counting: plays under the album's own name plus plays of linked
(former single) tracks scrobbled under another album name. Pre-sale: every
scrobble of the album's tracks before the release date, added to Sales in
the album's first chart week only. Streaming counts only scrobbles on or
after the release date inside the 28-day window.
"""
from __future__ import annotations

import collections
import json
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

from .rules import TZ, album_key, clean_album_name, norm, parse_date

FORMAT = "daegon-scrobble-aggregates/v1"


class AggregateError(ValueError):
    pass


class ScrobbleAggregates:
    def __init__(self):
        self.track = collections.defaultdict(collections.Counter)
        self.album = collections.defaultdict(collections.Counter)
        self.track_album = collections.defaultdict(collections.Counter)
        self.artist = collections.defaultdict(collections.Counter)
        self.display_track = {}   # (track_n, artist_n) -> (track, artist, album)
        self.display_album = {}   # (album_n, artist_n) -> (album, artist)
        self.display_artist = {}  # artist_n -> artist
        self.first_at = {}        # (date, track key) -> iso string, earliest
        self.combos = []          # distinct (track, artist, album) in date order
        self.warnings = []

    # -- loading ---------------------------------------------------------
    @classmethod
    def from_file(cls, path):
        data = json.loads(Path(path).read_text(encoding="utf-8"))
        return cls.from_data(data)

    @classmethod
    def from_data(cls, data):
        agg = cls()
        entries = []  # (date, track, artist, album, count, first_at)
        if isinstance(data, dict) and "days" in data:
            for day in data["days"]:
                day_date = parse_date(day.get("date"))
                if day_date is None:
                    raise AggregateError("aggregates day without a date")
                for item in day.get("tracks", []):
                    entries.append((day_date, item.get("track", ""),
                                    item.get("artist", ""),
                                    item.get("album", ""),
                                    item.get("count", 1),
                                    item.get("first_at")))
        else:
            items = data.get("scrobbles", []) if isinstance(data, dict) else data
            for item in items:
                if item.get("date"):
                    day_date = parse_date(item["date"])
                elif item.get("uts"):
                    day_date = datetime.fromtimestamp(
                        int(item["uts"]), tz=timezone.utc).astimezone(TZ).date()
                else:
                    raise AggregateError(
                        "scrobble entry without date/uts: %r" % (item,))
                entries.append((day_date, item.get("track", ""),
                                item.get("artist", ""), item.get("album", ""),
                                item.get("count", 1), item.get("first_at")))
        seen_combos = set()
        for day_date, track, artist, album, count, first_at in sorted(
                entries, key=lambda e: e[0]):
            if not artist or (not track and not album):
                agg.warnings.append(
                    "skipped aggregate entry without track/artist on %s"
                    % day_date)
                continue
            try:
                count = int(count)
            except (TypeError, ValueError):
                raise AggregateError(
                    "non-numeric count for %r on %s" % (track, day_date))
            if count < 0:
                raise AggregateError(
                    "negative count for %r on %s" % (track, day_date))
            if count == 0:
                continue
            akey = album_key(album, artist)
            agg.artist[day_date][norm(artist)] += count
            if album:
                agg.album[day_date][akey] += count
                agg.display_album.setdefault(akey, (clean_album_name(album), artist))
            agg.display_artist[norm(artist)] = artist
            if not track:
                # Album-only play: no song entry, no track/album link,
                # no combo for release detection to misread as a track.
                continue
            tkey = (norm(track), norm(artist))
            agg.track[day_date][tkey] += count
            if album:
                agg.track_album[day_date][(tkey[0], tkey[1], akey[0])] += count
            agg.display_track[tkey] = (track, artist, album)
            if first_at:
                marker = (day_date, tkey)
                if marker not in agg.first_at or first_at < agg.first_at[marker]:
                    agg.first_at[marker] = first_at
            combo = (track, artist, album)
            if combo not in seen_combos:
                seen_combos.add(combo)
                agg.combos.append(combo)
        return agg

    def remap_canonical_albums(self, registry):
        """Fold multi-lead album fragments into their canonical key.

        Plays scrobbled under each lead (including fragments the seed calls
        Single) sum into one album with the composite display credit, so
        album_metrics, pre-sale and debut detection see the whole album.
        Idempotent: canonical keys map to themselves."""
        if not getattr(registry, "canonical_albums", None):
            return
        # display_album keys carry the raw lead; resolve each fragment
        remap = {}
        for akey, (album, artist) in list(self.display_album.items()):
            ckey = registry.canonical_album_key(album, artist)
            if ckey is not None and ckey != akey:
                remap[akey] = ckey
        if not remap:
            # still fix display for canonical keys already present
            for entry in registry.canonical_albums:
                if entry["key"] in self.display_album:
                    self.display_album[entry["key"]] = (
                        entry["album"], entry["display"])
            return
        for day, counter in self.album.items():
            folded = collections.Counter()
            for akey, n in counter.items():
                folded[remap.get(akey, akey)] += n
            self.album[day] = folded
        for day, counter in self.track_album.items():
            folded = collections.Counter()
            for (t, ar, al), n in counter.items():
                # album component is the normalized title; a fragment key
                # is (title_norm, artist_norm) and track artist may differ
                # from the album lead, so match by title against variants
                ckey = None
                for entry in registry.canonical_albums:
                    if al in entry["variants"] and (
                            entry["leads"] is None
                            or ar in entry["leads"]
                            or ar == norm(entry["display"])):
                        ckey = entry["key"]
                        break
                folded[(t, ar, ckey[0] if ckey else al)] += n
            self.track_album[day] = folded
        for akey in remap:
            self.display_album.pop(akey, None)
        for entry in registry.canonical_albums:
            self.display_album[entry["key"]] = (entry["album"],
                                                entry["display"])

    # -- coverage --------------------------------------------------------
    @property
    def dates(self):
        return sorted(set(self.track) | set(self.album))

    @property
    def first_date(self):
        return self.dates[0] if self.dates else None

    @property
    def last_date(self):
        return self.dates[-1] if self.dates else None

    def total_between(self, start, end):
        return sum(sum(self.track.get(start + timedelta(days=i), {}).values())
                   for i in range((end - start).days + 1))

    # -- metrics ---------------------------------------------------------
    def _window(self, daily, start, end):
        counter = collections.Counter()
        for i in range((end - start).days + 1):
            counter.update(daily.get(start + timedelta(days=i), {}))
        return counter

    def metrics(self, sales_start, sales_end, stream_start, stream_end):
        """{"track"/"artist": key -> (sales, streaming)} for plain windows."""
        out = {}
        for name, daily in (("track", self.track), ("artist", self.artist)):
            sales = self._window(daily, sales_start, sales_end)
            streaming = self._window(daily, stream_start, stream_end)
            out[name] = {key: (sales.get(key, 0), streaming.get(key, 0))
                         for key in set(sales) | set(streaming)}
        return out

    def first_scrobble_order(self, start, end):
        """Track key -> earliest first_at (or date) inside the window.
        Digital Songs Sales ties break by first scrobble in the 7 days."""
        order = {}
        for i in range((end - start).days + 1):
            day = start + timedelta(days=i)
            for tkey in self.track.get(day, {}):
                stamp = self.first_at.get((day, tkey), day.isoformat())
                if tkey not in order or stamp < order[tkey]:
                    order[tkey] = stamp
        return order

    def _album_count(self, registry, akey, start, end):
        """Album plays in [start, end]: album-field plays plus linked
        (former single) tracks scrobbled under another album name."""
        if end < start:
            return 0
        linked = set(registry.linked_tracks(akey)) if registry else set()
        total = 0
        for i in range((end - start).days + 1):
            day = start + timedelta(days=i)
            total += self.album.get(day, {}).get(akey, 0)
            if linked:
                for (t, ar, al), n in self.track_album.get(day, {}).items():
                    if (t, ar) in linked and al != akey[0]:
                        total += n
        return total

    def album_metrics(self, registry, sales_start, sales_end,
                      stream_start, stream_end, presale_eligible=None):
        """Album key -> dict(sales, streaming, presale).

        `presale` is the pre-release scrobble total, filled only for keys
        in `presale_eligible` (the caller decides which albums are in
        their first chart week and marks them consumed afterwards, so it
        is never applied twice). Streaming starts at the release date
        when that falls inside the 28-day window."""
        sales_w = self._window(self.album, sales_start, sales_end)
        stream_w = self._window(self.album, stream_start, stream_end)
        keys = set(sales_w) | set(stream_w)
        # An album whose only plays are linked tracks under the single
        # name still belongs in the pool.
        if registry:
            for akey in set(registry.track_link.values()):
                if akey not in keys and self._album_count(
                        registry, akey, stream_start, stream_end):
                    keys.add(akey)
        if presale_eligible:
            # A debut album with only pre-release plays still charts on
            # its pre-sale Sales.
            keys |= set(presale_eligible)
        out = {}
        for akey in keys:
            if registry and registry.is_single(akey):
                continue  # single without a linked album: no album charts
            rdate = registry.release_date(akey) if registry else None
            # Original: pre-release records never enter weekly Sales;
            # they only become pre-sale in the debut week.
            sales_from = sales_start
            if rdate and rdate > sales_from:
                sales_from = rdate
            sales = self._album_count(registry, akey, sales_from, sales_end)
            stream_from = stream_start
            if rdate and rdate > stream_start:
                stream_from = rdate  # streaming only counts post-release
            streaming = self._album_count(registry, akey, stream_from,
                                          stream_end)
            presale = 0
            if (rdate and rdate <= sales_end and presale_eligible is not None
                    and akey in presale_eligible):
                first = self.first_date or rdate
                presale = self._album_count(
                    registry, akey, first, rdate - timedelta(days=1))
            if sales or streaming or presale:
                out[akey] = {"sales": sales, "streaming": streaming,
                             "presale": presale}
        return out



def earliest_album_play(aggregates, registry, akey, not_before=None):
    """First post-release play date in the aggregates, counting the
    album field and linked tracks (original debutWeeks)."""
    linked = set(registry.linked_tracks(akey)) if registry else set()
    for day in sorted(aggregates.album):
        if not_before and day < not_before:
            continue
        if aggregates.album[day].get(akey):
            return day
        if linked and any((t, ar) in linked and al != akey[0]
                          for (t, ar, al) in aggregates.track_album.get(day, {})):
            return day
    return None
