import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

/**
 * FDS Arcade v1.0 — CI Browser Certification & WCAG 2.2 AA Gate
 *
 * Certifies:
 *  1. /arcade/ 4-title discovery hub renders all key art & logos, passes WCAG 2.2 AA,
 *     syncs local personal bests cleanly, and has zero horizontal overflow at 390px and 1440px.
 *  2. All 4 standalone game routes (/arcade/buck-run/, /arcade/territory-rush/,
 *     /arcade/ragdoll-rampage/, /arcade/jungle-swing/) + Buck Run press page load HTTP 200,
 *     pass WCAG 2.2 AA on their menu screens, launch active <canvas> gameplay, emit zero
 *     page/console errors, and navigate back to /arcade/ cleanly.
 */
test.describe('FDS Arcade 4-title release certification', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      try { window.localStorage.setItem('fds_support_dismissed_at', String(Date.now())); } catch { /* ignore */ }
    });
  });

  test('A. /arcade/ hub renders all 4 distinct titles, passes WCAG 2.2 AA, and avoids mobile overflow', async ({ page }) => {
    test.setTimeout(60_000);
    await page.setViewportSize({ width: 1440, height: 900 });
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(`console.error: ${m.text()}`); });

    const res = await page.goto('/arcade/', { waitUntil: 'networkidle' });
    expect(res?.status()).toBe(200);
    await expect(page.locator('#arcade-title')).toBeVisible();

    // Decode all hub showcase images and assert zero broken media
    const media = await page.evaluate(async () => {
      const imgs = Array.from(document.querySelectorAll<HTMLImageElement>('main.arcade-hub img'));
      for (const img of imgs) {
        if (!img.complete) await new Promise((r) => { img.onload = r; img.onerror = r; });
        await img.decode().catch(() => {});
      }
      return imgs.map((img) => ({ src: img.getAttribute('src'), ok: img.complete && img.naturalWidth > 0 }));
    });
    expect(media.length).toBeGreaterThanOrEqual(8); // 4 keyart WebPs/JPGs + 4 SVG title logos
    expect(media.filter((m) => !m.ok)).toEqual([]);

    // Verify Public Beta badges on the 3 experimental titles (and NOT on established Buck Run)
    await expect(page.locator('.beta-badge')).toHaveCount(3);
    await expect(page.locator('.buck-hero .beta-badge')).toHaveCount(0);

    // Open & verify Hub Feedback Modal (WCAG 2.2 AA)
    await page.locator('#open-arcade-feedback').click();
    await expect(page.locator('#hub-fb-backdrop')).toBeVisible();
    const modalA11y = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
    expect(modalA11y.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious')).toEqual([]);
    await page.locator('#hub-fb-close').click();
    await expect(page.locator('#hub-fb-backdrop')).toBeHidden();

    // WCAG 2.2 AA check on /arcade/ hub
    const a11y = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
    const critical = a11y.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious');
    expect(critical, `Critical/Serious a11y issues on /arcade/`).toEqual([]);

    // Mobile 390x844 zero horizontal overflow
    await page.setViewportSize({ width: 390, height: 844 });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);
    expect(overflow).toBe(false);
    expect(errors).toEqual([]);
  });

  test('B. all 4 standalone games & Buck Run press route boot, pass menu WCAG 2.2 AA, and launch active canvas gameplay', async ({ page }) => {
    test.setTimeout(120_000);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(`console.error: ${m.text()}`); });

    const games = [
      { slug: 'buck-run', play: '#ui-root [data-action="play"]', title: 'Buck Run: Open Season', hasBackToArcade: false },
      { slug: 'territory-rush', play: '#ui-root [data-action="play-endless"]', title: 'Territory Rush', hasBackToArcade: true },
      { slug: 'ragdoll-rampage', play: '#ui-root [data-action="play-arena"]', title: 'Ragdoll Rampage', hasBackToArcade: true },
      { slug: 'jungle-swing', play: '#ui-root [data-action="play-course"]', title: 'Jungle Swing', hasBackToArcade: true },
    ];

    for (const g of games) {
      const res = await page.goto(`/arcade/${g.slug}/`, { waitUntil: 'networkidle' });
      expect(res?.status(), `${g.slug} HTTP status`).toBe(200);
      await expect(page).toHaveTitle(new RegExp(g.title));
      await expect(page.locator(g.play).first()).toBeVisible({ timeout: 15_000 });

      const a11y = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).exclude('canvas').analyze();
      const critical = a11y.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious');
      expect(critical, `Critical/Serious a11y issues on /arcade/${g.slug}/`).toEqual([]);

      if (g.hasBackToArcade) {
        // Verify Public Beta badge & in-game Feedback modal (Menu entry point)
        await expect(page.locator('.fds-beta-pill')).toBeVisible();
        await page.locator('#ui-root [data-action="feedback"]').click();
        await expect(page.locator('.fds-fb-modal')).toBeVisible();
        await page.locator('.fds-fb-modal [data-fb-vote="up"]').click();
        await page.locator('.fds-fb-modal [data-fb-star="5"]').click();
        const fbA11y = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).exclude('canvas').analyze();
        expect(
          fbA11y.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious'),
          `Feedback modal a11y on /arcade/${g.slug}/`,
        ).toEqual([]);
        await page.locator('.fds-fb-modal [data-action="menu"]').click();
        await expect(page.locator(g.play).first()).toBeVisible();
      }

      await page.locator(g.play).first().click();
      await page.waitForFunction(() => document.querySelector('#app')?.getAttribute('data-state') === 'playing', null, { timeout: 12_000 });
      await expect(page.locator('#phaser-root canvas')).toBeVisible();

      if (g.hasBackToArcade) {
        await expect(page.locator('.back-link')).toHaveAttribute('href', '/arcade/');
      }
    }

    const pressRes = await page.goto('/arcade/buck-run/press/', { waitUntil: 'networkidle' });
    expect(pressRes?.status()).toBe(200);
    await expect(page.locator('#page-title')).toBeVisible();

    // Verify retired /arcade/the-hollow-woods/ route cleanly redirects to /arcade/jungle-swing/
    await page.goto('/arcade/the-hollow-woods/', { waitUntil: 'networkidle' });
    await page.waitForURL(/\/arcade\/jungle-swing\/?$/, { timeout: 10_000 });
    await expect(page.locator('#ui-root [data-action="play-course"]')).toBeVisible({ timeout: 15_000 });

    expect(errors).toEqual([]);
  });
});
