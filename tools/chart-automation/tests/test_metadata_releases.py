import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from chart_automation.metadata import classify, match_release
from chart_automation.releases import ReleaseRegistry


def collection(name, artist, tracks, date="2026-01-01T08:00:00Z"):
    return {"wrapperType": "collection", "collectionType": "Album",
            "collectionName": name, "artistName": artist,
            "trackCount": tracks, "releaseDate": date,
            "collectionId": 1}


class ClassifyTest(unittest.TestCase):
    def test_suffix_wins(self):
        self.assertEqual(classify(collection("Song - Single", "A", 1)),
                         "Single")
        self.assertEqual(classify(collection("Mini - EP", "A", 4)), "EP")

    def test_track_count(self):
        self.assertEqual(classify(collection("X", "A", 2)), "Single")
        self.assertEqual(classify(collection("X", "A", 5)), "EP")
        self.assertEqual(classify(collection("X", "A", 12)), "Album")
        self.assertIsNone(classify(collection("X", "A", 0)))


class MatchTest(unittest.TestCase):
    def test_punctuation_and_spacing(self):
        found = match_release("Emotion", "Carly Rae Jepsen",
                              [collection("E•MO•TION", "Carly Rae Jepsen", 13)])
        self.assertEqual(found["type"], "Album")

    def test_artist_mismatch_is_ambiguous(self):
        self.assertIsNone(match_release(
            "Emotion", "Someone Else",
            [collection("Emotion", "Carly Rae Jepsen", 13)]))

    def test_single_and_album_same_name_prefers_album(self):
        found = match_release("Petal", "Ariana Grande", [
            collection("Petal - Single", "Ariana Grande", 1),
            collection("Petal", "Ariana Grande", 12)])
        self.assertEqual(found["type"], "Album")


class ObserveResolveTest(unittest.TestCase):
    def registry(self, found):
        registry = ReleaseRegistry()
        registry.resolver = lambda album, artist: found
        return registry

    def test_unknown_album_resolves_and_links(self):
        registry = self.registry(
            {"type": "Album", "release_date": "2026-06-01",
             "source": "itunes"})
        detection = registry.observe("hate that i made you love me",
                                     "Ariana Grande", "petal")
        self.assertEqual(detection["kind"], "single_linked_to_album")
        self.assertEqual(len(registry.auto_releases), 1)
        self.assertFalse(registry.review_queue)

    def test_unknown_single_stays_out(self):
        registry = self.registry(
            {"type": "Single", "release_date": "2026-06-01",
             "source": "itunes"})
        detection = registry.observe("Song", "Artist", "Song - Single")
        self.assertEqual(detection["kind"], "release_detected_single")
        self.assertTrue(registry.is_single(
            ("song single", "artist")) or registry.auto_releases)

    def test_ambiguous_goes_to_queue(self):
        registry = self.registry(None)
        self.assertIsNone(registry.observe("Song", "Artist", "Mystery"))
        self.assertEqual(registry.review_queue[0]["kind"],
                         "unknown_release")


if __name__ == "__main__":
    unittest.main()
