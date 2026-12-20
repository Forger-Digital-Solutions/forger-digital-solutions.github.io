# Testing and quality assurance

Verification date: 2026-12-20
Release branch: `devin/buck-run-final-release`
Host: Windows (`win32 10.0.26300 x64`), Intel Core i7-9850H, Node.js 24.19.0, npm 11.17.0
Browser versions: Chromium 161.0.8219.4, Firefox 162.0.1, WebKit 27.2 (Playwright-managed builds)

All game commands were run from `arcade/buck-run/`. Unless noted otherwise, browser checks ran against the production `dist/` build served locally at `http://127.0.0.1:4283/arcade/buck-run/`.

## 1. Static checks, unit tests and production build

| Check | Command | Final result |
| --- | --- | --- |
| TypeScript strict type-check | `npm run check` | **Pass**, exit 0 |
| Unit/fairness tests | `npm test -- --reporter=dot` | **Pass**: 4 files, **90 tests**, 0 failed |
| Production build | `npm run build` | **Pass**, exit 0; `index-BNRLe8e1.js` 168.50 kB / 54.04 kB gzip, `index-maLyhkib.css` 67.57 kB / 17.69 kB gzip, Phaser chunk 1,208.05 kB / 332.16 kB gzip |
| Dependency audit | `npm audit --json` | **0 vulnerabilities** in the game package (102 total dependencies) |

The exact final build log is in local `validation-logs/final-build.log`; unit output is in `validation-logs/final-vitest.log`. Those logs are intentionally untracked working evidence.

### Unit-test coverage

- `tests/core.test.ts`: seeded RNG, daily helpers, difficulty, traffic specs and spacing, hunter archetypes/timing/fairness helpers, Buck Fever, scoring, achievements, cosmetics, save normalization/fallback, analytics privacy/sanitisation and software-WebGL renderer-name detection.
- `tests/world.test.ts`: deterministic generation, different seeds, safe opening, long chunk continuity, heavy/rest separation, lane direction, physical vehicle spacing, stream support reachability, item/trap/hunter/decoration placement.
- `tests/engine.test.ts`: movement, hop buffering, boundaries, blocked hops, dodge travel/cooldown, pause/resume, restart state, frame-delta clamping, scoring, acorns, road bonuses, milestones, near misses, vehicle collision/invulnerability/game over, water/traps, hunter aim/lock/fire/reload/cancel, simultaneous aimers, bullet expiry/hit/dodge, swept fast-projectile collision, blocked intermediate dodge cells, Buck Fever behavior and Daily Challenge seeds.
- `tests/fairness.test.ts`: deterministic sweep and daily reproducibility described below.

## 2. Procedural fairness sweep

`tests/fairness.test.ts` evaluates **10,000 deterministic seeds** and 32 generated chunks per seed. It passed as part of the 90-test Vitest run.

Properties actually checked:

- fixed safe spawn row with no traffic or obstacles;
- chunk/row continuity and legal terrain transitions;
- rest rows after heavy chunks and before streams;
- nondecreasing bounded difficulty tier in the sampled portion;
- hunter placement, minimum 1.2 s warning and positive reload timing;
- valid road direction/speed and alternating adjacent lanes;
- at least two vehicles per lane and at least 96 px of physical edge-to-edge spacing, including wraparound;
- five stream supports per water row and a centre-corridor landing at sampled drift times;
- a nonzero static forward landing route through obstacle/trap grids when lateral movement is allowed;
- identical UTC daily generation at the start and end of the same date, and a different seed after midnight.

Important boundary: this is not a mathematical proof that every timed crossing is subjectively fair or always possible. The static-route model does not simultaneously solve moving traffic, drifting supports, bullets and camera pressure. The sweep verifies the implemented structural invariants listed above; subjective fairness still depends on playtesting.

## 3. Playwright cross-browser end-to-end matrix

Configuration: `playwright.config.ts`
Final command:

```bash
BUCK_RUN_TEST_URL=http://127.0.0.1:4283/arcade/buck-run/ \
PLAYWRIGHT_BROWSERS_PATH="$PWD/.pw-browsers" \
npx playwright test --reporter=json
```

Final machine report: `validation-logs/final-e2e-report.json` and exit code 0.

| Project | Passed | Failed | Skipped by project design |
| --- | ---: | ---: | ---: |
| Chromium desktop, 1365×820 | 7 | 0 | 4 |
| Chromium mobile, Pixel 7 emulation | 4 | 0 | 7 |
| Firefox desktop, 1365×820 | 7 | 0 | 4 |
| WebKit desktop, 1365×820 | 7 | 0 | 4 |
| WebKit mobile, iPhone 13 emulation | 4 | 0 | 7 |
| **Total** | **29** | **0** | **26** |

