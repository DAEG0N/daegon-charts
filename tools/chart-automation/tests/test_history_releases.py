import json
import tempfile
import unittest
from datetime import date
from pathlib import Path

from chart_automation.generate import generate_official_week
from chart_automation.history import load_history, update_manifest
from chart_automation.releases import ReleaseRegistry

from helpers import CHART_DATE, petal_scenario, registry_with


class HistoryTest(unittest.TestCase):
    def test_tolerant_manifest_variants(self):
        with tempfile.TemporaryDirectory() as tmp:
            manifest = {
                "weeks": ["2026-12-19", {"chart_date": "2026-12-26"}],
                "state": {
                    "as_of": "2026-12-26",
                    "charts": {
                        "daegon_100": {"entries": {
                            "old song|old artist": {
                                "peak": 3, "weeks_on_chart": 10,
                                "weeks_at_number_one": 0,
                                "totals": {"units": 500},
                                "last_rank": 7,
                                "last_date": "2026-12-26"}}},
                        "top_100_albums": [{"album": "petal",
                                            "artist": "Ariana Grande",
                                            "peak": 1, "weeks": 20,
                                            "totalUnits": 9000,
                                            "rank": 5}],
                        "artist_50": [{"artist": "Ariana Grande",
                                       "peak": 1, "weeks": 100,
                                       "total_units": 20000, "rank": 2}],
                    },
                    "radio": [{"song": "old song", "artist": "Old Artist",
                               "audience": 40.5, "spins": 9}],
                    "presale_consumed": ["petal|ariana grande"],
                    "albums_seen": [{"album": "petal",
                                     "artist": "Ariana Grande"}],
                },
            }
            Path(tmp, "manifest.json").write_text(json.dumps(manifest))
            history = load_history(tmp)
            self.assertEqual(history.last_week, date(2026, 12, 26))
            state = history.state["daegon_100"].items[
                ("old song", "old artist")]
            self.assertEqual((state["peak"], state["weeks"],
                              state["total_units"]), (3, 10, 500.0))
            self.assertEqual(history.radio_prev[("old song", "old artist")],
                             {"audience": 40.5, "spins": 9})
            self.assertIn(("petal", "ariana grande"),
                          history.presale_consumed)

    def test_missing_manifest_derives_state_from_latest_week(self):
        aggregates, registry, history = petal_scenario()
        payload, state_after = generate_official_week(
            CHART_DATE, aggregates, registry, history)
        with tempfile.TemporaryDirectory() as tmp:
            Path(tmp, "2027-01-02.json").write_text(json.dumps(payload))
            loaded = load_history(tmp)
            self.assertEqual(loaded.weeks, [CHART_DATE])
            self.assertTrue(loaded.warnings)
            self.assertIn(("petal", "ariana grande"), loaded.albums_seen)
            self.assertTrue(loaded.radio_prev)

    def test_manifest_round_trip_after_generation(self):
        aggregates, registry, history = petal_scenario()
        payload, state_after = generate_official_week(
            CHART_DATE, aggregates, registry, history)
        with tempfile.TemporaryDirectory() as tmp:
            Path(tmp, "2027-01-02.json").write_text(json.dumps(payload))
            update_manifest(tmp, CHART_DATE, "2027-01-02.json", state_after)
            loaded = load_history(tmp)
            self.assertTrue(loaded.has_week(CHART_DATE))
            petal = loaded.state["top_100_albums"].items[
                ("petal", "ariana grande")]
            self.assertEqual(petal["weeks"], 1)
            self.assertIn(("petal", "ariana grande"),
                          loaded.presale_consumed)

    def test_export_layout_state_files_and_radio_history(self):
        # Layout of the frozen-history export: manifest catalog with
        # charts[].dates, state/<slug>.json items with totals in sheet
        # scale (x1000), radio audience/spins in history/radio-songs/.
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "state").mkdir()
            (root / "history" / "radio-songs").mkdir(parents=True)
            (root / "manifest.json").write_text(json.dumps({
                "format_version": 1, "last_date": "2026-12-19",
                "charts": [{"slug": "daegon-100",
                            "dates": ["2026-12-12", "2026-12-19"],
                            "state_file": "state/daegon-100.json"}]}))
            (root / "state" / "daegon-100.json").write_text(json.dumps({
                "as_of": "2026-12-19", "items": [
                    {"title": "hate that i made you love me",
                     "artist": "Ariana Grande", "peak": 1, "weeks": 29,
                     "weeks_at_1": 18, "last_date": "2026-12-19",
                     "last_rank": 1, "totals": {"units": 3567000}}]}))
            (root / "state" / "top-100-albums.json").write_text(json.dumps({
                "as_of": "2026-12-19", "items": [
                    {"title": "petal", "artist": "Ariana Grande",
                     "peak": 1, "weeks": 20, "weeks_at_1": 5,
                     "last_date": "2026-12-19", "last_rank": 2,
                     "totals": {"units": 9000000}}]}))
            (root / "history" / "radio-songs" / "2026.json").write_text(
                json.dumps({"weeks": [{"date": "2026-12-19", "entries": [
                    {"rank": 1, "title": "hate that i made you love me",
                     "artist": "Ariana Grande",
                     "metrics": {"spins": 10, "audience": 97337}}]}]}))
            history = load_history(root)
            self.assertEqual(history.last_week, date(2026, 12, 19))
            song = history.state["daegon_100"].items[
                ("hate that i made you love me", "ariana grande")]
            self.assertEqual(song["total_units"], 3567.0)  # x1000 -> M
            self.assertEqual(song["weeks"], 29)
            self.assertIn(("petal", "ariana grande"), history.albums_seen)
            radio = history.radio_prev[
                ("hate that i made you love me", "ariana grande")]
            self.assertAlmostEqual(radio["audience"], 97.337)
            self.assertEqual(radio["spins"], 10)

    def test_empty_history_warns_instead_of_crashing(self):
        with tempfile.TemporaryDirectory() as tmp:
            history = load_history(tmp)
            self.assertEqual(history.weeks, [])
            self.assertTrue(history.warnings)


