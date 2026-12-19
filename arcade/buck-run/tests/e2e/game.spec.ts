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
  test.skip(({ isMobile }) => isMobile, 'Desktop layout and keyboard flow are verified in the chromium-desktop project.');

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

  test('ends the run when the buck stands in traffic and offers a clean retry', async ({ page }) => {
    test.setTimeout(90_000);
    await openGame(page);
    await startMode(page, 'play');

    // One hop puts the buck on the first traffic lane. Standing there is
    // eventually punished by passing vehicles until all three hearts are gone.
    await page.keyboard.press('ArrowUp');
    await expectScoreAtLeast(page, 8);
    await expect(app(page)).toHaveAttribute('data-state', 'gameover', { timeout: 60_000 });
    await expect(page.locator('#ui-root .gameover-overlay')).toBeVisible();
    await expect(page.locator('#go-title')).toContainText(/NEW BEST RUN|THE FOREST WINS/);
    await expect(page.locator('#go-score-value')).not.toHaveText('0');
    const finalScore = Number(((await page.locator('#go-score-value').textContent()) ?? '0').replace(/[^0-9]/g, ''));
    expect(finalScore).toBeGreaterThanOrEqual(8);
    await expect(page.locator('.go-stats > div')).toHaveCount(8);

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
  test('shows touch controls and accepts D-pad, swipe, dodge and touch pause', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'Touch controls are verified in the mobile project.');
    const errors = trackErrors(page);
    await openGame(page);
    await startMode(page, 'play');

    const touch = page.locator('#touch-controls');
    await expect(touch).toBeVisible();
    await expect(page.locator('#desktop-hint')).toBeHidden();
    const box = await touch.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.y + box!.height).toBeLessThanOrEqual((await page.locator('#app').boundingBox())!.height + 1);

    // D-pad: one tap = one hop = 8 progress points.
    await page.locator('.dpad-up').tap();
    const afterUp = await expectScoreAtLeast(page, 8);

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
});
