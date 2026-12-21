/**
 * Reusable Playwright QA, screenshot capture, mobile viewport check, and FPS/restart profiler
 * for FDS Arcade titles (Territory Rush, Ragdoll Rampage, The Hollow Woods).
 * Reuses existing local Playwright browser cache without downloading duplicate binaries.
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { preview } from 'vite';

const scriptsDir = fileURLToPath(new URL('.', import.meta.url));
const arcadeRoot = path.resolve(scriptsDir, '..');

const localPwCache = path.join(os.homedir(), 'Desktop', 'buck-run-final-release', 'arcade', 'buck-run', '.pw-browsers');
if (!process.env.CI && !process.env.PLAYWRIGHT_BROWSERS_PATH && fs.existsSync(localPwCache)) {
  process.env.PLAYWRIGHT_BROWSERS_PATH = localPwCache;
}
const { chromium, firefox } = await import('@playwright/test');

const slug = process.argv[2];
const playAction = process.argv[3] ?? 'play-endless';
if (!slug) throw new Error('Usage: node verify-arcade-title.mjs <slug> [playAction]');

const gameRoot = path.join(arcadeRoot, slug);
const evidenceDir = path.join(arcadeRoot, 'docs', 'Gameplay_Evidence', slug);
const perfDir = path.join(arcadeRoot, 'docs', 'Performance_Reports');
await mkdir(evidenceDir, { recursive: true });
await mkdir(perfDir, { recursive: true });

const server = await preview({
  root: gameRoot,
  configFile: path.join(gameRoot, 'vite.config.ts'),
  preview: { host: '127.0.0.1', port: 0, strictPort: true },
});
const address = server.httpServer.address();
if (!address || typeof address === 'string') throw new Error('Preview server failed to bind.');
const baseUrl = `http://127.0.0.1:${address.port}/arcade/${slug}/`;

function percentile(sorted, p) {
  return sorted[Math.min(sorted.length - 1, Math.ceil(p * sorted.length) - 1)] ?? 0;
}

const report = {
  slug,
  url: baseUrl,
  verifiedAt: new Date().toISOString(),
  chromiumDesktop: null,
  chromiumMobile: null,
  firefoxSmoke: null,
  canvasFallback: null,
  issues: [],
};

try {
  // 1. Chromium Desktop: Menu -> Play -> Input -> FPS -> 10x Restart -> Pause -> Screenshots
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1365, height: 820 }, deviceScaleFactor: 1 });
    const issues = [];
    page.on('pageerror', (e) => issues.push(`pageerror: ${e.message}`));
    page.on('console', (m) => { if (m.type() === 'error') issues.push(`console.error: ${m.text()}`); });
    page.on('response', (r) => { if (r.status() >= 400) issues.push(`HTTP ${r.status()} ${r.url()}`); });

    const t0 = Date.now();
    await page.goto(baseUrl, { waitUntil: 'networkidle' });
    await page.waitForSelector('#ui-root .menu-screen', { timeout: 15_000 });
    const loadMs = Date.now() - t0;
    await page.screenshot({ path: path.join(evidenceDir, 'menu-desktop.png') });

    // Start game
    await page.locator(`#ui-root [data-action="${playAction}"]`).first().click();
    await page.waitForFunction(() => document.querySelector('#app')?.getAttribute('data-state') === 'playing', null, { timeout: 10_000 });
    await page.locator('#phaser-root canvas').waitFor({ state: 'visible', timeout: 10_000 });

    // Drive active inputs while recording rAF timestamps (~3.5s)
    const rafPromise = page.evaluate(async () => {
      const frames = [];
      await new Promise((resolve) => {
        const step = (now) => {
          frames.push(now);
          if (now - frames[0] < 3200) requestAnimationFrame(step);
          else resolve();
        };
        requestAnimationFrame(step);
      });
      return frames;
    });
    const keys = ['ArrowRight', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'Space'];
    for (let i = 0; i < 8; i++) {
      await page.keyboard.down(keys[i % keys.length]);
      await page.waitForTimeout(260);
      await page.keyboard.up(keys[i % keys.length]);
      if (i === 2) {
        await page.screenshot({ path: path.join(evidenceDir, 'gameplay-desktop.png') });
      }
      if (i === 6) {
        await page.screenshot({ path: path.join(evidenceDir, 'high-action-desktop.png') });
      }
    }
    const frames = await rafPromise;
    const deltas = frames.slice(1).map((t, i) => t - frames[i]).sort((a, b) => a - b);
    const meanFps = deltas.length > 0 ? (deltas.length * 1000) / (frames.at(-1) - frames[0]) : 0;

    // Capture secondary interactive state (Field Journal for Hollow Woods, Pause overlay for others)
    if (slug === 'the-hollow-woods') {
      await page.locator('#btn-journal').click();
      await page.waitForSelector('.hw-journal', { timeout: 5_000 });
      await page.screenshot({ path: path.join(evidenceDir, 'secondary-state-desktop.png') });
      await page.locator('[data-action="resume"]').first().click();
      await page.waitForFunction(() => document.querySelector('#app')?.getAttribute('data-state') === 'playing');
    } else {
      await page.locator('#btn-pause').click();
      await page.waitForFunction(() => document.querySelector('#app')?.getAttribute('data-state') === 'paused');
      await page.screenshot({ path: path.join(evidenceDir, 'secondary-state-desktop.png') });
      await page.locator('[data-action="resume"]').first().click();
      await page.waitForFunction(() => document.querySelector('#app')?.getAttribute('data-state') === 'playing');
    }

    // Capture High-Contrast Accessibility State
    await page.evaluate(() => document.documentElement.classList.add('fds-high-contrast'));
    await page.waitForTimeout(180);
    await page.screenshot({ path: path.join(evidenceDir, 'accessibility-high-contrast.png') });
    await page.evaluate(() => document.documentElement.classList.remove('fds-high-contrast'));

    // Pause + 10x Instant Restart latency & single-canvas stability test
    const restartTimes = [];
    for (let i = 0; i < 10; i++) {
      const state = await page.locator('#app').getAttribute('data-state');
      if (state === 'playing') {
        await page.locator('#btn-pause').click();
        await page.waitForFunction(() => document.querySelector('#app')?.getAttribute('data-state') === 'paused');
      }
      const rStart = Date.now();
      await page.locator('#ui-root [data-action="restart"]').first().click();
      await page.waitForFunction(() => document.querySelector('#app')?.getAttribute('data-state') === 'playing');
      restartTimes.push(Date.now() - rStart);
      assert.equal(await page.locator('#phaser-root canvas').count(), 1);
    }

    const renderer = await page.evaluate(() => document.querySelector('#phaser-root')?.getAttribute('data-renderer') ?? 'unknown');
    report.chromiumDesktop = {
      pass: issues.length === 0,
      loadMs,
      renderer,
      framesMeasured: deltas.length,
      meanFps: Math.round(meanFps * 10) / 10,
      p50FrameMs: Math.round(percentile(deltas, 0.5) * 100) / 100,
      p95FrameMs: Math.round(percentile(deltas, 0.95) * 100) / 100,
      restartsVerified: restartTimes.length,
      maxRestartMs: Math.max(...restartTimes),
      issues,
    };
    report.issues.push(...issues);
    await page.close();

    // 2. Chromium Mobile (390x844 touch viewport)
    const mCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    const mPage = await mCtx.newPage();
    const mIssues = [];
    mPage.on('pageerror', (e) => mIssues.push(`mobile pageerror: ${e.message}`));
    await mPage.goto(baseUrl, { waitUntil: 'networkidle' });
    await mPage.waitForSelector('#ui-root .menu-screen', { timeout: 15_000 });
    await mPage.screenshot({ path: path.join(evidenceDir, 'menu-mobile.png') });
    const menuOverflow = await mPage.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
    await mPage.locator(`#ui-root [data-action="${playAction}"]`).first().click();
    await mPage.waitForFunction(() => document.querySelector('#app')?.getAttribute('data-state') === 'playing');
    await mPage.waitForTimeout(450);
    await mPage.screenshot({ path: path.join(evidenceDir, 'gameplay-mobile.png') });
    const playOverflow = await mPage.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
    report.chromiumMobile = {
      pass: mIssues.length === 0 && !menuOverflow && !playOverflow,
      menuOverflow,
      playOverflow,
      issues: mIssues,
    };
    report.issues.push(...mIssues);
    await mCtx.close();
  } finally {
    await browser.close();
  }

  // 3. Canvas Fallback Smoke (--disable-webgl)
  const canvasBrowser = await chromium.launch({ headless: true, args: ['--disable-webgl', '--disable-webgl2'] });
  try {
    const cPage = await canvasBrowser.newPage({ viewport: { width: 1280, height: 720 } });
    const cIssues = [];
    cPage.on('pageerror', (e) => cIssues.push(e.message));
    await cPage.goto(baseUrl, { waitUntil: 'networkidle' });
    await cPage.waitForSelector('#ui-root .menu-screen', { timeout: 15_000 });
    await cPage.locator(`#ui-root [data-action="${playAction}"]`).first().click();
    await cPage.waitForFunction(() => document.querySelector('#app')?.getAttribute('data-state') === 'playing');
    await cPage.waitForTimeout(350);
    const rType = await cPage.evaluate(() => document.querySelector('#phaser-root')?.getAttribute('data-renderer') ?? 'unknown');
    report.canvasFallback = { pass: cIssues.length === 0, renderer: rType, issues: cIssues };
    report.issues.push(...cIssues);
  } finally {
    await canvasBrowser.close();
  }

  // 4. Firefox Smoke
  try {
    const ff = await firefox.launch({ headless: true });
    try {
      const fPage = await ff.newPage({ viewport: { width: 1280, height: 720 } });
      const fIssues = [];
      fPage.on('pageerror', (e) => fIssues.push(e.message));
      await fPage.goto(baseUrl, { waitUntil: 'networkidle', timeout: 20_000 });
      await fPage.waitForSelector('#ui-root .menu-screen', { timeout: 15_000 });
      await fPage.locator(`#ui-root [data-action="${playAction}"]`).first().click();
      await fPage.waitForFunction(() => document.querySelector('#app')?.getAttribute('data-state') === 'playing');
      await fPage.waitForTimeout(350);
      report.firefoxSmoke = { pass: fIssues.length === 0, issues: fIssues };
      report.issues.push(...fIssues);
    } finally {
      await ff.close();
    }
  } catch (err) {
    report.firefoxSmoke = { pass: false, skipped: String(err) };
  }

  await writeFile(path.join(perfDir, `${slug}-qa-report.json`), JSON.stringify(report, null, 2), 'utf8');
  console.log(JSON.stringify(report, null, 2));
  if (report.issues.length > 0 || !report.chromiumDesktop?.pass || !report.chromiumMobile?.pass || !report.canvasFallback?.pass) {
    process.exitCode = 1;
  }
} finally {
  await new Promise((resolve) => server.httpServer.close(resolve));
}
