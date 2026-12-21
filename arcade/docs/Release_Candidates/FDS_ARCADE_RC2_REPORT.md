# FDS Arcade — Release Candidate 2 (RC2) Visual Identity & Gameplay Production Report

**Organization:** Forger Digital Solutions (FDS)
**Prepared By:** Antigravity (Lead Browser Game Developer, Technical Game Designer & Visual Production Director)
**Date:** December 20, 2026
**Baseline Starting Point:** RC1 (`af8b413c09fcd5a05f3a5fea1dc4a496beec56cc`)
**Worktree & Branch:** `E:\FDS-Arcade-Production` · `antigravity/fds-arcade-production`
**Operating Budget:** \$0.00 additional expenditure
**Release Readiness:** **LOCAL RC2 READY FOR CODEX INDEPENDENT AUDIT & OWNER REVIEW — NOT PUSHED, MERGED, OR DEPLOYED**

---

## 1. Executive Summary of RC2 Transformation

RC2 completely eliminates the shared AI-generated web-template aesthetic identified in RC1 and transforms FDS Arcade into **four visually distinct, independently art-directed standalone browser games** united under an art-first editorial game discovery hub (`/arcade/`):

| Title | RC1 Identity Problem | RC2 Art-Directed Identity | Dedicated Typography |
| :--- | :--- | :--- | :--- |
| **Buck Run: Open Season** | Static sprite scale/rotation; split 50/50 hub card | Full-bleed golden storybook cartoon hero on `/arcade/`; in-game cartoon squash-and-stretch hops, landing squash recoil, directional dodge lean, hoof dust puffs & vehicle suspension rumble | `Lilita One` + `Nunito` (self-hosted OFL) |
| **Territory Rush** | Centered dark modal card; rounded pills; sparse void | Full-bleed architectural vector key-art title stage; chamfered `0px` HUD brackets + live Chain Decay Bar; dual-depth parallax grid, gutter speed-lines, caliper gold Square Lock-Ins (`×2.5`), concentric Blast shockwaves & shatter shards | `Chakra Petch` + `IBM Plex Mono` (self-hosted OFL) |
| **Ragdoll Rampage** | Identical modal card; flat brown void & rectangle props | Full-bleed hand-inked scrapyard hangar title; welded steel HUD & armor gauge; glowing orange foundry furnace backdrop, hanging crane, X-braced timber crates, hazard-ribbed fuel barrels, flexing coil springs, comic fireballs & distinct style helmets/weapons | `Black Ops One` + `Russo One` (self-hosted OFL) |
| **The Hollow Woods** | Flat green circles; neon cyan pill banner; identical dark modal | Full-bleed dark folk-horror oil-painting title stage; seamless 2× procedural pine-needle floor, jagged spruce/birch canopies, weathered timber cabins, coated explorer & supply bundles; **true offscreen multiplicative chiaroscuro darkness & flickering volumetric fire/lantern lightmap**; aged **parchment & ink Field Journal**; zero neon UI | `Instrument Serif` + `Special Elite` (self-hosted OFL) |
| **FDS Arcade Hub (`/arcade/`)** | Text-heavy 3-card SaaS catalog with `<dl>` tables | Dramatic full-bleed Buck Run hero (`70vh`) + full-width widescreen Hollow Woods horror centerpiece + asymmetric two-identity Territory Rush & Ragdoll Rampage discovery stage; bespoke logos, original painted key art, minimal hooks, subtle local record chips | Publisher editorial header + 4 bespoke SVG game emblems |

---

## 2. Before-and-After Visual Evidence Index

