"""External release metadata (iTunes Search API, no key required).

Classifies an unknown (album, artist) pair as Single, EP or Album with a
release date, so the dynamic registry does not depend on the old sheet.
Only confident matches resolve: artist must match, album name must match
after normalization (edition terms stripped, spacing/punctuation ignored),
and the track count / name suffix must agree on the type. Anything else
returns None and the case stays in the human review queue.

Network failures also return None: generation never blocks on metadata.
"""
from __future__ import annotations

import json
import time
import urllib.parse
import urllib.request

from .rules import clean_album_name, norm

SEARCH_URL = "https://itunes.apple.com/search"
USER_AGENT = "DaegonChartsAutomation/1.0"


def _compact(value):
    return norm(clean_album_name(value or "")).replace(" ", "")


def classify(collection):
    """Type from an iTunes collection dict; None when ambiguous."""
    name = (collection.get("collectionName") or "").strip()
    tracks = collection.get("trackCount") or 0
    lowered = name.lower()
    if lowered.endswith("- single") or lowered.endswith("(single)"):
        return "Single"
    if lowered.endswith("- ep") or lowered.endswith("(ep)"):
        return "EP"
    if tracks <= 0:
        return None
    if tracks <= 2:
        return "Single"
    if tracks <= 6:
        return "EP"
    return "Album"


def match_release(album, artist, results):
    """Pick the confident match among iTunes results, or None."""
    want_album = _compact(album)
    want_artist = norm(artist)
    candidates = []
    for item in results or []:
        if item.get("wrapperType") != "collection":
            continue
        if norm(item.get("artistName")) != want_artist:
            continue
        name = item.get("collectionName") or ""
        base = name
        for suffix in ("- Single", "- EP"):
            if base.lower().endswith(suffix.lower()):
                base = base[: -len(suffix)].strip()
        if _compact(base) != want_album:
            continue
        rtype = classify(item)
        if not rtype:
            continue
        candidates.append((rtype, item))
    if not candidates:
        return None
    # Prefer the fullest edition when several match (deluxe over standard
    # only matters for track count; type/date come from the earliest).
    types = {rtype for rtype, _ in candidates}
    if len(types) > 1:
        # A single and an album with the same name: trust the larger one
        # only if it is clearly an album/EP, else stay ambiguous.
        big = [c for c in candidates if c[0] in ("Album", "EP")]
        small = [c for c in candidates if c[0] == "Single"]
        if not big or not small:
            return None
        candidates = big
    candidates.sort(key=lambda c: (c[1].get("releaseDate") or "9999",
                                   -(c[1].get("trackCount") or 0)))
    rtype, item = candidates[0]
    release_date = (item.get("releaseDate") or "")[:10] or None
    return {"type": rtype, "release_date": release_date,
            "source": "itunes", "collection_id": item.get("collectionId"),
            "collection_name": item.get("collectionName"),
            "track_count": item.get("trackCount")}


def lookup_release(album, artist, timeout=10, opener=None):
    """Resolve one release via iTunes; None on miss/ambiguity/failure."""
    term = "%s %s" % (artist, clean_album_name(album))
    query = urllib.parse.urlencode(
        {"term": term, "entity": "album", "limit": 25})
    request = urllib.request.Request(
        "%s?%s" % (SEARCH_URL, query),
        headers={"User-Agent": USER_AGENT})
    open_fn = opener or urllib.request.urlopen
    for attempt in range(3):
        try:
            with open_fn(request, timeout=timeout) as response:
                payload = json.loads(response.read().decode("utf-8"))
            break
        except Exception:
            if attempt == 2:
                return None
            time.sleep(2 * (attempt + 1))
    return match_release(album, artist, payload.get("results"))
