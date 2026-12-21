# FDS Arcade — RC4 Final Release Readiness Matrix

**Organization:** Forger Digital Solutions (FDS)
**Release Candidate:** **FDS Arcade RC4 (Final Production Quality Gate)**
**Worktree & Branch:** `E:\FDS-Arcade-RC4` · `antigravity/fds-arcade-rc4-final-qa`
**Parent Baseline:** RC3 (`70899b0fe7f8382c63c449654dcd99ab199c3d13`) → RC2 (`064c7b8`) → RC1 (`af8b413`) → `origin/main` (`135e8e1`)
**Date:** December 20, 2026
**Budget Compliance:** \$0.00 additional expenditure
**Publication Status:** **NOT AUTHORIZED — LOCAL COMMIT ONLY (NO PUSH, MERGE, OR DEPLOY)**

---

## 1. Per-Title Release Readiness Matrix (Section 9-F)

Per Section 10 (Final Release Rules), **when physical mobile-device verification and audible human playtesting remain incomplete, titles must be classified as `CONDITIONAL`, never unconditional public launch approval.**

| Title / Surface | Engineering & Regression | Visual & Parity QA | Hardware WebGL (`Intel UHD 630`) | Open Owner Gate | **Final RC4 Classification** |
| :--- | :---: | :---: | :---: | :--- | :---: |
| **Buck Run: Open Season** | **PASS** (`91/91` tests, 10k-seed fairness, `RC4-05` `closest()` fix) | **PASS** (incl. `320×568` `DODGE` fix) | **`60.0 FPS`** (`p95 16.8 ms`, `0` errors) | Physical phone touch + audible mix check | **CONDITIONAL** |
| **Territory Rush** | **PASS** (`8/8` tests, swept laser anti-tunneling, `RC4-06/07`) | **PASS** (closure beacon + laser-charge halos) | **`60.0 FPS`** (`maxRestart 50 ms`, `0` errors) | Physical phone thumbstick + audible mix check | **CONDITIONAL** |
| **Ragdoll Rampage** | **PASS** (`6/6` tests incl. `RC4-02` zero-overlap spawn test) | **PASS** (`RC4-01` Canvas parity + `RC4-03` rotated gear/seated driver) | **`60.0 FPS`** (`maxRestart 46 ms`, `0` errors) | Physical phone 2-zone combat + audible mix check | **CONDITIONAL** |
| **The Hollow Woods** | **PASS** (`5/5` tests incl. Mimic anchor & warmth, `RC4-04/06`) | **PASS** (zero-lag lightmap, WebGL/Canvas parity, Parchment Journal) | **`60.0 FPS`** (`maxRestart 41 ms`, `0` errors) | Full 3-night human playtest + audible ambience check | **CONDITIONAL** |
| **FDS Arcade Hub (`/arcade/`)** | **PASS** (`npm run validate`, `8,599` links, `0` broken, all 4 record sync) | **PASS** (`7/7` viewports, `0` overflow, 4 bespoke identities) | **PASS** (`0` console/page errors) | Physical iOS/Android Safari spot-check | **CONDITIONAL** |

**Overall RC4 Verdict:** **CONDITIONALLY READY FOR OWNER HARDWARE VALIDATION & PLAYTESTING — ZERO KNOWN P0/P1 DEFECTS.**

---

## 2. RC3 Regression Protection & Full RC4 Test Evidence (Section 8 & 9-E)

All Codex RC3 engineering fixes were verified preserved alongside all 7 RC4 fixes:
- Edge-triggered `consumeKeyPress()` (`AUD-01`), Mimic stoked-campfire anchor (`AUD-02`), cold penalty & empty-wood feedback (`AUD-03`), Ragdoll `contactInvuln`/buggy recovery/directional melee (`AUD-04`), Territory swept laser anti-tunneling (`AUD-05`), `shouldPreferCanvasRenderer()` (`AUD-06`), save corruption quarantine & `Import Save` UI (`AUD-07`), interactive-focus input guard (`AUD-08`), audio limiter/voice cap/tab suspend (`AUD-09`), Latin-only fonts (`AUD-10`), Buck Run hub sync (`AUD-11`), Buck Run `320×568` `DODGE` compaction (`AUD-12`).

