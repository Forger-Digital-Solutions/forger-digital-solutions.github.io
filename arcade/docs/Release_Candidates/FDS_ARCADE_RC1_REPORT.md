# FDS Arcade — Multi-Title Release Candidate 1 (RC1) Report

**Organization:** Forger Digital Solutions (FDS)
**Prepared By:** Antigravity (Lead Browser Game Developer, Technical Game Designer & Visual Production Director)
**Date:** December 20, 2026
**Branch:** `antigravity/fds-arcade-production` (cleanly branched from `origin/main` @ `135e8e1595f37647a4707ab6def3b47789a5fda4`)
**Worktree Path:** `E:\FDS-Arcade-Production`
**Operating Budget:** \$0.00 additional expenditure
**Release Readiness:** **LOCAL RELEASE CANDIDATE READY FOR OWNER REVIEW — NOT PUSHED, MERGED, OR DEPLOYED**

---

## 1. Executive Summary

Forger Digital Solutions now has a reusable shared arcade SDK (`@fds/arcade-sdk`) and three new original, commercial-grade browser games integrated cleanly alongside the untouched **Buck Run: Open Season** inside the unified `/arcade/` hub:

1. **Buck Run: Open Season** (`/arcade/buck-run/`) — Preserved 100% untouched (`origin/main` baseline). Homepage spotlight, Products menu links, `/arcade/` featured slot, static game route, and `/arcade/buck-run/press/` all verified intact.
2. **Territory Rush v1.0** (`/arcade/territory-rush/`) — Futuristic endless reflex-strategy & territory-capture game featuring deterministic geometry, Square (`×2.5`), Blast (+ Shield), and Chain (`×5`) capture combos, 4 difficulty tiers, Patrol Drones, Laser Gates, Static Obstacles, Endless Rush + UTC Daily Challenge, tutorial, accessibility, and floating touch thumbstick.
3. **Ragdoll Rampage v1.0** (`/arcade/ragdoll-rampage/`) — Matter.js physics-driven 2D arena combat game featuring 5-joint articulated fighters, procedural upright balance, Brawler / Marksman / Road Warrior fighting styles, 1 polished 4-spring suspension Iron Hog combat buggy, 3 destructible arenas (crates, explosive fuel barrels, collapsible catwalks, spinning saws), `ALG-0164` hazard-aware AI, and locked 2-region mobile controls + single elevated contextual action pill.
4. **The Hollow Woods v1.0** (`/arcade/the-hollow-woods/`) — Atmospheric woodland survival horror & procedural mystery game featuring Day/Night survival cycles, rain/mist weather, dynamic campfire & lantern lighting, crafting, interactive Field Journal deduction, all three required threats (**The Watcher**, **The Mimic**, **The Hollow One**) validated across 30 deterministic seeds for zero contradictory clues, and 100% muted-play playability via directional foliage ripples and visual captions.

---

## 2. Bundle Size & Lazy-Loading Performance

Every game loads lazily as an independent static Vite application under `public/arcade/<slug>/`. Visiting `/arcade/` downloads zero game bundles.

| Title | Total Gzipped Download | Target (`< 5 MB` / `< 10 MB`) | `matter-js` Shipped | Status |
| :--- | :---: | :---: | :---: | :---: |
| **Territory Rush** | **`354.1 kB`** | Well under 5 MB (`7.1%`) | `0 B` (excluded) | **PASS** |
| **Ragdoll Rampage** | **`381.9 kB`** | Well under 5 MB (`7.6%`) | `26.71 kB` gz (isolated here) | **PASS** |
| **The Hollow Woods** | **`354.0 kB`** | Well under 5 MB (`7.1%`) | `0 B` (excluded) | **PASS** |

---

## 3. Automated Testing & QA Evidence Matrix

### Engineering Unit & Integration Tests
| Suite | Command | Result |
| :--- | :--- | :--- |
| `@fds/arcade-sdk` TypeScript check | `npm --prefix arcade run check:sdk` | **PASS (`0` errors)** |
| `@fds/arcade-sdk` unit tests | `npm --prefix arcade run test:sdk` | **PASS (`9/9`, `11 ms`)** |
| Territory Rush deterministic geometry & combos | `npm --prefix arcade run test:territory-rush` | **PASS (`7/7`, `15 ms`)** |
| Ragdoll Rampage Matter.js physics & vehicle combat | `npm --prefix arcade run test:ragdoll-rampage` | **PASS (`4/4`, `72 ms`)** |
| The Hollow Woods 30-seed mystery & acoustic stealth | `npm --prefix arcade run test:the-hollow-woods` | **PASS (`4/4`, `18 ms`)** |
| Root Website Vitest suite | `npm test` | **PASS (`68/68` files, `1,091/1,091` tests)** |
| **Combined Unit/Integration Total** | — | **`1,115 / 1,115 PASS (0 failures)`** |

