# Pull Request Draft — FDS Arcade Multi-Title Expansion (v1.0)

> **Publication Hold:** Do **NOT** push `codex/fds-arcade-final-release` or open this PR until the Owner completes manual acceptance and explicitly authorizes publication.

- **Source Branch:** `codex/fds-arcade-final-release`
- **Target Branch:** `main`
- **Proposed PR Title:** `feat(arcade): launch 4-title FDS Arcade hub, @fds/arcade-sdk, Territory Rush, Ragdoll Rampage & The Hollow Woods`

---

## PR Description Body (Ready to Paste)

### Summary
Expands the Forger Digital Solutions Arcade (`/arcade/`) from a single-title page into a cohesive **four-title original browser game showcase** powered by a modular internal `@fds/arcade-sdk`, while preserving **Buck Run: Open Season** (`91/91` tests + 10,000-seed fairness guarantee).

### What's Included
| Surface | Genre & Identity | Technical Highlights |
| :--- | :--- | :--- |
| **FDS Arcade Hub (`/arcade/`)** | Editorial game-discovery showcase | Bespoke painted WebP key art + hand-authored SVG logos for all 4 titles, zero generic template cards, live `localStorage` personal-best sync across all 4 games, full `@astrojs/sitemap` coverage. |
| **`@fds/arcade-sdk` (`arcade/shared-sdk/`)** | Shared local-first TypeScript SDK | Versioned `SaveManager` (`:corrupt-backup` quarantine + `64 KB` import validation), edge-triggered `InputManager` with DOM focus guard, `AudioManager` (`DynamicsCompressorNode` limiter + voice cap + tab suspend), `shouldPreferCanvasRenderer()` software-WebGL fallback probe, UTC `DailyChallengeService`, `AchievementService`, `AccessibilityManager`, `PerfMonitor`, local-only `LeaderboardClient` (`PUBLIC_LEADERBOARD_ENABLED = false`). |
| **Territory Rush (`/arcade/territory-rush/`)** | Vector reflex & territory capture | Fixed-timestep corridor simulation (`356.9 kB` gz, `0 B` Matter.js), Square (`×2.5`), Blast (+ shield), and Chain (`×5`) combos, swept Laser Gate collision, Endless + Daily Seed, floating touch thumbstick. |
| **Ragdoll Rampage (`/arcade/ragdoll-rampage/`)** | Physics arena combat | Isolated `matter-js` (`26.71 kB` gz) 5-joint ragdoll fighters, Brawler / Marksman / Road Warrior styles, 4-spring Iron Hog suspension buggy, 3 destructible arenas with WebGL/Canvas2D parity, 2-zone mobile controls. |
| **The Hollow Woods (`/arcade/the-hollow-woods/`)** | Survival horror & procedural mystery | Day/Night woodland survival (`360.9 kB` gz, `0 B` Matter.js), volumetric campfire & zero-lag directional lantern chiaroscuro lightmap, parchment Field Journal, 3 distinct supernatural threats (*The Watcher*, *The Mimic*, *The Hollow One*) verified non-contradictory across 30 seeds, 100% muted-play visual sound ripples. |
| **Buck Run: Open Season (`/arcade/buck-run/`)** | Cartoon endless arcade survival | Preserved core gameplay & saves; added squash-and-stretch hop polish, `320×568` `DODGE` touch-button compaction, `onKeyDown` Element guard, and sanitized public doc path metadata. |

### CI & Automated Verification
- **Dependency Security:** `npm audit --audit-level=high` (`0` high/critical across root, `arcade/`, and `arcade/buck-run/`).
- **Unit & Simulation Suites:** **`1,211 / 1,211` Vitest PASS** (`1,091` root website/Kayla + `91` Buck Run + `10` `@fds/arcade-sdk` + `8` Territory Rush + `6` Ragdoll Rampage + `5` The Hollow Woods).
- **Site & Kayla Validation (`npm run validate`):** Kayla drift `0` · Kayla golden **`392 / 392`** · `astro check` `0` errors (`180` files) · `astro build` `72` pages · **`8,599` internal links across `77` pages (`0` broken)** · `sitemap-0.xml` verified for all 6 Arcade routes · secret & private-path scans PASS (`0` leaks).
- **Browser & WCAG 2.2 AA Certification:** `test/e2e/fds-arcade-release.spec.ts` + `site-release-critical.spec.ts` (**`8 / 8` PASS**, `0` critical/serious axe violations), `scripts/arcade-site-qa.mjs` (**PASS**), 7-viewport/orientation/save-quarantine matrix (**PASS**), desktop hardware WebGL (`Intel UHD Graphics 630 D3D11`) **`60.0 FPS`** across all 4 games (`41–50 ms` max 10× restart).

### Manual Owner Sign-Off Checklist
- [ ] Desktop browser gameplay & audio balance verified (`OWNER_MANUAL_ACCEPTANCE_CHECKLIST.md`)
- [ ] Physical iOS Safari touch, safe-area, and audio unlock verified
- [ ] Physical Android Chrome touch, orientation, and framerate verified

### Rollback Plan
Revert merge commit cleanly via `git revert -m 1 <merge-sha>` on `main`; GitHub Actions automatically redeploys the pre-expansion baseline while keeping existing `buck-run:save:v1` client saves intact.
