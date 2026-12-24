"""Command line interface.

  python3 -m chart_automation collect [--chart-date YYYY-MM-DD] [--dry-run]
  python3 -m chart_automation generate --chart-date YYYY-MM-DD [--dry-run]
  python3 -m chart_automation building
  python3 -m chart_automation validate --file data/charts/YYYY-MM-DD.json
  python3 -m chart_automation seed-releases --from Releases.json
  python3 -m chart_automation releases

Defaults assume the repo layout: this package lives in
tools/chart-automation/, frozen history in ../../data/charts/, the
building chart in ../../building/building.json. Every path is
overridable. Nothing here commits or publishes; that is the workflow's
job. The Last.fm key is read only from LASTFM_API_KEY.
"""
from __future__ import annotations

import argparse
import json
import sys
from datetime import datetime, time, timedelta
from pathlib import Path

from .aggregate import ScrobbleAggregates
from .collector import (DEFAULT_USER, CollectorError, LastFmCollector,
                        api_key_from_env, collect_to_store)
from .generate import (GenerationError, generate_building,
                       generate_official_week, validate_charts)
from .history import load_history, update_manifest
from .releases import (ReleaseRegistry, merge_review_queue,
                       seed_from_sheet_export)
from .rules import STREAMING_DAYS, TZ, parse_date, window_timestamps

PACKAGE_ROOT = Path(__file__).resolve().parent.parent
REPO_ROOT = PACKAGE_ROOT.parent.parent
DEFAULTS = {
    "releases": PACKAGE_ROOT / "data" / "releases.json",
    "overrides": PACKAGE_ROOT / "data" / "releases_overrides.json",
    "review_queue": PACKAGE_ROOT / "data" / "review_queue.json",
    "store": PACKAGE_ROOT / "data" / "scrobble_aggregates.json",
    "history_dir": REPO_ROOT / "data" / "charts",
    "building_out": REPO_ROOT / "building" / "building.json",
}


def _registry(args):
    return ReleaseRegistry.from_files(args.releases, args.overrides)


def _write_json(path, payload):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(path.suffix + ".tmp")
    tmp.write_text(json.dumps(payload, ensure_ascii=False, indent=2),
                   encoding="utf-8")
    tmp.replace(path)
    return path


def _parse_moment(value):
    moment = datetime.fromisoformat(value)
    if moment.tzinfo is None:
        moment = moment.replace(tzinfo=TZ)
    return moment


def cmd_collect(args):
    key = api_key_from_env()  # fails clearly, writes nothing, without key
    if args.chart_date:
        chart_date = parse_date(args.chart_date)
        from_ts, to_ts = window_timestamps(
            chart_date, days=STREAMING_DAYS + args.lookback_days)
    elif args.from_ and args.to:
        from_ts = int(_parse_moment(args.from_).timestamp())
        to_ts = int(_parse_moment(args.to).timestamp())
    else:
        now = datetime.now(TZ)
        to_ts = int(now.timestamp())
        from_ts = int((now - timedelta(
            days=STREAMING_DAYS + args.lookback_days)).timestamp())
    collector = LastFmCollector(key, user=args.user,
                                max_pages=args.max_pages,
                                max_retries=args.max_retries)
    summary = collect_to_store(collector, from_ts, to_ts, args.store,
                               dry_run=args.dry_run,
                               dry_run_path=args.out)
    print(json.dumps(summary, ensure_ascii=False))
    if args.dry_run:
        print("dry-run: store untouched, nothing committed")
    return 0


def cmd_generate(args):
    chart_date = parse_date(args.chart_date)
    aggregates = ScrobbleAggregates.from_file(args.aggregates)
    registry = _registry(args)
    history = load_history(args.history_dir)
    payload, state_after = generate_official_week(
        chart_date, aggregates, registry, history,
        allow_partial=args.allow_partial, force_repeat=args.force)
    out_dir = Path(args.out_dir) if args.out_dir else (
        PACKAGE_ROOT / "out" if args.dry_run
        else Path(args.history_dir) / "generated")
    week_path = out_dir / ("%s.json" % chart_date.isoformat())
    if week_path.exists() and not args.force and not args.dry_run:
        raise GenerationError(
            "%s already exists; refusing to overwrite a generated week "
            "(--force to reproduce)" % week_path)
    _write_json(week_path, payload)
    if args.dry_run:
        _write_json(out_dir / "review_queue.preview.json",
                    {"items": registry.review_queue})
        print("dry-run: wrote %s; manifest and review queue untouched, "
              "nothing committed" % week_path)
    else:
        try:
            week_ref = str(week_path.relative_to(
                Path(args.history_dir).resolve()))
        except ValueError:
            week_ref = week_path.name
        update_manifest(args.history_dir, chart_date, week_ref, state_after)
        total = merge_review_queue(args.review_queue, registry.review_queue)
        print("wrote %s; manifest updated; review queue has %d item(s)"
              % (week_path, total))
    for warning in payload["warnings"]:
        print("warning: %s" % warning)
    top = payload["charts"]["daegon_100"][0]
    print("Daegon 100 #1: %s - %s (%s points)"
          % (top["artist"], top["song"], top["points"]))
    return 0


