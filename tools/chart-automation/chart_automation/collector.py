"""Last.fm collector: user.getRecentTracks -> daily scrobble aggregates.

- The API key comes ONLY from the LASTFM_API_KEY environment variable
  (a GitHub Actions secret in production). It is never read from a file,
  never printed, and error messages are scrubbed of it. Without the key
  the collector fails clearly and writes nothing.
- Default user: dantaswt (configurable). Pagination with limit=200,
  exact [from, to) timestamp window, bounded retries with backoff.
- Only daily aggregates per (track, artist, album-field) are stored;
  raw scrobble history is discarded after aggregation.
- The collector never commits anything. It writes a local aggregates
  store; committing is the workflow's job. --dry-run writes a preview
  file instead of updating the store.
"""
from __future__ import annotations

import collections
import json
import os
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path

from .aggregate import FORMAT as AGGREGATES_FORMAT
from .rules import (LASTFM_ERA_TRACKING_START, TZ,
                    clamp_collection_window, lastfm_era_start_timestamp)

API_URL = "https://ws.audioscrobbler.com/2.0/"
DEFAULT_USER = "dantaswt"
ENV_KEY = "LASTFM_API_KEY"
PAGE_LIMIT = 200
RETRYABLE_API_ERRORS = {8, 11, 16, 29}  # operation failed / offline / rate


class CollectorError(RuntimeError):
    pass


class MissingApiKeyError(CollectorError):
    pass


def api_key_from_env(environ=None):
    environ = os.environ if environ is None else environ
    key = (environ.get(ENV_KEY) or "").strip()
    if not key:
        raise MissingApiKeyError(
            "%s is not set; refusing to collect. Set it from the secret "
            "store (GitHub Actions secret / local environment), never in "
            "code or chat." % ENV_KEY)
    return key


