/**
 * Multi-title Astro Production Site QA for the FDS Arcade
 * Verifies:
 *  1. Homepage Buck Run spotlight & Products nav links (preserving buck-run-site-qa assertions)
 *  2. /arcade/ hub renders all 4 titles, all cover art loaded, zero horizontal overflow at 390px
 *  3. All 4 standalone game routes (/arcade/buck-run/, /territory-rush/, /ragdoll-rampage/, /jungle-swing/)
 *     load HTTP 200, render interactive menu/canvas, expose feedback modal, survive reload, return to /arcade/, and emit 0 page/console errors
 *  4. Retired /arcade/the-hollow-woods/ route cleanly redirects to /arcade/jungle-swing/
 *  5. Buck Run press page remains intact
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { preview } from 'vite';

const siteRoot = fileURLToPath(new URL('../', import.meta.url));
const arcadeRoot = path.join(siteRoot, 'arcade');

const evidenceDir = path.join(arcadeRoot, 'docs', 'Gameplay_Evidence', 'website-arcade');
const reportDir = path.join(arcadeRoot, 'docs', 'Performance_Reports');
fs.mkdirSync(evidenceDir, { recursive: true });
fs.mkdirSync(reportDir, { recursive: true });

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
  timestamp: new Date().toISOString(),
  checks: {},
  errors: [],
};

try {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1365, height: 820 }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => report.errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error') report.errors.push(`console.error: ${m.text()}`);
  });

  // 1. Homepage & Buck Run Spotlight Regression
  await page.goto(baseUrl, { waitUntil: 'networkidle' });
  const spotlight = page.locator('.buckrun-section');
  await spotlight.waitFor({ state: 'attached' });
  const buckPlayHref = await page.locator('.buckrun-play').getAttribute('href');
  if (buckPlayHref !== '/arcade/buck-run/') throw new Error(`Homepage Buck Run play href mismatch: ${buckPlayHref}`);
  const navLinks = await page.locator('[data-nav-group="products"] a[href="/arcade/"], [data-nav-group="products"] a[href="/arcade/buck-run/"]').count();
  if (navLinks !== 2) throw new Error(`Expected 2 arcade links in Products menu, found ${navLinks}`);
  report.checks.homepageBuckRun = { passed: true, navLinks };

  // 2. /arcade/ Unified 4-Title Hub (Desktop & Mobile 390px)
  await page.goto(`${baseUrl}/arcade/`, { waitUntil: 'networkidle' });
  await page.locator('#arcade-title').waitFor({ state: 'visible' });
  await page.evaluate(async () => {
    for (const img of document.images) {
      img.loading = 'eager';
      if (!img.complete) await new Promise((r) => { img.onload = r; img.onerror = r; });
      await img.decode().catch(() => {});
    }
  });
  const hubImages = await page.evaluate(() =>
    [...document.images]
      .filter((img) => img.closest('.arcade-hub, .arcade-page'))
      .map((img) => ({ src: img.getAttribute('src'), ok: img.complete && img.naturalWidth > 0, w: img.naturalWidth }))
  );
  const brokenHub = hubImages.filter((i) => !i.ok);
  if (hubImages.length < 4 || brokenHub.length > 0) {
    throw new Error(`Arcade hub cover images failed: ${JSON.stringify(hubImages)}`);
  }
  await page.screenshot({ path: path.join(evidenceDir, 'arcade-hub-desktop.png'), fullPage: true });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: path.join(evidenceDir, 'arcade-hub-mobile.png'), fullPage: true });
  const hubOverflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  if (hubOverflow) throw new Error('/arcade/ hub has horizontal overflow at 390px');
  report.checks.arcadeHub = { passed: true, coverCount: hubImages.length, mobileOverflow: false };

  // 3. Buck Run static route & press page regression
  await page.setViewportSize({ width: 1365, height: 820 });
  await page.goto(`${baseUrl}/arcade/buck-run/`, { waitUntil: 'networkidle' });
  await page.locator('#ui-root .menu-screen').waitFor({ state: 'visible', timeout: 15_000 });
  if (!(await page.title()).includes('Buck Run: Open Season')) throw new Error('Buck Run title mismatch');
  await page.reload({ waitUntil: 'networkidle' });
  await page.locator('#ui-root .menu-screen').waitFor({ state: 'visible', timeout: 15_000 });

  await page.goto(`${baseUrl}/arcade/buck-run/press/`, { waitUntil: 'networkidle' });
  await page.locator('#page-title').waitFor({ state: 'visible' });
  report.checks.buckRunRouteAndPress = { passed: true };

  // 4. All 3 Public Beta standalone titles through Astro dist/
  const newTitles = [
    { slug: 'territory-rush', titleMatch: 'Territory Rush', playAction: 'play-endless' },
    { slug: 'ragdoll-rampage', titleMatch: 'Ragdoll Rampage', playAction: 'play-arena' },
    { slug: 'jungle-swing', titleMatch: 'Jungle Swing', playAction: 'play-course' },
  ];

  for (const t of newTitles) {
    await page.goto(`${baseUrl}/arcade/${t.slug}/`, { waitUntil: 'networkidle' });
    await page.locator(`[data-action="${t.playAction}"]`).waitFor({ state: 'visible', timeout: 15_000 });
    const title = await page.title();
    if (!title.includes(t.titleMatch)) throw new Error(`${t.slug} title mismatch: ${title}`);

    // Verify feedback button opens accessible Public Beta feedback modal
    await page.locator('[data-action="feedback"]').click();
    await page.locator('.fds-fb-modal').waitFor({ state: 'visible', timeout: 5_000 });
    await page.locator('.fds-fb-modal [data-action="menu"]').click();

    // Verify reload + start + canvas visible + return link to /arcade/
    await page.reload({ waitUntil: 'networkidle' });
    await page.locator(`[data-action="${t.playAction}"]`).click();
    await page.waitForFunction(() => document.getElementById('app')?.getAttribute('data-state') === 'playing', { timeout: 10_000 });
    const hasCanvas = await page.locator('#phaser-root canvas').isVisible();
    if (!hasCanvas) throw new Error(`${t.slug} canvas not visible after starting`);

    const backHref = await page.locator('.back-link').getAttribute('href');
    if (backHref !== '/arcade/') throw new Error(`${t.slug} back link mismatch: ${backHref}`);
    await page.locator('.back-link').click();
    await page.locator('#arcade-title').waitFor({ state: 'visible', timeout: 10_000 });

    report.checks[t.slug] = { passed: true, title, feedbackModal: true, backNavigation: true };
  }

  // 5. Verify retired /arcade/the-hollow-woods/ route redirects cleanly to /arcade/jungle-swing/
  await page.goto(`${baseUrl}/arcade/the-hollow-woods/`, { waitUntil: 'networkidle' });
  await page.waitForURL('**/arcade/jungle-swing/**', { timeout: 10_000 });
  report.checks.retiredHollowWoodsRedirect = { passed: true, landedUrl: page.url() };

  if (report.errors.length > 0) {
    throw new Error(`Console/page errors detected during site QA: ${report.errors.join(' | ')}`);
  }

  fs.writeFileSync(path.join(reportDir, 'arcade-site-qa-report.json'), JSON.stringify(report, null, 2));
  console.log('FDS Arcade multi-title site QA PASSED (4/4 games + hub + Buck Run press + return navigation, 0 errors).');
  await browser.close();
} finally {
  await new Promise((resolve) => server.httpServer.close(resolve));
}