def cmd_building(args):
    aggregates = ScrobbleAggregates.from_file(args.aggregates)
    registry = _registry(args)
    history = load_history(args.history_dir)
    now = _parse_moment(args.now) if args.now else None
    payload = generate_building(aggregates, registry, history, now=now)
    out = Path(args.out) if args.out else (
        PACKAGE_ROOT / "out" / "building.json" if args.dry_run
        else DEFAULTS["building_out"])
    _write_json(out, payload)
    print("wrote provisional building chart for %s to %s "
          "(progress %.0f%%, closes %s)"
          % (payload["chart_date"], out, payload["progress"] * 100,
             payload["tracking_window"]["close_at"]))
    for warning in payload["warnings"]:
        print("warning: %s" % warning)
    return 0


def cmd_validate(args):
    payload = json.loads(Path(args.file).read_text(encoding="utf-8"))
    charts = payload.get("charts")
    if not isinstance(charts, dict):
        raise GenerationError("%s has no 'charts' object" % args.file)
    validate_charts(charts,
                    provisional=payload.get("status") == "provisional")
    print("%s OK: %s" % (args.file,
                         {k: len(v) for k, v in charts.items()}))
    return 0


def cmd_seed_releases(args):
    count = seed_from_sheet_export(args.from_, args.out)
    print("seeded %d releases into %s" % (count, args.out))
    return 0


def cmd_releases(args):
    registry = _registry(args)
    by_type = {}
    for info in registry.albums.values():
        by_type[info["type"] or "(unknown)"] = \
            by_type.get(info["type"] or "(unknown)", 0) + 1
    queue_items = 0
    if Path(args.review_queue).exists():
        data = json.loads(Path(args.review_queue).read_text(encoding="utf-8"))
        queue_items = len(data.get("items", []))
    print(json.dumps({"releases": len(registry.albums), "by_type": by_type,
                      "track_links": len(registry.track_link),
                      "review_queue_items": queue_items},
                     ensure_ascii=False))
    return 0


def build_parser():
    parser = argparse.ArgumentParser(prog="chart_automation")
    sub = parser.add_subparsers(dest="command", required=True)

    def common(p):
        p.add_argument("--releases", default=str(DEFAULTS["releases"]))
        p.add_argument("--overrides", default=str(DEFAULTS["overrides"]))
        p.add_argument("--review-queue",
                       default=str(DEFAULTS["review_queue"]))
        p.add_argument("--history-dir", default=str(DEFAULTS["history_dir"]))

    p = sub.add_parser("collect", help="collect Last.fm scrobble aggregates")
    p.add_argument("--user", default=DEFAULT_USER)
    p.add_argument("--chart-date", help="Saturday chart date; collects the "
                                        "28-day streaming window ending at "
                                        "the Thursday close")
    p.add_argument("--from", dest="from_", help="ISO start (with --to)")
    p.add_argument("--to", help="ISO end, exclusive (with --from)")
    p.add_argument("--lookback-days", type=int, default=0,
                   help="extra days before the window (pre-sale seeding)")
    p.add_argument("--store", default=str(DEFAULTS["store"]))
    p.add_argument("--out", help="dry-run preview path")
    p.add_argument("--dry-run", action="store_true")
    p.add_argument("--max-pages", type=int, default=500)
    p.add_argument("--max-retries", type=int, default=3)
    p.set_defaults(func=cmd_collect)

    p = sub.add_parser("generate", help="generate one official week")
    common(p)
    p.add_argument("--chart-date", required=True,
                   help="Saturday chart date, YYYY-MM-DD")
    p.add_argument("--aggregates", default=str(DEFAULTS["store"]))
    p.add_argument("--out-dir")
    p.add_argument("--dry-run", action="store_true",
                   help="write to ./out, do not touch manifest/review queue")
    p.add_argument("--allow-partial", action="store_true",
                   help="allow aggregates that do not cover the close")
    p.add_argument("--force", action="store_true",
                   help="reproduce an existing week (scratch use only)")
    p.set_defaults(func=cmd_generate)

    p = sub.add_parser("building", help="generate the provisional chart")
    common(p)
    p.add_argument("--aggregates", default=str(DEFAULTS["store"]))
    p.add_argument("--out")
    p.add_argument("--now", help="ISO moment to build as-of (testing)")
    p.add_argument("--dry-run", action="store_true")
    p.set_defaults(func=cmd_building)

    p = sub.add_parser("validate", help="validate a generated week file")
    p.add_argument("--file", required=True)
    p.set_defaults(func=cmd_validate)

    p = sub.add_parser("seed-releases",
                       help="seed data/releases.json from a sheet export")
    p.add_argument("--from", dest="from_", required=True)
    p.add_argument("--out", default=str(DEFAULTS["releases"]))
    p.set_defaults(func=cmd_seed_releases)

    p = sub.add_parser("releases", help="registry summary")
    common(p)
    p.set_defaults(func=cmd_releases)
    return parser


def main(argv=None):
    args = build_parser().parse_args(argv)
    try:
        return args.func(args)
    except (GenerationError, CollectorError, ValueError) as exc:
        print("error: %s" % exc, file=sys.stderr)
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
