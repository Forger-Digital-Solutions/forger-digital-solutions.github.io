# FDS Arcade — Asset Provenance & Licensing Register

**Last Verified:** December 20, 2026
**Budget Compliance:** \$0.00 expenditure · 100% commercial-use clean · Zero unlicensed third-party media

---

## 1. Original FDS-Authored Assets (100% Owned by Forger Digital Solutions)

All game artwork, UI chrome, covers, favicons, procedural animations, and synthesized audio for the three new FDS Arcade titles were authored originally inside this repository with zero external copyrighted sprites, textures, or audio recordings.

| Asset Category | Locations | Creation Method | Commercial License / Ownership |
| :--- | :--- | :--- | :--- |
| Territory Rush Cover & Favicon | `arcade/territory-rush/public/{cover,favicon}.svg` | Original hand-authored SVG | 100% FDS Original Copyright |
| Territory Rush In-Game Visuals | `arcade/territory-rush/src/game/scene.ts` | Procedural Phaser 3 WebGL/Canvas graphics & particles | 100% FDS Original Copyright |
| Territory Rush Audio & Synth | `arcade/territory-rush/src/game/sound.ts` | Real-time procedural Web Audio API synthesis | 100% FDS Original Copyright |
| Ragdoll Rampage Cover & Favicon | `arcade/ragdoll-rampage/public/{cover,favicon}.svg` | Original hand-authored SVG | 100% FDS Original Copyright |
| Ragdoll Rampage Fighters, Vehicle & Arenas | `arcade/ragdoll-rampage/src/game/scene.ts` | Procedural articulated vector-to-canvas rendering | 100% FDS Original Copyright |
| Ragdoll Rampage Audio & Impacts | `arcade/ragdoll-rampage/src/game/sound.ts` | Real-time procedural Web Audio API synthesis | 100% FDS Original Copyright |
| The Hollow Woods Cover & Favicon | `arcade/the-hollow-woods/public/{cover,favicon}.svg` | Original hand-authored SVG | 100% FDS Original Copyright |
| The Hollow Woods Forest, Lighting & Creatures | `arcade/the-hollow-woods/src/game/scene.ts` | Procedural Phaser 3 atmospheric lighting, foliage & silhouettes | 100% FDS Original Copyright |
| The Hollow Woods Ambient & Cue Audio | `arcade/the-hollow-woods/src/game/sound.ts` | Real-time procedural Web Audio API synthesis | 100% FDS Original Copyright |
| Buck Run: Open Season Assets | `arcade/buck-run/` & `public/arcade/buck-run/` | Pre-existing FDS title (preserved untouched) | 100% FDS Original (existing manifest preserved) |

---

## 2. Third-Party Open-Source Runtime & Build Dependencies

| Package | Version | Scope | License | Commercial Use | Redistribution Notes |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `phaser` | `3.88.2` | Runtime (3 new arcade titles) | **MIT** | Permitted | Bundled in Vite vendor chunk; MIT license allows commercial static distribution |
| `matter-js` | `0.20.0` | Runtime (**`ragdoll-rampage` ONLY**) | **MIT** | Permitted | Isolated strictly to Ragdoll Rampage; excluded from Territory Rush & Hollow Woods |
| `typescript` | `5.8.x` | Dev / Build only | **Apache-2.0** | Permitted | Not shipped to browser |
| `vite` | `7.3.8` | Dev / Build only | **MIT** | Permitted | Not shipped to browser |
| `vitest` | `4.1.x` | Dev / Test only | **MIT** | Permitted | Not shipped to browser |
| `@playwright/test` | `1.59.x` / `1.62.x` | Dev / QA only | **Apache-2.0** | Permitted | Reuses existing local browser cache; not shipped |
| `@fontsource-variable/*` | `5.3.0` | Website fonts (existing Astro site) | **OFL-1.1 / MIT** | Permitted | Existing site dependencies |

---

## 3. Compliance Confirmation

- **Zero marketplace asset redistribution:** No Fab, Unreal Marketplace, or paid stock files were copied into `public/arcade/`.
- **Zero proprietary AI model/dataset leakage:** No Hackmanite weights, datasets, or *Devil's Country* assets were bundled into any browser build.
- **Zero copyrighted third-party brand clones:** All mechanics, names, enemies, arenas, and visual styles are original FDS creations.
