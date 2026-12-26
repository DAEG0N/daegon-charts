"""Dynamic release registry.

Seeded from the old manual "Releases" sheet tab (data/releases.json, compact
JSON, versioned in the repo). A track released as a single can later be
linked to an announced album (e.g. "hate that i made you love me", released
as a single in May 2026, later part of the album "petal"): from the link
onward the track counts for the album charts, and its scrobbles before the
album release date become pre-sale in the album's first chart week (see
aggregate.py). Already published weeks are never rewritten.

Detection, in order of trust:
1. Manual overrides (data/releases_overrides.json, versioned): link_track,
   unlink_track, rename_album, set_type, add_release, set_release_date,
   canonical_track (display title with full featuring credit).
2. Last.fm metadata: the Album field of a track stops being the single
   title (or a known Single release) and becomes a known Album/EP name.
   That auto-links the track. An unknown album name is NOT auto-linked:
   the album-field plays still count as that album, but the case goes to
   the review queue so a human confirms it is really this artist's album
   (features and compilations would otherwise create bogus albums).
3. Anything ambiguous (track moving between albums, unknown new release,
   unknown type) goes to the review queue instead of silently changing
   charts. The queue is a versioned JSON file; resolving an item means
   adding an override and removing the queue entry.

Single releases stay out of the album charts while they have no linked
album. EP counts as an album. Unknown type counts as an album (that is how
the sheet behaved) but is queued for review when it charts.
"""
from __future__ import annotations

import json
from pathlib import Path

from .rules import album_key, clean_album_name, norm, parse_date

SEED_FORMAT = "daegon-releases/v1"
OVERRIDES_FORMAT = "daegon-releases-overrides/v1"
REVIEW_FORMAT = "daegon-review-queue/v1"

ALBUM_TYPES = {"album", "ep"}


