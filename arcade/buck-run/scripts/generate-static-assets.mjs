/**
 * Generates the static raster brand assets from original vector art:
 * favicon PNGs, PWA icons and the 1200x630 Open Graph preview image.
 * Requires Playwright Chromium (`npx playwright install chromium`).
 */
import { chromium } from '@playwright/test';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const publicDir = resolve(root, 'public');
const fontDir = resolve(root, 'node_modules/@fontsource');

const fontData = async (pkg, file) =>
  (await readFile(resolve(fontDir, pkg, 'files', file))).toString('base64');

const favicon = await readFile(resolve(publicDir, 'favicon.svg'), 'utf8');

const [lilita, nunito700, nunito800] = await Promise.all([
  fontData('lilita-one', 'lilita-one-latin-400-normal.woff2'),
  fontData('nunito', 'nunito-latin-700-normal.woff2'),
  fontData('nunito', 'nunito-latin-800-normal.woff2'),
]);

// ------------------------------------------------------------------ forest silhouette

function pine(x, baseY, h, color, opacity, w = 0.52) {
  const half = h * w * 0.5;
  const tiers = 4;
  let shapes = '';
  for (let i = 0; i < tiers; i++) {
    const t = i / tiers;
    const tierW = half * (0.45 + t * 0.55);
    const topY = baseY - h + t * h * 0.72;
    const bottomY = topY + h * 0.34 + h * 0.08;
    shapes += `<polygon points="${x},${topY.toFixed(1)} ${(x - tierW).toFixed(1)},${bottomY.toFixed(1)} ${(x + tierW).toFixed(1)},${bottomY.toFixed(1)}" fill="${color}" opacity="${opacity}"/>`;
  }
  shapes += `<rect x="${(x - h * 0.025).toFixed(1)}" y="${(baseY - h * 0.16).toFixed(1)}" width="${(h * 0.05).toFixed(1)}" height="${(h * 0.2).toFixed(1)}" fill="${color}" opacity="${opacity}"/>`;
  return shapes;
}

const farTrees = [
  [30, 600, 150, 0.42], [120, 600, 190, 0.5], [215, 600, 130, 0.4], [310, 600, 170, 0.46],
  [430, 600, 120, 0.36], [540, 600, 155, 0.4], [650, 600, 110, 0.32], [760, 600, 160, 0.36],
  [1000, 600, 140, 0.32], [1090, 600, 180, 0.4], [1170, 600, 130, 0.36],
];
const nearTrees = [
  [-10, 630, 230, 0.96], [105, 630, 170, 0.96], [235, 630, 140, 0.92], [1120, 630, 210, 0.96],
  [1195, 630, 260, 0.98], [980, 630, 150, 0.9],
];

const forestSvg = `
<svg class="forest" viewBox="0 0 1200 630" preserveAspectRatio="none" aria-hidden="true">
  <path d="M0 500 C 160 452 300 486 460 510 C 640 536 760 500 900 486 C 1030 472 1130 500 1200 486 L1200 630 L0 630 Z" fill="#2f4a37" opacity="0.75"/>
  ${farTrees.map(([x, y, h, o]) => pine(x, y, h, '#173a2c', o)).join('')}
  <path d="M0 556 C 190 520 330 548 520 566 C 700 582 880 548 1040 540 C 1110 536 1160 548 1200 544 L1200 630 L0 630 Z" fill="#0d2a20" opacity="0.92"/>
  ${nearTrees.map(([x, y, h, o]) => pine(x, y, h, '#071a13', o)).join('')}
  <path d="M0 600 C 220 574 420 592 620 602 C 820 612 1010 588 1200 592 L1200 630 L0 630 Z" fill="#05120d"/>
</svg>`;