class LastFmCollector:
    def __init__(self, api_key, user=DEFAULT_USER, opener=None,
                 sleep=time.sleep, max_retries=3, backoff_seconds=2.0,
                 max_pages=500, timeout=30):
        if not api_key:
            raise MissingApiKeyError("empty Last.fm API key")
        self._api_key = api_key
        self.user = user
        self._opener = opener or urllib.request.urlopen
        self._sleep = sleep
        self.max_retries = max_retries
        self.backoff_seconds = backoff_seconds
        self.max_pages = max_pages
        self.timeout = timeout

    def _scrub(self, text):
        return str(text).replace(self._api_key, "***")

    def _fetch_page(self, page, from_ts, to_ts):
        params = {
            "method": "user.getRecentTracks",
            "user": self.user,
            "api_key": self._api_key,
            "format": "json",
            "limit": PAGE_LIMIT,
            "page": page,
            "from": from_ts,
            "to": to_ts - 1,  # API 'to' is inclusive; window is [from, to)
        }
        url = API_URL + "?" + urllib.parse.urlencode(params)
        last_error = None
        for attempt in range(self.max_retries + 1):
            try:
                with self._opener(url, timeout=self.timeout) as response:
                    payload = json.loads(response.read().decode("utf-8"))
            except urllib.error.HTTPError as exc:
                last_error = "HTTP %s" % exc.code
                if exc.code not in (429, 500, 502, 503, 504) \
                        or attempt == self.max_retries:
                    raise CollectorError(
                        "Last.fm request failed (%s) for user %s page %d"
                        % (last_error, self.user, page))
                retry_after = exc.headers.get("Retry-After") \
                    if exc.headers else None
                self._wait(attempt, retry_after)
                continue
            except (urllib.error.URLError, TimeoutError, ValueError) as exc:
                last_error = self._scrub(exc)
                if attempt == self.max_retries:
                    raise CollectorError(
                        "Last.fm request failed (%s) for user %s page %d"
                        % (last_error, self.user, page))
                self._wait(attempt)
                continue
            if isinstance(payload, dict) and payload.get("error"):
                code = payload.get("error")
                message = self._scrub(payload.get("message", ""))
                if code in RETRYABLE_API_ERRORS \
                        and attempt < self.max_retries:
                    last_error = "API error %s: %s" % (code, message)
                    self._wait(attempt)
                    continue
                raise CollectorError(
                    "Last.fm API error %s: %s" % (code, message))
            return payload
        raise CollectorError("Last.fm request failed (%s)" % last_error)

    def _wait(self, attempt, retry_after=None):
        delay = self.backoff_seconds * (2 ** attempt)
        if retry_after:
            try:
                delay = max(delay, min(float(retry_after), 120.0))
            except ValueError:
                pass
        self._sleep(min(delay, 120.0))

    def fetch_tracks(self, from_ts, to_ts):
        """All scrobbles with from_ts <= uts < to_ts, oldest first.
        The currently-playing track (no date) is ignored. The window is
        cut at the Last.fm era opening (16/06/2017): a pre-Last.fm
        scrobble is never fetched, and a window entirely before the era
        is refused."""
        if to_ts <= from_ts:
            raise CollectorError("empty collection window")
        try:
            from_ts, to_ts = clamp_collection_window(from_ts, to_ts)
        except ValueError as exc:
            raise CollectorError(str(exc))
        tracks = []
        page = 1
        total_pages = None
        while True:
            if page > self.max_pages:
                raise CollectorError(
                    "more than %d pages in window; refusing a partial "
                    "collection (raise --max-pages if this is expected)"
                    % self.max_pages)
            payload = self._fetch_page(page, from_ts, to_ts)
            recent = payload.get("recenttracks", {})
            attr = recent.get("@attr", {})
            if total_pages is None:
                try:
                    total_pages = int(attr.get("totalPages", 1))
                except (TypeError, ValueError):
                    total_pages = 1
            items = recent.get("track", [])
            if isinstance(items, dict):
                items = [items]
            for item in items:
                date_info = item.get("date") or {}
                uts = date_info.get("uts")
                if uts is None:
                    continue  # now playing, not a scrobble yet
                uts = int(uts)
                if not (from_ts <= uts < to_ts):
                    continue  # exact window, whatever the API returned
                tracks.append({
                    "track": item.get("name", ""),
                    "artist": (item.get("artist") or {}).get("#text", ""),
                    "album": (item.get("album") or {}).get("#text", ""),
                    "uts": uts,
                })
            if page >= total_pages or not items:
                break
            page += 1
        tracks.sort(key=lambda t: t["uts"])
        return tracks


def aggregate_tracks(tracks):
    """Reduce raw scrobbles to the daily-aggregates day list.
    Pre-Last.fm scrobbles (before 16/06/2017 00:00 local) never enter
    the aggregates, even if handed in directly."""
    era_start = lastfm_era_start_timestamp()
    per_day = collections.defaultdict(dict)
    for item in tracks:
        if item["uts"] < era_start:
            continue
        moment = datetime.fromtimestamp(item["uts"], tz=timezone.utc) \
            .astimezone(TZ)
        day = moment.date().isoformat()
        key = (item["track"], item["artist"], item["album"])
        entry = per_day[day].get(key)
        if entry is None:
            entry = {"track": item["track"], "artist": item["artist"],
                     "album": item["album"], "count": 0,
                     "first_at": moment.isoformat()}
            per_day[day][key] = entry
        entry["count"] += 1
        if moment.isoformat() < entry["first_at"]:
            entry["first_at"] = moment.isoformat()
    return [{"date": day,
             "tracks": sorted(per_day[day].values(),
                              key=lambda e: (e["first_at"], e["track"]))}
            for day in sorted(per_day)]


