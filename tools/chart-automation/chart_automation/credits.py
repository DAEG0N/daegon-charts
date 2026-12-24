"""Artist credit parsing shared by the Artist 50 recalculation/generator.

Mirrors entryCreditRoles in assets/portal/shell.js: lead/co-lead credits are
split on commas, ampersands and "and"; featured credits come from the song
title; protected group names stay one entity.
"""
from __future__ import annotations

import re
import unicodedata

PROTECTED_NAMES = [
    "Christine and the Queens", "Elvira, Mistress of the Dark",
    "Tyler, The Creator", "Tyler, the Creator", "Secos & Molhados",
    "Selena Gomez & the Scene", "Macklemore & Ryan Lewis", "Jorge & Mateus",
    "Maiara & Maraisa", "Zé Neto & Cristiano", "Chitãozinho & Xororó",
    "Simon & Garfunkel", "Mumford & Sons", "Years & Years", "Jesse & Joy",
    "Thaeme & Thiago", "Maria Cecília & Rodolfo", "João Bosco & Vinícius",
    "Chico Science & Nação Zumbi", "Francisco, el Hombre",
    "Earth, Wind & Fire", "Pasek & Paul", "Bob Marley & The Wailers",
    "Francis and the Lights", "Nick Cave & the Bad Seeds", "Tegan and Sara",
    "The Mamas & the Papas", "Tones and I", "Olly Alexander (Years & Years)",
]


def credit_norm(value):
    text = unicodedata.normalize("NFD", str(value or ""))
    text = "".join(c for c in text if not unicodedata.combining(c))
    return re.sub(r"[^a-z0-9]+", " ", text.lower()).strip()


def split_credit_names(segment):
    text = re.sub(r",?\s*\bfeat\.?\s+", ", ", str(segment or ""),
                  flags=re.I)
    saved = []
    for name in PROTECTED_NAMES:
        at = text.lower().find(name.lower())
        if at >= 0:
            saved.append(text[at:at + len(name)])
            text = (text[:at] + "\x01%d\x02" % (len(saved) - 1)
                    + text[at + len(name):])
    names = []
    for part in re.split(r"\s*(?:,|&|\band\b)\s*", text, flags=re.I):
        part = re.sub(r"\x01(\d+)\x02",
                      lambda m: saved[int(m.group(1))], part)
        part = part.strip().rstrip(".").strip()
        if part and credit_norm(part):
            names.append(part)
    return names


def featured_artists_from_title(title):
    raw = str(title or "")
    segments = [m.group(1) for m in re.finditer(
        r"[\(\[]\s*(?:feat\.?|ft\.?|featuring|with)\s+([^\)\]]+)[\)\]]",
        raw, flags=re.I)]
    if not segments:
        trailing = (re.search(r"\bfeaturing\s+(.+)$", raw, flags=re.I)
                    or re.search(r";\s*feat\.?\s+(.+)$", raw, flags=re.I))
        if trailing:
            segments.append(trailing.group(1))
    seen, names = set(), []
    for segment in segments:
        for name in split_credit_names(segment):
            key = credit_norm(name)
            if key not in seen:
                seen.add(key)
                names.append(name)
    return names


def credited_artists(artist):
    raw = str(artist or "").strip()
    if not raw:
        return []
    return split_credit_names(raw) or [raw]


def entry_credit_roles(title, artist, kind="song"):
    """[(name, role)] with role lead|featured, de-duplicated by norm name."""
    roles, seen = [], set()
    for name in credited_artists(artist):
        key = credit_norm(name)
        if key and key not in seen:
            seen.add(key)
            roles.append((name, "lead"))
    if kind == "song":
        for name in featured_artists_from_title(title):
            key = credit_norm(name)
            if key and key not in seen:
                seen.add(key)
                roles.append((name, "featured"))
    return roles


def artist_points(songs, albums, radio):
    """Rank artists from the three source charts of one week.

    songs/albums/radio are iterables of (title, artist, value): Daegon 100
    points, Top 100 Albums units and Radio Songs audience. Lead/co-lead
    credits earn the full value, featured credits half (songs and radio);
    album composite credits earn full units each. Each component is
    normalized by the week's largest artist total and weighted
    55/35/10, for Artist Points on a 0-100 scale.

    Returns rows sorted by points desc, then songs/albums/radio component,
    then name: dicts with artist, points and the three components.
    """
    totals = {}

    def add(title, artist, value, field, kind):
        for name, role in entry_credit_roles(title, artist, kind):
            share = value * (0.5 if role == "featured" else 1.0)
            row = totals.setdefault(credit_norm(name), {
                "artist": name, "songs_raw": 0.0, "albums_raw": 0.0,
                "radio_raw": 0.0})
            row[field] += share

    for title, artist, value in songs:
        add(title, artist, float(value or 0), "songs_raw", "song")
    for title, artist, value in albums:
        add(title, artist, float(value or 0), "albums_raw", "album")
    for title, artist, value in radio:
        add(title, artist, float(value or 0), "radio_raw", "song")

    maxima = {field: max((r[field] for r in totals.values()), default=0.0)
              for field in ("songs_raw", "albums_raw", "radio_raw")}
    rows = []
    for row in totals.values():
        songs_pts = (55.0 * row["songs_raw"] / maxima["songs_raw"]
                     if maxima["songs_raw"] else 0.0)
        albums_pts = (35.0 * row["albums_raw"] / maxima["albums_raw"]
                      if maxima["albums_raw"] else 0.0)
        radio_pts = (10.0 * row["radio_raw"] / maxima["radio_raw"]
                     if maxima["radio_raw"] else 0.0)
        rows.append({
            "artist": row["artist"],
            "points": songs_pts + albums_pts + radio_pts,
            "songs_points": songs_pts,
            "albums_points": albums_pts,
            "radio_points": radio_pts,
        })
    rows.sort(key=lambda r: (-r["points"], -r["songs_points"],
                             -r["albums_points"], -r["radio_points"],
                             credit_norm(r["artist"])))
    return rows