### Website Build, Content, Kayla & Link Integrity (`npm run validate`)
- `validate-content.mjs`: **PASS**
- `kayla-knowledge-check.mjs`: **PASS (`0` drift errors, `0` warnings)**
- `kayla-knowledge.mjs`: **PASS (`0` broken references)**
- `kayla-golden-check.mjs`: **PASS (`392/392` = `100.0%`)**
- `astro check`: **PASS (`0` errors, `0` warnings across `180` files)**
- `astro build`: **PASS (`72` Astro pages built + `5` static arcade pages = `77` HTML pages)**
- `check-internal-links.mjs`: **PASS (`8,599` links checked across `77` pages; `0` broken)**
- `test/live-qa-pass.test.ts`: **PASS (`5/5`, including all `77` HTML `<meta name="description">` <= `160` chars)**

### Cross-Mode Playwright Browser QA (`arcade/scripts/verify-arcade-title.mjs` & `scripts/arcade-site-qa.mjs`)
| Title / Route | Chromium Desktop WebGL | 10× Rapid Restart (`< 1s` Target) | Chromium Mobile `390×844` | Canvas Fallback (`--disable-webgl`) | Firefox Smoke | Console/Page Errors |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **Territory Rush** | **PASS** (`1853 ms` load, `25.5 FPS` SwiftShader) | **PASS** (`max 615 ms`) | **PASS** (`0` overflow) | **PASS** | **PASS** | **`0`** |
| **Ragdoll Rampage** | **PASS** (`1504 ms` load, `20.8 FPS` SwiftShader) | **PASS** (`max 780 ms`) | **PASS** (`0` overflow) | **PASS** | **PASS** | **`0`** |
| **The Hollow Woods** | **PASS** (`1444 ms` load, `14.6 FPS` SwiftShader) | **PASS** (`max 942 ms`) | **PASS** (`0` overflow) | **PASS** | **PASS** | **`0`** |
| **Full Site Hub + 4 Games + Buck Run Press** | **PASS** (`4/4` covers + reload + `← Arcade` nav) | N/A | **PASS** (`0` overflow) | N/A | N/A | **`0`** |

### Visual Defects Caught & Fixed During QA Inspection
1. **Territory Rush mobile `390px` brand bar wrap:** Fixed with `white-space: nowrap` and compact `< 520px` sizing; visually re-verified single-line.
2. **Ragdoll Rampage mobile `390px` `#context-pill` overlap:** Elevated `#context-pill` (`bottom: 3.5rem`) cleanly above bottom 2-zone touch hints; visually re-verified clean separation.
3. **The Hollow Woods mobile `390px` HUD/caption overlap + 5-row action bar + `1045 ms` max restart:** Added compact `< 640px` HUD/cue spacing, 2-row bottom action bar, and adaptive tree-detail optimization; brought `maxRestartMs` to **`942 ms`** and visually re-verified unobstructed mobile framing.
4. **Website `/arcade/` cover crop:** Adjusted `.card-cover` from `16/10` to native `1200/630` SVG aspect ratio so all three original cover logos display edge-to-edge with zero cropping.

---

## 4. Production Isolation & Asset Provenance Confirmation

- **Active Workloads Protected:** Zero files touched in Codex's checkout (`codex/buck-run-art-direction`), Devin's worktree (`devin/buck-run-final-release`), *Hackmanite*, *Devil's Country*, or Resource Acquisition Command Center (`PID 15260`).
- **Asset Licensing:** 100% original FDS procedural WebGL/Canvas graphics, original hand-authored SVGs, procedural Web Audio synthesis, and MIT-licensed Phaser 3 / Matter.js (see `arcade/docs/Asset_Provenance_Register.md`).
- **Security & Privacy:** Local-first storage only; zero accounts, zero external trackers, zero client-checksum public leaderboard claims (`PUBLIC_LEADERBOARD_ENABLED = false`).

---

## 5. Honest Verification Gaps & Owner Action Required Before Publication

1. **Physical Hardware & GPU Verification:** Headless Playwright runs on CPU SwiftShader WebGL (`14.6–25.5 FPS`), not hardware GPU. Confirm smooth 60 FPS desktop / 30–60 FPS mobile feel interactively in local Chrome/Edge/Firefox and on physical iOS Safari & Android Chrome devices before go-live.
2. **Audible Sound Mix Check:** Procedural Web Audio runs cleanly with zero errors; owner should review real speaker/headphone volume balance across all three titles.
3. **Visual & Gameplay Sign-Off:** Preview locally using:
   ```powershell
   Set-Location 'E:\FDS-Arcade-Production'
   npx astro preview --host 127.0.0.1 --port 4326
   ```
   Then open `http://127.0.0.1:4326/arcade/`.
4. **Publication Gate:** Explicit owner authorization is required before pushing `antigravity/fds-arcade-production`, opening a PR, merging into `main`, or deploying to GitHub Pages.
