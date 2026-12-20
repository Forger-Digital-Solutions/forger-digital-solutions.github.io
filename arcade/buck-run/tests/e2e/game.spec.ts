import { expect, test, type Page } from '@playwright/test';

/**
 * End-to-end browser checks for Buck Run: Open Season.
 *
 * These tests only use the public DOM, HUD and keyboard/touch input. They never
 * import game modules, so they exercise the same production build that ships.
 * Run with `npm run test:e2e` (starts `vite preview` on port 4173).
 */

const app = (page: Page) => page.locator('#app');

function trackErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  return errors;
}

async function openGame(page: Page): Promise<void> {
  await page.goto('./');
  await expect(app(page)).toHaveAttribute('data-state', 'menu', { timeout: 15_000 });
  // The branded loading screen fades out and removes itself; wait for it so it
  // cannot swallow the first click.
  await expect(page.locator('#loading-screen')).toHaveCount(0, { timeout: 10_000 });
  await expect(page.locator('#ui-root .menu-screen')).toBeVisible();
}

async function startMode(page: Page, action: 'play' | 'daily'): Promise<void> {
  await page.locator(`#ui-root [data-action="${action}"]`).first().click();
  await expect(app(page)).toHaveAttribute('data-state', 'playing', { timeout: 20_000 });
  await expect(page.locator('#game-screen canvas')).toBeVisible();
  await expect(page.locator('#ui-root')).toBeHidden();
}

async function pauseWithButton(page: Page): Promise<void> {
  await page.locator('#btn-pause').click();
  await expect(app(page)).toHaveAttribute('data-state', 'paused');
  await expect(page.locator('#ui-root .overlay[role="dialog"]')).toBeVisible();
}

async function expectScoreAtLeast(page: Page, minimum: number): Promise<number> {
  const score = page.locator('#hud-score');
  await expect
    .poll(async () => Number((await score.textContent())?.replace(/[^0-9]/g, '') || '0'), { timeout: 5_000 })
    .toBeGreaterThanOrEqual(minimum);
  return Number((await score.textContent())?.replace(/[^0-9]/g, '') || '0');
}

function scoreNumber(page: Page): Promise<number> {
  return page
    .locator('#hud-score')
    .textContent()
    .then((text) => Number(text?.replace(/[^0-9]/g, '') || '0'));
}

function dodgeFillPercent(page: Page): Promise<number> {
  return page
    .locator('#hud-dodge-fill')
    .evaluate((element) => Number.parseFloat((element as HTMLElement).style.width || '0'));
}

