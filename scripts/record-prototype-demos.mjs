import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { chromium } from '@playwright/test';

const ROOT = process.cwd();
const DIST_DIR = path.join(ROOT, 'dist');
const DEMO_DIR = path.join(ROOT, 'arcade', 'docs', 'Gameplay_Reconstruction_V2', 'demos');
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

  const metrics = await cfg.play(page, DEMO_DIR);

  const shotPath = path.join(DEMO_DIR, `${cfg.slug}-active.png`);
  await page.screenshot({ path: shotPath });

  // Rapid restart stress check (5× R)
  for (let i = 0; i < 5; i++) {
    await page.keyboard.press('KeyR');
    await page.waitForTimeout(150);
  }
  await page.waitForTimeout(260);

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

    // 1. JUNGLE SWING — Run, Jump Bananas, Slide under log, Bounce Frond, Real Vine Swinging!
    results.push(await recordGame(browser, baseUrl, {
      slug: 'jungle-swing',
      route: '/arcade/jungle-swing/',
      play: async (page, outDir) => {
        await page.locator('[data-action="play-course"]').click();
        await page.waitForTimeout(450);
        // Jump banana arc #1
        await page.keyboard.press('Space');
        await page.waitForTimeout(760);
        // Slide underneath mossy overhead branch!
        await holdKey(page, 'KeyS', 720);
        await page.waitForTimeout(600);
        // Hit Bouncy Palm Frond -> launches onto upper canopy bananas & clears across to Waterfall Crossing!
        await page.waitForTimeout(1600);
        // Jump into First Waterfall Crossing Vine and SWING with real pendulum arc!
        await page.keyboard.down('Space');
        await page.waitForTimeout(540);
        // Capture mid-swing action screenshot right while clutching & swinging over the canyon!
        await page.screenshot({ path: path.join(outDir, 'jungle-swing-midswing.png') });
        await page.keyboard.up('Space'); // Launch forward onto the Ruin Bridge!
        await page.waitForTimeout(620);
        const bananas = (await page.locator('#hud-bananas').textContent()) || '';
        const chain = (await page.locator('#hud-chain').textContent()) || '';
        const dist = (await page.locator('#hud-dist').textContent()) || '';
        const score = (await page.locator('#hud-score').textContent()) || '';
        return { bananas, chain, dist, score };
      },
    }));

    // 2. RAGDOLL RAMPAGE V3 — Skill-Based Fighting Controls (A/D, Space, J Punch, K Kick, L Grab, Shift Block!)
    results.push(await recordGame(browser, baseUrl, {
      slug: 'ragdoll-rampage',
      route: '/arcade/ragdoll-rampage/',
      play: async (page, outDir) => {
        await page.locator('[data-action="play-arena"]').click();
        await page.waitForTimeout(1150); // Let ROUND 1 -> FIGHT! begin
        // Step forward cleanly into boxing range
        await holdKey(page, 'KeyD', 580);
        // 3-Hit Punch Combo (J -> J -> J Uppercut!) + mid-duel action screenshot!
        await page.keyboard.press('KeyJ');
        await page.waitForTimeout(130);
        await page.screenshot({ path: path.join(outDir, 'ragdoll-rampage-duel.png') });
        await page.waitForTimeout(100);
        await page.keyboard.press('KeyJ');
        await page.waitForTimeout(220);
        await page.keyboard.press('KeyJ');
        await page.waitForTimeout(360);
        // Block briefly (Shift) then close in for Grab/Throw (L)!
        await holdKey(page, 'ShiftLeft', 280);
        await holdKey(page, 'KeyD', 380);
        await page.keyboard.press('KeyL');
        await page.waitForTimeout(480);
        // Close in and land a Launch Kick (K)!
        await holdKey(page, 'KeyD', 340);
        await page.keyboard.press('KeyK');
        await page.waitForTimeout(150);
        const p1Hp = (await page.locator('#hud-hp').textContent()) || '';
        const foeHp = (await page.locator('#hud-foe-hp').textContent()) || '';
        const round = (await page.locator('#hud-wave').textContent()) || '';
        const score = (await page.locator('#hud-score').textContent()) || '';
        return { p1Hp, foeHp, round, score };
      },
    }));

    // 3. TERRITORY RUSH V2 — Luminous Flood-Fill Territory Conquest
    results.push(await recordGame(browser, baseUrl, {
      slug: 'territory-rush',
      route: '/arcade/territory-rush/',
      play: async (page) => {
        await page.locator('[data-action="play-endless"]').click();
        await page.waitForTimeout(350);
        await holdKey(page, 'KeyS', 550);
        await holdKey(page, 'KeyD', 680);
        await holdKey(page, 'KeyW', 650);
        await page.waitForTimeout(280);
        await page.keyboard.down('ShiftLeft');
        await holdKey(page, 'KeyS', 480);
        await holdKey(page, 'KeyA', 600);
        await holdKey(page, 'KeyW', 580);
        await page.keyboard.up('ShiftLeft');
        await page.waitForTimeout(300);
        const claimed = (await page.locator('#hud-chain').textContent()) || '';
        const sector = (await page.locator('#hud-tier').textContent()) || '';
        const score = (await page.locator('#hud-score').textContent()) || '';
        return { claimed, sector, score };
      },
    }));

    // 4. Arcade Hub Screenshot + Untouched Buck Run Smoke
    const hubCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const hubPage = await hubCtx.newPage();
    const hubErrors = [];
    hubPage.on('console', (m) => { if (m.type() === 'error') hubErrors.push(m.text()); });
    hubPage.on('pageerror', (e) => hubErrors.push(e.message));
    await hubPage.goto(`${baseUrl}/arcade/`, { waitUntil: 'networkidle' });
    await hubPage.waitForTimeout(450);
    await hubPage.screenshot({ path: path.join(DEMO_DIR, 'arcade-hub-v2.png'), fullPage: true });
    await hubPage.goto(`${baseUrl}/arcade/buck-run/`, { waitUntil: 'networkidle' });
    await hubPage.waitForTimeout(450);
    const brTitle = await hubPage.title();
    const brInteractiveCount = await hubPage.locator('canvas, button').count();
    await hubCtx.close();

    const summary = {
      generatedAt: new Date().toISOString(),
      results,
      hubAndBuckRun: { title: brTitle, interactiveCount: brInteractiveCount, errors: hubErrors },
    };
    fs.writeFileSync(path.join(DEMO_DIR, 'demo-report.json'), JSON.stringify(summary, null, 2));
    console.log(JSON.stringify(summary, null, 2));

    const totalErrors = results.reduce((acc, r) => acc + r.errors.length, 0) + hubErrors.length;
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
