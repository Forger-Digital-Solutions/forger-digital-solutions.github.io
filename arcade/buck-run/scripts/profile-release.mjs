import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const gameRoot = fileURLToPath(new URL('../', import.meta.url));
process.env.PLAYWRIGHT_BROWSERS_PATH ??= path.join(gameRoot, '.pw-browsers');
const { chromium } = await import('@playwright/test');

const url = process.argv[2] ?? 'http://127.0.0.1:4173/arcade/buck-run/';
const viewport = { width: 1365, height: 820 };
const forceCanvas = process.env.BUCK_RUN_FORCE_CANVAS === '1';
const browser = await chromium.launch({
  args: forceCanvas ? ['--disable-webgl', '--disable-webgl2'] : [],
});

function percentile(sorted, percentileValue) {
  return sorted[Math.ceil(percentileValue * sorted.length) - 1] ?? null;
}

try {
  const page = await browser.newPage({ viewport });
  const issues = [];
  page.on('pageerror', (error) => issues.push(`pageerror: ${error.message}`));
  page.on('console', (message) => {
    if (message.type() === 'error') issues.push(`console.error: ${message.text()}`);
  });
  page.on('requestfailed', (request) => issues.push(`failed request: ${request.url()} ${request.failure()?.errorText}`));
  page.on('response', (response) => {
    if (response.status() >= 400) issues.push(`HTTP ${response.status()}: ${response.url()}`);
  });
  await page.addInitScript(() => {
    window.buckMeasurements = { lcp: null, longTasks: [] };
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) window.buckMeasurements.lcp = entry.startTime;
    }).observe({ type: 'largest-contentful-paint', buffered: true });
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        window.buckMeasurements.longTasks.push({ start: entry.startTime, duration: entry.duration });
      }
    }).observe({ type: 'longtask', buffered: true });
  });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
  await cdp.send('Performance.enable');
  await cdp.send('HeapProfiler.enable');

  async function measureRafFps(duration = 3_000) {
    const timestamps = await page.evaluate(async (measureMs) => {
      const frames = [];
      await new Promise((resolve) => {
        const frame = (now) => {
          frames.push(now);
          if (now - frames[0] < measureMs) requestAnimationFrame(frame);
          else resolve();
        };
        requestAnimationFrame(frame);
      });
      return frames;
    }, duration);
    return (timestamps.length - 1) * 1000 / (timestamps.at(-1) - timestamps[0]);
  }

  const blankRafFps = await measureRafFps();
  await page.goto(url, { waitUntil: 'load' });
  const app = page.locator('#app');
  await page.locator('#loading-screen').waitFor({ state: 'detached' });
  assert.equal(await app.getAttribute('data-state'), 'menu');
  await page.evaluate(() => document.fonts.ready.then(() => null));
  const initial = await page.evaluate(() => {
    const navigation = performance.getEntriesByType('navigation')[0];
    const entries = [navigation, ...performance.getEntriesByType('resource')]
      .filter((entry) => new URL(entry.name).origin === location.origin);
    return {
      navigationLoadMs: navigation.loadEventEnd,
      menuReadyWithFontsMs: performance.now(),
      lcpMsBeforeInput: window.buckMeasurements.lcp,
      resourceCount: entries.length,
      transferBytes: entries.reduce((total, entry) => total + entry.transferSize, 0),
      encodedBodyBytes: entries.reduce((total, entry) => total + entry.encodedBodySize, 0),
    };
  });
  const menuRafFps = await measureRafFps();

  async function memory() {
    await cdp.send('HeapProfiler.collectGarbage');
    const { metrics } = await cdp.send('Performance.getMetrics');
    const values = Object.fromEntries(metrics.map(({ name, value }) => [name, value]));
    return { jsHeapUsedBytes: values.JSHeapUsedSize, nodes: values.Nodes, jsEventListeners: values.JSEventListeners };
  }

  await page.locator('[data-action="play"]').first().click();
  await page.waitForFunction(() => document.querySelector('#app').dataset.state === 'playing');
  await page.locator('#phaser-root canvas').waitFor();
  const beforeRestarts = await memory();
  const start = await page.evaluate(() => performance.now());
  const measuring = page.evaluate(async (duration) => {
    const timestamps = [];
    await new Promise((resolve) => {
      const frame = (now) => {
        timestamps.push(now);
        if (now - timestamps[0] < duration) requestAnimationFrame(frame);
        else resolve();
      };
      requestAnimationFrame(frame);
    });
    return timestamps;
  }, 20_000);
  // Repeat real inputs on the safe spawn row while traffic/world are rendering.
  for (let i = 0; i < 14; i++) {
    await page.keyboard.press(i % 2 ? 'ArrowRight' : 'ArrowLeft');
    await page.waitForTimeout(1350);
  }
  const timestamps = await measuring;
  const end = await page.evaluate(() => performance.now());
  assert.equal(await app.getAttribute('data-state'), 'playing');
  const deltas = timestamps.slice(1).map((time, index) => time - timestamps[index]).sort((a, b) => a - b);
  const longTasks = await page.evaluate(({ start, end }) =>
    window.buckMeasurements.longTasks.filter((task) => task.start >= start && task.start <= end), { start, end });

  async function restartRun() {
    await page.locator('#btn-pause').click();
    assert.equal(await app.getAttribute('data-state'), 'paused');
    await page.locator('.pause-panel [data-action="restart"]').click();
    await page.waitForFunction(() => document.querySelector('#app').dataset.state === 'playing');
    assert.equal(await page.locator('#phaser-root canvas').count(), 1);
  }
  for (let i = 0; i < 5; i++) await restartRun();
  const afterFiveRestarts = await memory();
  for (let i = 0; i < 25; i++) await restartRun();
  const afterThirtyRestarts = await memory();
  const rendererType = await page.evaluate(() => document.querySelector('#phaser-root')?.dataset.renderer ?? 'unknown');
  console.log(JSON.stringify({
    browser: browser.version(), host: `${os.platform()} ${os.release()} ${os.arch()}`,
    cpu: os.cpus()[0]?.model, viewport, url, forceCanvas, initial,
    environment: { blankRafFps, menuRafFps },
    gameplay: {
      scenario: '20 seconds, moving laterally in the safe start row, first road visible',
      frames: deltas.length,
      meanRafFps: deltas.length * 1000 / (timestamps.at(-1) - timestamps[0]),
      p50FrameMs: percentile(deltas, 0.50), p95FrameMs: percentile(deltas, 0.95),
      p99FrameMs: percentile(deltas, 0.99), maxFrameMs: deltas.at(-1),
      longTasks: longTasks.length, maxLongTaskMs: Math.max(0, ...longTasks.map(({ duration }) => duration)),
    },
    rendererType, beforeRestarts, afterFiveRestarts, afterThirtyRestarts, issues,
  }, null, 2));
} finally {
  await browser.close();
}
