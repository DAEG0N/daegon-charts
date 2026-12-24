import io
import json
import os
import subprocess
import sys
import tempfile
import unittest
import urllib.error
import urllib.parse
from datetime import datetime
from pathlib import Path

from chart_automation.collector import (CollectorError, LastFmCollector,
                                        MissingApiKeyError,
                                        api_key_from_env, collect_to_store)
from chart_automation.rules import TZ

PACKAGE_ROOT = Path(__file__).resolve().parent.parent
FROM_TS = int(datetime(2026, 12, 25, tzinfo=TZ).timestamp())
TO_TS = int(datetime(2027, 1, 1, tzinfo=TZ).timestamp())


def scrobble(track, uts, album="Album"):
    return {"name": track, "artist": {"#text": "Artist"},
            "album": {"#text": album}, "date": {"uts": str(uts)}}


class FakeResponse:
    def __init__(self, payload):
        self._body = json.dumps(payload).encode()

    def read(self):
        return self._body

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        return False


class FakeOpener:
    """Simulated Last.fm: two pages, a now-playing item, and scrobbles
    outside the exact window that must be filtered out."""

    def __init__(self, fail_first=False):
        self.calls = []
        self.fail_first = fail_first
        self.pages = {
            1: {"recenttracks": {"@attr": {"totalPages": "2"}, "track": [
                {"name": "now playing", "artist": {"#text": "Artist"},
                 "album": {"#text": "Album"},
                 "@attr": {"nowplaying": "true"}},
                scrobble("song b", TO_TS - 60),
                scrobble("too late", TO_TS + 3600),
            ]}},
            2: {"recenttracks": {"@attr": {"totalPages": "2"}, "track": [
                scrobble("song a", FROM_TS + 60),
                scrobble("song a", FROM_TS + 120),
                scrobble("too early", FROM_TS - 3600),
            ]}},
        }

    def __call__(self, url, timeout=None):
        self.calls.append(url)
        if self.fail_first and len(self.calls) == 1:
            raise urllib.error.HTTPError(url, 503, "unavailable", {}, None)
        query = urllib.parse.parse_qs(urllib.parse.urlparse(url).query)
        self.assert_params(query)
        return FakeResponse(self.pages[int(query["page"][0])])

    def assert_params(self, query):
        assert query["method"] == ["user.getRecentTracks"]
        assert query["user"] == ["dantaswt"]
        assert query["limit"] == ["200"]
        assert query["from"] == [str(FROM_TS)]
        assert query["to"] == [str(TO_TS - 1)]


class CollectorTest(unittest.TestCase):
    def test_missing_key_fails_safe(self):
        with self.assertRaises(MissingApiKeyError):
            api_key_from_env({})
        with tempfile.TemporaryDirectory() as tmp:
            store = Path(tmp) / "store.json"
            env = {k: v for k, v in os.environ.items()
                   if k != "LASTFM_API_KEY"}
            result = subprocess.run(
                [sys.executable, "-m", "chart_automation", "collect",
                 "--store", str(store)],
                cwd=PACKAGE_ROOT, env=env, capture_output=True, text=True)
            self.assertEqual(result.returncode, 2)
            self.assertIn("LASTFM_API_KEY is not set", result.stderr)
            self.assertFalse(store.exists())  # nothing written

    def test_pagination_exact_window_and_now_playing(self):
        opener = FakeOpener()
        collector = LastFmCollector("test-key", opener=opener,
                                    sleep=lambda _: None)
        tracks = collector.fetch_tracks(FROM_TS, TO_TS)
        self.assertEqual([t["track"] for t in tracks],
                         ["song a", "song a", "song b"])
        self.assertEqual(len(opener.calls), 2)

    def test_retry_with_backoff_then_success(self):
        sleeps = []
        collector = LastFmCollector("test-key",
                                    opener=FakeOpener(fail_first=True),
                                    sleep=sleeps.append)
        tracks = collector.fetch_tracks(FROM_TS, TO_TS)
        self.assertEqual(len(tracks), 3)
        self.assertEqual(len(sleeps), 1)

    def test_api_error_never_leaks_key(self):
        def opener(url, timeout=None):
            return FakeResponse({"error": 10,
                                 "message": "Invalid API key test-key"})
        collector = LastFmCollector("test-key", opener=opener,
                                    sleep=lambda _: None)
        with self.assertRaises(CollectorError) as ctx:
            collector.fetch_tracks(FROM_TS, TO_TS)
        self.assertNotIn("test-key", str(ctx.exception))

    def test_dry_run_with_simulated_response_leaves_store_untouched(self):
        with tempfile.TemporaryDirectory() as tmp:
            store = Path(tmp) / "store.json"
            store.write_text('{"sentinel": true}')
            collector = LastFmCollector("test-key", opener=FakeOpener(),
                                        sleep=lambda _: None)
            summary = collect_to_store(collector, FROM_TS, TO_TS, store,
                                       dry_run=True)
            self.assertTrue(summary["dry_run"])
            self.assertEqual(summary["scrobbles"], 3)
            self.assertEqual(store.read_text(), '{"sentinel": true}')
            preview = json.loads(Path(summary["written"]).read_text())
            self.assertEqual(preview["format"],
                             "daegon-scrobble-aggregates/v1")
            counts = {t["track"]: t["count"]
                      for day in preview["days"] for t in day["tracks"]}
            self.assertEqual(counts, {"song a": 2, "song b": 1})

    def test_recollect_is_idempotent(self):
        with tempfile.TemporaryDirectory() as tmp:
            store = Path(tmp) / "store.json"
            for _ in range(2):
                collector = LastFmCollector("test-key", opener=FakeOpener(),
                                            sleep=lambda _: None)
                collect_to_store(collector, FROM_TS, TO_TS, store)
            payload = json.loads(store.read_text())
            total = sum(t["count"] for day in payload["days"]
                        for t in day["tracks"])
            self.assertEqual(total, 3)

    def test_empty_collection_refused(self):
        def opener(url, timeout=None):
            return FakeResponse({"recenttracks": {
                "@attr": {"totalPages": "1"}, "track": []}})
        collector = LastFmCollector("test-key", opener=opener,
                                    sleep=lambda _: None)
        with tempfile.TemporaryDirectory() as tmp:
            with self.assertRaises(CollectorError):
                collect_to_store(collector, FROM_TS, TO_TS,
                                 Path(tmp) / "store.json")


if __name__ == "__main__":
    unittest.main()
