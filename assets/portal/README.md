# Portal modules

The portal used to be two monoliths: `/portal.js` (330 KB, 4,137 lines)
and `/portal.css` (187 KB, 5,241 lines). On 2026-12-24 they were split
into the modules below **without changing behavior**: the module bodies
concatenated in load order are byte-identical to the originals (the only
edit was removing the outer IIFE wrapper from the JS, plus a header
comment and `'use strict';` per file).

## Why classic scripts in order, not ES modules or lazy loading

- The portal is a single-page app: from home a visitor can navigate to
  Awards, GOAT, Stats or Chart Beat without a page load, so every area
  is needed in the same session. Lazy-loading per route would add a
  loader, failure modes and navigation flashes for little gain.
- ES modules would require declaring hundreds of imports/exports across
  areas that freely call each other, a large risky rewrite.
- Classic scripts loaded in the original order keep the exact execution
  and cascade order. Top-level `const`/`let`/`function` names are shared
  across the modules (259 names, no collisions with `chart-app.js`,
  which must still load first because the portal uses its globals).
- Trade-off, honestly: same total bytes, more requests on first load
  (13 JS + 9 CSS instead of 1 + 1), all cacheable across pages. The win
  is maintainability: edit one area, review one file.

Do not add `defer` or `async`, do not reorder, and do not include a
module twice. `router.js` boots the portal, so it loads last among the
portal modules; `motion.js` is a self-contained IIFE after it.

## JavaScript modules (load order)

| File | Area |
|---|---|
| `core.js` | Routes, artwork resolvers, config, formatting, CSV loading |
| `shell.js` | Layout shell, skeletons, metadata, sidebar, images, credits, aggregates |
| `home.js` | Home and catalog routes (songs, albums, artists) |
| `entity.js` | Song, album and artist detail routes |
| `period-data.js` | Year-end and GOAT data computation |
| `period-ui.js` | Period UI helpers, genre browsers, 2026 promo |
| `indexes.js` | Year-end/decade/GOAT indexes, number ones, stats |
| `period-detail.js` | Period detail routes |
| `chart-beat.js` | Chart Beat editorial |
| `awards.js` | Daegon Awards |
| `discover.js` | Chart Battle and search |
| `router.js` | Route dispatch, navigation, boot |
| `motion.js` | Daegon Motion (reveal, FLIP, indicators, counters) |

## CSS modules (load order is cascade order)

| File | Area |
|---|---|
| `core.css` | Base layout, home, catalog, reference cards |
| `responsive.css` | Global and responsive overrides |
| `period.css` | Year-end, decade-end, GOAT, records |
| `detail.css` | Exact period, entity detail, editorial |
| `parity.css` | Route isolation and parity overrides |
| `awards.css` | Awards base layout |
| `chart-beat.css` | Chart Beat, GOAT cards, date picker |
| `awards-edition.css` | Awards main edition (after chart-beat, as in the original cascade) |
| `motion.css` | Motion, focus, reduced motion, accessibility pass |

The CSS layers are historical: later files override earlier ones on
purpose. Moving a rule between files can change the cascade; when in
doubt, edit the rule where it lives.

## Making a change

1. Edit the module for the area, once.
2. Bump the `?v=` version on every portal reference (68 pages carry the
   CSS links, 63 carry the JS scripts), so browsers and the CDN do not
   serve a stale module with new HTML.
3. Publish the modules first, then the pages, in batches if needed.
   Never ship a page referencing a module version not yet published.

## Adding a module

Create the file here, add its tag to every page in the correct position
in the order above, and document it in this map. New top-level names
must not collide with existing portal or `chart-app.js` names.

## Legacy files

`/portal.js` and `/portal.css` remain in the repository only so pages
cached from before the split keep working during the transition. Do not
edit them; they can be deleted in a later cleanup once old caches expire.

## Reverting

Each batch is a normal commit on `main`. Revert the page batches first,
then the module batch, or restore the previous single
`/portal.css` + `/portal.js` references; the monoliths are still in the
repository and in Git history.