Discovery/execution accounting: **11 scenarios × 5 projects = 55 discovered entries; 29 executed and passed, 0 failed, 0 flaky, 26 skipped intentionally** because desktop-only and mobile-only scenarios do not apply to every project. Duration: 247.6 s.

Covered behavior includes:

- branded menu metadata, artwork, canonical URL and absence of page errors;
- all menu screens, Back/Escape behavior, settings persistence and two-step reset;
- keyboard gameplay, scoring, dodge cooldown, pause/resume, restart and quit;
- Daily Challenge labeling and deterministic same-daily restart;
- deterministic traffic defeat, results actions and clean retry;
- storage-blocked fallback;
- primary-input-aware touch controls (hidden on fine-pointer desktop, visible on coarse-pointer mobile);
- real CDP touch swipe in Chromium and D-pad input in all mobile projects;
- touch dodge/pause/resume;
- 360×800, 390×844, 430×932, 768×1024 and 844×390 viewport checks;
- no horizontal overflow and visible touch controls/action buttons;
- landscape results actions fully inside the 844×390 viewport;
- keyboard-focusable results scrolling and immediate retry;
- production mobile woodland-backdrop URL returning HTTP 200;
- deterministic WebKit-safe game-over reproduction using fixed UTC daily seed `2026-07-15`.

The deterministic daily course is a test fixture chosen because the real engine reaches vehicle game over after one hop in about 7.12 simulated seconds. This avoids wall-clock flakiness in slow headless WebKit without weakening the gameplay assertions.

## 4. Performance profiling

Final command:

```bash
node scripts/profile-release.mjs http://127.0.0.1:4283/arcade/buck-run/
```

Final output: `validation-logs/final-performance-profile.log`.

| Measurement | Final result |
| --- | --- |
| Blank-page rAF baseline | 59.67 FPS |
| Menu rAF after adaptive low-power styling | 60.00 FPS |
| 20 s gameplay mean rAF | **59.95 FPS** |
| Gameplay frame time | p50 16.7 ms, p95 16.8 ms, p99 16.8 ms, max 33.4 ms |
| Long tasks during gameplay | **0** |
| Initial same-origin resources | 8 resources, ~470,022 transfer bytes / ~467,622 encoded bytes |
| Navigation load event | 281 ms after cache-disabled local navigation |
| LCP before input | 944 ms |
| Menu ready with fonts | 1,674 ms (includes procedural art/boot preparation) |
| Renderer selected in this environment | Canvas (`rendererType: "canvas"`) |
| JS heap before restarts / after 5 / after 30 | 7.16 MB / 8.18 MB / 8.63 MB |
| DOM/CDP nodes before / after 30 restarts | 665 / 788 (document element count separately observed stable) |
| JS event listeners before / after 30 restarts | 109 / 109 |
| Console errors, failed requests or page errors during profile | 0 |

### Renderer finding and fix

Before the fix, headless Chromium exposed WebGL only through SwiftShader. A blank page ran at 60 FPS but gameplay ran at about 20 FPS with 162 long tasks in 20 seconds. Forcing Phaser Canvas produced exactly 60 FPS with zero long tasks and visually equivalent output for this sprite-based game.

The production game now probes the WebGL renderer name. Known software rasterizers (`SwiftShader`, `llvmpipe`, `softpipe`, `software`, Microsoft Basic Render Driver) use Phaser Canvas; other browsers continue through Phaser AUTO and can use hardware WebGL. The same probe also disables the decorative leaf animation and backdrop-blur effects in the low-power Canvas path. After that change, both menu and gameplay measured 60 FPS in the software-rendered test environment.

Restart memory interpretation: heap rises sharply after the first few restarts and then much more slowly (8.18 MB after 5 to 8.63 MB after 30), while event listeners stay constant and document element counts remain stable. This looks like one-time warm-up/allocator retention rather than an unbounded listener or DOM leak. It is not proof of the absence of all memory leaks over hours of play.

Performance limitations: these are local headless-browser measurements on one Windows host. They do not prove 60 FPS on every physical phone, GPU or browser. Hardware WebGL devices follow a different renderer path than the software-WebGL path measured here.

## 5. Accessibility verification

Final command: local `buck-run-accessibility-final.mjs` harness using `@axe-core/playwright` 4.11.0 against the production build.

Result: **12 states scanned, 0 axe-core violations**:

1. desktop menu
2. desktop How to Play
3. desktop Achievements
4. desktop Bucks
5. desktop Settings
6. desktop gameplay HUD
7. desktop pause overlay
8. desktop game over
9. desktop game-over manual share fallback
10. mobile portrait menu
11. mobile portrait gameplay
12. mobile landscape game over

Additional browser assertions cover visible focus, keyboard focus containment in overlays, Shift+Tab movement into the manual share field and results scroll region, accessible names for icon buttons, live status text, non-color hunter warning text, reduced-motion settings and keyboard/touch reachability.