test.describe('Buck Run desktop', () => {
  // Keyboard and desktop HUD checks belong to the desktop viewport project;
  // the mobile project enables touch controls, so those assertions do not apply there.
  test.skip(({ isMobile }) => isMobile, 'Desktop keyboard and HUD flow requires a desktop project.');

  test('loads the branded menu with metadata, artwork and no page errors', async ({ page }) => {
    const errors = trackErrors(page);
    await openGame(page);

    await expect(page).toHaveTitle(/Buck Run: Open Season/);
    await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', /browser arcade game/i);
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute('content', /og-image\.png$/);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/arcade\/buck-run\/$/);
    await expect(page.locator('#menu-title')).toHaveAttribute('aria-label', 'Buck Run: Open Season');
    await expect(page.locator('#ui-root .tagline')).toContainText("It's hunting season.");
    for (const action of ['play', 'daily', 'howto', 'achievements', 'bucks', 'settings']) {
      await expect(page.locator(`#ui-root [data-action="${action}"]`).first()).toBeVisible();
    }
    await expect(page.locator('.hero-buck')).toBeVisible();
    await expect(page.locator('.menu-footer a[href="press/"]')).toBeVisible();
    await expect(page.locator('#loading-screen')).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test('opens every menu screen and returns with Back or Escape', async ({ page }) => {
    await openGame(page);

    await page.locator('#ui-root [data-action="howto"]').click();
    await expect(app(page)).toHaveAttribute('data-screen', 'howto');
    await expect(page.locator('#screen-title')).toHaveText('How to Play');
    await expect(page.locator('.howto-top .info-card')).toHaveCount(2);
    await expect(page.locator('.hunter-card')).toHaveCount(3);
    await page.locator('#ui-root [data-action="menu"]').first().click();
    await expect(app(page)).toHaveAttribute('data-screen', 'menu');

    await page.locator('#ui-root [data-action="achievements"]').click();
    await expect(app(page)).toHaveAttribute('data-screen', 'achievements');
    await expect(page.locator('.achievement-card')).toHaveCount(12);
    await page.keyboard.press('Escape');
    await expect(app(page)).toHaveAttribute('data-screen', 'menu');

    await page.locator('#ui-root [data-action="bucks"]').click();
    await expect(app(page)).toHaveAttribute('data-screen', 'bucks');
    await expect(page.locator('.buck-card')).toHaveCount(5);
    await expect(page.locator('.buck-card.is-selected')).toHaveCount(1);
    await expect(page.locator('.buck-select:not([disabled])')).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(app(page)).toHaveAttribute('data-screen', 'menu');

    await page.locator('#ui-root [data-action="settings"]').click();
    await expect(app(page)).toHaveAttribute('data-screen', 'settings');
    await expect(page.locator('#opt-volume')).toBeVisible();
    await expect(page.locator('#opt-mute')).toBeVisible();
    await expect(page.locator('#opt-motion')).toBeVisible();
    await expect(page.locator('.analytics-grid > div')).toHaveCount(8);
    await expect(page.locator('.status-line')).toContainText('Browser storage is available');
    await expect(page.locator('.settings-wide')).toContainText('not website traffic');
    await page.locator('#ui-root .btn-back').click();
    await expect(app(page)).toHaveAttribute('data-screen', 'menu');
  });

  test('saves settings changes locally and confirms a two-step progress reset', async ({ page }) => {
    await openGame(page);
    const other = await page.context().newPage();
    await openGame(other);
    await startMode(other, 'play');
    await other.keyboard.press('ArrowUp');
    await expectScoreAtLeast(other, 8);
    await pauseWithButton(other);
    await other.locator('#ui-root [data-action="quit"]').click();
    await expect(app(other)).toHaveAttribute('data-state', 'menu');
    await other.close();
    await page.bringToFront();
    await page.locator('#ui-root [data-action="settings"]').click();

    const volume = page.locator('#opt-volume');
    await volume.fill('35');
    await volume.dispatchEvent('input');
    await expect(page.locator('#volume-out')).toHaveText('35%');
    await page.locator('#opt-mute').check();
    await expect
      .poll(async () => {
        const raw = await page.evaluate(() => window.localStorage.getItem('buck-run:save:v1'));
        return raw ? (JSON.parse(raw) as { settings: { volume: number; muted: boolean } }).settings : null;
      })
      .toEqual(expect.objectContaining({ volume: 0.35, muted: true }));

    await page.locator('#reset-progress-btn').click();
    await expect(page.locator('#reset-progress-btn')).toContainText('Click again');
    await expect(page.locator('#reset-progress-btn')).toHaveClass(/is-armed/);
    await page.locator('#ui-root .btn-back').click();
    await page.locator('#ui-root [data-action="settings"]').click();
    await page.locator('#reset-progress-btn').click();
    await expect(page.locator('#reset-progress-btn')).toContainText('Click again');
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('buck-run:save:v1')!));
    expect(saved.career.runs).toBe(1);
    expect(saved.classic.bestScore).toBeGreaterThanOrEqual(8);
    await page.locator('#reset-progress-btn').click();
    await expect(page.locator('.toast')).toContainText('Progress reset');
    // Audio preferences survive the reset; progress counters return to zero.
    await expect
      .poll(async () => {
        const raw = await page.evaluate(() => window.localStorage.getItem('buck-run:save:v1'));
        return raw ? (JSON.parse(raw) as { settings: { volume: number; muted: boolean }; career: { runs: number } }) : null;
      })
      .toEqual(expect.objectContaining({ settings: expect.objectContaining({ volume: 0.35, muted: true }), career: expect.objectContaining({ runs: 0 }) }));
  });

  test('plays a classic run with keyboard and on-screen pause, restart and quit', async ({ page }) => {
    const errors = trackErrors(page);
    await openGame(page);
    await startMode(page, 'play');

    await expect(page.locator('#hud-mode')).toHaveText('Classic');
    // The opening chunk of the fixed safe start is the country road.
    await expect(page.locator('#hud-chunk')).toHaveText('Country Road');
    await expect(page.locator('#hud-hearts .heart.is-full')).toHaveCount(3);
    await expect(page.locator('#touch-controls')).toBeHidden();
    await expect(page.locator('#desktop-hint')).toBeVisible();

    // Arrow keys, WASD and the dodge key all feed the same engine.
    await page.keyboard.press('ArrowUp');
    await expectScoreAtLeast(page, 8);
    // The dodge follows the last facing direction. Dodge while the buck still
    // faces up the road; at the start edge a left or down dodge is blocked and
    // (by design) does not start a cooldown.
    await page.keyboard.press('ShiftLeft');
    await expect.poll(() => dodgeFillPercent(page), { timeout: 3_000 }).toBeLessThan(100);
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('KeyA');
    await page.keyboard.press('KeyW');
    const afterMoves = await expectScoreAtLeast(page, 16);

    // Pause with the keyboard, then with the on-screen button.
    await page.keyboard.press('KeyP');
    await expect(app(page)).toHaveAttribute('data-state', 'paused');
    await expect(page.locator('#pause-title')).toHaveText('PAUSED');
    await page.keyboard.press('KeyP');
    await expect(app(page)).toHaveAttribute('data-state', 'playing');

    await pauseWithButton(page);
    const pausedScore = await page.locator('.pause-panel .mini-stats strong').first().textContent();
    expect(Number((pausedScore ?? '0').replace(/[^0-9]/g, ''))).toBeGreaterThanOrEqual(afterMoves);
    await page.waitForTimeout(300);
    // While paused the HUD score must not change.
    await expect.poll(() => scoreNumber(page)).toBe(await scoreNumber(page));

    await page.locator('#ui-root [data-action="resume"]').click();
    await expect(app(page)).toHaveAttribute('data-state', 'playing');
    await expect(page.locator('#ui-root')).toBeHidden();

    await pauseWithButton(page);
    await page.locator('#ui-root [data-action="restart"]').click();
    await expect(app(page)).toHaveAttribute('data-state', 'playing', { timeout: 20_000 });
    await expect(page.locator('#hud-hearts .heart.is-full')).toHaveCount(3);
    await expect.poll(() => scoreNumber(page), { timeout: 5_000 }).toBeLessThanOrEqual(8);

    await pauseWithButton(page);
    await page.locator('#ui-root [data-action="quit"]').click();
    await expect(app(page)).toHaveAttribute('data-state', 'menu');
    await expect(page.locator('#ui-root .menu-screen')).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('runs the daily challenge on its deterministic mode label and restarts the same daily', async ({ page }) => {
    await openGame(page);
    await expect(page.locator('#ui-root [data-action="daily"]')).toContainText('same course for everyone');
    await startMode(page, 'daily');

    await expect(page.locator('#hud-mode')).not.toHaveText('Classic');
    await page.keyboard.press('ArrowUp');
    const firstScore = await expectScoreAtLeast(page, 8);
    await page.keyboard.press('ArrowDown');

    await page.keyboard.press('Escape');
    await expect(app(page)).toHaveAttribute('data-state', 'paused');
    await expect(page.locator('.pause-panel .overlay-sub')).toContainText('Daily Challenge');
    await expect(page.locator('.pause-panel .overlay-sub')).toContainText('UTC');
    await expect(page.locator('#ui-root [data-action="resume"]')).toBeVisible();
    await page.locator('#ui-root [data-action="restart"]').click();
    await expect(app(page)).toHaveAttribute('data-state', 'playing', { timeout: 20_000 });
    await expect(page.locator('#hud-mode')).not.toHaveText('Classic');
    await page.keyboard.press('ArrowUp');
    await expectScoreAtLeast(page, 8);
    expect(firstScore).toBeGreaterThanOrEqual(8);

    await pauseWithButton(page);
    await page.locator('#ui-root [data-action="quit"]').click();
    await expect(app(page)).toHaveAttribute('data-state', 'menu');
  });

  test('uses the deterministic daily traffic course for vehicle gameover and a clean retry', async ({ page }) => {
    test.setTimeout(90_000);
    await page.clock.setFixedTime('2026-07-15T12:00:00Z');
    await openGame(page);
    await startMode(page, 'daily');
    // The fixed clock must reach the engine seed: the HUD mode label is
    // formatted from the same UTC date that builds the daily seed.
    await expect(page.locator('#hud-mode')).toHaveText('Jul 15, 2026');

    // One hop puts the buck on the first traffic lane. Standing there is
    // eventually punished by passing vehicles until all three hearts are gone.
    await page.keyboard.press('ArrowUp');
    await expectScoreAtLeast(page, 8);
    await expect(app(page)).toHaveAttribute('data-state', 'gameover', { timeout: 60_000 });
    await expect(page.locator('#ui-root .gameover-overlay')).toBeVisible();
    await expect(page.locator('#ui-root .gameover-overlay')).toHaveAttribute('data-cause', 'vehicle');
    await expect(page.locator('#go-title')).toHaveText('ROAD WINS THIS ROUND');
    await expect(page.locator('#go-score-value')).not.toHaveText('0');
    const finalScore = Number(((await page.locator('#go-score-value').textContent()) ?? '0').replace(/[^0-9]/g, ''));
    const finalDistance = Number(((await page.locator('.go-primary-stats strong').first().textContent()) ?? '0').replace(/[^0-9]/g, ''));
    expect(finalScore).toBeGreaterThanOrEqual(8);
    await expect(page.locator('.go-primary-stats > div')).toHaveCount(2);
    await expect(page.locator('.go-secondary-stats > div')).toHaveCount(6);
    await expect(page.locator('#ui-root [data-action="share-score"]')).toBeVisible();

    await page.evaluate(() => {
      Object.defineProperty(navigator, 'share', { configurable: true, value: undefined });
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: { writeText: async (value: string) => { document.body.dataset.sharedScore = value; } },
      });
    });
    await page.locator('#ui-root [data-action="share-score"]').click();
    await expect.poll(() => page.locator('body').getAttribute('data-shared-score')).toContain('Buck Run: Open Season');
    await expect.poll(() => page.locator('body').getAttribute('data-shared-score')).toContain('/arcade/buck-run/');
    await expect.poll(() => page.locator('body').getAttribute('data-shared-score')).toContain(finalScore.toLocaleString('en-US'));
    await expect.poll(() => page.locator('body').getAttribute('data-shared-score')).toContain('https://forgerdigitalsolutions.com/arcade/buck-run/');

    await page.evaluate(() => {
      Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => true });
      Object.defineProperty(navigator, 'share', {
        configurable: true,
        value: async (data: ShareData) => {
          document.body.dataset.nativeScore = JSON.stringify(data);
        },
      });
    });
    await page.locator('#ui-root [data-action="share-score"]').click();
    await expect.poll(() => page.locator('body').getAttribute('data-native-score')).not.toBeNull();
    const nativeScore = JSON.parse((await page.locator('body').getAttribute('data-native-score')) ?? '{}') as ShareData;
    expect(nativeScore.title).toBe('Buck Run: Open Season');
    expect(nativeScore.text).toContain(finalScore.toLocaleString('en-US'));
    expect(nativeScore.text).toContain(`${finalDistance} m`);
    expect(nativeScore.url).toBe('https://forgerdigitalsolutions.com/arcade/buck-run/');

    await page.evaluate(() => {
      Object.defineProperty(navigator, 'share', { configurable: true, value: undefined });
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: {
          writeText: async () => {
            throw new DOMException('Clipboard write denied', 'NotAllowedError');
          },
        },
      });
    });
    await page.locator('#ui-root [data-action="share-score"]').click();
    const shareText = page.locator('#go-share-text');
    await expect(shareText).toBeVisible();
    await expect(shareText).toBeFocused();
    await expect(shareText).toHaveValue(/Buck Run: Open Season.*https:\/\/forgerdigitalsolutions\.com\/arcade\/buck-run\//);
    const selection = await shareText.evaluate((element) => {
      const field = element as HTMLTextAreaElement;
      return { start: field.selectionStart, end: field.selectionEnd, length: field.value.length };
    });
    expect(selection.start).toBe(0);
    expect(selection.end).toBe(selection.length);
    const scrollRegion = page.locator('.go-scroll');
    await expect(scrollRegion).toHaveAttribute('tabindex', '0');
    await page.keyboard.press('Shift+Tab');
    await expect(scrollRegion).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(shareText).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(app(page)).toHaveAttribute('data-state', 'gameover');

    await page.locator('#ui-root [data-action="retry"]').click();
    await expect(app(page)).toHaveAttribute('data-state', 'playing', { timeout: 20_000 });
    await expect(page.locator('#hud-hearts .heart.is-full')).toHaveCount(3);
    await page.keyboard.press('ArrowUp');
    await expectScoreAtLeast(page, 8);

    await pauseWithButton(page);
    await page.locator('#ui-root [data-action="quit"]').click();
    await expect(app(page)).toHaveAttribute('data-state', 'menu');
  });

  test('falls back gracefully when browser storage is blocked', async ({ page }) => {
    await page.addInitScript(() => {
      Storage.prototype.setItem = function setItem(): void {
        throw new DOMException('Storage disabled for this test', 'SecurityError');
      };
    });
    await openGame(page);
    await page.locator('#ui-root [data-action="settings"]').click();
    await expect(page.locator('.status-line')).toContainText('Browser storage is unavailable');
    await expect(page.locator('.status-line')).toHaveClass(/is-warn/);
    await page.locator('#ui-root .btn-back').click();
    await startMode(page, 'play');
    await page.keyboard.press('ArrowUp');
    await expectScoreAtLeast(page, 8);
  });
});