| Automated Verification Suite | Result |
| :--- | :---: |
| `@fds/arcade-sdk` (`tsc --noEmit` + Vitest) | **10 / 10 PASS** (`0` TS errors) |
| `territory-rush` (Vitest + `tsc` + Vite) | **8 / 8 PASS** |
| `ragdoll-rampage` (Vitest + `tsc` + Vite — includes new `RC4-02` Matter.js spawn-clearance test) | **6 / 6 PASS** |
| `the-hollow-woods` (Vitest + `tsc` + Vite) | **5 / 5 PASS** |
| `buck-run` (Vitest + `tsc` + Vite — includes 10,000-seed fairness sweep) | **91 / 91 PASS** |
| Root Website Vitest (`npm test`, 68 files) | **1,091 / 1,091 PASS** |
| **Combined Vitest Total** | **1,211 / 1,211 PASS** (+1 new RC4 regression test over RC3's 1,210) |
| Root Website Validation (`npm run validate`) | **PASS** (Kayla drift `0`, Kayla golden **392/392**, `astro check` `0` errors / `180` files, `astro build` `72` pages, **8,599 internal links across 77 pages / `0` broken**, `live-qa-pass` `5/5`) |
| Per-Title Playwright QA (`verify-arcade-title.mjs` × 3) | **3 / 3 PASS** (`60.0 FPS` auto-Canvas, `40–96 ms` max restart, Mobile `390×844` `0` overflow, Canvas fallback, Firefox smoke, `0` errors) |
| Integrated Site QA (`scripts/arcade-site-qa.mjs`) | **PASS** (Homepage spotlight, `/arcade/`, 4/4 games + Buck Run press + return nav, `0` errors) |
| 7-Viewport & Integrity Matrix (`scripts/rc3-viewport-qa.mjs`) | **PASS** (`7/7` viewports `320×568..2560×1440`, `4/4` orientation switches, `3/3` corrupt-save quarantine & Import UI, Hub sync, `0` errors) |
| RC4 Hardware-GPU WebGL & Parity QA (`scripts/rc4-deep-qa.mjs final`) | **PASS** (Real `Intel UHD Graphics 630` D3D11 WebGL `60.0 FPS` across all 4 games, `3/3` Settings→HUD mute sync `true`, `4/4` hub personal-best chips synced, `0` errors) |

---

## 3. Section 10 Final Release Rules Checklist

- [x] All known P0/P1 defects resolved (`0` open P0/P1 across RC3 & RC4).
- [x] Gameplay functional across all 4 titles and verified via active input & physics tests.
- [x] Visual presentation inspected directly and verified across WebGL, Canvas2D, desktop, tablet, and mobile.
- [x] Save integrity, corruption quarantine, import limits, and hub sync preserved and verified.
- [x] Complete automated regression suite passing (**1,211/1,211 Vitest**, **392/392 Kayla golden**, **0 Playwright errors**).
- [x] Accessibility focus guards, muted-play visual ripples, high-contrast modes, and reduced-motion modes preserved.
- [x] Performance environments honestly disclosed (Intel UHD 630 hardware WebGL vs. SwiftShader auto-Canvas).
- [x] Remaining physical mobile device & audible human playtesting checks explicitly documented as open gates.
- [x] No unrelated projects modified (`E:\FDS-Arcade-RC3`, `E:\FDS-Arcade-Production`, Buck Run worktrees, Hackmanite, Devil's Country, Command Center untouched).
- [x] Not pushed, merged, deployed, or published — strictly local commit awaiting owner authorization.
