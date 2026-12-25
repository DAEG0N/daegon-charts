#!/usr/bin/env python3
"""Workflow-facing CLI for Daegon chart automation (dormant infrastructure).

Subcommands used by .github/workflows/chart-building.yml and
chart-weekly-close.yml:
  building --output data/charts/building.json [--dry-run]
  close --chart-date YYYY-MM-DD --output-dir data/charts [--dry-run]
  validate --path data/charts/building.json
  validate --chart-date YYYY-MM-DD --output-dir data/charts

Collects Last.fm scrobble aggregates (key only from LASTFM_API_KEY),
generates with the chart_automation package and writes only inside
data/charts/. Radio and Daegon 100 use the original Apps Script rules;
see chart_automation/radio.py and chart_automation/generate.py.
Nothing here commits; the workflows own committing.
"""
from __future__ import annotations

import argparse
import json
import os
import sys
from datetime import datetime, timedelta
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from chart_automation.aggregate import ScrobbleAggregates
from chart_automation.collector import (CollectorError, LastFmCollector,
                                        api_key_from_env, collect_to_store)
from chart_automation.generate import (GenerationError, generate_building,
                                       generate_official_week, validate_charts)
from chart_automation.history import load_history, update_manifest
from chart_automation.metadata import lookup_release
from chart_automation.releases import ReleaseRegistry, merge_review_queue
from chart_automation.rules import STREAMING_DAYS, TZ, parse_date

ROOT = Path(__file__).resolve().parent
REPO = ROOT.parent.parent
DATA = REPO / "data" / "charts"
STORE = DATA / "aggregates.json"
REVIEW_QUEUE = ROOT / "data" / "review_queue.json"
AUTO_RELEASES = ROOT / "data" / "releases_auto.json"
FIRST_AUTOMATIC = "2027-01-02"
CHART_TITLES = {
    "daegon_100": "Daegon 100", "top_100_albums": "Top 100 Albums",
    "artist_50": "Artist 50", "streaming_songs": "Streaming Songs",
    "digital_songs_sales": "Digital Songs Sales",
    "radio_songs": "Radio Songs",
    "top_streaming_albums": "Top Streaming Albums",
    "top_album_sales": "Top Album Sales",
}


def _registry():
    registry = ReleaseRegistry.from_files(
        ROOT / "data" / "releases.json",
        ROOT / "data" / "releases_overrides.json",
        auto_path=AUTO_RELEASES)
    # Unknown/untyped releases resolve via iTunes metadata; ambiguous
    # cases stay in the review queue. Overrides always win.
    registry.resolver = lookup_release
    return registry


def _write(path, payload):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(path.suffix + ".tmp")
    tmp.write_text(json.dumps(payload, ensure_ascii=False, indent=2),
                   encoding="utf-8")
    tmp.replace(path)


def _collect(chart_date=None, dry_run=False):
    """Collect aggregates; long lookback only when the store is new, so
    pre-sale accumulation is seeded once and then kept incrementally."""
    key = api_key_from_env()  # clear failure, writes nothing, without key
    user = os.environ.get("LASTFM_USER", "dantaswt")
    now = datetime.now(TZ)
    end = now
    if chart_date:
        end = datetime.combine(chart_date - timedelta(days=1),
                               datetime.max.time(), tzinfo=TZ)
    lookback = 400 if not STORE.exists() else STREAMING_DAYS + 7
    start = end - timedelta(days=lookback)
    collector = LastFmCollector(key, user=user)
    summary = collect_to_store(
        collector, int(start.timestamp()), int(end.timestamp()), STORE,
        dry_run=dry_run,
        dry_run_path=DATA / "aggregates.dry-run.json" if dry_run else None)
    print(json.dumps(summary, ensure_ascii=False))
    store_path = (DATA / "aggregates.dry-run.json") if dry_run else STORE
    return ScrobbleAggregates.from_file(store_path)


