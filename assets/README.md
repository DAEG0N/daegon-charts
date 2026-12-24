# Shared chart app assets

The chart application used to be copied inline into 49 HTML pages (about
230 KB each). It now lives here, once:

- `chart-app-base.css` — shared styles that must load **before** the portal styles in `portal/`.
- `chart-app.css` — shared styles that must load **after** the portal styles in `portal/`
  (original cascade order preserved; the two files exist because the inline
  blocks sat on both sides of the portal stylesheet).
- `chart-app.js` — the shared chart application. Classic synchronous script,
  loaded at the end of `<body>` right before the portal modules in `portal/`, which depend on
  its top-level globals. Do not convert it to a module, `defer` or `async`,
  and do not include it twice on a page.
- `static-pages.css` — shared styles for about/contact/methodology/privacy/terms.

## Per-page configuration

Each app page selects its historical behavior with `data-*` attributes on the
`chart-app.js` tag:

- `data-profile`: `modern` (home, chart-beat) or `legacy` (the other 47).
  Covers historical archive suspension, CSV cache mode, artwork hydration,
  motion-aware loading and routing ownership.
- `data-credit-mode`: `apple`, `explicit-apple` or `explicit-only`.
- `data-artist-art`: `square-deezer` or `round-generic`.
- `data-chart-image-ghost`: `wide` or `offset`.

These preserve the exact behavior each page had when the code was inline,
including the SPA carryover (behavior follows the entry page). Unifying all
pages onto one profile is a separate product decision.

Small inline pieces intentionally remain per page: the theme boot script in
`<head>` (avoids a theme flash), JSON-LD, the motion/artwork boot and lazy
image-library loader on home and chart-beat, the `daegon-motion-v1` style on
those two pages, an `.exact-chart-card` override on those two pages, and
about-only rules in `about.html`.

## Making a change

1. Edit the file here, once.
2. Bump the `?v=` version on every reference to the changed file
   (49 pages for chart-app assets, 5 for static-pages.css), so browsers and
   the CDN do not serve a stale copy with new HTML.
3. Publish the asset first, then the pages, in batches if needed. Never ship
   a page that references an asset version that is not published yet.

## Reverting

Each migration batch is a normal commit on `main`. Revert the page batches
first, then the asset batch, or restore the previous `?v=` references; the
inline originals remain in Git history before the extraction commits.

## Performance & accessibility pass (2026-12-24)

- Inter and html-to-image load on demand when generating a chart image,
  not on first paint. Daegon Grotesk keeps `font-display: swap` from
  `chart-app-base.css`; do not re-add a second `@font-face` without it.
- Skip link, visible focus, pressed/expanded states, Escape closing menus
  with focus return, labelled icon buttons and chart movement, and
  44px touch targets on coarse pointers live in the shared CSS/JS.
  Keep new controls on the same pattern.
- Reference counts after the Awards pages: 63 app pages, 5 static pages.

## Portal modules (2026-12-24)

`/portal.js` and `/portal.css` were split into area modules under
`portal/` (core, shell, home, entity, period, chart-beat, awards,
discover, router, motion), loaded as classic scripts and stylesheets in
the original order. See `portal/README.md` for the map, the reasoning,
how to change a module and how to revert. The old monolith files remain
only for cached pages during the transition; do not edit them.
