import unittest
from datetime import date, datetime

from chart_automation.generate import (GenerationError, generate_building,
                                       generate_official_week)
from chart_automation.history import History
from chart_automation.rules import TZ

from helpers import CHART_DATE, aggregates_from, petal_scenario, registry_with


def by_key(rows, key):
    return next(row for row in rows if row["key"] == key)


class OfficialWeekTest(unittest.TestCase):
    def setUp(self):
        self.aggregates, self.registry, self.history = petal_scenario()
        self.payload, self.state_after = generate_official_week(
            CHART_DATE, self.aggregates, self.registry, self.history)
        self.charts = self.payload["charts"]

    def test_sales_7d_and_streaming_28d_boundaries(self):
        aggregates = aggregates_from([
            ("2026-12-03", "edge song", "Edge Artist", "Edge Album", 100),
            ("2026-12-04", "edge song", "Edge Artist", "Edge Album", 1),
            ("2026-12-25", "edge song", "Edge Artist", "Edge Album", 2),
            ("2026-12-31", "edge song", "Edge Artist", "Edge Album", 4),
            ("2027-01-01", "edge song", "Edge Artist", "Edge Album", 100),
        ])
        registry = registry_with(
            [("Edge Artist", "Edge Album", "Album", "2026-01-01")])
        payload, _ = generate_official_week(CHART_DATE, aggregates, registry,
                                            History())
        entry = by_key(payload["charts"]["daegon_100"],
                       "edge song|edge artist")
        self.assertEqual(entry["sales"], 6)    # Dec 25 + Dec 31 only
        self.assertEqual(entry["streams"], 7)  # + Dec 4, not Dec 3/Jan 1

    def test_presale_enters_first_week_sales_streaming_post_release(self):
        petal = by_key(self.charts["top_100_albums"],
                       "petal|ariana grande")
        # Week plays: 10 (album field) + 2 (linked single field) + 4 = 16.
        # Pre-sale: 40 + 5 pre-release scrobbles of the former single.
        self.assertEqual(petal["presale"], 45)
        self.assertEqual(petal["sales"], 16 + 45)
        # Streaming counts post-release only (Dec 28+), not the Dec 20 plays.
        self.assertEqual(petal["streaming"], 16)
        self.assertEqual(petal["units"], 61 + 16 / 2)
        self.assertTrue(any("pre-sale applied" in w
                            for w in self.payload["warnings"]))

    def test_dynamic_link_detected_from_album_field(self):
        self.assertIn({"kind": "single_linked_to_album",
                       "track": "hate that i made you love me",
                       "artist": "Ariana Grande", "album": "petal"},
                      self.payload["detections"])

    def test_single_without_album_stays_out_of_album_charts(self):
        album_keys = [row["key"] for row in self.charts["top_100_albums"]]
        self.assertNotIn("solo song|solo artist", album_keys)
        for chart in ("top_streaming_albums", "top_album_sales"):
            self.assertNotIn("solo song|solo artist",
                             [row["key"] for row in self.charts[chart]])
        # ...but it charts as a song and for the artist.
        self.assertIn("solo song|solo artist",
                      [row["key"] for row in self.charts["daegon_100"]])
        self.assertIn("solo artist",
                      [row["key"] for row in self.charts["artist_50"]])

    def test_song_points_units_and_provisional_radio_flag(self):
        entry = by_key(self.charts["daegon_100"],
                       "hate that i made you love me|ariana grande")
        self.assertEqual(entry["sales"], 12)
        self.assertEqual(entry["streams"], 17)
        self.assertEqual(entry["units"], 29)
        self.assertAlmostEqual(
            entry["points"],
            round(3 * 12 + 2 * 17 + entry["airplay"]), delta=1)
        self.assertIn("provisional",
                      self.payload["radio_spins_model"]["status"])
        self.assertTrue(all(row["spins_provisional"]
                            for row in self.charts["radio_songs"]))

    def test_artist_points_derive_from_charts(self):
        ariana = by_key(self.charts["artist_50"], "ariana grande")
        # Artist Points 0-100 from Daegon 100 + Top 100 Albums + Radio,
        # no raw sales/streaming fields and no pre-sale bonus of its own.
        self.assertNotIn("sales", ariana)
        self.assertNotIn("units", ariana)
        self.assertTrue(0 < ariana["points"] <= 100)
        self.assertAlmostEqual(
            sum(ariana["components"].values()), ariana["points"],
            delta=0.3)
        self.assertEqual(self.charts["artist_50"][0]["artist"],
                         "Ariana Grande")

    def test_presale_not_applied_twice(self):
        history = History()
        history.presale_consumed.add(("petal", "ariana grande"))
        history.albums_seen.add(("petal", "ariana grande"))
        aggregates, registry, _ = petal_scenario()
        payload, _ = generate_official_week(CHART_DATE, aggregates,
                                            registry, history)
        petal = by_key(payload["charts"]["top_100_albums"],
                       "petal|ariana grande")
        self.assertEqual(petal["presale"], 0)
        self.assertEqual(petal["sales"], 16)


class ValidationTest(unittest.TestCase):
    def test_non_saturday_rejected(self):
        aggregates, registry, history = petal_scenario()
        with self.assertRaises(GenerationError):
            generate_official_week(date(2027, 1, 1), aggregates, registry,
                                   history)

    def test_empty_aggregates_rejected(self):
        registry = registry_with([])
        with self.assertRaises(GenerationError):
            generate_official_week(CHART_DATE, aggregates_from([]), registry,
                                   History())

    def test_empty_tracking_week_rejected(self):
        aggregates = aggregates_from([
            ("2026-12-10", "old song", "Old Artist", "Old Album", 5)])
        registry = registry_with(
            [("Old Artist", "Old Album", "Album", "2026-01-01")])
        with self.assertRaises(GenerationError):
            generate_official_week(CHART_DATE, aggregates, registry,
                                   History(), allow_partial=True)

    def test_incomplete_coverage_rejected(self):
        aggregates = aggregates_from([
            ("2026-12-28", "song", "Artist", "Album", 5)])
        registry = registry_with([("Artist", "Album", "Album", "2026-01-01")])
        with self.assertRaises(GenerationError) as ctx:
            generate_official_week(CHART_DATE, aggregates, registry,
                                   History())
        self.assertIn("closes", str(ctx.exception))

    def test_repeated_week_rejected(self):
        aggregates, registry, history = petal_scenario()
        history.weeks = [CHART_DATE]
        with self.assertRaises(GenerationError) as ctx:
            generate_official_week(CHART_DATE, aggregates, registry, history)
        self.assertIn("repeated", str(ctx.exception))


class BuildingTest(unittest.TestCase):
    def test_building_is_provisional_partial_and_stateless(self):
        aggregates, registry, history = petal_scenario()
        now = datetime(2026, 12, 29, 12, 0, tzinfo=TZ)  # Tuesday
        payload = generate_building(aggregates, registry, history, now=now)
        self.assertEqual(payload["status"], "provisional")
        self.assertEqual(payload["chart_date"], "2027-01-02")
        self.assertGreater(payload["progress"], 0.5)
        self.assertLess(payload["progress"], 1.0)
        entry = by_key(payload["charts"]["daegon_100"],
                       "hate that i made you love me|ariana grande")
        self.assertEqual(entry["sales"], 10)  # since Friday, up to Tuesday
        petal = by_key(payload["charts"]["top_100_albums"],
                       "petal|ariana grande")
        self.assertEqual(petal["presale"], 0)  # never consumed provisionally
        self.assertEqual(history.state["daegon_100"].items, {})


if __name__ == "__main__":
    unittest.main()
