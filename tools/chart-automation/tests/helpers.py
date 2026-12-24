"""Synthetic fixtures shared by the tests. No real scrobble data."""
import collections
from datetime import date

from chart_automation.aggregate import ScrobbleAggregates
from chart_automation.history import History
from chart_automation.releases import ReleaseRegistry

CHART_DATE = date(2027, 1, 2)  # Saturday; tracking Fri 2026-12-25..Thu 12-31


def aggregates_from(rows):
    """rows: (iso_date, track, artist, album, count)"""
    days = collections.defaultdict(list)
    for day, track, artist, album, count in rows:
        days[day].append({"track": track, "artist": artist, "album": album,
                          "count": count})
    return ScrobbleAggregates.from_data({
        "format": "daegon-scrobble-aggregates/v1",
        "days": [{"date": day, "tracks": tracks}
                 for day, tracks in sorted(days.items())]})


def registry_with(releases):
    """releases: (artist, album, type, release_date_or_None)"""
    registry = ReleaseRegistry()
    for artist, album, rtype, rdate in releases:
        registry.add_release(artist, album, rtype, rdate, source="test")
    return registry


def petal_scenario():
    """Album released Mon 2026-12-28; its former single has pre-release
    scrobbles under the single title. Plus a single-only release and
    filler tracks so every chart is non-empty."""
    rows = [
        # pre-release scrobbles of the former single (pre-sale)
        ("2026-11-01", "hate that i made you love me", "Ariana Grande",
         "hate that i made you love me", 40),
        ("2026-12-20", "hate that i made you love me", "Ariana Grande",
         "hate that i made you love me", 5),
        # post-release, inside the tracking week
        ("2026-12-29", "hate that i made you love me", "Ariana Grande",
         "petal", 10),
        ("2026-12-30", "hate that i made you love me", "Ariana Grande",
         "hate that i made you love me", 2),
        ("2026-12-29", "petal track two", "Ariana Grande", "petal", 4),
        # single with no linked album: song/artist charts only
        ("2026-12-28", "solo song", "Solo Artist", "solo song", 20),
        ("2026-12-10", "solo song", "Solo Artist", "solo song", 6),
        # regular album
        ("2026-12-27", "filler hit", "Filler Band", "Filler Album", 8),
        ("2026-12-31", "filler hit", "Filler Band", "Filler Album", 1),
        ("2026-12-05", "filler hit", "Filler Band", "Filler Album", 8),
    ]
    registry = registry_with([
        ("Ariana Grande", "petal", "Album", "2026-12-28"),
        ("Ariana Grande", "hate that i made you love me", "Single",
         "2026-05-29"),
        ("Solo Artist", "solo song", "Single", "2026-12-01"),
        ("Filler Band", "Filler Album", "Album", "2026-01-10"),
    ])
    return aggregates_from(rows), registry, History()
