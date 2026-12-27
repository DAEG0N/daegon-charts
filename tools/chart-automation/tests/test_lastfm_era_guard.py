"""Pre-Last.fm guard: archive weeks (2000-17/06/2017) are never
collected, generated or counted; the era opens Friday 16/06/2017 and
its first chart is dated Saturday 24/06/2017."""
import json
import unittest
import urllib.parse
from datetime import date, datetime

from chart_automation.collector import (CollectorError, LastFmCollector,
                                        aggregate_tracks, merge_aggregates)
from chart_automation.generate import (GenerationError, generate_building,
                                       generate_official_week)
from chart_automation.history import History
from chart_automation.rules import (LASTFM_ERA_FIRST_CHART_DATE,
                                    LASTFM_ERA_TRACKING_START, TZ,
                                    clamp_collection_window,
                                    lastfm_era_start_timestamp,
                                    require_lastfm_era_chart_date)

from helpers import aggregates_from, registry_with

ERA_START = lastfm_era_start_timestamp()
FIRST_CHART = date(2017, 6, 24)   # Saturday, first Last.fm-era chart
LAST_PRE_CHART = date(2017, 6, 17)  # Saturday, last archive chart


def era_scenario():
    aggregates = aggregates_from([
        ("2017-06-16", "era song", "Era Artist", "Era Album", 5),
        ("2017-06-22", "era song", "Era Artist", "Era Album", 3),
    ])
    registry = registry_with(
        [("Era Artist", "Era Album", "Album", "2017-06-01")])
    return aggregates, registry, History()


class RulesGuardTest(unittest.TestCase):
    def test_era_constants(self):
        self.assertEqual(LASTFM_ERA_FIRST_CHART_DATE, FIRST_CHART)
        self.assertEqual(LASTFM_ERA_TRACKING_START, date(2017, 6, 16))
        opening = datetime.fromtimestamp(ERA_START, tz=TZ)
        self.assertEqual((opening.date(), opening.hour, opening.minute,
                          opening.second), (date(2017, 6, 16), 0, 0, 0))

    def test_last_pre_era_chart_refused_first_era_accepted(self):
        with self.assertRaises(ValueError):
            require_lastfm_era_chart_date(LAST_PRE_CHART)
        self.assertEqual(require_lastfm_era_chart_date(FIRST_CHART),
                         FIRST_CHART)

    def test_window_clamped_and_entirely_pre_era_refused(self):
        from_ts, to_ts = clamp_collection_window(ERA_START - 86400,
                                                 ERA_START + 86400)
        self.assertEqual((from_ts, to_ts), (ERA_START, ERA_START + 86400))
        with self.assertRaises(ValueError):
            clamp_collection_window(ERA_START - 86400, ERA_START)


class CollectorGuardTest(unittest.TestCase):
    def _opener(self, calls):
        def opener(url, timeout=None):
            calls.append(url)
            query = urllib.parse.parse_qs(urllib.parse.urlparse(url).query)
            assert query["from"] == [str(ERA_START)]  # window cut at era

            def scrobble(track, uts):
                return {"name": track, "artist": {"#text": "Artist"},
                        "album": {"#text": "Album"},
                        "date": {"uts": str(uts)}}
            payload = {"recenttracks": {"@attr": {"totalPages": "1"},
                                        "track": [
                                            scrobble("one second before",
                                                     ERA_START - 1),
                                            scrobble("at the opening",
                                                     ERA_START),
                                            scrobble("one second after",
                                                     ERA_START + 1),
                                        ]}}
            body = json.dumps(payload).encode()

            class Response:
                def read(self):
                    return body

                def __enter__(self):
                    return self

                def __exit__(self, *exc):
                    return False
            return Response()
        return opener

    def test_scrobble_before_opening_ignored_after_counted(self):
        calls = []
        collector = LastFmCollector("test-key", opener=self._opener(calls),
                                    sleep=lambda _: None)
        tracks = collector.fetch_tracks(ERA_START - 86400,
                                       ERA_START + 86400)
        self.assertEqual([t["track"] for t in tracks],
                         ["at the opening", "one second after"])
        days = aggregate_tracks(tracks + [
            {"track": "pre-era", "artist": "Artist", "album": "Album",
             "uts": ERA_START - 1}])
        self.assertEqual([d["date"] for d in days], ["2017-06-16"])
        self.assertEqual(sum(t["count"] for d in days
                             for t in d["tracks"]), 2)

    def test_entirely_pre_era_window_refused_without_fetching(self):
        calls = []
        collector = LastFmCollector("test-key", opener=self._opener(calls),
                                    sleep=lambda _: None)
        with self.assertRaises(CollectorError):
            collector.fetch_tracks(ERA_START - 2 * 86400, ERA_START)
        self.assertEqual(calls, [])

    def test_pre_era_days_never_stay_in_store(self):
        existing = {"days": [
            {"date": "2017-06-15", "tracks": [
                {"track": "old", "artist": "A", "album": "B", "count": 9}]},
            {"date": "2017-06-16", "tracks": [
                {"track": "era", "artist": "A", "album": "B", "count": 1}]},
        ]}
        days = merge_aggregates(existing, [], ERA_START, ERA_START + 86400)
        self.assertEqual([d["date"] for d in days], ["2017-06-16"])


class GenerateGuardTest(unittest.TestCase):
    def test_last_pre_era_week_refused_even_with_force(self):
        aggregates, registry, history = era_scenario()
        with self.assertRaises(GenerationError) as ctx:
            generate_official_week(LAST_PRE_CHART, aggregates, registry,
                                   history, force_repeat=True)
        self.assertIn("pre-Last.fm", str(ctx.exception))

    def test_first_era_week_accepted(self):
        aggregates, registry, history = era_scenario()
        payload, _state = generate_official_week(
            FIRST_CHART, aggregates, registry, history)
        self.assertEqual(payload["chart_date"], "2017-06-24")
        self.assertEqual(payload["tracking_window"]["start"], "2017-06-16")

    def test_building_pre_era_refused_first_era_accepted(self):
        aggregates, registry, history = era_scenario()
        with self.assertRaises(GenerationError):
            generate_building(
                aggregates, registry, history,
                now=datetime(2017, 6, 15, 12, 0, tzinfo=TZ))
        payload = generate_building(
            aggregates, registry, history,
            now=datetime(2017, 6, 16, 12, 0, tzinfo=TZ))
        self.assertEqual(payload["chart_date"], "2017-06-24")


if __name__ == "__main__":
    unittest.main()
