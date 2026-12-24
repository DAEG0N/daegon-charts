"""Chart rules and tracking-window math for the Daegon Charts automation.

Rules (About page + calibration against the published weeks of 2026):
- Tracking runs Friday to Thursday, closing Thursday 23:59 America/Maceio.
  The official chart is dated (and published) the following Saturday.
- Sales     = scrobbles in the last 7 days   (the tracking week itself)
- Streaming = scrobbles in the last 28 days  (rolling 4 weeks)
  1 scrobble = 1M in chart units.
- Song points        = 3*Sales + 2*Streaming + Airplay
- Song units         = Sales + Streaming
- Album/artist units = Sales + Streaming/2
- Radio audience     = previous*0.90 + spins*10, capped at 100M. Audience is
  stored in millions here, so spins*10 (in 100k units) is spins*1.0M.
  The spins model itself is PROVISIONAL, see radio.py.
"""
from __future__ import annotations

import re
import unicodedata
from datetime import date, datetime, time, timedelta
from zoneinfo import ZoneInfo

TZ = ZoneInfo("America/Maceio")

SALES_DAYS = 7
STREAMING_DAYS = 28
AUDIENCE_DECAY = 0.90
AUDIENCE_PER_SPIN_M = 1.0  # spins*10 in 100k units == spins*1M
AUDIENCE_CAP_M = 100.0


def norm(value):
    """Normalize a title/artist for matching: lowercase, no accents,
    no (feat. ...)/(with ...) suffixes, punctuation collapsed."""
    text = unicodedata.normalize("NFKD", value or "")
    text = text.encode("ascii", "ignore").decode().lower()
    text = re.sub(r"\(feat[^)]*\)|\[feat[^\]]*\]|\(with[^)]*\)", "", text)
    return re.sub(r"[^a-z0-9]+", " ", text).strip()


def parse_date(value):
    """Accept ISO (YYYY-MM-DD) or sheet format (DD/MM/YYYY); None if empty."""
    if value in (None, ""):
        return None
    if isinstance(value, date) and not isinstance(value, datetime):
        return value
    text = str(value).strip()
    for fmt in ("%Y-%m-%d", "%d/%m/%Y"):
        try:
            return datetime.strptime(text, fmt).date()
        except ValueError:
            continue
    raise ValueError("unrecognized date: %r" % value)


def is_saturday(day):
    return day.weekday() == 5


def tracking_window(chart_date):
    """(start_friday, close_thursday) for a Saturday chart date."""
    if not is_saturday(chart_date):
        raise ValueError(
            "chart date %s is not a Saturday; official charts are dated "
            "Saturday (tracking Friday-Thursday, published Saturday)"
            % chart_date.isoformat())
    close = chart_date - timedelta(days=2)   # Thursday before the Saturday
    start = close - timedelta(days=SALES_DAYS - 1)  # Friday
    return start, close


def streaming_window(chart_date):
    """(start, close) of the rolling 28-day streaming window."""
    _, close = tracking_window(chart_date)
    return close - timedelta(days=STREAMING_DAYS - 1), close


def week_containing(day):
    """(start_friday, close_thursday, chart_saturday) of the tracking week
    that contains a local date. Friday opens a new week; the Saturday and
    Sunday right after a close already belong to the next tracking week."""
    offset = (day.weekday() - 4) % 7  # days since the most recent Friday
    start = day - timedelta(days=offset)
    close = start + timedelta(days=6)
    return start, close, close + timedelta(days=2)


def close_datetime(chart_date):
    """Thursday 23:59:59 America/Maceio, the official closing instant."""
    _, close = tracking_window(chart_date)
    return datetime.combine(close, time(23, 59, 59), tzinfo=TZ)


def window_timestamps(chart_date, days=STREAMING_DAYS):
    """[start, end) unix timestamps covering `days` local days up to and
    including the Thursday close, for exact collector windows."""
    _, close = tracking_window(chart_date)
    start_day = close - timedelta(days=days - 1)
    start = datetime.combine(start_day, time.min, tzinfo=TZ)
    end = datetime.combine(close + timedelta(days=1), time.min, tzinfo=TZ)
    return int(start.timestamp()), int(end.timestamp())


def song_points(sales, streaming, airplay):
    return 3 * sales + 2 * streaming + airplay


def song_units(sales, streaming):
    return sales + streaming


def album_artist_units(sales, streaming):
    return sales + streaming / 2


def cert_song(total_units_m):
    if total_units_m >= 6000:
        return "\U0001F48E" * int(total_units_m // 6000)
    if total_units_m >= 600:
        return "\U0001F4BF" * int(total_units_m // 600)
    if total_units_m >= 400:
        return "\U0001F4C0"
    if total_units_m >= 200:
        return "\U0001F948"
    return "-"


def cert_album(total_units_m):
    if total_units_m >= 10000:
        return "\U0001F48E" * int(total_units_m // 10000)
    if total_units_m >= 500:
        return "\U0001F4BF" * max(1, int(total_units_m // 1000))
    return ""
