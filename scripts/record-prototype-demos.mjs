import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { chromium } from '@playwright/test';

const ROOT = process.cwd();
const DIST_DIR = path.join(ROOT, 'dist');
const DEMO_DIR = path.join(ROOT, 'arcade', 'docs', 'Gameplay_Reconstruction', 'demos');
fs.mkdirSync(DEMO_DIR, { recursive: true });

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.json': 'application/json',
};

function startStaticServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const reqUrl = new URL(req.url || '/', 'http://127.0.0.1');
      let rel = decodeURIComponent(reqUrl.pathname).replace(/^\/+/, '');
      let filePath = path.join(DIST_DIR, rel);
      if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
        filePath = path.join(filePath, 'index.html');
      }
      if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        res.writeHead(404);
        res.end('Not Found');
        return;
      }
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
      fs.createReadStream(filePath).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, port: addr.port });
    });
  });
}

async function holdKey(page, key, ms) {
  await page.keyboard.down(key);
  await page.waitForTimeout(ms);
  await page.keyboard.up(key);
}

async function recordGame(browser, baseUrl, cfg) {
  const tmpVideoDir = path.join(DEMO_DIR, `_tmp_${cfg.slug}`);
  fs.rmSync(tmpVideoDir, { recursive: true, force: true });
  fs.mkdirSync(tmpVideoDir, { recursive: true });

  const context = await browser.newContext({
    viewport: { width: 1280, height: 760 },
    recordVideo: { dir: tmpVideoDir, size: { width: 960, height: 570 } },
  });
  const page = await context.newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));

  await page.goto(`${baseUrl}${cfg.route}`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(450);

  const metrics = await cfg.play(page);

  // Screenshot mid-gameplay
  const shotPath = path.join(DEMO_DIR, `${cfg.slug}-active.png`);
  await page.screenshot({ path: shotPath });

  // Rapid restart stress check (5× R)
  for (let i = 0; i < 5; i++) {
    await page.keyboard.press('KeyR');
    await page.waitForTimeout(160);
  }
  await page.waitForTimeout(300);

  const video = page.video();
  await context.close();
  let videoOut = null;
  if (video) {
    const rawPath = await video.path();
    videoOut = path.join(DEMO_DIR, `${cfg.slug}-demo.webm`);
    fs.copyFileSync(rawPath, videoOut);
  }
  fs.rmSync(tmpVideoDir, { recursive: true, force: true });

  return { slug: cfg.slug, errors, metrics, screenshot: shotPath, video: videoOut };
}