Accessibility limitations: axe-core and keyboard/browser emulation do not replace screen-reader or physical-device testing. No NVDA, JAWS, VoiceOver or TalkBack pass was available in this environment.

## 6. Audio verification

Implementation review confirms that all music/effects are synthesized with Web Audio, unlocked from a user gesture, master volume/mute are persisted, pause ducks ambience, and short-lived oscillator/noise nodes are stopped after use. The long-lived singleton uses one noise buffer and one ambience timer for the page lifetime; restarting a run does not create a new `SoundEngine` or AudioContext.

Automated browser tests exercise mute/settings controls without page errors. Physical audible listening and audio-quality review were **not available** in this headless environment, so sound quality is implementation-reviewed but not subjectively approved.

## 7. Security and privacy checks

- Game package `npm audit --json`: **0 vulnerabilities**.
- Root site `npm audit --json`: **5 moderate advisories** in the build-time Astro/SVGO chain (`astro`, `@astrojs/node`, `svgo`, `css-select`, `css-what`). They are not shipped game runtime code; the static site has no Astro server runtime in the published artifact. The suggested npm fix would downgrade `astro`/`@astrojs/node` across major versions and was not applied. The prior `semver` vulnerability was fixed with a lockfile override.
- No secrets, API keys, access tokens or private credentials were found in the Buck Run source/static payload by targeted scanning.
- No external scripts, fonts, images, trackers, CDNs or analytics providers are loaded at runtime.
- Local storage contains save data and aggregate local analytics only; no account, name, email, precise score identity or user-generated content is collected.
- `window.fdsBuckRunAnalytics` is an optional hand-off only. No adapter is installed by the site, Global Privacy Control/Do Not Track suppress forwarding, and external properties are allowlisted/coarse.
- HTML rendering uses constant game-controlled labels. The manual share fallback assigns text through `textarea.value`, not HTML injection.

## 8. Visual evidence

Final captures are committed in `screenshots/`; press copies are in `public/press/screenshots/`. They were captured from the final local production build after the renderer and layout fixes. Key files:

- `menu-desktop.png`, `menu-mobile.png`
- `gameplay-desktop.png`, `gameplay-mobile.png`, `gameplay-landscape.png`
- `hunter-targeting.png`, `buck-fever.png`
- `gameover.png`, `gameover-mobile.png`, `gameover-landscape.png`, `gameover-new-best.png`, `gameover-share-fallback.png`
- `howto.png`, `howto-mobile.png`, `achievements.png`, `bucks.png`, `settings.png`, `pause-desktop.png`, `pause-mobile.png`
- `website-home-feature.png`, `website-arcade-page.png`, `website-arcade-mobile.png`, `website-press-page.png`
- `press.png`, `press-full.png` — final press-kit renders captured from the integrated Astro build

Capture output: `validation-logs/final-screenshot-capture.log`. Website captures are refreshed by `scripts/buck-run-site-qa.mjs` after the Astro integration build. Legacy aliases `pause.png` and `gameplay-start.png` were refreshed from final-build captures so no stale pre-fix screenshot remains in the evidence directory.

## 9. Website validation

Final results after synchronizing the production game payload into `public/arcade/buck-run/`:

| Root-site check | Result |
| --- | --- |
| `npm run validate` | **Pass**, exit 0 |
| `astro check` inside validation | 0 errors, 0 warnings, 3 pre-existing unrelated hints |
| Astro production build | **Pass**, 72 pages built |
| `node scripts/check-internal-links.mjs` | **Pass**, 8,582 internal links across 74 pages, 0 broken |
| Validation-live Vitest target inside `npm run validate` | 1 file / 5 tests passed |
| Full root `npm test -- --reporter=dot` | **68 files / 1,091 tests passed**, 0 failed |
| `node scripts/buck-run-site-qa.mjs` | **Pass**, exit 0: homepage spotlight/navigation, `/arcade/` desktop/mobile, static game refresh/assets/metadata and press images/layout/report link all verified with no page errors |

The relevant commands are:

```bash
# repository root
npm run validate
npm test -- --reporter=dot
npm run build
node scripts/check-internal-links.mjs
node scripts/buck-run-site-qa.mjs
```

Local command evidence is in the untracked repository-root logs `validation-logs-root-final-validate.log`, `validation-logs-root-final-vitest.log`, `validation-logs-root-final-build-after-sync.log`, `validation-logs-root-final-links-after-sync.log` and `validation-logs-root-final-site-qa.log`.

## 10. Known verification limitations

- Browser mobile results are emulation, not physical-device testing.
- No real Safari on iOS/macOS was available; WebKit is the closest local proxy.
- No audible sound evaluation was available.
- No screen-reader pass was available.
- Hardware-GPU WebGL performance was not measurable in this headless software-rendered host; the hardware path is preserved but not benchmarked here.
- Extended multi-hour memory behavior was not tested.
- The static fairness sweep does not prove every dynamic crossing is fair.
