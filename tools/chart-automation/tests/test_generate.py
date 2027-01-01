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

    def test_album_only_plays_never_chart_as_a_song(self):
        # Reconstructed album plays without track attribution: empty
        # track, named album. The album charts; no song named after
        # the album may appear in any song chart.
        aggregates = aggregates_from([
            ("2026-12-31", "", "Adele", "30", 8),
            ("2026-12-31", "real song", "Real Artist", "Real Album", 3),
        ])
        registry = registry_with([
            ("Adele", "30", "Album", "2021-11-19"),
            ("Real Artist", "Real Album", "Album", "2026-01-01"),
        ])
        payload, _ = generate_official_week(CHART_DATE, aggregates,
                                            registry, History())
        charts = payload["charts"]
        self.assertIn("30|adele",
                      [row["key"] for row in charts["top_100_albums"]])
        for chart in ("daegon_100", "streaming_songs",
                      "digital_songs_sales", "radio_songs"):
            self.assertNotIn("30|adele",
                             [row["key"] for row in charts[chart]])

    def test_song_points_units_and_original_radio_rule(self):
        entry = by_key(self.charts["daegon_100"],
                       "hate that i made you love me|ariana grande")
        self.assertEqual(entry["sales"], 12)
        self.assertEqual(entry["streams"], 17)
        self.assertEqual(entry["units"], 29)
        self.assertAlmostEqual(
            entry["points"],
            round(3 * 12 + 2 * 17 + entry["airplay"]), delta=1)
        self.assertEqual(self.payload["radio_spins_model"]["status"],
                         "original_apps_script_newradio")
        self.assertTrue(all("spins_provisional" not in row
                            for row in self.charts["radio_songs"]))
        self.assertTrue(self.state_after["radio"])  # full pool survives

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
        self.assertEqual(petal["presale"], 45)  # shown, never consumed provisionally
        self.assertEqual(history.state["daegon_100"].items, {})


if __name__ == "__main__":
    unittest.main()


class OriginalDaegonRulesTest(unittest.TestCase):
    def test_airplay_only_song_is_daegon_candidate(self):
        aggregates = aggregates_from([
            ("2026-12-31", "current song", "Current Artist",
             "Current Album", 5)])
        registry = registry_with(
            [("Current Artist", "Current Album", "Album", "2026-01-01")])
        history = History()
        history.radio_pool[("radio only", "radio artist")] = {
            "song": "Radio Only", "artist": "Radio Artist",
            "album": "Radio Album", "stock": 0.0, "audience": 90.0,
            "spins": 0.0, "was_at_ceiling": False, "peak": 1,
            "weeks": 30, "weeks_at_1": 2, "last_rank": 1,
            "last_date": date(2026, 12, 26), "ever_charted": True}
        payload, _state = generate_official_week(
            CHART_DATE, aggregates, registry, history)
        entry = by_key(payload["charts"]["daegon_100"],
                       "radio only|radio artist")
        self.assertEqual((entry["sales"], entry["streams"]), (0, 0))
        self.assertAlmostEqual(entry["airplay"], 81.0)
        self.assertEqual(entry["album"], "Radio Album")

    def _reentry_payload(self, filler_count, old_sales, prior_weeks):
        rows = [("2026-12-31", "filler %02d" % i, "Filler %02d" % i,
                 "Filler Album %02d" % i, 200 - i)
                for i in range(filler_count)]
        rows.append(("2026-12-31", "old song", "Old Artist",
                     "Old Album", old_sales))
        registry = registry_with(
            [("Filler %02d" % i, "Filler Album %02d" % i, "Album",
              "2026-01-01") for i in range(filler_count)]
            + [("Old Artist", "Old Album", "Album", "2020-01-01")])
        history = History()
        history.state["daegon_100"].seed(
            ("old song", "old artist"), peak=1, weeks=prior_weeks,
            weeks1=0, total_units=1000, last_rank=10,
            last_date=date(2026, 12, 12))
        payload, _state = generate_official_week(
            CHART_DATE, aggregates_from(rows), registry, history)
        return payload["charts"]["daegon_100"]

    def test_reentry_over_52_weeks_needs_proposed_top_25(self):
        # 25 fillers ahead put the old song at proposed rank 26: barred,
        # and the next filler takes rank 26 instead.
        chart = self._reentry_payload(30, old_sales=174, prior_weeks=53)
        keys = [row["key"] for row in chart]
        self.assertNotIn("old song|old artist", keys)
        self.assertEqual(chart[25]["key"], "filler 25|filler 25")

    def test_reentry_over_20_weeks_needs_proposed_top_50(self):
        chart = self._reentry_payload(55, old_sales=149, prior_weeks=21)
        self.assertNotIn("old song|old artist",
                         [row["key"] for row in chart])

    def test_reentry_inside_gate_enters(self):
        chart = self._reentry_payload(10, old_sales=189, prior_weeks=53)
        entry = by_key(chart, "old song|old artist")
        self.assertEqual(entry["rank"], 11)
        self.assertEqual(entry["weeks"], 54)



class OriginalAlbumRulesTest(unittest.TestCase):
    def test_edition_terms_merge_into_base_album(self):
        from chart_automation.rules import clean_album_name
        self.assertEqual(clean_album_name("Album (Deluxe Edition)"), "Album")
        self.assertEqual(clean_album_name("Album [Explicit]"), "Album")
        self.assertEqual(clean_album_name("Album: The Deluxe Edition"), "Album")
        aggregates = aggregates_from([
            ("2026-12-31", "Song A", "Artist", "Album", 10),
            ("2026-12-31", "Song B", "Artist", "Album (Deluxe Edition)", 5),
        ])
        registry = registry_with([("Artist", "Album", "Album", "2026-01-01")])
        payload, _ = generate_official_week(CHART_DATE, aggregates, registry,
                                            History())
        albums = payload["charts"]["top_100_albums"]
        self.assertEqual(len(albums), 1)
        self.assertEqual(albums[0]["album"], "Album")
        self.assertEqual(albums[0]["sales"], 15)

    def test_presale_only_in_debut_week_even_for_old_album(self):
        aggregates = aggregates_from([
            ("2026-11-01", "Single", "Artist", "Old Album", 40),
            ("2026-12-31", "Song", "Artist", "Old Album", 10),
        ])
        registry = registry_with(
            [("Artist", "Old Album", "Album", "2026-12-20")])
        payload, _ = generate_official_week(CHART_DATE, aggregates, registry,
                                            History())
        entry = payload["charts"]["top_100_albums"][0]
        self.assertEqual(entry["presale"], 40)
        self.assertEqual(entry["sales"], 50)

    def test_album_tie_breaks_by_name(self):
        aggregates = aggregates_from([
            ("2026-12-31", "Song B", "Artist B", "Beta", 10),
            ("2026-12-31", "Song A", "Artist A", "Alpha", 10),
        ])
        registry = registry_with([
            ("Artist A", "Alpha", "Album", "2026-01-01"),
            ("Artist B", "Beta", "Album", "2026-01-01"),
        ])
        payload, _ = generate_official_week(CHART_DATE, aggregates, registry,
                                            History())
        names = [a["album"] for a in payload["charts"]["top_100_albums"]]
        self.assertEqual(names, ["Alpha", "Beta"])
