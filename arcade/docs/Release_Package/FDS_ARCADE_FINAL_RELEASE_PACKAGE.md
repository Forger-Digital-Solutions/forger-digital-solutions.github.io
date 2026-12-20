# FDS Arcade v1.0 — Final Release Package & Deployment Runbook

**Organization:** Forger Digital Solutions (FDS)
**Release Branch:** `codex/fds-arcade-final-release` *(local-only; NOT pushed, merged, or deployed)*
**Parent Commit Chain:**
- **RC4 (Final Production QA):** `dbc81c7a901ca19b1e237e068103887c23f78375`
- **RC3 (Independent Engineering Audit):** `70899b0fe7f8382c63c449654dcd99ab199c3d13`
- **RC2 (Visual Identity & Hub Redesign):** `064c7b8236f98fda2099598c78e0767af9d53c8d`
- **RC1 (Shared SDK & 3 New Original Titles):** `af8b413c09fcd5a05f3a5fea1dc4a496beec56cc`
- **Production Base (`origin/main`):** `135e8e1` (*Merge pull request #13 — Buck Run final release*)

**Date:** December 20, 2026
**Additional Expenditure:** \$0.00
**Release Classification:** **CONDITIONALLY READY — CI-READY & DESKTOP GPU-VERIFIED; AWAITING OWNER PHYSICAL-DEVICE/AUDIO ACCEPTANCE & PUBLICATION AUTHORIZATION**

---

## 1. Release Scope & Changed-File Summary (vs. `origin/main` `135e8e1`)

| Subsystem | Paths | Summary of Changes |
| :--- | :--- | :--- |
| **Shared Arcade SDK** | `arcade/shared-sdk/` (`12` TS modules + tests) | Versioned `@fds/arcade-sdk` v1.0.0: `SaveManager` (versioned schema, `:corrupt-backup` quarantine, `64 KB` & plain-object import guard), `InputManager` (edge-triggered `consumeKeyPress` + DOM focus guard), `AudioManager` (`DynamicsCompressorNode` limiter, `18`-voice cap, `onended` cleanup, procedural ambience), `shouldPreferCanvasRenderer()` software-WebGL probe, `DailyChallengeService`, `AchievementService`, local-only `LeaderboardClient` (`PUBLIC_LEADERBOARD_ENABLED = false`), `AccessibilityManager`, `PerfMonitor`, `ArcadeIntegration`, `GameLifecycle`. |
| **Territory Rush (New)** | `arcade/territory-rush/`, `public/arcade/territory-rush/` | Deterministic vector reflex & territory-capture game (`356.9 kB` gz, `0 B` Matter.js): Square (`×2.5`), Blast (+ shield), Chain (`×5`) combinations, swept Laser Gate anti-tunneling, 4 sectors, Endless + UTC Daily Seed, closure-anchor beacon, Latin-only `Chakra Petch` + `IBM Plex Mono`, `VideoGame` JSON-LD. |
| **Ragdoll Rampage (New)** | `arcade/ragdoll-rampage/`, `public/arcade/ragdoll-rampage/` | Articulated physics arena combat (`386.3 kB` gz, `matter-js` `26.71 kB` gz strictly isolated here): 5-joint fighters, Brawler / Marksman / Road Warrior styles, 4-spring Iron Hog buggy with self-righting & directional lights, 3 arenas with WebGL/Canvas2D parity & verified zero-overlap catwalk spawns, `contactInvuln` grace, 2-zone mobile controls, `VideoGame` JSON-LD. |
| **The Hollow Woods (New)** | `arcade/the-hollow-woods/`, `public/arcade/the-hollow-woods/` | Woodland survival horror & seeded procedural mystery (`360.9 kB` gz, `0 B` Matter.js): Day/Night gathering & campfire management, zero-lag movement-locked chiaroscuro lightmap, parchment Field Journal, all 3 supernatural threats (*The Watcher*, *The Mimic*, *The Hollow One*) verified across 30 seeds, 100% muted-play visual ripples, `VideoGame` JSON-LD. |
| **Buck Run (Preserved + Hardened)** | `arcade/buck-run/`, `public/arcade/buck-run/` | Preserved 100% of core simulation & 10,000-seed corridor fairness (`91/91` tests); added cartoon squash-and-stretch hops/dust, `320×568` `DODGE` touch-button compaction, `onKeyDown` `instanceof Element` runtime guard, and sanitized a pre-existing local Windows username path in `public/arcade/buck-run/docs/FINAL_DEVELOPMENT_REPORT.md`. |
| **Arcade Hub, SEO & Astro Config** | `src/pages/arcade/index.astro`, `public/images/arcade/`, `astro.config.mjs` | Editorial 4-title discovery showcase with original painted key art & hand-authored SVG logos, live `localStorage` personal-best sync across all 4 games, `@astrojs/sitemap` `customPages` registration for all 5 standalone `public/arcade/*` routes, and `staticArcadeDevIndexPlugin()` so `astro dev` & CI resolve `/arcade/<slug>/` cleanly. |
| **GitHub CI, Governance & E2E** | `.github/workflows/deploy.yml`, `playwright.config.ts`, `test/e2e/fds-arcade-release.spec.ts`, `test/operation-digital-forge-governance.test.ts`, `scripts/` | Full GitHub Actions CI coverage for Arcade security audits, TypeScript, unit tests, production bundle builds, `dist/` artifact assertions, `arcade/` secret scanning, `public/arcade` private-path governance guard, WCAG 2.2 AA `AxeBuilder` E2E certification, and static `dist/` multi-title smoke QA (`$0` paid CI services). |
| **Documentation & QA Evidence** | `arcade/docs/` | Art-direction guides, asset provenance register, *Devil's Country* research transfer notes, RC1–RC4 audit/performance/visual reports, paired before/after screenshots, and this Release Package. |

---

## 2. Final Engineering & GitHub CI Verification Matrix

Every check configured in `.github/workflows/deploy.yml` was executed locally against `E:\FDS-Arcade-Release`:

| CI Job / Gate | Command Executed | Result |
| :--- | :--- | :---: |
| **Job 1 · Website Security Audit** | `npm audit --audit-level=high` & `npm audit --omit=dev --audit-level=high` | **PASS** (`0` high/critical; `0` prod vulnerabilities) |
| **Job 1 · Arcade Security Audit** | `npm --prefix arcade audit --audit-level=high` & `npm --prefix arcade/buck-run audit --audit-level=high` | **PASS** (`0` vulnerabilities) |
| **Job 2 · Arcade SDK TypeScript & Unit Tests** | `npm --prefix arcade run check:sdk && npm --prefix arcade run test:all` | **PASS** (`0` TS errors; **29 / 29** Vitest PASS: SDK `10`, Territory `8`, Ragdoll `6`, Hollow `5`) |
| **Job 2 · Buck Run Unit & 10k-Seed Fairness** | `npm --prefix arcade/buck-run test && npm --prefix arcade/buck-run run build` | **PASS** (**91 / 91** Vitest PASS + clean Vite build) |
| **Job 2 · Root Website Vitest (`68` files)** | `npm test` (includes expanded `public/arcade` path-leak governance guard) | **PASS** (**1,091 / 1,091** Vitest PASS — **1,211 / 1,211 combined Vitest total**) |
| **Job 2 · Kayla Deploy & Golden Gates** | `npm run kayla:deploy:check` & `npm run validate` | **PASS** (Kayla drift `0`, Kayla golden **392 / 392**, `astro check` `0` errors / `180` files, `astro build` `72` pages, **8,599 internal links across 77 pages / `0` broken**, `live-qa-pass` `5 / 5`) |
| **Job 2 · Sitemap SEO Verification** | Verified `dist/sitemap-0.xml` contains `/arcade/` + all 4 game routes + `/arcade/buck-run/press/` | **PASS** (`6 / 6` canonical Arcade URLs indexed) |
| **Job 2 · Secret & Built-Asset Leak Scans** | `npm run kayla:secret-scan` (incl. `arcade/` & `public/arcade/`), `npm run codeforge:secret-scan`, `dist/` private-path scan | **PASS** (`0` secrets; `0` `Daddy_FDS` / `C:\Users` / `E:\` / `Z:\` leaks anywhere in `dist/`) |
| **Job 2 · `dist/` Artifact Integrity Gate** | Verified all `14` production HTML, WebP key-art, and SVG logo artifacts non-empty under `dist/arcade/*` & `dist/images/arcade/*` | **PASS** (`14 / 14` artifacts verified) |
| **Job 3 · Playwright Browser & WCAG 2.2 AA E2E** | `npx playwright test test/e2e/fds-arcade-release.spec.ts test/e2e/site-release-critical.spec.ts --project=chromium` | **PASS** (`8 / 8` specs PASS; `0` critical/serious WCAG 2.2 AA axe violations across `/arcade/` & all 4 game menus; `0` console/page errors) |
| **Job 3 · Static `dist/` Multi-Title Smoke QA** | `node scripts/arcade-site-qa.mjs` | **PASS** (`4 / 4` games + hub + Buck Run press + return nav, `0` errors) |

---

## 3. Hardware-Verification Evidence & Known Limitations

### Verified Desktop Hardware GPU (`rc4-deep-qa-final.json`)
- **Host:** Windows 11 Pro · Intel(R) Core(TM) i7-9850H @ 2.60 GHz · 31.7 GB RAM · Node `v24.19.0`.
- **Hardware WebGL Renderer:** `ANGLE (Intel, Intel(R) UHD Graphics 630 (0x00003E9B) Direct3D11 vs_5_0 ps_5_0, D3D11)` (`hardware: true`).
- **Measured Results:** All 4 games sustained a **locked `60.0 FPS`** (`p50: 16.7 ms`, `p95: 16.7–16.8 ms`, `p99: 16.8 ms`), input-to-frame latency `12.3–14.7 ms`, 10× consecutive restart max latency **`41–50 ms`**, and `0` runtime/WebGL errors.
- **Software Rasterizer Auto-Fallback:** When SwiftShader/software WebGL is detected, `shouldPreferCanvasRenderer()` routes automatically to Phaser Canvas2D, sustaining **`60.0 FPS`** (`40–96 ms` max restart) with verified visual parity.

### Known Limitations & Open Manual Gates
1. **Physical Mobile Devices Not Tested in Automation:** Mobile responsiveness (`320×568` through `430×932` + `1024×768` + portrait/landscape rotation) was verified in Chromium device emulation, **not** on physical iOS Safari or Android Chrome hardware.
2. **Subjective Audible Audio Mix Unverified:** Web Audio node limits, anti-clipping `DynamicsCompressorNode`, mute synchronization, and tab-hide suspension are programmatically verified, **not** audibly listened to over physical speakers/headphones.
3. **Public Leaderboards Disabled by Policy:** `PUBLIC_LEADERBOARD_ENABLED = false` across all titles; scores remain strictly local-only until an authorized server-validated backend exists (`\$0` paid infrastructure policy).
4. **Root Dev-Only Advisory Note:** `npm audit` reports `0` high/critical vulnerabilities everywhere and `0` production vulnerabilities (`--omit=dev`); 5 pre-existing moderate build-time advisories remain in root Astro/Vite dev tooling (`0` vulnerabilities in `arcade/` and `arcade/buck-run/`).

---

## 4. Asset Licensing & Provenance Summary

Full itemization is recorded in `arcade/docs/Asset_Provenance_Register.md`:
- **100% Commercial-Use Clean at \$0.00 Cost:** All 4 key-art WebP illustrations, 4 hand-authored SVG logos, procedural Canvas2D/Phaser textures, and real-time Web Audio synthesizers are original FDS creations.
- **Open-Source Runtime Dependencies:** `phaser` (MIT), `matter-js` (MIT, isolated strictly to *Ragdoll Rampage*), and self-hosted Latin-only `@fontsource/*` fonts (OFL-1.1 / Apache-2.0). Zero paid stock assets, zero Fab/Unreal redistributions, and zero *Hackmanite* or *Devil's Country* IP exposure.

---

## 5. Deployment Checklist (Requires Explicit Owner Authorization)

1. **Complete Owner Manual Acceptance:** Walk through `arcade/docs/Release_Package/OWNER_MANUAL_ACCEPTANCE_CHECKLIST.md` on desktop and at least one physical mobile phone.
2. **Push Release Branch (Owner-Authorized Only):**
   ```powershell
   Set-Location E:\FDS-Arcade-Release
   git status --short   # Must be empty
   git push -u origin codex/fds-arcade-final-release
   ```
3. **Open Pull Request to `main`:** Use the prepared title and body in `arcade/docs/Release_Package/PULL_REQUEST_DRAFT.md`.
4. **Verify GitHub Actions CI (`Deploy to GitHub Pages` workflow on PR):**
   - Confirm `Dependency Security Gate`, `Unit, Kayla Gates & Production Build`, and `Playwright Browser Certification` all turn green (note: `Deploy to GitHub Pages` job automatically skips on `pull_request`).
5. **Merge & Post-Deploy Live Verification:**
   - Merge PR into `main` and wait for `Deploy to GitHub Pages` to publish.
   - Verify live HTTP 200 & interactive boot on:
     - `https://forgerdigitalsolutions.com/arcade/`
     - `https://forgerdigitalsolutions.com/arcade/buck-run/`
     - `https://forgerdigitalsolutions.com/arcade/territory-rush/`
     - `https://forgerdigitalsolutions.com/arcade/ragdoll-rampage/`
     - `https://forgerdigitalsolutions.com/arcade/the-hollow-woods/`
   - Run `npm run kayla:verify:live` to confirm Kayla live widget health remains intact.

---

## 6. Rollback Instructions

### A. Pre-Merge Abort (Zero Remote Impact)
Because `codex/fds-arcade-final-release` is strictly local, if any issue is found during manual testing before push/merge, no production rollback is required—fix on `codex/fds-arcade-final-release` or leave `origin/main` at `135e8e1`.

### B. Post-Merge Full Rollback to Pre-Arcade-Expansion Baseline (`135e8e1`)
If a regression is discovered on `https://forgerdigitalsolutions.com` after merging into `main`:
```powershell
git checkout main
git pull origin main
# Revert the merge commit cleanly (restores original /arcade/ & Buck Run v1.0 baseline without rewriting history)
git revert -m 1 <MERGE_COMMIT_SHA> --no-edit
npm run validate
git push origin main
```
GitHub Actions (`deploy.yml`) will automatically rebuild and redeploy the previous `main` snapshot within ~3–4 minutes while preserving existing visitors' `buck-run:save:v1` local browser saves untouched.