const oakLeaf = (x, y, r, color, opacity) => `
<g transform="translate(${x} ${y}) rotate(${r})" opacity="${opacity}">
  <path d="M0 -18 C 7 -12 13 -8 10 0 C 15 4 11 12 3 10 C 0 16 -6 17 -5 9 C -12 8 -11 -1 -8 -3 C -12 -10 -5 -13 0 -18 Z" fill="${color}"/>
  <path d="M0 -14 L0 16" stroke="#4a2a12" stroke-width="1.4" opacity="0.5"/>
</g>`;

const badgeSvg = favicon
  .replace('width="64" height="64"', 'class="badge-svg" width="420" height="420"')
  .replace('role="img"', 'aria-hidden="true"');

const ogHtml = `<!doctype html>
<html><head><meta charset="utf-8"><style>
  @font-face { font-family: 'Lilita One'; src: url(data:font/woff2;base64,${lilita}) format('woff2'); font-weight: 400; }
  @font-face { font-family: 'Nunito'; src: url(data:font/woff2;base64,${nunito700}) format('woff2'); font-weight: 700; }
  @font-face { font-family: 'Nunito'; src: url(data:font/woff2;base64,${nunito800}) format('woff2'); font-weight: 800; }
  * { box-sizing: border-box; }
  html, body { margin: 0; width: 1200px; height: 630px; overflow: hidden; }
  body { font-family: 'Nunito', sans-serif; color: #fff4dc; }
  .frame { position: relative; width: 1200px; height: 630px; overflow: hidden;
    background: linear-gradient(180deg, #071b26 0%, #0d3030 28%, #1f4a3a 48%, #8a5a36 68%, #e79a4a 88%, #f4b35e 100%); }
  .sun { position: absolute; right: 110px; top: 110px; width: 520px; height: 520px; border-radius: 50%;
    background: radial-gradient(circle, rgba(255,238,188,0.98) 0%, rgba(255,199,104,0.85) 18%, rgba(255,160,74,0.42) 42%, rgba(255,150,70,0) 70%); }
  .sun-core { position: absolute; right: 250px; top: 248px; width: 210px; height: 210px; border-radius: 50%;
    background: radial-gradient(circle at 45% 40%, #fff4cf 0%, #ffd67a 45%, #f6a23a 100%);
    box-shadow: 0 0 70px rgba(255, 205, 110, 0.75); }
  .rays { position: absolute; inset: 0; background: repeating-conic-gradient(from 8deg at 890px 355px, rgba(255,222,160,0.10) 0deg 5deg, transparent 5deg 20deg);
    mask-image: radial-gradient(circle at 890px 355px, black 0%, transparent 62%); -webkit-mask-image: radial-gradient(circle at 890px 355px, black 0%, transparent 62%); }
  .forest { position: absolute; inset: 0; width: 1200px; height: 630px; }
  .haze { position: absolute; inset: 0; background: linear-gradient(180deg, rgba(4,16,13,0.05) 0%, rgba(4,16,13,0) 40%, rgba(4,16,13,0.55) 100%); }
  .content { position: absolute; left: 62px; top: 34px; width: 760px; }
  .brand { display: flex; align-items: center; gap: 13px; margin-bottom: 10px; }
  .brand svg { flex: 0 0 auto; }
  .brand-words { display: flex; flex-direction: column; line-height: 1.15; }
  .brand-words strong { font-weight: 800; font-size: 18px; letter-spacing: 0.2em; color: #fff1d6; }
  .brand-words span { font-weight: 800; font-size: 12px; letter-spacing: 0.24em; color: #ffc24a; }
  .title { display: flex; flex-direction: column; align-items: flex-start; font-family: 'Lilita One', Impact, sans-serif; font-weight: 400; text-transform: uppercase; line-height: 0.78; }
  .title .buck { font-size: 162px; color: #fff5df; text-shadow: 0 6px 0 #a14b22, 0 12px 0 #542512, 0 17px 0 #2a1209, 0 26px 38px rgba(0,0,0,0.5); }
  .title .run { margin-left: 102px; font-size: 162px; color: #ffcf55; text-shadow: 0 6px 0 #a14b22, 0 12px 0 #542512, 0 17px 0 #2a1209, 0 26px 38px rgba(0,0,0,0.5); }
  .ribbon-row { display: flex; align-items: center; gap: 18px; margin-top: 18px; }
  .ribbon { display: inline-block; padding: 7px 22px 9px 19px; transform: rotate(-2deg); border-radius: 9px; border: 3px solid rgba(52,24,10,0.6);
    background: linear-gradient(180deg, #ffd35c, #ffab2b 60%, #f08b1f); color: #2c140a; font-family: 'Lilita One', Impact, sans-serif; font-size: 37px; letter-spacing: 0.13em; line-height: 1;
    box-shadow: 0 5px 0 #8f3b17, 0 12px 20px rgba(0,0,0,0.35); text-shadow: 0 1px 0 rgba(255,255,255,0.35); }
  .tagline { margin: 15px 0 0 4px; font-weight: 800; font-size: 28px; letter-spacing: 0.005em; color: #fff1db; text-shadow: 0 3px 10px rgba(0,0,0,0.55); }
  .tagline em { font-style: normal; color: #ffd16a; }
  .chips { display: flex; gap: 8px; margin: 13px 0 0 4px; flex-wrap: nowrap; width: 700px; }
  .chips span { padding: 5px 11px; border-radius: 999px; border: 1.5px solid rgba(255,227,178,0.34); background: rgba(6,22,16,0.58); color: #f7e6c8; font-weight: 800; font-size: 15px; white-space: nowrap; }
  .badge-wrap { position: absolute; right: 72px; top: 118px; width: 400px; height: 400px; display: grid; place-items: center; }
  .badge-glow { position: absolute; inset: 10px; border-radius: 50%; background: radial-gradient(circle, rgba(255,214,130,0.55) 0%, rgba(255,160,70,0.2) 50%, transparent 72%); filter: blur(4px); }
  .badge-svg { position: relative; width: 360px; height: 360px; filter: drop-shadow(0 22px 22px rgba(0,0,0,0.45)) drop-shadow(0 0 26px rgba(255,190,90,0.28)); transform: rotate(-5deg); }
  .spark { position: absolute; border-radius: 50%; background: #ffe6a8; box-shadow: 0 0 14px rgba(255,210,120,0.8); }
  .bottom { position: absolute; left: 62px; right: 62px; bottom: 26px; display: flex; justify-content: space-between; align-items: center; padding-top: 14px; border-top: 1.5px solid rgba(255,228,180,0.24); font-weight: 800; font-size: 19px; letter-spacing: 0.03em; color: #ffe6ba; }
  .bottom strong { color: #fff6e3; letter-spacing: 0.05em; }
</style></head>
<body>
  <div class="frame">
    <div class="sun"></div>
    <div class="sun-core"></div>
    <div class="rays"></div>
    ${forestSvg}
    <div class="haze"></div>
    ${oakLeaf(86, 590, 20, '#e58f3a', 0.95)}
    ${oakLeaf(186, 604, -34, '#ffc95a', 0.9)}
    ${oakLeaf(1140, 74, 28, '#e58f3a', 0.92)}
    ${oakLeaf(1040, 62, -18, '#ffc95a', 0.85)}
    ${oakLeaf(520, 608, 36, '#c9682f', 0.9)}
    <div class="content">
      <div class="brand">
        <svg width="42" height="42" viewBox="0 0 64 64" aria-hidden="true">
          <circle cx="32" cy="32" r="30" fill="#0a1626" stroke="#3b6fc9" stroke-width="1.8"/>
          <ellipse cx="32" cy="32" rx="23" ry="9.5" transform="rotate(-22 32 32)" fill="none" stroke="#60a5fa" stroke-width="2.6"/>
          <polygon points="32,18 43,30 32,33 21,30" fill="#e2e8f0"/>
          <polygon points="21,30 32,33 32,46" fill="#64748b"/>
          <polygon points="43,30 32,33 32,46" fill="#94a3b8"/>
        </svg>
        <div class="brand-words"><strong>FORGER DIGITAL SOLUTIONS</strong><span>ORIGINAL BROWSER ARCADE</span></div>
      </div>
      <div class="title"><span class="buck">BUCK</span><span class="run">RUN</span></div>
      <div class="ribbon-row"><span class="ribbon">OPEN SEASON</span></div>
      <p class="tagline">It's hunting season. <em>You're the target.</em></p>
      <div class="chips"><span>3 hunter archetypes</span><span>Daily Challenge</span><span>Buck Fever</span><span>No download</span></div>
    </div>
    <div class="badge-wrap">
      <div class="badge-glow"></div>
      ${badgeSvg}
      <span class="spark" style="left:10px; top:70px; width:9px; height:9px;"></span>
      <span class="spark" style="left:52px; top:30px; width:5px; height:5px;"></span>
      <span class="spark" style="right:16px; top:110px; width:7px; height:7px;"></span>
      <span class="spark" style="right:44px; bottom:46px; width:5px; height:5px;"></span>
    </div>
    <div class="bottom"><strong>forgerdigitalsolutions.com/arcade/buck-run</strong><span>Free to play · Desktop &amp; mobile</span></div>
  </div>
</body></html>`;

