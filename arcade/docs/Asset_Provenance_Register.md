# FDS Arcade — Asset Provenance & Licensing Register (RC3 Verified)

**Last Verified:** December 20, 2026 (RC3 Independent Audit)
**Budget Compliance:** \$0.00 expenditure · 100% commercial-use clean · Zero unlicensed third-party stock media · 42 unused non-Latin `@fontsource` font files purged in RC3 (`60 → 18` self-hosted Latin `.woff`/`.woff2` files across the 3 new titles)

---

## 1. Original FDS-Authored & Generated Visual Assets (100% FDS Commercial Ownership)

| Asset | File Path | Production Method | Size | Commercial / IP Status |
| :--- | :--- | :--- | :---: | :--- |
| **Buck Run Hero Key Art** | `public/images/arcade/buck-run-hero.webp` | AI-assisted original illustration (Nano Banana `image-generator`, zero baked text, LANCZOS WebP Q82) | `230.3 kB` | 100% FDS original brief & output; commercial use permitted |
| **Buck Run Title Logo** | `public/images/arcade/buck-run-logo.svg` | Original hand-authored 3D woodcut SVG emblem | `< 3 kB` | 100% FDS Original Copyright |
| **Territory Rush Key Art** | `arcade/territory-rush/public/keyart.webp` | AI-assisted original vector-sci-fi illustration (Nano Banana, WebP Q80) | `65.3 kB` | 100% FDS original brief & output |
| **Territory Rush Title Logo** | `arcade/territory-rush/public/logo.svg` | Original hand-authored architectural vector SVG | `< 2 kB` | 100% FDS Original Copyright |
| **Ragdoll Rampage Key Art** | `arcade/ragdoll-rampage/public/keyart.webp` | AI-assisted original hand-inked comic scrapyard illustration (Nano Banana, WebP Q80) | `230.4 kB` | 100% FDS original brief & output |
| **Ragdoll Rampage Title Logo** | `arcade/ragdoll-rampage/public/logo.svg` | Original hand-authored bolted steel stencil SVG | `< 3 kB` | 100% FDS Original Copyright |
| **The Hollow Woods Key Art** | `arcade/the-hollow-woods/public/keyart.webp` | AI-assisted original dark folk-horror oil painting (Nano Banana, WebP Q82) | `107.3 kB` | 100% FDS original brief & output |
| **The Hollow Woods Title Logo** | `arcade/the-hollow-woods/public/logo.svg` | Original hand-authored literary serif + branch-rule SVG | `< 2 kB` | 100% FDS Original Copyright |
| **The Hollow Woods In-Game Art** | `arcade/the-hollow-woods/src/game/{textures,scene}.ts` | Procedural 2× Canvas2D organic textures (seamless pine-needle floor, clearing, jagged spruce/birch canopies, timber cabins, explorer hat/coat, supply bundles, volumetric lightmap) | Procedural | 100% FDS Original Copyright |
| **Ragdoll Rampage In-Game Art** | `arcade/ragdoll-rampage/src/game/scene.ts` | Procedural Canvas2D corrugated foundry backdrop + furnace glows + articulated armored fighters, coil springs, X-braced crates, ribbed fuel barrels, comic fireballs | Procedural | 100% FDS Original Copyright |
| **Territory Rush In-Game Art** | `arcade/territory-rush/src/game/scene.ts` | Procedural Phaser 3 parallax vector grid, speed lines, caliper Square lock-ins, radial Blast shockwaves, polygon shards, delta craft & articulated drones | Procedural | 100% FDS Original Copyright |
| **All New Game Audio & SFX** | `arcade/{territory-rush,ragdoll-rampage,the-hollow-woods}/src/game/sound.ts` | Real-time procedural Web Audio API synthesis (zero external audio files) | Procedural | 100% FDS Original Copyright |
| **Buck Run: Open Season Assets** | `arcade/buck-run/` & `public/arcade/buck-run/` | Pre-existing FDS procedural Canvas2D sprite/tile kit + RC2 squash-and-stretch animation (`scene.ts`) | Preserved | 100% FDS Original (existing `ASSET_LICENSES.md` preserved) |

---

## 2. Third-Party Open-Source Runtime, Font & Build Dependencies

| Package | Scope | License | Commercial Use | Isolation Guarantee |
| :--- | :--- | :---: | :---: | :--- |
| `phaser` (`3.88.2` / `3.90.0`) | Runtime (all 4 games) | **MIT** | Permitted | Lazy-loaded per standalone game |
| `matter-js` (`0.20.0`) | Runtime (**`ragdoll-rampage` ONLY**) | **MIT** | Permitted | `0 B` shipped in Territory Rush, Hollow Woods, or Buck Run |
| `@fontsource/lilita-one`, `@fontsource/nunito` | **`buck-run` ONLY** | **OFL-1.1** | Permitted | Self-hosted in Buck Run bundle |
| `@fontsource/chakra-petch`, `@fontsource/ibm-plex-mono` | **`territory-rush` ONLY** | **OFL-1.1** | Permitted | Self-hosted in Territory Rush bundle |
| `@fontsource/black-ops-one`, `@fontsource/russo-one` | **`ragdoll-rampage` ONLY** | **OFL-1.1** | Permitted | Self-hosted in Ragdoll Rampage bundle |
| `@fontsource/instrument-serif`, `@fontsource/special-elite` | **`the-hollow-woods` ONLY** | **OFL-1.1 / Apache-2.0** | Permitted | Self-hosted in Hollow Woods bundle |
| `typescript`, `vite`, `vitest`, `@playwright/test` | Dev / Test / Build only | **Apache-2.0 / MIT** | Permitted | Never shipped to browser |

---

## 3. Compliance Confirmation

- **Zero paid subscriptions or unlicensed stock assets:** All imagery, vector art, procedural textures, and Web Audio synthesis were produced at **\$0.00** cost.
- **Zero marketplace asset redistribution:** No Fab, Unreal Marketplace, or paid packs were included in any browser build.
- **Zero proprietary IP leakage:** No *Hackmanite* weights/datasets or *Devil's Country* UE5 assets appear anywhere in `arcade/` or `public/arcade/`.