class ReleaseRegistry:
    def __init__(self):
        self.albums = {}      # (album_norm, artist_norm) -> dict
        self.track_link = {}  # (track_norm, artist_norm) -> album key
        self.track_display = {}  # (track_norm, artist_norm) -> display title
        self.artist_display = {}  # (track_norm, artist_norm) -> duet credit
        self.album_artist_display = {}  # (album_norm, artist_norm) -> credit
        self.canonical_albums = []  # multi-lead albums: one canonical key
        self.review_queue = []
        self._review_seen = set()
        self.resolver = None       # callable(album, artist) -> dict|None
        self.auto_releases = []    # resolved by metadata, to persist
        self._resolve_seen = {}

    # -- loading ---------------------------------------------------------
    @classmethod
    def from_files(cls, seed_path, overrides_path=None, auto_path=None):
        registry = cls()
        seed = json.loads(Path(seed_path).read_text(encoding="utf-8"))
        rows = seed.get("releases", []) if isinstance(seed, dict) else seed
        for row in rows:
            if isinstance(row, dict):
                artist = row.get("artist", "")
                album = row.get("album", "")
                rtype = row.get("type", "")
                rdate = row.get("release_date")
            else:  # compact [artist, album, type, release_date]
                artist, album = row[0], row[1]
                rtype = row[2] if len(row) > 2 else ""
                rdate = row[3] if len(row) > 3 else None
            registry.add_release(artist, album, rtype, rdate, source="seed")
        if auto_path and Path(auto_path).exists():
            auto = json.loads(Path(auto_path).read_text(encoding="utf-8"))
            for row in auto.get("releases", []):
                # [artist, album, type, release_date, source]
                registry.add_release(row[0], row[1], row[2],
                                     row[3] if len(row) > 3 else None,
                                     source=row[4] if len(row) > 4 else "auto")
        if overrides_path and Path(overrides_path).exists():
            registry.apply_overrides(
                json.loads(Path(overrides_path).read_text(encoding="utf-8")))
        return registry

    def add_release(self, artist, album, rtype="", release_date=None,
                    source="manual"):
        if not artist or not album:
            return None
        key = album_key(album, artist)
        self.albums[key] = {
            "artist": artist,
            "album": clean_album_name(album),
            "type": (rtype or "").strip(),
            "release_date": parse_date(release_date),
            "tracks": set(),
            "source": source,
        }
        return key

    def apply_overrides(self, data):
        for item in data.get("add_release", []):
            self.add_release(item["artist"], item["album"],
                             item.get("type", "Album"),
                             item.get("release_date"), source="override")
        for item in data.get("link_track", []):
            self.link_track(item["track"], item["artist"], item["album"],
                            source="override",
                            release_date=item.get("release_date"))
        for item in data.get("canonical_track", []):
            self.track_display[(norm(item["track"]), norm(item["artist"]))] = item["display"]
        for item in data.get("canonical_artist", []):
            self.artist_display[(norm(item["track"]), norm(item["artist"]))] = item["display"]
        for item in data.get("canonical_album_artist", []):
            self.album_artist_display[(norm(item["album"]), norm(item["artist"]))] = item["display"]
        for item in data.get("unlink_track", []):
            self.track_link.pop((norm(item["track"]), norm(item["artist"])),
                                None)
        for item in data.get("rename_album", []):
            old = (norm(item["from"]), norm(item["artist"]))
            new = (norm(item["to"]), norm(item["artist"]))
            if old in self.albums:
                self.albums[new] = self.albums.pop(old)
                self.albums[new]["album"] = item["to"]
                for tkey, akey in list(self.track_link.items()):
                    if akey == old:
                        self.track_link[tkey] = new
        for item in data.get("set_type", []):
            key = (norm(item["album"]), norm(item["artist"]))
            if key in self.albums:
                self.albums[key]["type"] = item["type"]
        for item in data.get("set_release_date", []):
            key = (norm(item["album"]), norm(item["artist"]))
            if key in self.albums:
                self.albums[key]["release_date"] = parse_date(
                    item["release_date"])
        for item in data.get("canonical_album", []):
            # Multi-lead album (soundtrack, cast, compilation, collaboration,
            # feat-as-lead, spelling alias): plays under every lead sum into
            # one canonical album key with the composite display credit.
            # leads=None means every lead; a list restricts the merge so a
            # same-title album by another artist never joins.
            # key_artist keeps the stable identity key when the platform
            # display credit changed (Dua Lipa -> Various Artists), so
            # peaks, weeks and totals continue in the generator state.
            ckey = (norm(clean_album_name(item["album"])),
                    norm(item.get("key_artist") or item["display"]))
            entry = {
                "key": ckey,
                "album": item["album"],
                "display": item["display"],
                "variants": {norm(clean_album_name(v))
                             for v in item.get("variants", [])}
                            | {norm(clean_album_name(item["album"]))},
                "leads": ({norm(x) for x in item["leads"]}
                          if item.get("leads") else None),
                "counted_credits": item.get("counted_credits"),
                "release_date": parse_date(item.get("release_date")),
            }
            self.canonical_albums.append(entry)
            existing = self.albums.get(ckey)
            if existing is None:
                self.albums[ckey] = {
                    "artist": item["display"], "album": item["album"],
                    "type": "Album", "release_date": entry["release_date"],
                    "tracks": set(), "source": "canonical_album"}
            else:
                existing["type"] = "Album"
                existing["artist"] = item["display"]
                existing["album"] = item["album"]
                if entry["release_date"]:
                    existing["release_date"] = entry["release_date"]

    def canonical_track(self, track, artist):
        """Display title with full credit for a track scrobbled under a
        shorter title (e.g. JETSKI -> JETSKI (feat. MC Meno K & Melody)).
        Identity keys keep using the scrobbled title, so chart history,
        peaks, weeks and totals continue without splitting the song."""
        return self.track_display.get((norm(track), norm(artist)), track)

    def canonical_artist(self, track, artist):
        """Duet/co-lead credit for a track scrobbled under one artist."""
        return self.artist_display.get((norm(track), norm(artist)), artist)

    def canonical_album_key(self, album, artist):
        """Canonical key for a multi-lead album, or None. Title must match
        a registered variant and, when leads are restricted, the track
        artist must be one of them. The display credit itself always
        matches, so already-canonical plays stay canonical."""
        title_norm = norm(clean_album_name(album))
        artist_norm = norm(artist)
        for entry in self.canonical_albums:
            if title_norm not in entry["variants"]:
                continue
            if artist_norm == norm(entry["display"]):
                return entry["key"]
            if entry["leads"] is None or artist_norm in entry["leads"]:
                return entry["key"]
        return None

    def canonical_album_counted_credits(self, album, artist):
        """Artists who keep counting for a platform-credit album.

        Display can be Various Artists or cast while counted credits
        preserve prior Artist 50 and aggregate counting until a new
        editorial decision. Returns a list or None."""
        title_norm = norm(clean_album_name(album))
        for entry in self.canonical_albums:
            if title_norm in entry["variants"] and entry.get("counted_credits"):
                return list(entry["counted_credits"])
        return None

    def canonical_album_artist(self, album, artist):
        """Full album credit (duet, cast, soundtrack) for an album whose
        scrobbles carry a single track artist."""
        return self.album_artist_display.get(album_key(album, artist), artist)

    # -- queries ---------------------------------------------------------
    def info(self, album_key):
        return self.albums.get(album_key)

    def is_single(self, album_key):
        info = self.albums.get(album_key)
        return bool(info) and info["type"].lower() == "single"

    def is_known_album(self, album_key):
        info = self.albums.get(album_key)
        return bool(info) and info["type"].lower() in ALBUM_TYPES

    def release_date(self, album_key):
        info = self.albums.get(album_key)
        return info["release_date"] if info else None

    def linked_tracks(self, album_key):
        return [tkey for tkey, akey in self.track_link.items()
                if akey == album_key]

    def link_track(self, track, artist, album, source="detected",
                   release_date=None):
        akey = album_key(album, artist)
        if akey not in self.albums:
            self.add_release(artist, album, "Album", release_date,
                             source=source)
        elif release_date and not self.albums[akey]["release_date"]:
            self.albums[akey]["release_date"] = parse_date(release_date)
        self.track_link[(norm(track), norm(artist))] = akey
        self.albums[akey]["tracks"].add(norm(track))
        return akey

    # -- review queue ----------------------------------------------------
    def queue_review(self, kind, track=None, artist=None, album=None,
                     detail=None):
        item = {"kind": kind, "track": track, "artist": artist,
                "album": clean_album_name(album), "detail": detail}
        marker = (kind, norm(track), norm(artist), norm(album))
        if marker in self._review_seen:
            return None
        self._review_seen.add(marker)
        self.review_queue.append(item)
        return item

    # -- detection -------------------------------------------------------
    def observe(self, track, artist, album_field):
        """Feed one distinct (track, artist, album-field) combination from
        incoming scrobbles. Returns a detection dict or None."""
        if not album_field:
            return None
        if self.canonical_album_key(album_field, artist) is not None:
            return None  # multi-lead canonical album: no link, no review
        akey = (norm(album_field), norm(artist))
        tkey = (norm(track), norm(artist))
        if norm(album_field) == norm(track) or self.is_single(akey):
            return None  # still a single: stays out of the album charts
        current = self.track_link.get(tkey)
        if current == akey:
            return None
        if current is not None:
            self.queue_review(
                "track_moved_album", track=track, artist=artist,
                album=album_field,
                detail="track already linked to %r; not relinked"
                       % self.albums.get(current, {}).get("album"))
            return None
        if self.is_known_album(akey):
            self.link_track(track, artist, album_field,
                            source="lastfm_album_field")
            return {"kind": "single_linked_to_album", "track": track,
                    "artist": artist, "album": album_field}
        resolved = self._resolve(akey, album_field, artist)
        if resolved:
            if resolved["type"] == "Single":
                return {"kind": "release_detected_single", "track": track,
                        "artist": artist, "album": album_field}
            self.link_track(track, artist, album_field,
                            source="metadata_detected",
                            release_date=resolved.get("release_date"))
            return {"kind": "single_linked_to_album", "track": track,
                    "artist": artist, "album": album_field,
                    "detected_type": resolved["type"]}
        # Unknown album name: plays count under that album field, but do not
        # link the track (and its pre-sale) until a human confirms.
        self.queue_review(
            "unknown_release", track=track, artist=artist, album=album_field,
            detail="album field not in registry; confirm type/release date "
                   "and link the track via overrides if it is an album")
        return None


    def _resolve(self, akey, album_field, artist):
        """Confident external metadata for an unknown/untyped release.

        Registers the release (source from the resolver) and records it in
        auto_releases for persistence. Ambiguous or failed lookups return
        None and the caller queues the case for a human. Overrides always
        win: resolution never touches a release that already has a type.
        """
        if not self.resolver:
            return None
        info = self.albums.get(akey)
        if info and info["type"]:
            return None
        if akey in self._resolve_seen:
            return self._resolve_seen[akey]
        try:
            found = self.resolver(clean_album_name(album_field), artist)
        except Exception:
            found = None
        if not found or found.get("type") not in ("Single", "EP", "Album"):
            self._resolve_seen[akey] = None
            return None
        self.add_release(artist, album_field, found["type"],
                         found.get("release_date"),
                         source=found.get("source", "metadata"))
        self.auto_releases.append(
            [artist, clean_album_name(album_field), found["type"],
             found.get("release_date"), found.get("source", "metadata")])
        self._resolve_seen[akey] = found
        return found

    def save_auto(self, path):
        """Merge auto_releases into the versioned auto registry file."""
        path = Path(path)
        existing = []
        if path.exists():
            data = json.loads(path.read_text(encoding="utf-8"))
            existing = data.get("releases", [])
        seen = {(norm(r[1]), norm(r[0])) for r in existing}
        for row in self.auto_releases:
            if (norm(row[1]), norm(row[0])) not in seen:
                existing.append(row)
                seen.add((norm(row[1]), norm(row[0])))
        path.parent.mkdir(parents=True, exist_ok=True)
        tmp = path.with_suffix(".tmp")
        tmp.write_text(json.dumps(
            {"format": "daegon-releases-auto/v1", "releases": existing},
            ensure_ascii=False, indent=1), encoding="utf-8")
        tmp.replace(path)
        return len(existing)