await mkdir(publicDir, { recursive: true });
await mkdir(resolve(root, 'scripts/out'), { recursive: true });

// Standalone renders are also written for environments where Chromium cannot launch
// (for example a container without the system libraries Playwright needs).
await writeFile(resolve(root, 'scripts/out/og-image.html'), ogHtml);
const inlineSvg = favicon.replace('width="64" height="64"', '').replace('role="img"', 'aria-hidden="true"');
const iconHtml = `<!doctype html><html><head><style>html,body{margin:0;height:100%;background:transparent}svg{display:block;width:100vw;height:100vh}</style></head><body>${inlineSvg}<script>const bg=new URLSearchParams(location.search).get('bg');if(bg)document.body.style.background='#'+bg;</script></body></html>`;
await writeFile(resolve(root, 'scripts/out/icon.html'), iconHtml);

let browser;
try {
  browser = await chromium.launch();
} catch (error) {
  console.error('Could not launch Playwright Chromium. HTML renders were written to scripts/out/.');
  console.error('Install browser dependencies (npx playwright install --with-deps chromium) and run npm run art again.');
  console.error(String(error).split('\n')[0]);
  process.exit(1);
}
try {
  const ogPage = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
  await ogPage.setContent(ogHtml, { waitUntil: 'load' });
  await ogPage.evaluate(() => document.fonts.ready);
  await ogPage.screenshot({ path: resolve(publicDir, 'og-image.png'), type: 'png' });
  await ogPage.close();

  const iconPage = await browser.newPage({ viewport: { width: 512, height: 512 }, deviceScaleFactor: 1 });
  const iconTargets = [
    ['favicon-32x32.png', 32, 'transparent'],
    ['icon-192.png', 192, 'transparent'],
    ['icon-512.png', 512, 'transparent'],
    ['apple-touch-icon.png', 180, '#071a13'],
  ];
  for (const [name, size, background] of iconTargets) {
    await iconPage.setViewportSize({ width: size, height: size });
    await iconPage.setContent(
      `<!doctype html><html><head><style>html,body{margin:0;background:${background};}svg{display:block;width:100vw;height:100vh;}</style></head><body>${inlineSvg}</body></html>`,
      { waitUntil: 'load' },
    );
    await iconPage.screenshot({
      path: resolve(publicDir, name),
      type: 'png',
      omitBackground: background === 'transparent',
    });
    console.log(`wrote public/${name} (${size}x${size})`);
  }
  await iconPage.close();
} finally {
  await browser.close();
}
console.log('wrote public/og-image.png (1200x630)');