- **RC1 Before-Baseline Archive:** `arcade/docs/RC2_Visual_Audit/before_rc1/` (original RC1 hub & game screenshots preserved untouched for side-by-side comparison).
- **RC2 Visual Design Review:** `arcade/docs/RC2_Visual_Audit/RC2_VISUAL_DESIGN_REVIEW.md`
- **Four Individual Art-Direction Guides:** `arcade/docs/Art_Direction/01_Buck_Run..04_The_Hollow_Woods_Art_Direction.md`
- **RC2 Multi-State Captures (`arcade/docs/Gameplay_Evidence/`):**
  - `website-arcade/{arcade-hub-desktop,arcade-hub-mobile}.png`
  - `territory-rush/{menu-desktop,gameplay-desktop,high-action-desktop,secondary-state-desktop,accessibility-high-contrast,menu-mobile,gameplay-mobile}.png`
  - `ragdoll-rampage/{menu-desktop,gameplay-desktop,high-action-desktop,secondary-state-desktop,accessibility-high-contrast,menu-mobile,gameplay-mobile}.png`
  - `the-hollow-woods/{menu-desktop,gameplay-desktop,high-action-desktop,secondary-state-desktop [Parchment Field Journal],accessibility-high-contrast,menu-mobile,gameplay-mobile}.png`

### Defects Caught & Fixed During RC2 Visual Inspection
1. *The Hollow Woods* `logo.svg` right-edge clipping of `"s"` -> expanded `viewBox` to `700×170`.
2. *The Hollow Woods* `256px` floor tile horizontal seam & hard clearing edge -> wrapped radial moss seamlessly across tile edges and replaced flat clearing circle with soft pre-baked radial clearing texture (`hw_clearing`).
3. `/arcade/` desktop full-page capture showed deferred lazy-decode on bottom showcase images -> removed `loading="lazy"` on hub WebP showcase art and added `img.decode()` await in QA; tightened `BUCK RUN` SVG kerning.

---

## 3. Independent Gameplay & Feel Evaluation (Honest Automated + Architectural Review)

*Disclosure: Gameplay evaluation below is grounded in direct automated simulation verification, deterministic unit testing, interactive Playwright input-drive verification, and visual frame inspection. Interactive human playtesting on physical desktop GPUs and physical phones remains open for Codex & Owner review.*

| Game | Strengths Verified in RC2 | Remaining Gameplay Polish Opportunities for Future Iteration |
| :--- | :--- | :--- |
| **Buck Run** | Expressive squash-and-stretch hops, landing dust, 10,000-seed verified fairness, crisp cartoon clarity, instant replayability. | Optional dynamic weather variation (light autumn drizzle / dusk tint) at high distance tiers. |
| **Territory Rush** | Razor-sharp combo readability (gold Square calipers, emerald Blast shockwaves, Chain decay bar), snappy `< 500 ms` restart latency, strong kinetic velocity feel. | Automated drive verified controls/geometry cleanly; real human playtest should tune T3/T4 drone tracking aggression and touch thumbstick deadzone feel. |
| **Ragdoll Rampage** | Immediate slapstick visual readability across Brawler / Marksman / Road Warrior silhouettes, flexing Iron Hog suspension springs, comic barrel fireballs, clean 2-zone mobile ergonomics (`maxRestartMs: 653 ms`). | Real human playtest should verify grappling/crate-throw aim feel on small touchscreens and evaluate adding destructible foundry props on Wave 4+. |
| **The Hollow Woods** | Standout atmospheric tone shift — true chiaroscuro lightmap, seamless mossy woods, parchment Field Journal, 30-seed non-contradictory clue guarantees, 100% muted-play visual ripples. | Under CPU SwiftShader software WebGL, `maxRestartMs` measured `1094 ms` (~94 ms above 1 s target due to CanvasTexture lightmap refresh on software rasterizer); verify true hardware-GPU frame pacing and tune nighttime stalker pacing during human playtest. |

---

## 4. Measured Performance, Bundle Sizes & Automated Regression Results

