import unittest

from chart_automation.credits import artist_points, entry_credit_roles


class ArtistPointsTest(unittest.TestCase):
    def test_weights_normalization_and_featured_half(self):
        rows = artist_points(
            [("Song (feat. Guest)", "Lead", 100), ("Other", "Solo", 50)],
            [("Album", "Lead & Partner", 200), ("Disc", "Solo", 100)],
            [("Song (feat. Guest)", "Lead", 40), ("Other", "Solo", 20)])
        by_name = {r["artist"]: r for r in rows}
        # Lead leads every component: 55 + 35 + 10.
        self.assertAlmostEqual(by_name["Lead"]["points"], 100.0)
        # Guest is featured on the top song/radio: half of Lead's raw
        # totals, normalized against Lead -> 27.5 + 0 + 5.
        self.assertAlmostEqual(by_name["Guest"]["points"], 32.5)
        # Album co-lead earns full album component only.
        self.assertAlmostEqual(by_name["Partner"]["points"], 35.0)
        self.assertEqual(rows[0]["artist"], "Lead")

    def test_protected_group_stays_one_entity(self):
        roles = entry_credit_roles("Song", "Simon & Garfunkel", "song")
        self.assertEqual(roles, [("Simon & Garfunkel", "lead")])

    def test_only_charted_artists_rank(self):
        rows = artist_points([("Song", "Charted", 10)], [], [])
        self.assertEqual([r["artist"] for r in rows], ["Charted"])


if __name__ == "__main__":
    unittest.main()
