/**
 * Sprint 05 FDS Arcade Release Candidate Acceptance Suite (Gates A through H).
 *
 * Reusable verification tool implementing all 8 required Sprint 05 quality gates:
 *   Gate A - Functionality (launch, canvas, zero console/page/HTTP errors)
 *   Gate B - Sustained Gameplay (multi-capture Territory Rush, sustained Jungle Swing,
 *            multi-exchange Ragdoll Rampage combat + two-thumb multi-touch isolation)
 *   Gate C - Fairness (no instant-death / softlock on start; pairs with deterministic unit suites)
 *   Gate D - Performance (desktop & mobile FPS, p50/p95 frame timings)
 *   Gate E - Recovery (P/Esc pause, resume, R retry from paused/playing, btn-pause cleanup,
 *            5x rapid restarts single-canvas invariant, mute toggle + localStorage reload persistence)
 *   Gate F - Compatibility (Chromium desktop/mobile, Canvas2D fallback, plus Firefox/WebKit if installed)
 *   Gate G - Regression (reported alongside Buck Run 91 unit + 29 Playwright E2E results)
 *   Gate H - Production Safety (verifies isolated branch and zero unauthorized live website edits)
 */

import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { preview } from 'vite';

const scriptsDir = fileURLToPath(new URL('.', import.meta.url));
const arcadeRoot = path.resolve(scriptsDir, '..');
const repoRoot = path.resolve(arcadeRoot, '..');

const localPwCache = path.join(os.homedir(), 'Desktop', 'buck-run-final-release', 'arcade', 'buck-run', '.pw-browsers');
if (!process.env.CI && !process.env.PLAYWRIGHT_BROWSERS_PATH && fs.existsSync(localPwCache)) {
  process.env.PLAYWRIGHT_BROWSERS_PATH = localPwCache;
}
const { chromium, firefox, webkit } = await import('@playwright/test');

const outDirArg = process.argv[2];
const evidenceRoot = outDirArg
  ? path.resolve(outDirArg)
  : path.join(arcadeRoot, 'docs', 'Gameplay_Evidence', 'sprint05_rc');
await mkdir(evidenceRoot, { recursive: true });

function percentile(sorted, p) {
  return sorted[Math.min(sorted.length - 1, Math.ceil(p * sorted.length) - 1)] ?? 0;
}

const TITLES = [
  { slug: 'territory-rush', playAction: 'play-endless', hook: '__FDS_TERRITORY_RUSH__' },
  { slug: 'jungle-swing', playAction: 'play-course', hook: '__FDS_JUNGLE_SWING__' },
  { slug: 'ragdoll-rampage', playAction: 'play-arena', hook: '__FDS_RAGDOLL_RAMPAGE__' },
];

async function measureRaf(page, durationMs = 2400) {
  const frames = await page.evaluate(async (ms) => {
    const f = [];
    await new Promise((resolve) => {
      const step = (now) => {
        f.push(now);
        if (now - f[0] < ms) requestAnimationFrame(step);
        else resolve();
      };
      requestAnimationFrame(step);
    });
    return f;
  }, durationMs);
  const deltas = frames.slice(1).map((t, i) => t - frames[i]).sort((a, b) => a - b);
  const meanFps = deltas.length > 0 ? (deltas.length * 1000) / (frames.at(-1) - frames[0]) : 0;
  return {
    samples: deltas.length,
    meanFps: Math.round(meanFps * 10) / 10,
    p50FrameMs: Math.round(percentile(deltas, 0.5) * 100) / 100,
    p95FrameMs: Math.round(percentile(deltas, 0.95) * 100) / 100,
  };
}