def merge_aggregates(existing, new_days, from_ts, to_ts):
    """Merge freshly fetched days into the store.

    Local days fully covered by the fetched window are replaced (so
    re-collecting is idempotent); boundary partial days merge by taking
    the max count per track, never double-counting. Days outside the
    window are kept: the store accumulates the daily aggregates that
    pre-sale math needs, without raw scrobble history."""
    start_day = datetime.fromtimestamp(from_ts, tz=timezone.utc) \
        .astimezone(TZ).date()
    end_day = datetime.fromtimestamp(to_ts - 1, tz=timezone.utc) \
        .astimezone(TZ).date()
    fully_covered = set()
    day = start_day
    while day <= end_day:
        day_start = datetime(day.year, day.month, day.day, tzinfo=TZ)
        day_end = day_start + timedelta(days=1)
        if int(day_start.timestamp()) >= from_ts \
                and int(day_end.timestamp()) <= to_ts:
            fully_covered.add(day.isoformat())
        day += timedelta(days=1)
    merged = {}
    era_first_day = LASTFM_ERA_TRACKING_START.isoformat()
    for day_entry in (existing or {}).get("days", []):
        if day_entry["date"] < era_first_day:
            continue  # pre-Last.fm day never stays in the store
        merged[day_entry["date"]] = {
            (t["track"], t["artist"], t.get("album", "")): dict(t)
            for t in day_entry.get("tracks", [])}
    for day_entry in new_days:
        date_str = day_entry["date"]
        if date_str < era_first_day:
            continue  # pre-Last.fm day never enters the store
        if date_str in fully_covered:
            merged[date_str] = {}
        bucket = merged.setdefault(date_str, {})
        for item in day_entry["tracks"]:
            key = (item["track"], item["artist"], item.get("album", ""))
            current = bucket.get(key)
            if current is None or item["count"] > current["count"]:
                bucket[key] = dict(item)
            elif item.get("first_at") and (
                    not current.get("first_at")
                    or item["first_at"] < current["first_at"]):
                current["first_at"] = item["first_at"]
    return [{"date": date_str,
             "tracks": sorted(merged[date_str].values(),
                              key=lambda e: (e.get("first_at", ""),
                                             e["track"]))}
            for date_str in sorted(merged) if merged[date_str]]


def collect_to_store(collector, from_ts, to_ts, store_path,
                     dry_run=False, dry_run_path=None):
    """Fetch, aggregate and write. Dry-run writes only the preview file
    and leaves the store untouched. Nothing is committed either way.
    Returns a summary dict (no key, no raw scrobbles)."""
    try:
        from_ts, to_ts = clamp_collection_window(from_ts, to_ts)
    except ValueError as exc:
        raise CollectorError(str(exc))
    tracks = collector.fetch_tracks(from_ts, to_ts)
    if not tracks:
        raise CollectorError(
            "Last.fm returned no scrobbles in the window for user %s; "
            "refusing to write an empty collection" % collector.user)
    new_days = aggregate_tracks(tracks)
    store_path = Path(store_path)
    existing = None
    if store_path.exists():
        existing = json.loads(store_path.read_text(encoding="utf-8"))
    days = merge_aggregates(existing, new_days, from_ts, to_ts)
    payload = {
        "format": AGGREGATES_FORMAT,
        "generated_at": datetime.now(TZ).isoformat(),
        "source": {"kind": "lastfm", "user": collector.user},
        "window": {
            "from": datetime.fromtimestamp(from_ts, tz=timezone.utc)
                    .astimezone(TZ).isoformat(),
            "to": datetime.fromtimestamp(to_ts, tz=timezone.utc)
                  .astimezone(TZ).isoformat(),
        },
        "days": days,
    }
    if dry_run:
        out_path = Path(dry_run_path) if dry_run_path else store_path.with_name(
            store_path.stem + ".dry-run" + store_path.suffix)
    else:
        out_path = store_path
    out_path.parent.mkdir(parents=True, exist_ok=True)
    tmp = out_path.with_suffix(out_path.suffix + ".tmp")
    tmp.write_text(json.dumps(payload, ensure_ascii=False, indent=2),
                   encoding="utf-8")
    tmp.replace(out_path)
    return {"user": collector.user, "scrobbles": len(tracks),
            "days_fetched": len(new_days), "days_in_store": len(days),
            "dry_run": dry_run, "written": str(out_path)}
