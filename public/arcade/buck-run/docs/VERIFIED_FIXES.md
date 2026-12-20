# Verified fixes — Buck Run: Open Season

Date verified: 2026-12-20
Release branch: `devin/buck-run-final-release`

This file records defects that were reproduced, fixed, and covered by regression evidence during the final local release pass. It is limited to verified work; it is not a list of every design iteration.

## 1. Results actions could be clipped in phone landscape

- **Reproduction:** 844×390 mobile emulation reached the results screen; the results panel was taller than the viewport and the primary actions could be clipped or unreachable.
- **Root cause:** the game-over panel did not separate scrollable run details from the action row or account correctly for small-height safe-area-constrained viewports.
- **Fix:** the panel now uses a bounded two-row layout: run details scroll inside `.go-scroll` while **Run Again**, **Share Score**, and **Main Menu** remain visible in `.overlay-actions`.
- **Regression evidence:** Playwright mobile projects verify all three actions are fully inside the 844×390 viewport and that retry starts a clean run. Final captures: `screenshots/gameover-landscape.png` and `screenshots/gameover-mobile.png`.

## 2. Fast bullets could pass through the buck between frames

- **Reproduction:** deterministic unit coverage used large frame steps; a bullet could move from one side of the player capsule to the other without the old end-of-frame overlap test detecting it.
- **Root cause:** projectile collision sampled only the bullet's final position for a frame.
- **Fix:** projectile collision now performs swept segment/box intersection in player-relative space. Near-miss distance also uses the closest point on the relative-motion segment.
- **Regression evidence:** `tests/engine.test.ts` includes fast-crossing projectile cases at multiple frame rates (`1/120`, `1/60`, `1/30`, and clamped `0.05` seconds).

## 3. A blocked dodge could move into or through an intermediate obstacle

- **Reproduction:** a two-cell dodge whose intermediate cell contained an obstacle could still be treated as movement toward that cell/final cell in edge cases.
- **Root cause:** the movement planner checked final occupancy but did not consistently reject movement through a blocked intermediate cell.
- **Fix:** an obstacle in the first/intermediate dodge cell now emits a blocked result and does not consume the cooldown or increment the dodge count. If only the final cell is blocked, the buck may complete the clear one-cell portion.
- **Regression evidence:** `tests/engine.test.ts` covers both intermediate-cell and final-cell blockage.

## 4. Traffic spacing measured the wrong physical invariant

- **Reproduction:** inspection of lane construction showed the generator advanced by whole vehicle width plus gap. Because positions are vehicle centres, this did not ensure the intended edge-to-edge clearance for adjacent vehicles of different widths, especially at wraparound.
- **Root cause:** centre-to-centre advancement used `currentWidth + gap` instead of `currentWidth / 2 + gap + nextWidth / 2`.
- **Fix:** lane advancement now uses half the current vehicle width, the allocated physical edge gap, and half the next vehicle width, including wraparound. The intended minimum physical edge clearance remains `MIN_VEHICLE_GAP` (96 px).
- **Regression evidence:** `tests/core.test.ts`, `tests/world.test.ts`, and `tests/fairness.test.ts` assert the physical edge-to-edge invariant. The 10,000-seed fairness sweep passes with this stricter check.

## 5. Desktop browsers could show mobile touch controls

- **Reproduction:** desktop Chromium on a touchscreen-capable Windows host reported `navigator.maxTouchPoints = 10`; desktop WebKit reported `'ontouchstart' in window` even with `maxTouchPoints = 0`. The old heuristic displayed the touch D-pad/action buttons over desktop gameplay.
- **Root cause:** touch controls were enabled by the mere presence of touch capability rather than the primary input type.
- **Fix:** touch controls now key off the primary coarse-pointer media query, `(pointer: coarse)`. Mobile emulation matches it; desktop fine-pointer browsers do not.
- **Regression evidence:** desktop E2E asserts `#touch-controls` is hidden and `#desktop-hint` is visible; mobile E2E asserts the opposite and exercises the controls. The final visual captures show clean desktop gameplay and touch controls on mobile.

## 6. The scrollable results details were not keyboard reachable in Safari

- **Reproduction:** axe-core reported one serious `scrollable-region-focusable` violation for `.go-scroll` in the 844×390 game-over state.
- **Root cause:** the overflow region was scrollable by pointer but not focusable, so Safari keyboard users had no reliable way to scroll clipped details.
- **Fix:** `.go-scroll` is now `tabindex="0"` with a visible focus outline, and the overlay Tab trap includes non-negative tabindex elements.
- **Regression evidence:** desktop E2E verifies Shift+Tab/Tab focus movement between the share text field and scroll region; mobile landscape E2E verifies the region is focusable and actually overflows; the final axe scan reports 0 violations across 12 states.