async function verifySecondaryBrowser(browserType, browserName, baseUrl, spec) {
  let browser;
  try {
    browser = await browserType.launch({ headless: true });
  } catch (err) {
    return { browser: browserName, status: 'SKIPPED_NOT_INSTALLED', detail: String(err.message).slice(0, 140) };
  }
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    const issues = [];
    page.on('pageerror', (e) => issues.push(`pageerror: ${e.message}`));
    page.on('console', (m) => { if (m.type() === 'error') issues.push(`console.error: ${m.text()}`); });
    await page.goto(baseUrl, { waitUntil: 'networkidle' });
    await page.waitForSelector('#ui-root .menu-screen', { timeout: 15_000 });
    await page.locator(`#ui-root [data-action="${spec.playAction}"]`).first().click();
    await page.waitForFunction(() => document.querySelector('#app')?.getAttribute('data-state') === 'playing', null, { timeout: 10_000 });
    await page.waitForTimeout(450);
    const canvasCount = await page.locator('#phaser-root canvas').count();
    if (canvasCount !== 1) issues.push(`Expected 1 canvas, got ${canvasCount}`);
    const renderer = await page.evaluate(() => document.querySelector('#phaser-root')?.getAttribute('data-renderer') ?? 'unknown');
    await page.close();
    return { browser: browserName, status: issues.length === 0 ? 'PASS' : 'FAIL', renderer, canvasCount, issues };
  } finally {
    await browser.close();
  }
}