async function main() {
  const { server, port } = await startStaticServer();
  const baseUrl = `http://127.0.0.1:${port}`;
  const browser = await chromium.launch({ headless: true });

  try {
    const results = [];

    // 1. Territory Rush v2 — Flood-fill carving demo
    results.push(await recordGame(browser, baseUrl, {
      slug: 'territory-rush',
      route: '/arcade/territory-rush/',
      play: async (page) => {
        await page.locator('[data-action="play-endless"]').click();
        await page.waitForTimeout(350);
        // Carve a crisp territory rectangle from top border: Down -> Right -> Up!
        await holdKey(page, 'KeyS', 550);
        await holdKey(page, 'KeyD', 700);
        await holdKey(page, 'KeyW', 650);
        await page.waitForTimeout(300);
        // Test HUD button click + immediate keyboard resume (proves zero focus-lockout!)
        await page.locator('#btn-mute').click();
        await page.locator('#btn-mute').click();
        // Second bigger boosted carve: Down -> Left -> Up!
        await page.keyboard.down('ShiftLeft');
        await holdKey(page, 'KeyS', 520);
        await holdKey(page, 'KeyA', 650);
        await holdKey(page, 'KeyW', 620);
        await page.keyboard.up('ShiftLeft');
        await page.waitForTimeout(350);
        // Start a third carve mid-flight for active screenshot!
        await holdKey(page, 'KeyS', 340);
        await holdKey(page, 'KeyD', 260);
        const claimed = (await page.locator('#hud-tier').textContent()) || '';
        const score = (await page.locator('#hud-score').textContent()) || '';
        return { claimed, score };
      },
    }));

    // 2. Ragdoll Rampage v2 — Active-Ragdoll Combat + Bounce Pad + Attacks
    results.push(await recordGame(browser, baseUrl, {
      slug: 'ragdoll-rampage',
      route: '/arcade/ragdoll-rampage/',
      play: async (page) => {
        await page.locator('[data-action="play-arena"]').click();
        await page.waitForTimeout(450);
        // Run left onto bounce pad -> launch sky-high!
        await holdKey(page, 'KeyA', 420);
        await page.waitForTimeout(350);
        // Run right toward enemies & double-hop!
        await page.keyboard.down('KeyD');
        await page.waitForTimeout(260);
        await page.keyboard.press('Space');
        await page.waitForTimeout(240);
        await page.keyboard.press('Space');
        await page.waitForTimeout(320);
        await page.keyboard.up('KeyD');
        // Aim mouse & land comic swings + power slam!
        await page.mouse.move(820, 420);
        for (let i = 0; i < 4; i++) {
          await page.mouse.click(820, 420);
          await page.waitForTimeout(380);
        }
        await page.keyboard.press('KeyK'); // Power slam
        await page.waitForTimeout(350);
        // Hold right + attack for dynamic action screenshot!
        await holdKey(page, 'KeyD', 380);
        await page.mouse.click(860, 420);
        await page.waitForTimeout(140);
        const hp = (await page.locator('#hud-hp').textContent()) || '';
        const wave = (await page.locator('#hud-wave').textContent()) || '';
        const score = (await page.locator('#hud-score').textContent()) || '';
        return { hp, wave, score };
      },
    }));

    // 3. The Hollow Woods v2 — Enterable Cabin, Raycast Flashlight, Window Boarding, Bear Trap & Dash
    results.push(await recordGame(browser, baseUrl, {
      slug: 'the-hollow-woods',
      route: '/arcade/the-hollow-woods/',
      play: async (page) => {
        await page.locator('[data-action="play-expedition"]').click();
        await page.waitForTimeout(450);
        // Sweep raycast flashlight inside the Homestead Cabin
        await page.mouse.move(460, 360);
        await page.waitForTimeout(250);
        await page.mouse.move(860, 360);
        await page.waitForTimeout(250);
        // Walk left to West Cabin Window & board it up ([E] -> spends 1 Wood!)
        await holdKey(page, 'KeyA', 620);
        await page.keyboard.press('KeyE');
        await page.waitForTimeout(300);
        // Walk right + down out the South Front Door into the pine yard!
        await holdKey(page, 'KeyD', 620);
        await holdKey(page, 'KeyS', 720);
        // Aim flashlight west along Sawmill footpath & arm a Bear Trap ([Q])!
        await page.mouse.move(320, 420);
        await page.waitForTimeout(240);
        await page.keyboard.press('KeyQ');
        await page.waitForTimeout(300);
        // Dodge-dash west along Sawmill trail into the Derelict Sawmill clearing & pick up Signal Fuse #1!
        await page.keyboard.press('Space');
        await holdKey(page, 'KeyA', 1650);
        await holdKey(page, 'KeyW', 320);
        await page.keyboard.press('KeyE'); // Take Signal Fuse #1!
        await page.waitForTimeout(300);
        const phase = (await page.locator('#hud-phase').textContent()) || '';
        const vitals = (await page.locator('#hud-vitals').textContent()) || '';
        const supplies = (await page.locator('#hud-supplies').textContent()) || '';
        return { phase, vitals, supplies };
      },
    }));

    // 4. Verify Buck Run untouched smoke (loads cleanly with title & Play button / canvas, zero errors)
    const brCtx = await browser.newContext({ viewport: { width: 1280, height: 760 } });
    const brPage = await brCtx.newPage();
    const brErrors = [];
    brPage.on('console', (m) => { if (m.type() === 'error') brErrors.push(m.text()); });
    brPage.on('pageerror', (e) => brErrors.push(e.message));
    await brPage.goto(`${baseUrl}/arcade/buck-run/`, { waitUntil: 'networkidle' });
    await brPage.waitForTimeout(500);
    const brTitle = await brPage.title();
    const brInteractiveCount = await brPage.locator('canvas, button').count();
    await brCtx.close();

    const summary = {
      generatedAt: new Date().toISOString(),
      results,
      buckRunSmoke: { title: brTitle, interactiveCount: brInteractiveCount, errors: brErrors },
    };
    fs.writeFileSync(path.join(DEMO_DIR, 'demo-report.json'), JSON.stringify(summary, null, 2));
    console.log(JSON.stringify(summary, null, 2));

    const totalErrors = results.reduce((acc, r) => acc + r.errors.length, 0) + brErrors.length;
    if (totalErrors > 0 || brInteractiveCount < 1) {
      process.exitCode = 1;
    }
  } finally {
    await browser.close();
    server.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
