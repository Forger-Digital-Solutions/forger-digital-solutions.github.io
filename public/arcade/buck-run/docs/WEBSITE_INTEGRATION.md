# Website integration and deployment

## Chosen integration method

The existing FDS website is an Astro static site (`astro.config.mjs`, `public/` copied verbatim into `dist/`). The safest, least invasive method is:

1. Build Buck Run as a self-contained static app with `base: '/arcade/buck-run/'`.
2. Copy the contents of `arcade/buck-run/dist/` into the site's `public/arcade/buck-run/` folder.
3. Let the normal Astro build publish it at `https://forgerdigitalsolutions.com/arcade/buck-run/`.

The integration now includes an FDS homepage spotlight, an `/arcade/` landing page, and Buck Run links inside the Products navigation menu. The game remains a static app under `/arcade/buck-run/`; the site does not embed unrelated corporate content around its play surface. The spotlight and arcade page use the game's own menu artwork.

## What was verified

- `npm ci --ignore-scripts` in the repository root: exit 0.
- Astro check: **0 errors, 0 warnings, 3 hints** in existing site source.
- Astro build in the repository root: **exit 0**, 72 pages built.
- `dist/arcade/buck-run/` contains `index.html`, `assets/`, `press/`, icons, `og-image.png` and `site.webmanifest`.
- `node scripts/check-internal-links.mjs`: **exit 0**, 8,582 internal links checked across 74 pages, 0 broken.
- Root Vitest suite: **68 files / 1,091 tests passed**.
- `node scripts/buck-run-site-qa.mjs`: **pass**; rendered the homepage spotlight, `/arcade/` artwork and mobile page, and the static game route. No page errors or mobile horizontal overflow.
- Serving `dist/` with `vite preview` returns HTTP 200 for `/arcade/buck-run/`, `/arcade/buck-run/og-image.png` and `/arcade/buck-run/site.webmanifest`.
- Serving the root Astro build with `astro preview` (local port 4321) returned HTTP 200 with the correct content types for `/`, `/arcade/buck-run/`, the hashed app JS, `/arcade/buck-run/press/`, `/arcade/buck-run/press/screenshots/menu-desktop.png`, `/arcade/buck-run/docs/FINAL_DEVELOPMENT_REPORT.md`, `/arcade/buck-run/docs/ASSET_LICENSES.md`, `/arcade/buck-run/site.webmanifest`, `/arcade/buck-run/og-image.png` and `/arcade/buck-run/favicon.svg`. The game page title resolved to “Buck Run: Open Season — Free Browser Arcade Game | Forger Digital Solutions”.

## Current file map

| Path | Purpose |
| --- | --- |
| `arcade/buck-run/` | Game source, tests, docs, screenshots, tooling |
| `arcade/buck-run/dist/` | Production build of the game (not committed; `.gitignore`) |
| `public/arcade/buck-run/` | Static build consumed by Astro; contains `index.html`, `assets/`, `press/`, `docs/`, icons, manifest, key art and mobile backdrop |
| `src/pages/arcade/index.astro` | FDS arcade landing page featuring Buck Run |
| `src/components/BuckRunSpotlight.astro` | Homepage artwork, short game description and Play Free link |
| `dist/arcade/buck-run/` | Astro build output after `npm run build` (not committed) |

## Updating the published copy

After any game change:

```bash
cd arcade/buck-run
npm run check && npm test && npm run build
cd ../..
# Replace only the generated payload mirror public/arcade/buck-run/
# with the contents of arcade/buck-run/dist/.
# Windows/PowerShell equivalent used for this release:
#   robocopy arcade\buck-run\dist public\arcade\buck-run /MIR
npm run build                      # Astro site build
node scripts/check-internal-links.mjs
node scripts/buck-run-site-qa.mjs
```

Do not copy `arcade/buck-run/dist/__asset-*.html` (they are not produced by the current build; they were temporary render sheets used to make the PNG icons/OG image).

## URLs

- Game: `https://forgerdigitalsolutions.com/arcade/buck-run/`
- Press & sponsor kit: `https://forgerdigitalsolutions.com/arcade/buck-run/press/`
- Linked documents: `.../arcade/buck-run/docs/FINAL_DEVELOPMENT_REPORT.md` and `.../docs/ASSET_LICENSES.md`

The `<link rel="canonical">` and Open Graph URLs in `index.html` are absolute and point to `https://forgerdigitalsolutions.com/arcade/buck-run/`. Update them if the game moves to another domain or path. If the site is served without trailing-slash normalisation, configure a redirect from `/arcade/buck-run` to `/arcade/buck-run/` (the asset paths are absolute under `/arcade/buck-run/`, so the page itself works at either URL).

## SEO and social

- `<title>`: “Buck Run: Open Season — Free Browser Arcade Game | Forger Digital Solutions”
- Meta description, author, robots, theme colour.
- Open Graph and Twitter Card tags with a 1200×630 `og-image.png`.
- JSON-LD `VideoGame` structured data with free offer, publisher and version.
- Favicon SVG + 32×32 PNG, Apple touch icon, 192/512 PNG icons and a web manifest.
- Clear link back to `https://forgerdigitalsolutions.com/` in the brand bar, the menu footer and the press page.
- The press page is linked from the main menu footer (`press/`).

## Analytics hand-off

`src/game/analytics.ts` stores aggregate, non-personal counters in `localStorage` under `buck-run:analytics:v1` and optionally forwards sanitised events to `window.fdsBuckRunAnalytics`.

An adapter must implement:

```ts
interface AnalyticsAdapter {
  track(event: string, properties: Record<string, string | number | boolean>): void;
}
```

- Only allowlisted events are sent: `game_start`, `session_complete`, `daily_start`, `achievement_unlocked`, `gameplay_error`.
- Properties are allowlisted and coarse: `mode`, `device` (`mobile` / `tablet` / `desktop`), `duration_ms`, `score`, `achievement_id`, `error_kind`.
- Global Privacy Control (`navigator.globalPrivacyControl`) and Do Not Track (`navigator.doNotTrack`) suppress the hand-off.
- **No adapter is connected today.** Local numbers are shown in Settings and are not website traffic. Connecting a provider requires an owner decision; see `docs/FINAL_DEVELOPMENT_REPORT.md`.

## Hosting notes and checklist

- [ ] Owner approval to publish (required before any deploy or push).
- [ ] Confirm URL (`/arcade/buck-run/`) and whether the press page should be indexed.
- [ ] Choose/approve an analytics provider, or keep analytics local-only. If an adapter is added, update the privacy notice and cookie/consent handling on the main site.
- [ ] Deploy via the site's existing workflow (no DNS, domain or hosting changes were made here).
- [ ] After deploy, verify over HTTPS: game loads, canvas renders, keyboard and touch input, Daily Challenge, `/press/`, `og-image.png`, icons, `site.webmanifest` (HTTP 200), no console errors, and a share preview.
- [ ] Run `npm run test:e2e` against the deployed URL with `BUCK_RUN_TEST_URL=https://forgerdigitalsolutions.com/arcade/buck-run/` from a machine with Playwright browsers installed.
- [x] Add the arcade to the Products navigation and the homepage feature.
- [ ] Consider adding a direct top-level Arcade navigation item if the owner prefers it; the current menu already links to `/arcade/` and `/arcade/buck-run/` from Products.

## Standalone hosting

The game can be hosted without Astro. Build with `BUCK_RUN_BASE=./ npm run build` for relative asset paths, or keep the default base and serve `dist/` at `/arcade/buck-run/`. It needs only static file hosting: no server runtime, environment variables, database or external services.