class ReleasesTest(unittest.TestCase):
    def test_overrides_link_rename_set_type(self):
        registry = registry_with([
            ("Artist", "single title", "Single", "2026-05-01"),
            ("Artist", "Old Name", "Single", None),
        ])
        registry.apply_overrides({
            "add_release": [{"artist": "Artist", "album": "Real Album",
                             "type": "Album",
                             "release_date": "2026-12-28"}],
            "link_track": [{"track": "single title", "artist": "Artist",
                            "album": "Real Album"}],
            "rename_album": [{"from": "Old Name", "to": "New Name",
                              "artist": "Artist"}],
            "set_type": [{"album": "New Name", "artist": "Artist",
                          "type": "EP"}],
        })
        self.assertEqual(registry.track_link[("single title", "artist")],
                         ("real album", "artist"))
        self.assertFalse(registry.is_single(("new name", "artist")))
        self.assertEqual(registry.release_date(("real album", "artist")),
                         date(2026, 12, 28))

    def test_unknown_album_goes_to_review_queue_not_linked(self):
        registry = registry_with(
            [("Artist", "my single", "Single", "2026-05-01")])
        result = registry.observe("my single", "Artist", "Mystery Album")
        self.assertIsNone(result)
        self.assertNotIn(("my single", "artist"), registry.track_link)
        self.assertEqual(registry.review_queue[0]["kind"], "unknown_release")

    def test_track_moving_albums_goes_to_review_queue(self):
        registry = registry_with([
            ("Artist", "Album One", "Album", "2026-01-01"),
            ("Artist", "Album Two", "Album", "2026-06-01"),
        ])
        registry.observe("song", "Artist", "Album One")
        registry.observe("song", "Artist", "Album Two")
        self.assertEqual(registry.track_link[("song", "artist")],
                         ("album one", "artist"))
        self.assertEqual(registry.review_queue[0]["kind"],
                         "track_moved_album")

    def test_seed_file_loads(self):
        seed = Path(__file__).resolve().parent.parent / "data" / \
            "releases.json"
        registry = ReleaseRegistry.from_files(seed)
        self.assertGreater(len(registry.albums), 8000)
        self.assertEqual(registry.release_date(("petal", "ariana grande")),
                         date(2026, 7, 31))

    def test_canonical_track_display_credit(self):
        registry = registry_with(
            [("PEDRO SAMPAIO", "JETSKI", "Single", None)])
        registry.apply_overrides({"canonical_track": [{
            "track": "JETSKI", "artist": "PEDRO SAMPAIO",
            "display": "JETSKI (feat. MC Meno K & Melody)"}]})
        self.assertEqual(
            registry.canonical_track("JETSKI", "PEDRO SAMPAIO"),
            "JETSKI (feat. MC Meno K & Melody)")
        self.assertEqual(
            registry.canonical_track("Other", "PEDRO SAMPAIO"), "Other")
        # The shipped overrides carry the same mapping for 2027.
        data = Path(__file__).resolve().parent.parent / "data"
        shipped = ReleaseRegistry.from_files(
            data / "releases.json", data / "releases_overrides.json")
        self.assertEqual(
            shipped.canonical_track("JETSKI", "PEDRO SAMPAIO"),
            "JETSKI (feat. MC Meno K & Melody)")


if __name__ == "__main__":
    unittest.main()
