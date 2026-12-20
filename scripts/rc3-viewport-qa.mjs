/**
 * FDS Arcade RC3 Multi-Viewport, Orientation, Touch-Target & Save-Integrity QA
 *
 * Covers Section 9 (Mobile-First Validation) & Section 10 (Security & Data Integrity):
 * - 7 representative viewports: 320x568, 375x667, 390x844, 430x932, 1024x768, 1920x1080, 2560x1440
 * - Orientation changes during active gameplay (390x844 -> 844x390 -> 390x844)
 * - Touch target minimum dimension audit on 320x568 and 390x844
 * - Corrupted-save quarantine (:corrupt-backup) & Import Save control presence in Settings
 * - /arcade/ hub Buck Run personal-best localStorage sync (AUD-11 regression)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';

const siteRoot = fileURLToPath(new URL('../', import.meta.url));
const arcadeRoot = path.join(siteRoot, 'arcade');
process.env.PLAYWRIGHT_BROWSERS_PATH ??= 'C:\\Users\\Daddy_FDS\\Desktop\\buck-run-final-release\\arcade\\buck-run\\.pw-browsers';

const require = createRequire(import.meta.url);
const { chromium } = require(path.join(arcadeRoot, 'node_modules', '@playwright', 'test'));
const { preview } = await import(pathToFileURL(path.join(arcadeRoot, 'node_modules', 'vite', 'dist', 'node', 'index.js')).href);

const evidenceDir = path.join(arcadeRoot, 'docs', 'Gameplay_Evidence', 'rc3-matrix');
const reportDir = path.join(arcadeRoot, 'docs', 'Performance_Reports');
fs.mkdirSync(evidenceDir, { recursive: true });
fs.mkdirSync(reportDir, { recursive: true });

const VIEWPORTS = [
  { name: 'mobile-320x568', width: 320, height: 568, mobile: true },
  { name: 'mobile-375x667', width: 375, height: 667, mobile: true },
  { name: 'mobile-390x844', width: 390, height: 844, mobile: true },
  { name: 'mobile-430x932', width: 430, height: 932, mobile: true },
  { name: 'tablet-1024x768', width: 1024, height: 768, mobile: true },
  { name: 'desktop-1920x1080', width: 1920, height: 1080, mobile: false },
  { name: 'desktop-2560x1440', width: 2560, height: 1440, mobile: false },
];

const GAMES = [
  {
    slug: 'buck-run',
    playSelector: '#ui-root [data-action="play"]',
    saveKey: 'buck-run:save:v1',
    hasSharedSdkImport: false,
  },
  {
    slug: 'territory-rush',
    playSelector: '#ui-root [data-action="play-endless"]',
    saveKey: 'fds:territory-rush:save:v1',
    hasSharedSdkImport: true,
  },
  {
    slug: 'ragdoll-rampage',
    playSelector: '#ui-root [data-action="play-arena"]',
    saveKey: 'fds:ragdoll-rampage:save:v1',
    hasSharedSdkImport: true,
  },
  {
    slug: 'the-hollow-woods',
    playSelector: '#ui-root [data-action="play-expedition"]',
    saveKey: 'fds:the-hollow-woods:save:v1',
    hasSharedSdkImport: true,
  },
];

const server = await preview({
  root: siteRoot,
  configFile: false,
  build: { outDir: 'dist' },
  preview: { host: '127.0.0.1', port: 0, strictPort: true },
});

const address = server.httpServer.address();
if (!address || typeof address === 'string') throw new Error('Astro preview did not expose a TCP address.');
const baseUrl = `http://127.0.0.1:${address.port}`;

const report = {
  verifiedAt: new Date().toISOString(),
  viewports: {},
  orientationChecks: {},
  saveIntegrityChecks: {},
  hubRecordSync: null,
  errors: [],
};

try {
  const browser = await chromium.launch({ headless: true });

  // 1. 7-Viewport Matrix across /arcade/ hub and all 4 games
  for (const vp of VIEWPORTS) {
    const ctx = await browser.newContext({
      viewport: { width: vp.width, height: vp.height },
      deviceScaleFactor: vp.mobile ? 2 : 1,
      isMobile: vp.mobile,
      hasTouch: vp.mobile,
    });
    const page = await ctx.newPage();
    const vpErrors = [];
    page.on('pageerror', (e) => vpErrors.push(`${vp.name} pageerror: ${e.message}`));
    page.on('console', (m) => { if (m.type() === 'error') vpErrors.push(`${vp.name} console.error: ${m.text()}`); });

    const vpResult = { hub: null, games: {} };

    // Check /arcade/ hub
    await page.goto(`${baseUrl}/arcade/`, { waitUntil: 'networkidle' });
    await page.locator('#arcade-title').waitFor({ state: 'visible', timeout: 15_000 });
    await page.evaluate(async () => {
      for (const img of document.images) {
        if (!img.complete) await new Promise((r) => { img.onload = r; img.onerror = r; });
        await img.decode().catch(() => {});
      }
    });
    const hubMetrics = await page.evaluate(() => ({
      scrollW: document.documentElement.scrollWidth,
      clientW: document.documentElement.clientWidth,
      overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    }));
    vpResult.hub = hubMetrics;
    if (hubMetrics.overflow) vpErrors.push(`${vp.name} /arcade/ hub overflow: ${hubMetrics.scrollW} > ${hubMetrics.clientW}`);

    if (vp.name === 'mobile-320x568' || vp.name === 'tablet-1024x768' || vp.name === 'desktop-1920x1080') {
      await page.screenshot({ path: path.join(evidenceDir, `hub-${vp.name}.png`), fullPage: true });
    }

    // Check all 4 games at this viewport (menu + gameplay)
    for (const game of GAMES) {
      await page.goto(`${baseUrl}/arcade/${game.slug}/`, { waitUntil: 'networkidle' });
      await page.locator(game.playSelector).first().waitFor({ state: 'visible', timeout: 15_000 });

      const menuMetrics = await page.evaluate(() => {
        const overflow = document.documentElement.scrollWidth > document.documentElement.clientWidth + 1;
        const buttons = [...document.querySelectorAll('#ui-root button, #ui-root a')].filter((el) => {
          const r = el.getBoundingClientRect();
          return r.width > 0 && r.height > 0;
        });
        const minBtnHeight = buttons.reduce((min, el) => Math.min(min, el.getBoundingClientRect().height), Infinity);
        return {
          overflow,
          scrollW: document.documentElement.scrollWidth,
          clientW: document.documentElement.clientWidth,
          minBtnHeight: Number.isFinite(minBtnHeight) ? Math.round(minBtnHeight) : 0,
        };
      });

      if (vp.name === 'mobile-320x568' || vp.name === 'tablet-1024x768') {
        await page.screenshot({ path: path.join(evidenceDir, `${game.slug}-menu-${vp.name}.png`) });
      }

      await page.locator(game.playSelector).first().click();
      await page.waitForFunction(() => document.querySelector('#app')?.getAttribute('data-state') === 'playing', null, { timeout: 12_000 });
      await page.waitForTimeout(320);

      const playMetrics = await page.evaluate(() => {
        const canvas = document.querySelector('#phaser-root canvas');
        const rect = canvas ? canvas.getBoundingClientRect() : null;
        return {
          overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
          scrollW: document.documentElement.scrollWidth,
          clientW: document.documentElement.clientWidth,
          canvasVisible: !!rect && rect.width >= 180 && rect.height >= 120,
          canvasW: rect ? Math.round(rect.width) : 0,
          canvasH: rect ? Math.round(rect.height) : 0,
          renderer: document.querySelector('#phaser-root')?.getAttribute('data-renderer') ?? 'unknown',
        };
      });

      if (vp.name === 'mobile-320x568' || vp.name === 'tablet-1024x768') {
        await page.screenshot({ path: path.join(evidenceDir, `${game.slug}-play-${vp.name}.png`) });
      }

      if (menuMetrics.overflow) vpErrors.push(`${vp.name} ${game.slug} menu overflow: ${menuMetrics.scrollW} > ${menuMetrics.clientW}`);
      if (playMetrics.overflow) vpErrors.push(`${vp.name} ${game.slug} play overflow: ${playMetrics.scrollW} > ${playMetrics.clientW}`);
      if (!playMetrics.canvasVisible) vpErrors.push(`${vp.name} ${game.slug} canvas too small or hidden`);

      vpResult.games[game.slug] = { menu: menuMetrics, play: playMetrics };
    }

    report.viewports[vp.name] = vpResult;
    report.errors.push(...vpErrors);
    await ctx.close();
  }

  // 2. Orientation Switch Checks (390x844 -> 844x390 -> 390x844) + Save Integrity + Hub Record Sync
  const testCtx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  });
  const testPage = await testCtx.newPage();
  testPage.on('pageerror', (e) => report.errors.push(`orientation/save pageerror: ${e.message}`));

  // Hub Buck Run record sync check (AUD-11)
  await testPage.goto(`${baseUrl}/arcade/`, { waitUntil: 'networkidle' });
  await testPage.evaluate(() => {
    window.localStorage.setItem('buck-run:save:v1', JSON.stringify({
      version: 1,
      classic: { bestScore: 4250, bestDistanceM: 810 },
      career: { bestScore: 4250, runs: 3 },
    }));
  });
  await testPage.reload({ waitUntil: 'networkidle' });
  const buckRecordText = await testPage.locator('[data-record-slug="buck-run"] [data-record-val]').textContent();
  const hubSyncPassed = (buckRecordText ?? '').includes('4,250');
  report.hubRecordSync = { passed: hubSyncPassed, displayedText: buckRecordText?.trim() ?? '' };
  if (!hubSyncPassed) report.errors.push(`Hub Buck Run record sync failed: got "${buckRecordText}"`);

  // Orientation change & Corrupted-Save Quarantine + Settings Import Save UI check
  for (const game of GAMES) {
    // Seed corrupt JSON before navigating for shared-SDK games
    if (game.hasSharedSdkImport) {
      await testPage.evaluate((key) => {
        window.localStorage.setItem(key, '{broken-json-payload');
        window.localStorage.removeItem(`${key}:corrupt-backup`);
      }, game.saveKey);
    }

    await testPage.setViewportSize({ width: 390, height: 844 });
    await testPage.goto(`${baseUrl}/arcade/${game.slug}/`, { waitUntil: 'networkidle' });
    await testPage.locator(game.playSelector).first().waitFor({ state: 'visible', timeout: 15_000 });

    if (game.hasSharedSdkImport) {
      const backup = await testPage.evaluate((key) => window.localStorage.getItem(`${key}:corrupt-backup`), game.saveKey);
      // Open Settings and verify Import Save button exists
      await testPage.locator('#ui-root [data-action="settings"]').first().click();
      await testPage.waitForTimeout(150);
      const importBtnVisible = await testPage.locator('#ui-root [data-action="import-save"]').isVisible();
      await testPage.locator('#ui-root [data-action="menu"], #ui-root [data-action="back"]').first().click();
      await testPage.locator(game.playSelector).first().waitFor({ state: 'visible', timeout: 10_000 });

      const quarantined = backup === '{broken-json-payload';
      report.saveIntegrityChecks[game.slug] = { passed: quarantined && importBtnVisible, quarantined, importBtnVisible };
      if (!quarantined) report.errors.push(`${game.slug} failed to quarantine corrupted save`);
      if (!importBtnVisible) report.errors.push(`${game.slug} Settings missing Import Save button`);
    }

    // Start game and rotate portrait -> landscape -> portrait
    await testPage.locator(game.playSelector).first().click();
    await testPage.waitForFunction(() => document.querySelector('#app')?.getAttribute('data-state') === 'playing', null, { timeout: 12_000 });
    await testPage.waitForTimeout(250);

    await testPage.setViewportSize({ width: 844, height: 390 });
    await testPage.waitForTimeout(250);
    const landscapeCheck = await testPage.evaluate(() => ({
      state: document.querySelector('#app')?.getAttribute('data-state'),
      overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
      canvases: document.querySelectorAll('#phaser-root canvas').length,
    }));

    await testPage.setViewportSize({ width: 390, height: 844 });
    await testPage.waitForTimeout(250);
    const portraitCheck = await testPage.evaluate(() => ({
      state: document.querySelector('#app')?.getAttribute('data-state'),
      overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
      canvases: document.querySelectorAll('#phaser-root canvas').length,
    }));

    const ok =
      landscapeCheck.state === 'playing' &&
      !landscapeCheck.overflow &&
      landscapeCheck.canvases === 1 &&
      portraitCheck.state === 'playing' &&
      !portraitCheck.overflow &&
      portraitCheck.canvases === 1;
    report.orientationChecks[game.slug] = { passed: ok, landscape: landscapeCheck, portrait: portraitCheck };
    if (!ok) report.errors.push(`${game.slug} orientation check failed: ${JSON.stringify({ landscapeCheck, portraitCheck })}`);
  }

  await testCtx.close();
  await browser.close();

  fs.writeFileSync(path.join(reportDir, 'rc3-viewport-qa-report.json'), JSON.stringify(report, null, 2), 'utf8');
  console.log(JSON.stringify({
    viewportsTested: VIEWPORTS.length,
    hubRecordSync: report.hubRecordSync,
    saveIntegrityChecks: report.saveIntegrityChecks,
    orientationChecks: report.orientationChecks,
    errorCount: report.errors.length,
    errors: report.errors,
  }, null, 2));
  if (report.errors.length > 0) process.exitCode = 1;
} finally {
  await new Promise((resolve) => server.httpServer.close(resolve));
}