def _normalize_building(payload):
    """Adapt the generator payload to the /building/ page contract."""
    charts = []
    for slug, rows in payload["charts"].items():
        entries = []
        for row in rows:
            lw = row.get("lw")
            entries.append({
                "position": row["rank"],
                "title": row.get("song") or row.get("album") or row.get("artist"),
                "artist": row.get("artist"),
                "album": row.get("album"),
                "last_week": lw,
                "movement": (lw - row["rank"]) if isinstance(lw, int) else None,
                "peak": row.get("peak"), "weeks": row.get("weeks"),
                "weeks_at_1": row.get("weeks_at_1"),
                "components": {
                    "sales": int(round(row.get("sales", 0) * 1000)),
                    "streams": int(round(row.get("streams",
                                                 row.get("streaming", 0)) * 1000)),
                    "airplay": int(round(row.get("airplay",
                                                 row.get("audience", 0)) * 1000)),
                },
                "points": row.get("points"), "units": row.get("units"),
            })
        charts.append({"chart": slug.replace("_", "-"),
                       "title": CHART_TITLES.get(slug, slug),
                       "entries": entries})
    window = payload["tracking_window"]
    return {
        "format_version": 1, "status": "provisional", "provisional": True,
        "note": "Provisional building chart; positions and components are "
                "partial until the Thursday close. Radio uses the "
                "original Apps Script stock-pool rule on partial sales.",
        "chart_date": payload["chart_date"],
        "tracking_window": {"start": window["start"], "end": window["close"],
                            "rule": "sexta a quinta, publica no sabado"},
        "closes_at": window["close_at"],
        "publishes_on": payload["chart_date"],
        "first_automatic_date": FIRST_AUTOMATIC,
        "generated_at": payload["generated_at"],
        "progress": payload["progress"],
        "radio_spins_model": payload["radio_spins_model"],
        "warnings": payload["warnings"],
        "charts": charts,
    }


def cmd_building(args):
    aggregates = _collect(dry_run=args.dry_run)
    registry = _registry()
    payload = generate_building(aggregates, registry, load_history(DATA))
    if not args.dry_run and registry.auto_releases:
        registry.save_auto(AUTO_RELEASES)
    out = Path(args.output)
    _write(out, _normalize_building(payload))
    print("wrote provisional building chart for %s to %s"
          % (payload["chart_date"], out))
    return 0


def cmd_close(args):
    chart_date = parse_date(args.chart_date)
    if chart_date.isoformat() < FIRST_AUTOMATIC:
        raise GenerationError(
            "refusing official week before %s" % FIRST_AUTOMATIC)
    aggregates = _collect(chart_date=chart_date, dry_run=args.dry_run)
    registry = _registry()
    payload, state_after = generate_official_week(
        chart_date, aggregates, registry, load_history(DATA))
    out_dir = Path(args.output_dir)
    week_path = out_dir / "generated" / ("%s.json" % chart_date.isoformat())
    if week_path.exists() and not args.dry_run:
        print("%s already exists; week already closed, nothing to do"
              % week_path)
        return 0
    _write(week_path, payload)
    if not args.dry_run:
        update_manifest(DATA, chart_date,
                        "generated/%s.json" % chart_date.isoformat(),
                        state_after)
        merge_review_queue(REVIEW_QUEUE, registry.review_queue)
        if registry.auto_releases:
            registry.save_auto(AUTO_RELEASES)
    print("wrote official week %s to %s%s"
          % (chart_date, week_path, " (dry-run)" if args.dry_run else ""))
    return 0


def cmd_validate(args):
    if args.chart_date:
        path = (Path(args.output_dir) / "generated"
                / ("%s.json" % args.chart_date))
    else:
        path = Path(args.path)
    payload = json.loads(path.read_text(encoding="utf-8"))
    charts = payload.get("charts")
    if isinstance(charts, dict):
        validate_charts(charts,
                        provisional=payload.get("status") == "provisional")
        print("%s OK: %s" % (path, {k: len(v) for k, v in charts.items()}))
        return 0
    if isinstance(charts, list) and charts:
        total = 0
        for chart in charts:
            entries = chart.get("entries") or []
            ranks = [e.get("position") or e.get("rank") for e in entries]
            if ranks != list(range(1, len(ranks) + 1)):
                raise GenerationError("ranks not sequential in %s" % path)
            total += len(entries)
        if payload.get("provisional") is not True and \
                payload.get("status") not in ("provisional",
                                              "example_provisional"):
            raise GenerationError("building payload must be provisional")
        print("%s OK: %d chart(s), %d entries" % (path, len(charts), total))
        return 0
    raise GenerationError("%s has no usable 'charts'" % path)


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest="command", required=True)
    p = sub.add_parser("building")
    p.add_argument("--output", default=str(DATA / "building.json"))
    p.add_argument("--dry-run", action="store_true")
    p.set_defaults(func=cmd_building)
    p = sub.add_parser("close")
    p.add_argument("--chart-date", required=True)
    p.add_argument("--output-dir", default=str(DATA))
    p.add_argument("--dry-run", action="store_true")
    p.set_defaults(func=cmd_close)
    p = sub.add_parser("validate")
    p.add_argument("--path")
    p.add_argument("--chart-date")
    p.add_argument("--output-dir", default=str(DATA))
    p.set_defaults(func=cmd_validate)
    args = parser.parse_args(argv)
    try:
        return args.func(args)
    except (CollectorError, GenerationError, FileNotFoundError) as exc:
        print("error: %s" % exc, file=sys.stderr)
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
