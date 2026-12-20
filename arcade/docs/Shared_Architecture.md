# FDS Arcade — Shared Technical Architecture

**SDK Package:** `@fds/arcade-sdk` (`arcade/shared-sdk/`)
**Primary Stack:** Phaser 3.88.2 · TypeScript 5.8 · Vite 7.3 · WebGL with automatic Canvas fallback · Static Astro hosting
**Optional Physics:** Matter.js 0.20 (imported **strictly** by `ragdoll-rampage`; `0 B` shipped in `territory-rush` and `the-hollow-woods`)

---

## 1. Repository & Build Topology

```text
E:\FDS-Arcade-Production\
├── arcade/
│   ├── package.json                 # npm workspace (shared-sdk + 3 new games)
│   ├── buck-run/                    # Preserved independent existing package
│   ├── shared-sdk/                  # @fds/arcade-sdk (11 reusable TypeScript modules)
│   ├── territory-rush/              # Vite app -> base: /arcade/territory-rush/
│   ├── ragdoll-rampage/             # Vite app -> base: /arcade/ragdoll-rampage/
│   ├── the-hollow-woods/            # Vite app -> base: /arcade/the-hollow-woods/
│   ├── scripts/
│   │   └── verify-arcade-title.mjs  # Reusable Playwright WebGL/Mobile/Canvas/Firefox QA
│   └── docs/                        # Production docs, QA JSONs, screenshots, RC reports
├── public/arcade/
│   ├── buck-run/                    # Untouched existing static build
│   ├── territory-rush/              # Mirrored Vite production build (~354 kB gz)
│   ├── ragdoll-rampage/             # Mirrored Vite production build (~382 kB gz)
│   └── the-hollow-woods/            # Mirrored Vite production build (~354 kB gz)
└── src/pages/arcade/index.astro     # Unified 4-title FDS Arcade hub (lazy game loading)
```

### Lazy-Load Hosting Guarantee
Visiting `/arcade/` downloads only the Astro hub HTML/CSS and lightweight SVG cover art. Each game is an isolated Vite static bundle under `/arcade/<slug>/` with manual vendor chunking (`phaser` separated from game logic; `matter-js` separated solely in `ragdoll-rampage`), so users never download unused engines or sibling games.

---

## 2. `@fds/arcade-sdk` Module Matrix

| Module | File | Responsibility |
| :--- | :--- | :--- |
| Deterministic RNG | `rng.ts` | `Mulberry32` PRNG + FNV-1a string hashing for reproducible simulations & daily seeds |
| SaveManager | `save.ts` | Versioned `localStorage` persistence, schema migration chain, corrupted-JSON quarantine & recovery, JSON export/import, in-memory fallback when storage is blocked |
| DailyChallengeService | `daily.ts` | Deterministic UTC date-keyed seeds (`YYYY-MM-DD`) and daily attempt tracking |
| AchievementService | `achievements.ts` | Shared unlock registry, deduplicated unlock events, and progress counters |
| LeaderboardClient | `leaderboard.ts` | Local-only sorted top-N records; `PUBLIC_LEADERBOARD_ENABLED = false` with explicit security-gate guard against trusting client-generated checksums |
| AccessibilityManager | `accessibility.ts` | Persisted reduced-motion, high-contrast, screen-shake, mute, visual-cue/caption settings + DOM class syncing (`fds-high-contrast`, `fds-reduced-motion`) |
| PerfMonitor | `perf.ts` | Rolling FPS window, frame-drop tracking, and adaptive quality tiers (`high` / `medium` / `low`) |
| AudioManager | `audio.ts` | Shared Web Audio unlock lifecycle, master/SFX/ambient gain routing, mute toggle, and tab-visibility suspension |
| InputManager | `input.ts` | Unified keyboard (`WASD`/Arrows/Escape/R), pointer, and floating virtual thumbstick / dual-zone touch handling with safe-area & scroll-prevention guards |
| ArcadeIntegration | `integration.ts` | Shared hub summary bridge (`fds-arcade:hub-summary:v1`), Fullscreen API wrapper, and Return-to-Arcade navigation |
| GameLifecycle | `lifecycle.ts` | Deterministic `boot -> menu -> playing -> paused -> gameover` state machine, tab-blur auto-pause, clean retry/teardown without memory leaks |

---

## 3. Simulation & Determinism Architecture

Every new title separates pure simulation logic from Phaser rendering (`ALG-0218` fixed-tick decoupling):
- **Territory Rush:** `src/game/geometry.ts` and `src/game/engine.ts` run fixed `1/60s` steps with deterministic tick ordering (`1. Player movement & trail append -> 2. Self-intersection & polygon capture -> 3. Blast hazard destruction -> 4. Hazard movement & collision -> 5. Score/chain/tier update`). Headless Vitest tests execute the exact simulation engine without a DOM.
- **Ragdoll Rampage:** `src/game/physics.ts` encapsulates Matter.js engine stepping (`1/60s` fixed accumulator clamped to `50 ms`), procedural upright PD torque, hitstop framing, vehicle suspension constraints, destructible prop damage, and `ALG-0164` hazard-aware AI decisions — verified headlessly in Vitest.
- **The Hollow Woods:** `src/game/mystery.ts` runs seeded procedural threat assignment, clue consistency verification, `ALG-0006` light-attenuated vision, `ALG-0015` structure-attenuated sound propagation, `ALG-0016` graded alert accumulation, and `ALG-0008` stimulus memory — verified headlessly across 30 deterministic seeds in Vitest.

---

## 4. Persistence, Privacy & Security Posture

- **Zero Mandatory Accounts:** Every game launches immediately with zero registration, login walls, or third-party tracking scripts.
- **Local-First Storage:** Saves reside exclusively in browser `localStorage` under `fds-arcade:<slug>:v1` plus a compact cross-title summary at `fds-arcade:hub-summary:v1`.
- **Resilient Recovery:** Corrupt JSON or quota exceptions fall back gracefully to in-memory sessions with non-blocking UI notices rather than crashing boot.
- **Explicit Local-Data Disclosure:** In-game settings and hub copy inform players that progress is stored locally in the browser and provide manual JSON export/import.
- **Public Leaderboard Hold:** Remote submissions remain disabled until an authenticated, server-validated backend exists.
