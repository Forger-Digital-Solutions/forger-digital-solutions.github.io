# Buck Run: Open Season

*It's hunting season. You're the target.*

An original browser arcade game by **Forger Digital Solutions**. You play the buck: cross country roads and interstates, outsmart three hunter archetypes, ride logs through streams, grab acorns and trigger **Buck Fever**. Built with Phaser 3, TypeScript and Vite. No backend, no accounts, no ads, no paid services, no third-party game assets.

- Proposed public URL: `https://forgerdigitalsolutions.com/arcade/buck-run/`
- Version: `1.0.0`
- Press & sponsor kit: `public/press/index.html` (built to `press/index.html`)

## Quick start

```bash
cd arcade/buck-run
npm ci                 # install from the lockfile
npm run dev            # http://localhost:5173/arcade/buck-run/
npm run check          # TypeScript strict type-check (src + tests)
npm test               # Vitest unit tests (90 tests)
npm run build          # type-check + production build to dist/
npm run preview        # serve dist/ at http://localhost:4173/arcade/buck-run/
npm run test:e2e       # Playwright browser tests (see docs/TESTING.md)
npm run art            # regenerate OG image / icons (needs a working Chromium)
```

`BUCK_RUN_BASE=./ npm run build` builds with relative asset paths for a standalone host outside `/arcade/buck-run/`.

## Controls

| Action | Desktop | Touch |
| --- | --- | --- |
| Hop one cell | Arrow keys or `W A S D` | D-pad or swipe on the play field |
| Dodge two cells (2.0 s cooldown) | `Shift` or `Space` | DODGE button |
| Buck Fever (when meter is full) | `F` or `E` | FEVER button |
| Pause / resume | `P` or `Esc` | Pause button in the HUD |
| Menus | `Tab`, `Enter`, `Esc` | Tap |

## Project layout

```
arcade/buck-run/
├── index.html                 HTML shell, SEO/OG metadata, loading screen, HUD, touch controls
├── public/                    favicon, icons, web manifest, OG image, press kit
├── src/
│   ├── main.ts                app state machine, menus, HUD sync, input, run lifecycle
│   ├── styles.css             full responsive UI and overlay styling
│   ├── ui/                    inline SVG icons and HTML templates
│   └── game/
│       ├── engine.ts          pure deterministic GameEngine (rules, collisions, AI, scoring)
│       ├── world.ts           seeded endless Backwoods Crossing generator
│       ├── hunters.ts         three hunter archetypes and fairness helpers
│       ├── traffic.ts         vehicle specs and lane motion
│       ├── fever.ts           Buck Fever energy and activation rules
│       ├── scoring.ts         score values and chunk bonuses
│       ├── achievements.ts    12 achievements and 5 cosmetic bucks
│       ├── daily.ts           UTC daily seed
│       ├── difficulty.ts      difficulty tiers
│       ├── rng.ts             seeded PRNG
│       ├── stats.ts           per-run stats shape
│       ├── storage.ts         versioned localStorage save with fallback
│       ├── analytics.ts       privacy-first local analytics + optional adapter
│       ├── audio.ts           Web Audio synthesized music and effects
│       ├── scene.ts           Phaser BootScene and GameScene (rendering and effects only)
│       ├── textures.ts        boot-time texture generation
│       └── art/               original procedural art (buck, vehicles, world, helpers)
├── tests/                     Vitest unit tests (core, world, engine)
├── tests/e2e/game.spec.ts     Playwright desktop + mobile browser tests
├── scripts/                   static asset generator (OG image, icons)
├── screenshots/               captures from the built game
└── docs/                      testing, integration, licenses, sponsor package, final report
```

## Documentation

- [docs/FINAL_RELEASE_REPORT.md](docs/FINAL_RELEASE_REPORT.md) — release decision, build/deploy/rollback procedure and owner decisions
- [docs/TESTING.md](docs/TESTING.md) — automated tests, actual results, performance evidence, accessibility evidence, known limitations
- [docs/WEBSITE_INTEGRATION.md](docs/WEBSITE_INTEGRATION.md) — production build, Astro integration path, deployment checklist
- [docs/DESIGN_SYSTEM.md](docs/DESIGN_SYSTEM.md) — final woodland arcade visual system
- [docs/ASSET_LICENSES.md](docs/ASSET_LICENSES.md) — original asset manifest and third-party licenses
- [docs/SPONSOR_PACKAGE.md](docs/SPONSOR_PACKAGE.md) — sponsor/press summary and analytics status
- [docs/VERIFIED_FIXES.md](docs/VERIFIED_FIXES.md) — reproduced defects, root causes and regression evidence
- [docs/FINAL_DEVELOPMENT_REPORT.md](docs/FINAL_DEVELOPMENT_REPORT.md) — implementation history, architecture, acceptance criteria and credits

## Status

Version 1.0.0 is feature-complete and builds cleanly. It has **not** been deployed to the public domain. See the final release report for the exact verification status and owner decisions required before release.
