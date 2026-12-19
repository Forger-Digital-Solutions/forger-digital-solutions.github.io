# Testing and quality assurance

All commands below were run from `arcade/buck-run/` on 2026-12-19 in the development VM (Linux, Node.js, no display server).

## 1. Automated checks that ran

| Check | Command | Result |
| --- | --- | --- |
| TypeScript strict type-check (src, tests, configs) | `npm run check` | **Passed**, exit 0 |
| Production build | `npm run build` | **Passed**, exit 0, built in ~4.4 s |
| Unit tests | `npx vitest run` | **Passed**: 3 files, **81 tests**, 0 failed (~1.6 s) |
| Playwright test discovery | `npx playwright test --list` | **Passed**: 18 tests (9 per project) in `tests/e2e/game.spec.ts` |
| Playwright browser run | `npx playwright test --project=chromium-desktop -g "loads the branded menu"` | **Failed to launch** — environment limitation, see below |

### Unit test coverage (81 tests)

- `tests/core.test.ts` (34 tests): seeded RNG determinism and ranges, daily seed/UTC date helpers, difficulty tiers, traffic specs and lane motion, hunter archetype selection/aim/reload/range/fairness helpers, Buck Fever energy and activation rules, scoring values and milestones, achievement unlocking, cosmetic buck unlocks, save normalization/recording/settings/reset, storage fallback, analytics allowlist/sanitisation/GPC-DNT handling.
- `tests/world.test.ts` (12 tests): deterministic generation for the same seed, different worlds for different seeds, safe opening sequence, 80-chunk continuity (row indices, y positions, chunk kinds, no impossible transitions), heavy chunks separated by rest rows, lane counts and alternating directions, every lane has traffic with a gap of at least 96 px, streams always provide logs and stones with a middle support at every moment and full corridor reachability over a drift cycle, traps and acorns clear of blockers and inside the playfield, hunters only in hunting chunks with valid archetypes, decoration placement.
- `tests/engine.test.ts` (35 tests): movement per input, hop duration, buffered input, forward scoring and metres, boundary clamping and blocked hops, camera never moves backwards, dodge distance/cooldown/facing, Fever dodge cooldown, pause/resume freezing time and input, pause ignored after game over, dt clamping, fresh restart, acorn scoring, road crossing bonus and achievement, 100 m milestone, vehicle near miss (once per vehicle), vehicle collision/invulnerability/game over, water soak and respawn, standing on a support stays dry, trap snap and re-arm, hunter detect → aim → lock → fire → reload, aim cancel on a rest row, no aiming at a safe buck, at most two simultaneous aimers, bullet dodge/far miss/expiry, bullet hit and invulnerability, Fever activation/slowdown/double points/energy pause/expiry/no re-activation, daily seed equality and classic/daily seed handling.

### Playwright end-to-end tests (written, not executed in this VM)

`tests/e2e/game.spec.ts` contains 9 scenarios, each listed for the `chromium-desktop` (1365×820) and `chromium-mobile` (Pixel 7) projects:

1. Branded menu loads with metadata, OG image, canonical URL, artwork and no page errors.
2. Every menu screen opens and returns with Back or Escape (How to Play, Achievements, Bucks, Settings).
3. Settings persist locally; two-step progress reset works.
4. Classic run with keyboard, dodge cooldown, pause/resume, restart and quit.
5. Daily Challenge mode label, pause subtitle and same-daily restart.
6. Standing in traffic ends the run; game-over summary and clean retry.
7. Storage-blocked fallback (localStorage throws) still boots and plays.
8. Mobile: touch controls visible, D-pad tap, real CDP swipe, dodge button, touch pause/resume.
9. Mobile: menu and How to Play fit a phone viewport without horizontal scrolling.

Desktop scenarios are skipped in the mobile project and mobile scenarios are skipped in the desktop project.

**Why the browser run failed here:** Playwright's bundled Chromium cannot start in this VM because required system libraries are missing:

```
chrome-headless-shell: error while loading shared libraries: libglib-2.0.so.0: cannot open shared object file
```

`sudo` is blocked (`no_new_privileges`), so the libraries cannot be installed. The same limitation blocks `npm run art` from rendering PNGs locally. Run `npm run test:e2e` on a normal workstation or CI runner with Playwright browsers installed (`npx playwright install chromium`).

## 2. Manual browser verification (cloud preview browser)

Because local Playwright could not launch, the production build was served with `vite preview` and exercised in the Freebuff cloud preview browser (Chromium) against the preview hostname. The following was observed directly:

### Desktop (1365×820)

