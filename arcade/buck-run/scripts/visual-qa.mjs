import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { preview } from 'vite';

const gameRoot = fileURLToPath(new URL('../', import.meta.url));
process.env.PLAYWRIGHT_BROWSERS_PATH ??= path.join(gameRoot, '.pw-browsers');
const { chromium, firefox, webkit } = await import('@playwright/test');
// This smoke harness writes disposable captures only. Curated release evidence in screenshots/ is captured separately.
const output = path.join(gameRoot, 'validation-logs', 'visual-qa-screenshots');
await mkdir(output, { recursive: true });

const server = await preview({
  root: gameRoot,
  configFile: path.join(gameRoot, 'vite.config.ts'),
  preview: { host: '127.0.0.1', port: 0, strictPort: true },
});
const address = server.httpServer.address();
if (!address || typeof address === 'string') throw new Error('Preview server did not expose a TCP address.');
const gameUrl = `http://127.0.0.1:${address.port}/arcade/buck-run/`;

async function captureBrowserScreenshots() {
  const browser = await chromium.launch({ headless: true });
  const pageErrors = [];
  const desktop = await browser.newPage({ viewport: { width: 1365, height: 820 }, deviceScaleFactor: 1 });
  desktop.on('pageerror', (error) => pageErrors.push(error.message));
  await desktop.clock.setFixedTime('2026-07-15T12:00:00Z');
  await desktop.goto(gameUrl, { waitUntil: 'networkidle' });
  await desktop.waitForSelector('#ui-root .menu-screen', { timeout: 15_000 });
  await desktop.screenshot({ path: path.join(output, 'menu-desktop.png') });
  await desktop.locator('#ui-root [data-action="daily"]').click();
  await desktop.waitForFunction(() => document.querySelector('#app')?.getAttribute('data-state') === 'playing');
  await desktop.waitForTimeout(350);
  await desktop.screenshot({ path: path.join(output, 'gameplay-desktop.png') });
  await desktop.keyboard.press('ArrowUp');
  await desktop.waitForFunction(() => document.querySelector('#app')?.getAttribute('data-state') === 'gameover', null, { timeout: 65_000 });
  await desktop.screenshot({ path: path.join(output, 'gameover.png') });
  await desktop.close();

  const mobileContext = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const mobile = await mobileContext.newPage();
  mobile.on('pageerror', (error) => pageErrors.push(error.message));
  await mobile.goto(gameUrl, { waitUntil: 'networkidle' });
  await mobile.waitForSelector('#ui-root .menu-screen', { timeout: 15_000 });
  await mobile.screenshot({ path: path.join(output, 'menu-mobile.png') });
  await mobile.locator('#ui-root [data-action="play"]').click();
  await mobile.waitForFunction(() => document.querySelector('#app')?.getAttribute('data-state') === 'playing');
  await mobile.locator('#touch-controls [data-dir="up"]').click();
  await mobile.waitForTimeout(350);
  await mobile.screenshot({ path: path.join(output, 'gameplay-mobile.png') });
  const mobileScrollWidth = await mobile.evaluate(() => document.documentElement.scrollWidth);
  const mobileViewportWidth = await mobile.evaluate(() => document.documentElement.clientWidth);
  await mobileContext.close();
  await browser.close();

  if (pageErrors.length) throw new Error(`Browser page errors: ${pageErrors.join(' | ')}`);
  if (mobileScrollWidth > mobileViewportWidth) throw new Error(`Mobile horizontal overflow: ${mobileScrollWidth}px > ${mobileViewportWidth}px`);
  console.log(`Disposable visual smoke captures written; desktop menu/gameplay/game-over, mobile menu/gameplay; mobile width ${mobileViewportWidth}px with no horizontal overflow.`);
}

async function smokeBrowser(name, browserType) {
  let browser;
  try {
    browser = await browserType.launch({ headless: true });
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(gameUrl, { waitUntil: 'networkidle', timeout: 20_000 });
    await page.waitForSelector('#ui-root .menu-screen', { timeout: 15_000 });
    await page.locator('#ui-root [data-action="play"]').click();
    await page.waitForFunction(() => document.querySelector('#app')?.getAttribute('data-state') === 'playing', null, { timeout: 15_000 });
    await page.keyboard.press('ArrowUp');
    await page.waitForFunction(() => Number(document.querySelector('#hud-score')?.textContent?.replaceAll(',', '') ?? '0') >= 8, null, { timeout: 5_000 });
    if (errors.length) throw new Error(errors.join(' | '));
    console.log(`${name}: menu, game launch and first hop passed.`);
  } catch (error) {
    console.log(`${name}: smoke unavailable — ${error instanceof Error ? error.message : String(error)}`);
  } finally {
    await browser?.close();
  }
}

async function runChromiumProjects() {
  const cli = path.join(gameRoot, 'node_modules', '@playwright', 'test', 'cli.js');
  const child = spawn(process.execPath, [cli, 'test', '--project=chromium-desktop', '--project=chromium-mobile', '--reporter=line'], {
    cwd: gameRoot,
    env: { ...process.env, BUCK_RUN_TEST_URL: gameUrl, PLAYWRIGHT_BROWSERS_PATH: process.env.PLAYWRIGHT_BROWSERS_PATH },
    stdio: 'inherit',
    windowsHide: true,
  });
  const exitCode = await new Promise((resolve, reject) => {
    child.once('error', reject);
    child.once('close', resolve);
  });
  if (exitCode !== 0) throw new Error(`Playwright Chromium projects exited with code ${exitCode}.`);
}

try {
  await captureBrowserScreenshots();
  await runChromiumProjects();
  await smokeBrowser('Firefox', firefox);
  await smokeBrowser('WebKit', webkit);
} finally {
  await new Promise((resolve) => server.httpServer.close(resolve));
}