def seed_from_sheet_export(sheet_export_path, out_path):
    """Convert a local export of the Releases sheet tab ({header, rows})
    into the compact versioned seed. Duplicate (album, artist) keys keep
    the last row, matching how the sheet was read before. Only artist,
    album, type and release date are kept; genres are dropped."""
    data = json.loads(Path(sheet_export_path).read_text(encoding="utf-8"))
    rows = data.get("rows", []) if isinstance(data, dict) else data
    by_key = {}
    order = []
    for row in rows:
        if len(row) < 2 or not row[0] or not row[1]:
            continue
        artist, album = str(row[0]).strip(), str(row[1]).strip()
        rtype = str(row[2]).strip() if len(row) > 2 and row[2] else ""
        rdate = None
        if len(row) > 3 and row[3]:
            parsed = parse_date(str(row[3]).strip())
            rdate = parsed.isoformat() if parsed else None
        key = album_key(album, artist)
        if key not in by_key:
            order.append(key)
        by_key[key] = [artist, album, rtype, rdate]
    releases = [by_key[key] for key in order]
    payload = {"format": SEED_FORMAT,
               "seeded_from": "Releases sheet tab export",
               "releases": releases}
    Path(out_path).write_text(
        json.dumps(payload, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8")
    return len(releases)


def merge_review_queue(path, new_items):
    """Append new review items to the versioned queue file, de-duplicated.
    Returns the total number of items in the file."""
    path = Path(path)
    existing = []
    if path.exists():
        data = json.loads(path.read_text(encoding="utf-8"))
        existing = data.get("items", []) if isinstance(data, dict) else data
    seen = {(i.get("kind"), norm(i.get("track")), norm(i.get("artist")),
             norm(i.get("album"))) for i in existing}
    for item in new_items:
        marker = (item.get("kind"), norm(item.get("track")),
                  norm(item.get("artist")), norm(item.get("album")))
        if marker not in seen:
            seen.add(marker)
            existing.append(item)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps({"format": REVIEW_FORMAT, "items": existing},
                               ensure_ascii=False, indent=2),
                    encoding="utf-8")
    return len(existing)