async function verifyTitle(spec) {
  const gameRoot = path.join(arcadeRoot, spec.slug);
  const shotDir = path.join(evidenceRoot, spec.slug);
  await mkdir(shotDir, { recursive: true });

  const server = await preview({
    root: gameRoot,
    configFile: path.join(gameRoot, 'vite.config.ts'),
    preview: { host: '127.0.0.1', port: 0, strictPort: true },
  });
  const address = server.httpServer.address();
  if (!address || typeof address === 'string') throw new Error(`Preview bind failed for ${spec.slug}`);
  const baseUrl = `http://127.0.0.1:${address.port}/arcade/${spec.slug}/`;

  const result = {
    slug: spec.slug,
    verifiedAt: new Date().toISOString(),
    gates: {},
    desktop: null,
    mobile: null,
    canvasFallback: null,
    crossBrowser: [],
    pass: false,
    issues: [],
  };

  try {
    const browser = await chromium.launch({ headless: true });
    try {
      // 1. Desktop Sustained Gameplay + Performance + Recovery + Persistence
      const ctx = await browser.newContext({ viewport: { width: 1365, height: 820 }, deviceScaleFactor: 1 });
      const page = await ctx.newPage();
      const issues = [];
      page.on('pageerror', (e) => issues.push(`pageerror: ${e.message}`));
      page.on('console', (m) => { if (m.type() === 'error') issues.push(`console.error: ${m.text()}`); });
      page.on('response', (r) => { if (r.status() >= 400) issues.push(`HTTP ${r.status()} ${r.url()}`); });

      const t0 = Date.now();
      await page.goto(baseUrl, { waitUntil: 'networkidle' });
      await page.waitForSelector('#ui-root .menu-screen', { timeout: 15_000 });
      const loadMs = Date.now() - t0;

      await page.locator(`#ui-root [data-action="${spec.playAction}"]`).first().click();
      await page.waitForFunction(() => document.querySelector('#app')?.getAttribute('data-state') === 'playing', null, { timeout: 10_000 });
      await page.locator('#phaser-root canvas').waitFor({ state: 'visible', timeout: 10_000 });

      // Start measuring desktop FPS concurrently with sustained representative play!
      const perfPromise = measureRaf(page, 4500);
      const gameplay = {};

      if (spec.slug === 'territory-rush') {
        // Check HUD does NOT overlap the Phaser canvas top border (Sprint 05 fix!)
        const hudOverlap = await page.evaluate(() => {
          const hud = document.getElementById('hud')?.getBoundingClientRect();
          const canvas = document.querySelector('#phaser-root canvas')?.getBoundingClientRect();
          return { hudBottom: Math.round(hud?.bottom ?? 0), canvasTop: Math.round(canvas?.top ?? 0), overlapPx: Math.max(0, Math.round((hud?.bottom ?? 0) - (canvas?.top ?? 0))) };
        });
        gameplay.hudLayout = hudOverlap;

        // Slice 1: Quick safe-zone carve (Up -> Right -> Down)
        await page.keyboard.down('ArrowUp'); await page.waitForTimeout(260); await page.keyboard.up('ArrowUp');
        await page.keyboard.down('ArrowRight'); await page.waitForTimeout(320); await page.keyboard.up('ArrowRight');
        await page.keyboard.down('ArrowDown'); await page.waitForTimeout(480); await page.keyboard.up('ArrowDown');
        await page.waitForTimeout(160);
        const snap1 = await page.evaluate(() => ({
          score: window.__FDS_TERRITORY_RUSH__.getScore(),
          claimed: window.__FDS_TERRITORY_RUSH__.getClaimedPercent(),
          shields: window.__FDS_TERRITORY_RUSH__.getShields(),
        }));

        // Slice 2: Sustained follow-up carve (Left -> Up -> Right -> Down)
        await page.keyboard.down('ArrowLeft'); await page.waitForTimeout(260); await page.keyboard.up('ArrowLeft');
        await page.keyboard.down('ArrowUp'); await page.waitForTimeout(300); await page.keyboard.up('ArrowUp');
        await page.screenshot({ path: path.join(shotDir, 'sustained-desktop.png') });
        await page.keyboard.down('ArrowRight'); await page.waitForTimeout(340); await page.keyboard.up('ArrowRight');
        await page.keyboard.down('ArrowDown'); await page.waitForTimeout(540); await page.keyboard.up('ArrowDown');
        await page.waitForTimeout(180);

        // Slice 3: Third sustained carve on opposite side to guarantee multi-claim progression even if 1 shield intercepted
        await page.keyboard.down('ArrowLeft'); await page.waitForTimeout(480); await page.keyboard.up('ArrowLeft');
        await page.keyboard.down('ArrowUp'); await page.waitForTimeout(260); await page.keyboard.up('ArrowUp');
        await page.keyboard.down('ArrowRight'); await page.waitForTimeout(300); await page.keyboard.up('ArrowRight');
        await page.keyboard.down('ArrowDown'); await page.waitForTimeout(480); await page.keyboard.up('ArrowDown');
        await page.waitForTimeout(180);

        const snap2 = await page.evaluate(() => ({
          score: window.__FDS_TERRITORY_RUSH__.getScore(),
          claimed: window.__FDS_TERRITORY_RUSH__.getClaimedPercent(),
          shields: window.__FDS_TERRITORY_RUSH__.getShields(),
          alive: window.__FDS_TERRITORY_RUSH__.getAlive(),
        }));
        gameplay.slice1 = snap1;
        gameplay.slice2 = snap2;
        gameplay.sustainedPass = snap2.claimed >= 1.5 && snap2.score > 0 && hudOverlap.overlapPx === 0;
        if (hudOverlap.overlapPx > 0) issues.push(`Territory Rush HUD overlaps canvas by ${hudOverlap.overlapPx}px`);
        if (!gameplay.sustainedPass) issues.push(`Territory Rush sustained carving failed: s1=${JSON.stringify(snap1)} s2=${JSON.stringify(snap2)}`);
      } else if (spec.slug === 'jungle-swing') {
        // Sustained 4.5s Canopy Run: jump -> slide -> run -> jump & hold swing -> release -> slide
        await page.waitForTimeout(350);
        await page.keyboard.down('Space'); await page.waitForTimeout(260); await page.keyboard.up('Space');
        await page.waitForTimeout(450);
        await page.keyboard.down('KeyS'); await page.waitForTimeout(550); await page.keyboard.up('KeyS');
        await page.waitForTimeout(450);
        await page.screenshot({ path: path.join(shotDir, 'sustained-desktop.png') });
        await page.keyboard.down('Space'); await page.waitForTimeout(420); await page.keyboard.up('Space');
        await page.waitForTimeout(550);
        await page.keyboard.down('KeyS'); await page.waitForTimeout(500); await page.keyboard.up('KeyS');
        await page.waitForTimeout(450);
        const snap = await page.evaluate(() => ({
          score: window.__FDS_JUNGLE_SWING__.getScore(),
          distanceM: window.__FDS_JUNGLE_SWING__.getDistanceM(),
          bananas: window.__FDS_JUNGLE_SWING__.getBananas(),
          chain: window.__FDS_JUNGLE_SWING__.getSwingChain(),
          state: window.__FDS_JUNGLE_SWING__.getMonkeyState(),
          alive: window.__FDS_JUNGLE_SWING__.getAlive(),
        }));
        gameplay.sustainedSnap = snap;
        gameplay.sustainedPass = snap.distanceM >= 18 && snap.score > 0;
        if (!gameplay.sustainedPass) issues.push(`Jungle Swing sustained run insufficient progression: ${JSON.stringify(snap)}`);
      } else if (spec.slug === 'ragdoll-rampage') {
        await page.waitForFunction(() => window.__FDS_RAGDOLL_RAMPAGE__?.getRoundPhase() === 'fight', null, { timeout: 5_000 });
        const hp0 = await page.evaluate(() => window.__FDS_RAGDOLL_RAMPAGE__.getOpponentHp());
        // Advance, 3-hit punch combo, launch kick, brief block, advance, grab/throw + combo!
        await page.keyboard.down('KeyD'); await page.waitForTimeout(520); await page.keyboard.up('KeyD');
        for (let k = 0; k < 3; k++) { await page.keyboard.press('KeyJ'); await page.waitForTimeout(160); }
        await page.keyboard.press('KeyK'); await page.waitForTimeout(260);
        await page.screenshot({ path: path.join(shotDir, 'sustained-desktop.png') });
        await page.keyboard.down('ShiftLeft'); await page.waitForTimeout(350); await page.keyboard.up('ShiftLeft');
        await page.keyboard.down('KeyD'); await page.waitForTimeout(420); await page.keyboard.up('KeyD');
        await page.keyboard.press('KeyL'); await page.waitForTimeout(250);
        await page.keyboard.press('KeyJ'); await page.waitForTimeout(180);
        await page.keyboard.press('KeyK'); await page.waitForTimeout(300);
        const snap = await page.evaluate(() => ({
          score: window.__FDS_RAGDOLL_RAMPAGE__.getScore(),
          pHp: window.__FDS_RAGDOLL_RAMPAGE__.getPlayerHp(),
          foeHp: window.__FDS_RAGDOLL_RAMPAGE__.getOpponentHp(),
          round: window.__FDS_RAGDOLL_RAMPAGE__.getRound(),
          kos: window.__FDS_RAGDOLL_RAMPAGE__.getKos(),
        }));
        gameplay.opponentHpBefore = hp0;
        gameplay.sustainedSnap = snap;
        gameplay.sustainedPass = snap.foeHp < hp0 || snap.kos > 0 || snap.score > 0;
        if (!gameplay.sustainedPass) issues.push(`Ragdoll Rampage sustained combat failed: ${JSON.stringify(snap)}`);
      }

      const desktopPerf = await perfPromise;
      if (desktopPerf.meanFps < 20) issues.push(`Low desktop FPS: ${desktopPerf.meanFps}`);

      // Gate E: Recovery (P pause, P resume, Esc pause, R retry, btn-pause, 5x rapid restarts, mute persistence!)
      if (await page.locator('#app').getAttribute('data-state') !== 'playing') {
        await page.keyboard.press('KeyR');
        await page.waitForFunction(() => document.querySelector('#app')?.getAttribute('data-state') === 'playing', null, { timeout: 4_000 });
      }
      await page.keyboard.press('KeyP');
      await page.waitForFunction(() => document.querySelector('#app')?.getAttribute('data-state') === 'paused', null, { timeout: 4_000 });
      await page.keyboard.press('KeyP');
      await page.waitForFunction(() => document.querySelector('#app')?.getAttribute('data-state') === 'playing', null, { timeout: 4_000 });
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => document.querySelector('#app')?.getAttribute('data-state') === 'paused', null, { timeout: 4_000 });
      await page.keyboard.press('KeyR');
      await page.waitForFunction(() => document.querySelector('#app')?.getAttribute('data-state') === 'playing', null, { timeout: 4_000 });

      // Also verify #btn-pause UI click + Resume button
      await page.locator('#btn-pause').click();
      await page.waitForFunction(() => document.querySelector('#app')?.getAttribute('data-state') === 'paused', null, { timeout: 4_000 });
      await page.locator('#ui-root [data-action="resume"]').click();
      await page.waitForFunction(() => document.querySelector('#app')?.getAttribute('data-state') === 'playing', null, { timeout: 4_000 });

      // 5x rapid restarts single-canvas invariant
      for (let i = 0; i < 5; i++) {
        await page.keyboard.press('KeyR');
        await page.waitForTimeout(75);
        await page.waitForFunction(() => document.querySelector('#app')?.getAttribute('data-state') === 'playing', null, { timeout: 4_000 });
        assert.equal(await page.locator('#phaser-root canvas').count(), 1);
      }

      // Mute toggle + reload localStorage persistence check
      const muteBefore = (await page.locator('#btn-mute').textContent())?.trim();
      await page.locator('#btn-mute').click();
      const muteToggled = (await page.locator('#btn-mute').textContent())?.trim();
      assert.notEqual(muteBefore, muteToggled, 'Mute did not toggle');
      await page.reload({ waitUntil: 'networkidle' });
      const muteAfterReload = (await page.locator('#btn-mute').textContent())?.trim();
      const mutePersisted = muteAfterReload === muteToggled;
      if (!mutePersisted) issues.push(`Mute state did not persist across reload: ${muteToggled} -> ${muteAfterReload}`);
      await page.locator('#btn-mute').click(); // restore

      const renderer = await page.evaluate(() => document.querySelector('#phaser-root')?.getAttribute('data-renderer') ?? 'unknown');
      result.desktop = {
        pass: issues.length === 0,
        loadMs,
        renderer,
        perf: desktopPerf,
        gameplay,
        recovery: { keyboardPauseResumeRetry: true, buttonPauseResume: true, rapidRestarts: 5, mutePersisted },
        issues,
      };
      result.issues.push(...issues);
      await ctx.close();

      // 2. Mobile 390x844 Touch Gameplay + Multi-Touch Isolation + Touch-Aware Cues + Perf
      const mCtx = await browser.newContext({
        viewport: { width: 390, height: 844 },
        deviceScaleFactor: 2,
        isMobile: true,
        hasTouch: true,
      });
      const mPage = await mCtx.newPage();
      const mIssues = [];
      mPage.on('pageerror', (e) => mIssues.push(`mobile pageerror: ${e.message}`));
      mPage.on('console', (m) => { if (m.type() === 'error') mIssues.push(`mobile console.error: ${m.text()}`); });

      await mPage.goto(baseUrl, { waitUntil: 'networkidle' });
      await mPage.waitForSelector('#ui-root .menu-screen', { timeout: 15_000 });
      const menuOverflow = await mPage.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
      await mPage.locator(`#ui-root [data-action="${spec.playAction}"]`).first().click();
      await mPage.waitForFunction(() => document.querySelector('#app')?.getAttribute('data-state') === 'playing', null, { timeout: 10_000 });
      await mPage.waitForTimeout(300);

      const mPerfPromise = measureRaf(mPage, 1600);
      let touchChecks = {};

      if (spec.slug === 'territory-rush') {
        const capText = (await mPage.locator('#caption-banner').textContent())?.trim() ?? '';
        touchChecks.captionText = capText;
        touchChecks.touchAwareCaption = capText.includes('DRAG');
        if (!touchChecks.touchAwareCaption) mIssues.push(`Expected touch caption on mobile Territory Rush, got: ${capText}`);
        const claimedBefore = await mPage.evaluate(() => window.__FDS_TERRITORY_RUSH__?.getClaimedPercent() ?? 0);
        await mPage.evaluate(() => {
          const el = document.getElementById('stage-wrap');
          const r = el.getBoundingClientRect();
          const cx = r.left + r.width / 2;
          const cy = r.top + r.height / 2;
          el.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 11, pointerType: 'touch', clientX: cx, clientY: cy, bubbles: true }));
          // Second stray touch must be ignored (MED-02 multi-touch isolation)
          el.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 99, pointerType: 'touch', clientX: cx + 80, clientY: cy + 80, bubbles: true }));
          window.dispatchEvent(new PointerEvent('pointerup', { pointerId: 99, pointerType: 'touch', clientX: cx + 80, clientY: cy + 80, bubbles: true }));
          // Drag UP from bottom spawn rail to carve into unclaimed void
          el.dispatchEvent(new PointerEvent('pointermove', { pointerId: 11, pointerType: 'touch', clientX: cx, clientY: cy - 62, bubbles: true }));
        });
        await mPage.waitForTimeout(380);
        const carvingDuringTouch = await mPage.evaluate(() => Boolean(window.__FDS_TERRITORY_RUSH__?.getCarving()));
        await mPage.evaluate(() => {
          const el = document.getElementById('stage-wrap');
          const r = el.getBoundingClientRect();
          const cx = r.left + r.width / 2;
          const cy = r.top + r.height / 2;
          el.dispatchEvent(new PointerEvent('pointermove', { pointerId: 11, pointerType: 'touch', clientX: cx + 62, clientY: cy - 62, bubbles: true }));
          window.dispatchEvent(new PointerEvent('pointerup', { pointerId: 11, pointerType: 'touch', clientX: cx + 62, clientY: cy - 62, bubbles: true }));
        });
        const claimedAfter = await mPage.evaluate(() => window.__FDS_TERRITORY_RUSH__?.getClaimedPercent() ?? 0);
        touchChecks.multiTouchIsolated = carvingDuringTouch || claimedAfter > claimedBefore;
        if (!touchChecks.multiTouchIsolated) mIssues.push('Territory Rush mobile touch did not steer/carve after stray 2nd touch');
      } else if (spec.slug === 'jungle-swing') {
        const cueText = (await mPage.locator('#cue-banner').textContent())?.trim() ?? '';
        touchChecks.cueText = cueText;
        touchChecks.touchAwareCue = cueText.includes('HOLD SWING') && !cueText.includes('SPACE');
        touchChecks.touchControlsVisible = await mPage.locator('#touch-swing').isVisible();
        if (!touchChecks.touchAwareCue) mIssues.push(`Expected touch cue on mobile Jungle Swing, got: ${cueText}`);
        if (!touchChecks.touchControlsVisible) mIssues.push('Jungle Swing #touch-swing not visible on mobile');
        const distBefore = await mPage.evaluate(() => window.__FDS_JUNGLE_SWING__?.getDistanceM() ?? 0);
        await mPage.locator('#touch-swing').tap();
        await mPage.waitForTimeout(260);
        await mPage.locator('#touch-slide').tap();
        await mPage.waitForTimeout(220);
        const distAfter = await mPage.evaluate(() => window.__FDS_JUNGLE_SWING__?.getDistanceM() ?? 0);
        touchChecks.mobileProgressDeltaM = distAfter - distBefore;
        if (distAfter <= distBefore) mIssues.push('Jungle Swing mobile did not advance distance during touch play');
      } else if (spec.slug === 'ragdoll-rampage') {
        await mPage.waitForFunction(() => window.__FDS_RAGDOLL_RAMPAGE__?.getRoundPhase() === 'fight', null, { timeout: 5_000 });
        touchChecks.touchControlsVisible = await mPage.locator('#pad-punch').isVisible();
        if (!touchChecks.touchControlsVisible) mIssues.push('Ragdoll Rampage #pad-punch not visible on mobile');
        // Verify real behavioral Multi-Touch Isolation: hold pad-right (pointerId=1), tap+release pad-punch (pointerId=2), assert real +X movement!
        const xBefore = await mPage.evaluate(() => window.__FDS_RAGDOLL_RAMPAGE__?.getPlayerX() ?? 0);
        await mPage.evaluate(() => {
          const right = document.getElementById('pad-right');
          const punch = document.getElementById('pad-punch');
          right.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 1, pointerType: 'touch', bubbles: true }));
          punch.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 2, pointerType: 'touch', bubbles: true }));
          window.dispatchEvent(new PointerEvent('pointerup', { pointerId: 2, pointerType: 'touch', bubbles: true }));
        });
        await mPage.waitForTimeout(480);
        const xAfter = await mPage.evaluate(() => window.__FDS_RAGDOLL_RAMPAGE__?.getPlayerX() ?? 0);
        await mPage.evaluate(() => {
          window.dispatchEvent(new PointerEvent('pointerup', { pointerId: 1, pointerType: 'touch', bubbles: true }));
        });
        touchChecks.playerXDelta = Math.round((xAfter - xBefore) * 10) / 10;
        touchChecks.multiTouchIsolated = xAfter > xBefore + 15;
        if (!touchChecks.multiTouchIsolated) {
          mIssues.push(`Ragdoll Rampage multi-touch movement failed: xBefore=${xBefore}, xAfter=${xAfter}`);
        }
      }

      const mPerf = await mPerfPromise;
      await mPage.screenshot({ path: path.join(shotDir, 'sustained-mobile.png') });
      const playOverflow = await mPage.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
      if (menuOverflow) mIssues.push('Mobile menu horizontal overflow');
      if (playOverflow) mIssues.push('Mobile gameplay horizontal overflow');

      result.mobile = {
        pass: mIssues.length === 0,
        menuOverflow,
        playOverflow,
        perf: mPerf,
        touchChecks,
        issues: mIssues,
      };
      result.issues.push(...mIssues);
      await mCtx.close();
    } finally {
      await browser.close();
    }

    // 3. Canvas2D Fallback (--disable-webgl)
    const cBrowser = await chromium.launch({ headless: true, args: ['--disable-webgl', '--disable-webgl2'] });
    try {
      const cPage = await cBrowser.newPage({ viewport: { width: 1280, height: 720 } });
      const cIssues = [];
      cPage.on('pageerror', (e) => cIssues.push(`canvas pageerror: ${e.message}`));
      await cPage.goto(baseUrl, { waitUntil: 'networkidle' });
      await cPage.waitForSelector('#ui-root .menu-screen', { timeout: 15_000 });
      await cPage.locator(`#ui-root [data-action="${spec.playAction}"]`).first().click();
      await cPage.waitForFunction(() => document.querySelector('#app')?.getAttribute('data-state') === 'playing', null, { timeout: 10_000 });
      await cPage.waitForTimeout(450);
      const cRenderer = await cPage.evaluate(() => document.querySelector('#phaser-root')?.getAttribute('data-renderer') ?? 'unknown');
      result.canvasFallback = { pass: cIssues.length === 0 && cRenderer === 'canvas', renderer: cRenderer, issues: cIssues };
      if (!result.canvasFallback.pass) result.issues.push(`Canvas2D fallback failed: ${JSON.stringify(result.canvasFallback)}`);
      await cPage.close();
    } finally {
      await cBrowser.close();
    }

    // 4. Secondary Browser Compatibility (Firefox & WebKit if installed)
    result.crossBrowser.push(await verifySecondaryBrowser(firefox, 'firefox', baseUrl, spec));
    result.crossBrowser.push(await verifySecondaryBrowser(webkit, 'webkit', baseUrl, spec));
    for (const cb of result.crossBrowser) {
      if (cb.status === 'FAIL') result.issues.push(`${cb.browser} failed: ${cb.issues.join('; ')}`);
    }

    // Verify freshly built dist/ matches synced public/arcade/<slug>/ (CRIT-01 guard!)
    const distHtml = fs.readFileSync(path.join(arcadeRoot, spec.slug, 'dist', 'index.html'), 'utf8');
    const pubHtmlPath = path.join(repoRoot, 'public', 'arcade', spec.slug, 'index.html');
    const publicSynced = fs.existsSync(pubHtmlPath) && fs.readFileSync(pubHtmlPath, 'utf8') === distHtml;
    if (!publicSynced) result.issues.push(`Stale public/arcade/${spec.slug}/index.html — run npm run sync:public!`);

    result.gates = {
      gateA_functionality: result.desktop.pass && publicSynced && result.issues.length === 0 ? 'PASS' : 'FAIL',
      gateB_sustained_gameplay: result.desktop.gameplay.sustainedPass ? 'PASS' : 'FAIL',
      gateC_fairness:
        result.desktop.gameplay.sustainedPass &&
        result.mobile.pass &&
        (spec.slug !== 'territory-rush' || (result.desktop.gameplay.hudLayout?.overlapPx ?? 1) === 0)
          ? 'PASS'
          : 'FAIL',
      gateD_performance:
        result.desktop.perf.meanFps >= 20 &&
        result.mobile.perf.meanFps >= 20 &&
        result.desktop.perf.p95FrameMs <= 90
          ? 'PASS'
          : 'FAIL',
      gateE_recovery: result.desktop.recovery.mutePersisted && result.desktop.recovery.keyboardPauseResumeRetry ? 'PASS' : 'FAIL',
      gateF_compatibility: result.canvasFallback.pass && result.mobile.pass && result.crossBrowser.every((x) => x.status !== 'FAIL') ? 'PASS' : 'FAIL',
    };
    result.publicBundleSynced = publicSynced;
    result.pass = Object.values(result.gates).every((g) => g === 'PASS') && result.issues.length === 0;
    return result;
  } finally {
    await new Promise((resolve) => server.httpServer.close(() => resolve()));
  }
}