### Compressed Payload & Asset Budgets (All Far Under 5 MB Target)
| Title | Core JS + CSS + HTML (gzip) | Key Art WebP | Self-Hosted Fonts | `matter-js` | Status |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **Buck Run** | `~408.3 kB` gz | `230.3 kB` (hub hero) | `Lilita One` + `Nunito` | `0 B` | **PASS** |
| **Territory Rush** | **`367.8 kB` gz** | `65.3 kB` | `Chakra Petch` + `IBM Plex Mono` | `0 B` | **PASS** |
| **Ragdoll Rampage** | **`389.5 kB` gz** | `230.4 kB` | `Black Ops One` + `Russo One` | `26.71 kB` gz (isolated) | **PASS** |
| **The Hollow Woods** | **`359.1 kB` gz** | `107.3 kB` | `Instrument Serif` + `Special Elite` | `0 B` | **PASS** |

### Automated Regression Suite (**1,206 / 1,206 PASS — Zero Failures**)
- **Buck Run Vitest (`arcade/buck-run`):** `4/4` files, **`91/91` tests PASS** (including 10,000-seed fairness sweep).
- **Arcade SDK & 3 New Games (`arcade/`):** `check:sdk` (`0` TS errors) + **`24/24` Vitest PASS** (`shared-sdk` 9, `territory-rush` 7, `ragdoll-rampage` 4, `the-hollow-woods` 4).
- **Root Website Validation (`npm run validate`):** Content valid · Kayla drift `0` errors · Kayla golden **`392/392` (100%)** · `astro check` `0` errors (`180` files) · `astro build` `72` pages · **`8,599` internal links across `77` HTML pages (`0` broken)** · `live-qa-pass` `5/5` (all `77` meta descriptions `<= 160` chars).
- **Full Root Website Vitest (`npm test`):** `68/68` files, **`1,091/1,091` tests PASS**.
- **Cross-Mode Playwright QA (`verify-arcade-title.mjs` + `arcade-site-qa.mjs`):**
  - *Territory Rush*: Chromium Desktop WebGL PASS (`27.4 FPS` SwiftShader, `maxRestartMs: 498 ms`), Mobile `390×844` PASS (`0` overflow), Canvas fallback PASS, Firefox smoke PASS (`0` errors).
  - *Ragdoll Rampage*: Chromium Desktop WebGL PASS (`21.5 FPS` SwiftShader, `maxRestartMs: 653 ms`), Mobile `390×844` PASS (`0` overflow), Canvas fallback PASS, Firefox smoke PASS (`0` errors).
  - *The Hollow Woods*: Chromium Desktop WebGL PASS (`13.0 FPS` SwiftShader, `maxRestartMs: 1094 ms` on software rasterizer), Mobile `390×844` PASS (`0` overflow), Canvas fallback PASS, Firefox smoke PASS (`0` errors).
  - *Full Site Hub + 4 Games + Buck Run Press*: PASS (`0` console/page errors, all hub key art & SVG emblems loaded cleanly on desktop & mobile).

---

## 5. Honest Verification Gaps & Next Sequence (Codex Audit -> Owner Sign-Off)

1. **Software Rasterizer vs. Real GPU:** All headless Chromium FPS metrics (`13.0–27.4 FPS`) and *The Hollow Woods*' `1094 ms` worst-case restart spike occurred on CPU SwiftShader WebGL, not hardware GPU. Confirm hardware 60 FPS desktop / 30–60 FPS mobile and `< 1 s` restart on real GPU hardware.
2. **Physical Mobile Devices & Real Safari:** iOS Safari and physical Android Chrome touch ergonomics, safe areas, and orientation switches have not been run on physical phones yet.
3. **Human Playtesting & Audible Audio Mix:** Interactive feel, difficulty pacing, and real speaker/headphone audio levels across all four games require human review (Codex independent audit + owner playtest).
4. **Publication Gate:** Branch `antigravity/fds-arcade-production` remains local-only. Do not push, open PR, merge, or deploy until Codex review, physical-device checks, and explicit owner approval are complete.
