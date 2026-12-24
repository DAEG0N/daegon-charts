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

    def test_radio_audience_decay_and_cap(self):
        # audience = previous*0.90 + spins*10 (100k units) == +spins*1M
        self.assertEqual(radio.audience(50.0, 10), 55.0)
        self.assertEqual(radio.audience(0.0, 0), 0.0)
        self.assertEqual(radio.audience(99.0, 50), 100.0)  # cap 100M

    def test_spins_model_is_marked_provisional(self):
        self.assertIn("provisional", radio.SPINS_MODEL_STATUS)
        self.assertIn("PROVISIONAL", radio.SPINS_MODEL_NOTE)
        self.assertGreaterEqual(radio.spins_model(0, 0, 0), 0)


if __name__ == "__main__":
    unittest.main()