test.describe('Buck Run mobile', () => {
  test('shows touch controls and accepts D-pad, swipe, dodge and touch pause', async ({ page, isMobile, browserName }) => {
    test.skip(!isMobile, 'Touch controls are verified in the mobile project.');
    const errors = trackErrors(page);
    await openGame(page);
    await startMode(page, 'play');

    const backdrop = await page.evaluate(async () => {
      const declaration = getComputedStyle(document.querySelector('#game-screen') as HTMLElement).getPropertyValue('--roadside-backdrop');
      const match = declaration.match(/url\(['"]?([^')"]+)/);
      if (!match) return { declaration, status: 0 };
      const response = await fetch(new URL(match[1], window.location.href));
      return { declaration, status: response.status };
    });
    expect(backdrop.status, `roadside backdrop ${backdrop.declaration}`).toBe(200);

    const touch = page.locator('#touch-controls');
    await expect(touch).toBeVisible();
    await expect(page.locator('#desktop-hint')).toBeHidden();
    const box = await touch.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.y + box!.height).toBeLessThanOrEqual((await page.locator('#app').boundingBox())!.height + 1);

    // D-pad: one tap = one hop = 8 progress points.
    await page.locator('.dpad-up').tap();
    const afterUp = await expectScoreAtLeast(page, 8);

    if (browserName === 'chromium') {
      // Swipe up on the play field with real CDP touch events, so the touch
      // starts on the canvas and bubbles to the #phaser-root swipe listener.
      // The buck is on the first road row; the swipe climbs to a new row, so it
      // adds forward progress. (Returning to an already reached row scores 0.)
      const canvasBox = await page.locator('#game-screen canvas').boundingBox();
      expect(canvasBox).not.toBeNull();
      const sx = canvasBox!.x + canvasBox!.width * 0.5;
      const sy = canvasBox!.y + canvasBox!.height * 0.68;
      const cdp = await page.context().newCDPSession(page);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: sx, y: sy, id: 1 }] });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: sx, y: sy - 45, id: 1 }] });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: sx, y: sy - 90, id: 1 }] });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await expect.poll(async () => scoreNumber(page), { timeout: 4_500 }).toBeGreaterThan(afterUp);
    } else {
      await page.waitForTimeout(400);
      await page.locator('.dpad-up').tap();
      await expect.poll(() => scoreNumber(page)).toBeGreaterThan(afterUp);
    }

    // D-pad back down (also checks the pressed state clears), hop left so the
    // dodge has a clear lane, then dodge.
    await page.waitForTimeout(400);
    await page.locator('.dpad-down').tap();
    await expect.poll(() => page.locator('.dpad-down').evaluate((el) => el.classList.contains('is-pressed'))).toBe(false);
    await page.waitForTimeout(400);
    await page.locator('.dpad-left').tap();
    await page.waitForTimeout(350);
    await page.locator('#touch-dodge').tap();
    await expect.poll(() => dodgeFillPercent(page), { timeout: 3_000 }).toBeLessThan(100);

    // Touch pause and resume.
    await page.locator('#btn-pause').tap();
    await expect(app(page)).toHaveAttribute('data-state', 'paused');
    await expect(touch).toBeHidden();
    await page.locator('#ui-root [data-action="resume"]').tap();
    await expect(app(page)).toHaveAttribute('data-state', 'playing');
    await expect(touch).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('lays out the menu and sub-screens inside a phone viewport without horizontal scrolling', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'Phone layout is verified in the mobile project.');
    await openGame(page);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(1);
    await expect(page.locator('#ui-root [data-action="play"]').first()).toBeInViewport();
    await page.locator('#ui-root [data-action="howto"]').tap();
    await expect(page.locator('#screen-title')).toHaveText('How to Play');
    const subOverflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(subOverflow).toBeLessThanOrEqual(1);
  });

  test('keeps every results action visible and can immediately retry in phone landscape', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'Uses phone touch emulation.');
    test.setTimeout(90_000);
    await page.setViewportSize({ width: 844, height: 390 });
    await page.clock.setFixedTime('2026-07-15T12:00:00Z');
    await openGame(page);
    await startMode(page, 'daily');
    await expect(page.locator('#hud-mode')).toHaveText('Jul 15, 2026');
    await page.locator('.dpad-up').tap();
    await expectScoreAtLeast(page, 8);
    await expect(app(page)).toHaveAttribute('data-state', 'gameover', { timeout: 60_000 });
    const actions = page.locator('.gameover-panel .overlay-actions button');
    await expect(actions).toHaveCount(3);
    for (const action of await actions.all()) await expect(action).toBeInViewport({ ratio: 1 });
    const scrollRegion = page.locator('.go-scroll');
    await expect(scrollRegion).toHaveAttribute('tabindex', '0');
    await scrollRegion.focus();
    await expect(scrollRegion).toBeFocused();
    const scrollMetrics = await scrollRegion.evaluate((element) => ({ client: element.clientHeight, scroll: element.scrollHeight }));
    expect(scrollMetrics.scroll).toBeGreaterThan(scrollMetrics.client);
    await actions.first().tap();
    await expect(app(page)).toHaveAttribute('data-state', 'playing');
    await expect(page.locator('#hud-score')).toHaveText('0');
    await expect(page.locator('#hud-hearts .heart.is-full')).toHaveCount(3);
  });

  test('adapts menu and touch controls across the required phone and tablet viewports', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'Viewport adaptation is verified in the mobile project.');
    const portraitSizes = [
      { width: 360, height: 800 },
      { width: 390, height: 844 },
      { width: 430, height: 932 },
      { width: 768, height: 1024 },
    ];
    const horizontalOverflow = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

    // Menu: no horizontal scrolling and the primary action stays reachable on
    // every required phone and tablet portrait width.
    await openGame(page);
    for (const size of portraitSizes) {
      await page.setViewportSize(size);
      await page.waitForTimeout(150);
      expect(await horizontalOverflow(), `menu horizontal overflow at ${size.width}x${size.height}`).toBeLessThanOrEqual(1);
      await expect(page.locator('#ui-root [data-action="play"]').first()).toBeInViewport();
    }

    // Gameplay: the touch controls must stay fully inside the viewport and big
    // enough to hit (44 CSS px minimum) in portrait and phone landscape.
    await startMode(page, 'play');
    const controlSelectors = ['.dpad-up', '.dpad-left', '.dpad-down', '.dpad-right', '#touch-dodge', '#touch-fever'];
    for (const size of [...portraitSizes, { width: 844, height: 390 }]) {
      await page.setViewportSize(size);
      await page.waitForTimeout(150);
      expect(await horizontalOverflow(), `gameplay horizontal overflow at ${size.width}x${size.height}`).toBeLessThanOrEqual(1);
      await expect(page.locator('#touch-controls')).toBeVisible();
      await expect(page.locator('#hud-score')).toBeVisible();
      const viewport = await page.evaluate(() => ({ width: window.innerWidth, height: window.innerHeight }));
      const problems: string[] = [];
      for (const selector of controlSelectors) {
        const box = await page.locator(selector).boundingBox();
        if (!box) {
          problems.push(`${selector}: no bounding box`);
          continue;
        }
        const inside = box.x >= -1 && box.y >= -1 && box.x + box.width <= viewport.width + 1 && box.y + box.height <= viewport.height + 1;
        if (!inside) {
          problems.push(
            `${selector}: box x=${box.x.toFixed(1)} y=${box.y.toFixed(1)} w=${box.width.toFixed(1)} h=${box.height.toFixed(1)} ` +
              `not entirely inside viewport ${viewport.width}x${viewport.height} (allowing 1px)`,
          );
        }
        if (box.width < 44 || box.height < 44) {
          problems.push(`${selector}: box ${box.width.toFixed(1)}x${box.height.toFixed(1)} CSS px is below the 44px touch minimum`);
        }
      }
      expect(problems, `touch control layout at ${size.width}x${size.height}`).toEqual([]);
    }

    // Leave the run cleanly; the point of this test is layout, not gameover.
    await page.locator('#btn-pause').tap();
    await expect(app(page)).toHaveAttribute('data-state', 'paused');
    await page.locator('#ui-root [data-action="quit"]').tap();
    await expect(app(page)).toHaveAttribute('data-state', 'menu');
  });

});
