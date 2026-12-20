# Asset attribution and license manifest

## Original assets created for Buck Run: Open Season

All game art, icons, UI graphics, audio and screenshots in this project were created for Forger Digital Solutions during this project. No third-party art, sprite packs, fonts-as-art, sound effects or music were downloaded or integrated. Copyright © 2026 Forger Digital Solutions.

| Asset | Where it lives | How it is produced | License |
| --- | --- | --- | --- |
| Buck sprites and animations (Classic, Albino, Golden, Midnight, Sunglasses; idle, run, hop, dodge, hit, death, celebrate, directions) | `src/game/art/buck.ts`, generated at boot into Phaser textures | Original procedural Canvas 2D drawing, generated at runtime | FDS original work |
| Vehicle sprites (sedan, pickup, delivery truck, tractor, ambulance/emergency) | `src/game/art/vehicles.ts` | Original procedural Canvas 2D drawing | FDS original work |
| World tiles and decorations (forest, meadow, hunting grounds, rest rows, roads, highways, streams, logs, stepping stones, traps, trees, rocks, bushes, logs, signs, fences, stands, wildlife, foliage) | `src/game/art/world.ts`, `src/game/art/helpers.ts` | Original procedural Canvas 2D drawing | FDS original work |
| Texture generation pipeline | `src/game/textures.ts` | Builds Phaser textures from the procedural art at boot | FDS original work |
| Particle effects, reticles, warning lines, projectile visuals, floating score text | `src/game/scene.ts`, `src/game/textures.ts` | Phaser graphics and generated textures | FDS original work |
| UI icons | `src/ui/icons.ts` | Hand-written inline SVG paths | FDS original work |
| Brand mark (FDS leaf/compass mark in loader, UI and icons) | `index.html`, `src/ui/icons.ts`, `public/*.png`, `public/favicon.svg` | Original inline SVG and derived raster icons | FDS original work |
| Menu backdrop, leaf decorations, overlays, buttons | `src/ui/templates.ts`, `src/styles.css` | Original HTML/CSS/SVG | FDS original work |
| Portrait woodland-road underlay | `public/roadside-backdrop.svg` | Hand-authored original vector scene used behind the width-fitted mobile game canvas | FDS original work |
| Results portrait and collectible award seals | `src/ui/templates.ts`, generated buck art in `src/game/art/buck.ts`, `src/ui/icons.ts`, `src/styles.css` | Original generated sprite art, SVG icons and CSS medallion treatment | FDS original work |
| Music and sound effects (menu music, forest ambience, footsteps, vehicle sounds, gunshots, bullet near-miss, acorn pickup, Buck Fever, impacts, game-over jingle, UI clicks) | `src/game/audio.ts` | Synthesized live with the Web Audio API; no audio files | FDS original work |
| Favicon and app icons (`favicon.svg`, `favicon-32x32.png`, `apple-touch-icon.png`, `icon-192.png`, `icon-512.png`) | `public/` | `public/favicon.svg` hand-authored; PNGs rendered from the HTML template in `scripts/generate-static-assets.mjs` | FDS original work |
| Open Graph / key art image (`og-image.png`, 1200×630) | `public/` | Rendered from the HTML/CSS/SVG template in `scripts/generate-static-assets.mjs` (uses the procedural buck art and inline SVG) | FDS original work |
| Web app manifest | `public/site.webmanifest` | Hand-authored JSON | FDS original work |
| Screenshots and press-kit captures | `screenshots/`, `public/press/screenshots/` | Captures of the built game in Chromium | FDS original work |
| Press & sponsor kit page | `public/press/index.html` | Hand-authored HTML/CSS | FDS original work |

## Third-party software (runtime and build)

| Package | Version | License | Use |
| --- | --- | --- | --- |
| `phaser` | 3.90.0 | MIT | Game rendering, scaling, scene loop, particle emitters |
| `@fontsource/lilita-one` | 5.3.1 | OFL-1.1 (font: Lilita One) | Bundled display font |
| `@fontsource/nunito` | 5.3.1 | OFL-1.1 (font: Nunito) | Bundled body font |
| `vite` | 7.3.8 | MIT | Development server and production bundler (dev dependency) |
| `typescript` | 5.9.3 | Apache-2.0 | Type-checking (dev dependency) |
| `vitest` | 4.1.12 | MIT | Unit test runner (dev dependency) |
| `@playwright/test` | 1.66.1 | Apache-2.0 | End-to-end browser tests (dev dependency; not shipped) |

Exact resolved versions are pinned in `package-lock.json`. Font files are bundled into `dist/assets/` with their OFL license metadata as shipped by Fontsource. The current Fontsource weight imports emit all available subset files for those weights (Lilita One latin; Nunito cyrillic, cyrillic-ext, latin, latin-ext and vietnamese, WOFF2/WOFF). The `unicode-range` declarations mean browsers download only the subsets needed by the rendered text; unused subset files simply increase static artifact size. The standalone press kit carries only the Latin WOFF2 files it uses, with their OFL license texts, under `public/press/fonts/` so `/arcade/buck-run/press/` remains self-contained and does not load a CDN. The SIL Open Font License permits bundling and redistribution; the fonts are not sold on their own.

## Third-party assets deliberately not used

- No stock photos, icon packs, sprite sheets, tile sets, music, sound effects or AI-generated images.
- No external images, scripts, fonts, trackers or CDNs are loaded at runtime; the game works offline once the static files are loaded.
- No copyrighted third-party game characters, names or music.

## Attribution text for press / credits

> Buck Run: Open Season. © 2026 Forger Digital Solutions. Original game design, code, art and synthesized audio by Forger Digital Solutions. Built with Phaser 3 (MIT). Fonts: Lilita One and Nunito (SIL Open Font License 1.1), bundled via Fontsource.
