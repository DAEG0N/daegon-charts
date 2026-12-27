"""Multi-lead canonical albums: plays under every lead sum into one album."""
import unittest
from datetime import date, timedelta

from chart_automation.generate import _build_charts
from chart_automation.history import History
from helpers import CHART_DATE, aggregates_from, registry_with

SALES_START = CHART_DATE - timedelta(days=8)
SALES_END = CHART_DATE - timedelta(days=2)
STREAM_START = CHART_DATE - timedelta(days=29)


def build(rows, registry):
    aggregates = aggregates_from(rows)
    charts, warnings, detections, _, _, _ = _build_charts(
        aggregates, registry, History(), CHART_DATE,
        SALES_START, SALES_END, STREAM_START, SALES_END, provisional=False)
    return charts, detections, registry


class CanonicalAlbumTest(unittest.TestCase):
    def test_multi_lead_fragments_sum_with_composite_display(self):
        registry = registry_with([
            ("Ariana Grande", "Wicked: The Soundtrack", "Album", "2024-11-22"),
            ("Cynthia Erivo", "Wicked: The Soundtrack", "Single", None),
            ("Filler Band", "Filler Album", "Album", "2026-01-10"),
        ])
        registry.apply_overrides({"canonical_album": [{
            "album": "Wicked: The Soundtrack",
            "variants": ["Wicked: The Soundtrack"],
            "display": "Wicked Movie Cast, Cynthia Erivo & Ariana Grande",
            "release_date": "2024-11-22", "leads": None}]})
        rows = [
            ("2026-12-29", "Popular", "Ariana Grande",
             "Wicked: The Soundtrack", 20),
            ("2026-12-30", "The Wizard & I", "Cynthia Erivo",
             "Wicked: The Soundtrack", 10),
            ("2026-12-29", "filler hit", "Filler Band", "Filler Album", 8),
        ]
        charts, detections, registry = build(rows, registry)
        albums = charts["top_100_albums"]
        wicked = [a for a in albums if a["album"] == "Wicked: The Soundtrack"]
        self.assertEqual(len(wicked), 1)
        self.assertEqual(wicked[0]["artist"],
                         "Wicked Movie Cast, Cynthia Erivo & Ariana Grande")
        self.assertEqual(wicked[0]["sales"], 30)
        self.assertEqual([d for d in detections
                          if d.get("album") == "Wicked: The Soundtrack"], [])
        self.assertEqual(registry.review_queue, [])
        # composite album credit splits full units in Artist 50
        artists = {a["artist"] for a in charts["artist_50"]}
        self.assertIn("Cynthia Erivo", artists)
        self.assertIn("Ariana Grande", artists)

    def test_restricted_leads_exclude_same_title_album(self):
        registry = registry_with([
            ("Zara Larsson", "So Good", "Album", "2017-03-17"),
            ("Clean Bandit", "So Good", "Single", None),
            ("Halsey", "So Good", "Single", "2022-06-09"),
        ])
        registry.apply_overrides({"canonical_album": [{
            "album": "So Good", "variants": ["So Good"],
            "display": "Zara Larsson", "release_date": "2017-03-17",
            "leads": ["Zara Larsson", "Clean Bandit"]}]})
        rows = [
            ("2026-12-29", "Symphony", "Clean Bandit", "So Good", 13),
            ("2026-12-29", "Lush Life", "Zara Larsson", "So Good", 10),
            ("2026-12-29", "So Good", "Halsey", "So Good", 50),
        ]
        charts, _, _ = build(rows, registry)
        so_good = [a for a in charts["top_100_albums"]
                   if a["album"] == "So Good"]
        self.assertEqual(len(so_good), 1)
        self.assertEqual(so_good[0]["artist"], "Zara Larsson")
        self.assertEqual(so_good[0]["sales"], 23)

    def test_alias_spelling_merges_and_forces_display(self):
        registry = registry_with([
            ("ROSÉ", "rosie", "Album", "2024-12-06"),
            ("Rosé", "rosie", "Album", "2024-12-06"),
        ])
        registry.apply_overrides({"canonical_album": [{
            "album": "rosie", "variants": ["rosie"], "display": "ROSÉ",
            "release_date": "2024-12-06", "leads": ["ROSÉ", "Rosé"]}]})
        rows = [
            ("2026-12-29", "APT.", "ROSÉ", "rosie", 20),
            ("2026-12-30", "toxic till the end", "Rosé", "rosie", 5),
        ]
        charts, _, _ = build(rows, registry)
        rosie = [a for a in charts["top_100_albums"] if a["album"] == "rosie"]
        self.assertEqual(len(rosie), 1)
        self.assertEqual(rosie[0]["artist"], "ROSÉ")
        self.assertEqual(rosie[0]["sales"], 25)

    def test_platform_display_counts_and_key(self):
        registry = registry_with([
            ("Dua Lipa", "Barbie The Album", "Album", "2023-07-21"),
            ("Billie Eilish", "Barbie The Album", "Single", None),
        ])
        registry.apply_overrides({"canonical_album": [{
            "album": "Barbie The Album", "variants": ["Barbie The Album"],
            "display": "Various Artists", "key_artist": "Dua Lipa",
            "release_date": "2023-07-21", "leads": None}]})
        rows = [
            ("2026-12-29", "Dance the Night", "Dua Lipa",
             "Barbie The Album", 20),
            ("2026-12-30", "What Was I Made For?", "Billie Eilish",
             "Barbie The Album", 10),
        ]
        charts, _, _ = build(rows, registry)
        barbie = [a for a in charts["top_100_albums"]
                  if a["album"] == "Barbie The Album"]
        self.assertEqual(len(barbie), 1)
        self.assertEqual(barbie[0]["artist"], "Various Artists")
        self.assertNotIn("counted_credits", barbie[0])
        self.assertEqual(barbie[0]["key"], "barbie the album|dua lipa")
        self.assertEqual(barbie[0]["sales"], 30)
        artists = {a["artist"] for a in charts["artist_50"]}
        # Platform credit counts too (decision 2026-12-26): Various
        # Artists ranks, the former lead does not get the album.
        self.assertIn("Various Artists", artists)
        self.assertNotIn("Dua Lipa", artists)


if __name__ == "__main__":
    unittest.main()
