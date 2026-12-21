# Chart Beat editorial system

The eight weekly charts are sourced from the same published Google Sheets tabs as the public rankings. Reporting is written in English using date-bounded facts, not an LLM or external unsourced biography.

## Reporting model

Inspired by the editorial structure of weekly music-chart journalism: a newsworthy headline and deck, the chart date and leader, weekly metric and change, previous leader and career history, meaningful new peaks and debuts, major moves, archive records, simultaneous chart activity, and the remaining top ten. Actual scores and units come directly from the published chart data. All-time references mean the available Daegon archive beginning June 24, 2017. No claims about marketing, release-day causes, social-media virality, or external certifications are inferred.

History is accumulated in date order. A missing week breaks a consecutive run; a return is distinguished from a first archived appearance. Sparse historical editions are identified in the report. Recent editions must have all expected ranks, and all eight charts must share the latest date before publication. Earlier articles are regenerated if the source is revised.

## Automation

`node scripts/build-chart-beat.mjs` downloads the source exports and publishes a small latest-article manifest plus one independently loaded JSON archive per chart. Set `INPUT_DIR` to a directory containing the eight named CSVs for offline testing; set `OUTPUT_DIR` to alter output location. A source fingerprint avoids unnecessary generated changes.

The GitHub Actions workflow checks for complete data every 15 minutes, or can be triggered by the `charts-updated` repository dispatch or manual dispatch. It commits a complete set of articles atomically and requests a Pages rebuild; unchanged runs also check the production manifest and retry a stale deployment. GitHub scheduling and Pages/CDN latency may vary.

`node --test scripts/test-chart-beat.mjs` verifies parser locale handling, duplicate-rank rejection, all eight collections, historic boundaries, cross-chart evidence and distinct No. 1 behavior.
