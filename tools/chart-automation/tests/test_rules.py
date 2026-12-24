import unittest
from datetime import date, datetime

from chart_automation import radio
from chart_automation.rules import (TZ, album_artist_units, song_points,
                                    song_units, streaming_window,
                                    tracking_window, week_containing,
                                    window_timestamps)


class WindowTest(unittest.TestCase):
    def test_friday_to_thursday_window(self):
        start, close = tracking_window(date(2027, 1, 2))  # Saturday
        self.assertEqual(start, date(2026, 12, 25))  # Friday
        self.assertEqual(close, date(2026, 12, 31))  # Thursday
        self.assertEqual(start.weekday(), 4)
        self.assertEqual(close.weekday(), 3)

    def test_streaming_window_is_28_days_ending_at_close(self):
        start, close = streaming_window(date(2027, 1, 2))
        self.assertEqual((close - start).days, 27)
        self.assertEqual(start, date(2026, 12, 4))

    def test_non_saturday_chart_date_rejected(self):
        with self.assertRaises(ValueError):
            tracking_window(date(2027, 1, 1))  # Friday

    def test_week_containing(self):
        expected = (date(2026, 12, 25), date(2026, 12, 31), date(2027, 1, 2))
        self.assertEqual(week_containing(date(2026, 12, 25)), expected)
        self.assertEqual(week_containing(date(2026, 12, 31)), expected)
        # Saturday after the close already opens the next tracking week.
        self.assertEqual(week_containing(date(2027, 1, 2)),
                         (date(2027, 1, 1), date(2027, 1, 7),
                          date(2027, 1, 9)))

    def test_window_timestamps_exact_local_days(self):
        from_ts, to_ts = window_timestamps(date(2027, 1, 2), days=28)
        self.assertEqual(to_ts - from_ts, 28 * 24 * 3600)
        start = datetime.fromtimestamp(from_ts, tz=TZ)
        self.assertEqual((start.date(), start.hour, start.minute),
                         (date(2026, 12, 4), 0, 0))


class FormulaTest(unittest.TestCase):
    def test_points_and_units(self):
        self.assertEqual(song_points(sales=10, streaming=20, airplay=5), 75)
        self.assertEqual(song_units(10, 20), 30)
        self.assertEqual(album_artist_units(10, 20), 20)

    def test_original_radio_stock_spins_and_audience(self):
        pool = {("song", "artist"): dict(
            radio.new_pool_entry("Song", "Artist"), stock=40.0,
            audience=50.0)}
        rows, airplay, after = radio.advance_radio(
            pool, {("song", "artist"): 20},
            {("song", "artist"): ("Song", "Artist", "Album")},
            date(2027, 1, 2))
        # stock 40+20=60, spins 25% = 15, stock left 45;
        # audience 50*0.90 + 15 = 60M.
        self.assertEqual(rows[0]["spins"], 15.0)
        self.assertEqual(rows[0]["audience"], 60.0)
        self.assertEqual(after[("song", "artist")]["stock"], 45.0)
        self.assertEqual(airplay[("song", "artist")], 60.0)
        self.assertEqual(radio.SPINS_MODEL_STATUS,
                         "original_apps_script_newradio")

    def test_original_radio_ceiling_stability(self):
        def run(stock):
            pool = {("song", "artist"): dict(
                radio.new_pool_entry("Song", "Artist"), stock=stock,
                audience=100.0, was_at_ceiling=True)}
            rows, _air, _after = radio.advance_radio(
                pool, {}, {}, date(2027, 1, 2))
            return rows[0]["audience"]
        # spins 40 > 30 keeps the ceiling; spins 20 drops to
        # 100*0.90 - 20 = 70M, the original post-ceiling fall.
        self.assertEqual(run(160.0), 100.0)
        self.assertEqual(run(80.0), 70.0)

    def test_original_radio_queue_max_three_and_strong_holdback(self):
        pool = {}
        display = {}
        for i in range(5):
            key = ("song %d" % i, "artist")
            pool[key] = dict(radio.new_pool_entry(
                "Song %d" % i, "Artist"), stock=400.0,
                audience=90.0 - i, last_rank=i + 1,
                last_date=date(2026, 12, 26), weeks=10,
                ever_charted=True)
            display[key] = ("Song %d" % i, "Artist", "")
        newcomer = ("new song", "artist")
        pool[newcomer] = dict(radio.new_pool_entry("New Song", "Artist"),
                              stock=400.0, audience=95.0)
        display[newcomer] = ("New Song", "Artist", "")
        rows, _air, _after = radio.advance_radio(
            pool, {}, display, date(2027, 1, 2))
        keys = [row["key"] for row in rows]
        self.assertEqual(len(keys), 3)
        self.assertNotIn(newcomer, keys)  # 3 strong last week: held back
        self.assertEqual(keys, [("song 0", "artist"),
                                ("song 1", "artist"),
                                ("song 2", "artist")])


if __name__ == "__main__":
    unittest.main()