- Menu loads after the branded loading screen; title, tagline, hero buck, Play, Daily Challenge, How to Play, Achievements, Bucks, Settings and the Press & Sponsor Kit link are visible. Screenshot: `screenshots/menu-desktop.png`.
- How to Play: the two top cards are equal height (473 px), the warning note renders as a block, no horizontal overflow. Screenshot: `screenshots/howto.png`.
- Unlockable Bucks: five cards in one row (197 px each), Classic equipped, four locked, no horizontal overflow. Screenshot: `screenshots/bucks.png`.
- Classic run: HUD shows `Classic`; one `ArrowUp` gives score 8; three `ArrowUp` presses give score 88 (28 progress + 60 road crossing), chunk label changes to `Clover Meadow`, Fever meter shows 8%, and the First Crossing toast appears. Screenshot: `screenshots/gameplay-desktop.png`.
- Dodge via `Shift`: dodge meter drops from 100% to 59% shortly after the dash, confirming the cooldown started.
- `P` pauses (`PAUSED`, score frozen for 450 ms), `P` resumes. HUD pause button pauses; Restart Run returns to a fresh run (3 hearts, score 0); Quit to Menu returns to the menu.
- Daily Challenge: HUD mode label shows `Dec 19, 2026`; `ArrowUp` scores 8; `Esc` pause subtitle reads `Daily Challenge · Dec 19, 2026 (UTC)`; Quit returns to menu.
- Natural game over: standing on the first traffic lane after one `ArrowUp` ended the run after about 19 s with score 83, 3 near misses, 0 roads crossed, 8 stat tiles, headline `THE FOREST WINS THIS ROUND`, personal best line. Screenshot: `screenshots/gameover.png`. Retry started a fresh run (3 hearts, score 0 → 8 after `ArrowUp`); pause and quit worked.
- Console: no page errors or uncaught exceptions were observed. The only console errors were `site.webmanifest` 403s from the preview proxy's manifest fetch; the same file returns HTTP 200 from the local preview server (`curl` check) and exists in `dist/`.

### Mobile / touch

Touch was emulated in the same preview browser through Chrome DevTools Protocol (`Emulation.setTouchEmulationEnabled`, mobile metrics, mobile user agent), because a fresh browser context without the preview auth cookie receives 403 from the preview proxy.

- At 390×844: menu fits exactly (scroll width 390, no horizontal overflow); `touch-enabled` class applied. Screenshot: `screenshots/menu-mobile.png`. How to Play has no horizontal overflow. Screenshot: `screenshots/howto-mobile.png`.
- At 390×844 gameplay: touch controls are visible, desktop hint hidden, D-pad up tap scores 8. Screenshot: `screenshots/gameplay-mobile.png`. Pause overlay fits the phone viewport. Screenshot: `screenshots/pause-mobile.png`.
- D-pad pointer input moves the buck and scores (8 after one up hop).
- Swipe: a touch swipe starting on the game canvas and ending 80 px higher moved the buck up and scored 8 (hearts unchanged). An earlier synthetic swipe dispatched directly on `#phaser-root` also scored.
- DODGE button: dodge meter dropped to 55%, confirming a two-cell dodge and cooldown.
- Pause button pauses and hides touch controls; Resume restores them.
- Touch-mode traffic death was also observed (game over overlay), and Retry returned to a fresh run with 3 hearts.

### Not verified

- **Real devices and other engines:** no testing on physical iOS/Android phones, Safari (macOS/iOS), Firefox or Edge. Only Chromium was available.
- **Audible audio:** the Web Audio engine initialised and no audio errors appeared, but sound output could not be listened to in the VM. Mute/volume persistence was verified through storage, not by ear.
- **Frame rate / performance profiling:** no FPS meter or long-session memory profile was run. See performance notes below for what is known.
- **The Playwright spec itself:** it type-checks and is discovered (18 tests), but it has not been executed end-to-end in a working browser. Treat it as ready-to-run CI coverage, not as a passing suite.
- **Root Astro site build:** see `docs/WEBSITE_INTEGRATION.md` for the status of the parent site build.

## 3. Performance notes

- Production build (`dist/`): **2.8 MB total**. Main app JS 164.05 kB (52.37 kB gzip), CSS 58.18 kB (15.48 kB gzip), Phaser 3.90 vendor chunk 1,208.05 kB (332.16 kB gzip), plus bundled font subsets and static images. Phaser is the dominant cost and is cached separately.
- All sprites, tiles, UI icons and audio are generated at boot; there are no sprite sheets or audio files to download.
- The game loop uses a fixed logical 960×640 canvas scaled with `Phaser.Scale.FIT`; the pure engine clamps delta time to 50 ms, so slow frames do not teleport hazards. Buck Fever slows the hazard clock, not the real-time clock.
- The world is generated in chunks ahead of the camera and rows behind the camera are pruned (rows, vehicles, hunters, obstacles, supports, traps, acorns), which bounds live object counts.
- No memory-leak measurement was performed. No FPS measurement was performed.

## 4. Known limitations and observations

- **Preview proxy manifest 403:** `site.webmanifest` is present and served with 200 by the static preview server, but the cloud preview proxy returned 403 for the browser's manifest fetch. This is an artefact of the preview environment, not the build; verify on the real host.
- **Mobile tall-screen layout:** on a 390×844 phone the 16:9-ish canvas sits at the top under the HUD and the D-pad/action buttons sit at the bottom, leaving a large empty band between them. This is intentional (the canvas is width-limited and the controls stay in thumb reach) but is a design trade-off worth reviewing on real hardware.
- **HUD density on small phones:** score, hearts, Fever meter, Fever button, mute and pause all fit in one row at 390 px, but labels are small. Check readability on real devices.
- **E2E timing:** the "ends the run when the buck stands in traffic" test depends on traffic arriving while the buck idles on the first lane; the manual run took ~19 s, and the test allows 60 s. If it proves flaky in CI, increase the timeout or seed the run.
- **`npm run art`:** the generator writes HTML renders to `scripts/out/` and then needs Playwright Chromium to rasterise them. In this VM it exits 1 at the Chromium launch step. The shipped PNGs were rendered from those HTML files in the cloud preview browser.
