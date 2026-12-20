import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';

const siteRoot = fileURLToPath(new URL('../', import.meta.url));
const gameRoot = path.join(siteRoot, 'arcade', 'buck-run');
process.env.PLAYWRIGHT_BROWSERS_PATH ??= path.join(gameRoot, '.pw-browsers');
const require = createRequire(import.meta.url);
const { chromium } = require(path.join(gameRoot, 'node_modules', '@playwright', 'test'));
const { preview } = await import(pathToFileURL(path.join(gameRoot, 'node_modules', 'vite', 'dist', 'node', 'index.js')).href);
const screenshotDir = path.join(gameRoot, 'screenshots');

const server = await preview({
  root: siteRoot,
  configFile: false,
  build: { outDir: 'dist' },
  preview: { host: '127.0.0.1', port: 0, strictPort: true },
});
const address = server.httpServer.address();
if (!address || typeof address === 'string') throw new Error('Astro preview did not expose a TCP address.');
const baseUrl = `http://127.0.0.1:${address.port}`;

try {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1365, height: 820 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));

  await page.goto(baseUrl, { waitUntil: 'networkidle' });
  const spotlight = page.locator('.buckrun-section');
  await spotlight.waitFor({ state: 'attached' });
  await spotlight.scrollIntoViewIfNeeded();
  const supportClose = page.locator('#fds-support-dialog [data-sdialog-close]');
  if (await supportClose.isVisible().catch(() => false)) await supportClose.click();
  await spotlight.screenshot({ path: path.join(screenshotDir, 'website-home-feature.png') });
  if ((await page.locator('.buckrun-play').getAttribute('href')) !== '/arcade/buck-run/') throw new Error('Homepage Play Free link does not target the game route.');
  const navLinks = await page.locator('[data-nav-group="products"] a[href="/arcade/"], [data-nav-group="products"] a[href="/arcade/buck-run/"]').count();
  if (navLinks !== 2) throw new Error(`Expected two arcade links in Products menu, found ${navLinks}.`);

  await page.goto(`${baseUrl}/arcade/`, { waitUntil: 'networkidle' });
  await page.locator('#arcade-title').waitFor({ state: 'visible' });
  await page.locator('.arcade-feature').screenshot({ path: path.join(screenshotDir, 'website-arcade-page.png') });
  const imageLoaded = await page.locator('.arcade-art img').evaluate((image) => image instanceof HTMLImageElement && image.complete && image.naturalWidth > 0);
  if (!imageLoaded) throw new Error('Arcade artwork did not load from the production site build.');

  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: path.join(screenshotDir, 'website-arcade-mobile.png'), fullPage: true });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  if (overflow) throw new Error('Arcade landing page has horizontal overflow at 390 px.');

  await page.goto(`${baseUrl}/arcade/buck-run/`, { waitUntil: 'networkidle' });
  await page.locator('#ui-root .menu-screen').waitFor({ state: 'visible', timeout: 15_000 });
  if (!(await page.title()).includes('Buck Run: Open Season')) throw new Error('Static game title did not resolve in the Astro build.');
  await page.reload({ waitUntil: 'networkidle' });
  await page.locator('#ui-root .menu-screen').waitFor({ state: 'visible', timeout: 15_000 });
  const gameHead = await page.evaluate(() => ({
    canonical: document.querySelector('link[rel="canonical"]')?.getAttribute('href'),
    ogImage: document.querySelector('meta[property="og:image"]')?.getAttribute('content'),
  }));
  if (gameHead.canonical !== 'https://forgerdigitalsolutions.com/arcade/buck-run/') throw new Error(`Unexpected game canonical URL: ${gameHead.canonical}`);
  if (gameHead.ogImage !== 'https://forgerdigitalsolutions.com/arcade/buck-run/og-image.png') throw new Error(`Unexpected game OG image: ${gameHead.ogImage}`);
  for (const assetPath of ['/arcade/buck-run/og-image.png', '/arcade/buck-run/site.webmanifest', '/arcade/buck-run/favicon.svg', '/arcade/buck-run/roadside-backdrop.svg']) {
    const response = await page.request.get(`${baseUrl}${assetPath}`);
    if (!response.ok()) throw new Error(`${assetPath} returned HTTP ${response.status()} in the Astro build.`);
  }

  await page.goto(`${baseUrl}/arcade/buck-run/press/`, { waitUntil: 'networkidle' });
  await page.locator('#page-title').waitFor({ state: 'visible' });
  if (!(await page.title()).includes('Press')) throw new Error('Press page title did not resolve in the Astro build.');
  const pressHead = await page.evaluate(() => ({
    canonical: document.querySelector('link[rel="canonical"]')?.getAttribute('href'),
    ogImage: document.querySelector('meta[property="og:image"]')?.getAttribute('content'),
  }));
  if (pressHead.canonical !== 'https://forgerdigitalsolutions.com/arcade/buck-run/press/') throw new Error(`Unexpected press canonical URL: ${pressHead.canonical}`);
  if (pressHead.ogImage !== 'https://forgerdigitalsolutions.com/arcade/buck-run/og-image.png') throw new Error(`Unexpected press OG image: ${pressHead.ogImage}`);
  const reportHref = await page.locator('a[href$="FINAL_RELEASE_REPORT.md"]').getAttribute('href');
  if (!reportHref) throw new Error('Press page does not link to the final release report.');
  const reportResponse = await page.request.get(new URL(reportHref, `${baseUrl}/arcade/buck-run/press/`).href);
  if (!reportResponse.ok()) throw new Error(`Final release report link returned HTTP ${reportResponse.status()}.`);
  await page.evaluate(async () => {
    const step = Math.max(320, window.innerHeight * 0.75);
    for (let y = 0; y < document.documentElement.scrollHeight; y += step) {
      window.scrollTo(0, y);
      await new Promise((resolve) => setTimeout(resolve, 80));
    }
    window.scrollTo(0, 0);
  });
  const brokenImages = await page.evaluate(async () => {
    const images = [...document.images];
    await Promise.allSettled(images.map((image) => image.decode()));
    return images.filter((image) => !(image.complete && image.naturalWidth > 0)).map((image) => image.getAttribute('src'));
  });
  if (brokenImages.length) throw new Error(`Press page images failed to load: ${brokenImages.join(', ')}`);
  await page.setViewportSize({ width: 1365, height: 820 });
  await page.screenshot({ path: path.join(screenshotDir, 'website-press-page.png') });
  await page.setViewportSize({ width: 390, height: 844 });
  const pressOverflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  if (pressOverflow) throw new Error('Press page has horizontal overflow at 390 px.');

  if (errors.length) throw new Error(`Site page errors: ${errors.join(' | ')}`);
  console.log('Astro QA passed: homepage art/nav, /arcade/ artwork and mobile layout, static game route refresh/assets/metadata, and press page images/layout/report link loaded with no page errors.');
  await browser.close();
} finally {
  await new Promise((resolve) => server.httpServer.close(resolve));
}