// Gate H: Production Safety check (isolated integration branch, Buck Run & site pages untouched, only authorized Arcade integration files!)
function checkGateHProductionSafety() {
  const branch = execSync('git rev-parse --abbrev-ref HEAD', { cwd: repoRoot, encoding: 'utf8' }).trim();
  const originMain = execSync('git rev-parse origin/main', { cwd: repoRoot, encoding: 'utf8' }).trim();
  const changed = execSync('git diff --name-only origin/main', { cwd: repoRoot, encoding: 'utf8' })
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);
  const allowedPublicSlugs = new Set(['territory-rush', 'jungle-swing', 'ragdoll-rampage']);
  const isAuthorized = (f) => {
    if (f.startsWith('arcade/') && !f.startsWith('arcade/buck-run/')) return true;
    if (f === '.github/workflows/deploy.yml') return true;
    if (f.startsWith('public/arcade/')) {
      const slug = f.split('/')[2];
      return allowedPublicSlugs.has(slug);
    }
    return false;
  };
  const unauthorized = changed.filter((f) => !isAuthorized(f));
  const buckRunUntouched = !changed.some((f) => f.includes('buck-run'));
  return {
    status: branch !== 'main' && unauthorized.length === 0 && buckRunUntouched ? 'PASS' : 'FAIL',
    branch,
    originMainCommit: originMain,
    changedFilesCount: changed.length,
    buckRunUntouched,
    unauthorizedWebsiteChanges: unauthorized,
  };
}

const results = [];
for (const spec of TITLES) {
  console.log(`[Sprint05 Arcade RC] Verifying ${spec.slug}...`);
  const r = await verifyTitle(spec);
  results.push(r);
  console.log(
    `[Sprint05 Arcade RC] ${spec.slug}: ${r.pass ? 'PASS' : 'FAIL'} | desktop=${r.desktop?.perf?.meanFps}fps (p95=${r.desktop?.perf?.p95FrameMs}ms) | mobile=${r.mobile?.perf?.meanFps}fps | crossBrowser=${r.crossBrowser.map((x) => `${x.browser}:${x.status}`).join(',')}`,
  );
}

const gateH = checkGateHProductionSafety();
const report = {
  schema_version: 'fds.arcade.sprint05_rc_acceptance.v1',
  generatedAt: new Date().toISOString(),
  allPassed: results.every((r) => r.pass) && gateH.status === 'PASS',
  gateH_production_safety: gateH,
  results,
};
const reportPath = path.join(evidenceRoot, 'ARCADE_SPRINT05_RC_ACCEPTANCE.json');
await writeFile(reportPath, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
console.log(`Report saved to ${reportPath}`);
if (!report.allPassed) {
  console.error(JSON.stringify(report, null, 2));
  process.exit(1);
}