## 7. Non-deterministic browser traffic-death validation

- **Problem:** the prior WebKit desktop test could stand in randomly seeded Classic traffic for a 60-second wall-clock timeout without reaching game over. Headless WebKit in this environment produced very low rAF rates, while the engine clamps each frame's simulation step, so wall-clock browser time did not reliably reproduce the intended scenario.
- **Fix:** the test now uses a fixed UTC Daily Challenge seed (`2026-07-15`) verified in the real engine to produce vehicle game over in about 7.12 simulated seconds after one hop. The test also proves the fixed date reaches the engine by asserting the HUD daily label.
- **Regression evidence:** the deterministic test passes in Chromium desktop, Firefox desktop, and WebKit desktop in the final cross-browser matrix.

## 8. Software WebGL made the production game run at about 20 FPS

- **Reproduction:** headless Chromium on the final Windows host exposed WebGL only through SwiftShader. A blank page measured about 60 FPS while gameplay measured about 20 FPS with frequent long tasks. Forcing Phaser Canvas measured 60 FPS with zero long tasks and visually equivalent sprite output.
- **Root cause:** the environment had no GPU-backed WebGL. Phaser AUTO correctly preferred WebGL, but software rasterization was more expensive than the Canvas path for this 2D game.
- **Fix:** `src/game/renderer.ts` reads the WebGL renderer string and chooses Phaser Canvas for known software rasterizers (`SwiftShader`, `llvmpipe`, `softpipe`, `software`, Microsoft Basic Render Driver). Other environments continue through Phaser AUTO and can use hardware WebGL. The low-power Canvas path also disables decorative leaf animation and expensive backdrop blur.
- **Regression evidence:** `tests/core.test.ts` covers software/hardware renderer-name detection; `scripts/profile-release.mjs` reports `rendererType`. The final production profile measured 59.95 FPS mean, p95 frame time 16.8 ms, and zero long tasks.

## 9. The mobile woodland backdrop URL was base-path dependent

- **Reproduction:** the inline decorative underlay referenced the SVG without the Vite base URL, so a production deployment under `/arcade/buck-run/` could request the wrong path.
- **Root cause:** static HTML cannot know the Vite base unless the `%BASE_URL%` placeholder is used.
- **Fix:** the source HTML now uses `%BASE_URL%roadside-backdrop.svg`; the built page references `/arcade/buck-run/roadside-backdrop.svg`.
- **Regression evidence:** the production asset was served with HTTP 200 in the browser matrix and Astro site QA checks the same path in the integrated build.

## 10. The press kit hotlinked third-party font CDN resources

- **Reproduction:** the sponsor/press page loaded Google Fonts stylesheets/font binaries from external CDN URLs.
- **Root cause:** the standalone press HTML was authored before the final licensing/privacy review.
- **Fix:** only the required Latin WOFF2 files are bundled under `public/press/fonts/` with their SIL Open Font License texts; the press page now uses local `@font-face` rules and no CDN font requests.
- **Regression evidence:** `docs/ASSET_LICENSES.md` records the files and licenses; browser QA loads the press page with all local images/assets successfully.

## Evidence index

Final local evidence is summarized in `docs/TESTING.md` and `docs/FINAL_RELEASE_REPORT.md`. Machine/browser evidence generated during this pass is under the local, untracked `validation-logs/` directory; screenshots are committed under `screenshots/` and press copies under `public/press/screenshots/`.

## PR #13 release checks - 2026-12-20 - Devin

- Verified: the tall stacked promotion exceeded the mobile homepage budget in Actions run 50603882015. The compact phone layout passes the unchanged 390x844 height and overflow test in `test/e2e/perf-animation-lifecycle.spec.ts`.
- Verified: a forward dodge could skip the creek checkpoint and strand the buck below the movement floor. The crossed rest row now becomes the checkpoint. `tests/engine.test.ts` checks movement after a sink.
- Verified: stale tab snapshots could overwrite progress and the reset flag outlived the Settings button. Writes now use the latest available save, and confirmation belongs to the visible button. `tests/e2e/game.spec.ts` covers sequential writes in two tabs and leaving and reopening Settings.
