# FDS Arcade — Production & Release Gate Evidence

**Branch:** `antigravity/fds-arcade-production` (branched cleanly from `origin/main` @ `135e8e1`)
**Verification Date:** December 20, 2026
**Budget Compliance:** \$0.00 additional spending
**Publication Posture:** **LOCAL RELEASE CANDIDATE (RC1) — HELD FOR OWNER APPROVAL** (no push, merge, or deploy performed)

---

## Gate 0 — Shared Foundation (`@fds/arcade-sdk`)

| Check | Result | Evidence |
| :--- | :--- | :--- |
| TypeScript strict compile (`npm run check:sdk`) | **PASS** | `0` errors across all 11 modules |
| Unit tests (`npm run test:sdk`) | **PASS (9/9, 11 ms)** | Determinism (`Mulberry32`), SaveManager migration + corruption recovery + export/import, Daily UTC seed, Achievement deduplication, Leaderboard security gate (`PUBLIC_LEADERBOARD_ENABLED === false`), Accessibility, PerfMonitor adaptive tiers, GameLifecycle fixed-tick accumulator |
| Buck Run preservation | **PASS** | `arcade/buck-run/` and `public/arcade/buck-run/` untouched (`git status` verified clean) |

---

## Gate 1 — Territory Rush v1.0

| Check | Target | Measured Result | Status |
| :--- | :--- | :--- | :--- |
| Unit & deterministic geometry tests (`territory.test.ts`) | All pass | **7/7 PASS (15 ms)** — Shoelace area, self-intersection, Square (`×2.5`), Blast + Shield, Chain (`×5`), Daily determinism, off-screen/micro-loop rejection | **PASS** |
| Initial compressed bundle size | `< 5 MB` preferred | **`354.1 kB` gzipped** (`0 B` `matter-js`) | **PASS** |
| Chromium Desktop WebGL QA | 0 console/page errors | **PASS** (`loadMs: 1853`, `renderer: webgl`, `meanFps: 25.5` under headless SwiftShader, `0` issues) | **PASS** |
| Restart latency (`10/10` rapid restarts) | `< 1,000 ms` | **`maxRestartMs: 615 ms`** (`10/10` clean) | **PASS** |
| Chromium Mobile `390×844` | 0 horizontal overflow | **PASS** (`menuOverflow: false`, `playOverflow: false`; header single-line verified visually in `gameplay-mobile.png`) | **PASS** |
| Canvas Fallback (`--disable-webgl`) | Playable without WebGL | **PASS** (`renderer: canvas`, `0` issues) | **PASS** |
| Firefox Desktop Smoke | Launches cleanly | **PASS** (`0` issues) | **PASS** |

*QA Evidence:* `arcade/docs/Performance_Reports/territory-rush-qa-report.json`, `arcade/docs/Gameplay_Evidence/territory-rush/{menu-desktop,gameplay-desktop,gameplay-mobile}.png`

---

## Gate 2 — Ragdoll Rampage v1.0

| Check | Target | Measured Result | Status |
| :--- | :--- | :--- | :--- |
| Unit & Matter.js physics combat tests (`ragdoll.test.ts`) | All pass | **4/4 PASS (72 ms)** — Articulated 5-joint ragdolls, Brawler/Marksman/Road Warrior tactical differentiation, Iron Hog 4-spring vehicle entry/exit & momentum collision, wave progression & destructible barrels/crates | **PASS** |
| Initial compressed bundle size | `< 5 MB` preferred | **`381.9 kB` gzipped** (`matter-js` isolated at `26.71 kB` gzipped solely here) | **PASS** |
| Chromium Desktop WebGL QA | 0 console/page errors | **PASS** (`loadMs: 1504`, `renderer: webgl`, `meanFps: 20.8` under headless SwiftShader, `0` issues) | **PASS** |
| Restart latency (`10/10` rapid restarts) | `< 1,000 ms` | **`maxRestartMs: 780 ms`** (`10/10` clean) | **PASS** |
| Chromium Mobile `390×844` | 0 overflow + 2-region controls | **PASS** (`menuOverflow: false`, `playOverflow: false`; contextual `ENTER BUGGY [E]` pill lifted cleanly above bottom touch hints, visually verified in `gameplay-mobile.png`) | **PASS** |
| Canvas Fallback (`--disable-webgl`) | Playable without WebGL | **PASS** (`renderer: canvas`, `0` issues) | **PASS** |
| Firefox Desktop Smoke | Launches cleanly | **PASS** (`0` issues) | **PASS** |

*QA Evidence:* `arcade/docs/Performance_Reports/ragdoll-rampage-qa-report.json`, `arcade/docs/Gameplay_Evidence/ragdoll-rampage/{menu-desktop,gameplay-desktop,gameplay-mobile}.png`

---

## Gate 3 — The Hollow Woods v1.0

| Check | Target | Measured Result | Status |
| :--- | :--- | :--- | :--- |
| Unit & procedural mystery tests (`hollow.test.ts`) | All pass | **4/4 PASS (18 ms)** — 30-seed non-contradictory mystery validator, `ALG-0015` structure acoustic attenuation, Watcher light recoil & Hollow One decoy attraction, muted-play solvability across all 3 threats (Watcher, Mimic, Hollow One) | **PASS** |
| Initial compressed bundle size | `< 5 MB` preferred | **`354.0 kB` gzipped** (`0 B` `matter-js`) | **PASS** |
| Chromium Desktop WebGL QA | 0 console/page errors | **PASS** (`loadMs: 1444`, `renderer: webgl`, `meanFps: 14.6` under headless SwiftShader after adaptive tree-detail optimization, `0` issues) | **PASS** |
| Restart latency (`10/10` rapid restarts) | `< 1,000 ms` | **`maxRestartMs: 942 ms`** (`10/10` clean, improved from `1045 ms`) | **PASS** |
| Chromium Mobile `390×844` | 0 overflow + unobstructed HUD | **PASS** (`menuOverflow: false`, `playOverflow: false`; HUD, cue banner, and compact 2-row bottom action bar verified visually with zero overlap in `gameplay-mobile.png`) | **PASS** |
| Canvas Fallback (`--disable-webgl`) | Playable without WebGL | **PASS** (`renderer: canvas`, `0` issues) | **PASS** |
| Firefox Desktop Smoke | Launches cleanly | **PASS** (`0` issues) | **PASS** |

*QA Evidence:* `arcade/docs/Performance_Reports/the-hollow-woods-qa-report.json`, `arcade/docs/Gameplay_Evidence/the-hollow-woods/{menu-desktop,gameplay-desktop,gameplay-mobile}.png`

---

## Open Verification Gaps (Disclosed Honestly Per Section 29)

1. **Headless Software WebGL vs. Hardware GPU:** All Playwright FPS metrics above (`14.6–25.5 FPS`) were measured in headless Chromium using SwiftShader software WebGL on CPU. True hardware-accelerated desktop/mobile 60 FPS / 30 FPS compliance must be confirmed on real hardware (local interactive browser + physical phones).
2. **Physical Mobile Devices & Real Safari:** iOS Safari and physical Android Chrome touch/orientation/safe-area behavior were verified via Chromium `390×844` touch emulation only; physical-device testing remains open prior to public launch.
3. **Audible Web Audio Review:** Procedural Web Audio synthesis initialized cleanly without browser errors, but real speaker/headphone balance review requires owner listening on physical hardware.
4. **Public Remote Leaderboards:** Intentionally disabled (`PUBLIC_LEADERBOARD_ENABLED = false`) pending server-side validation infrastructure.
