import { test, expect } from '@playwright/test';

for (const [width, height] of [[320, 568], [375, 880], [667, 375], [768, 1024], [844, 390], [1024, 768]]) {
  test(`partnership buttons clear Kayla at ${width} × ${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto('/partners/');
    const launcher = page.locator('#kayla-launcher');
    await expect(launcher).toBeVisible();
    const actions = page.locator('.partners-hero-actions a, .partners-final-cta__actions a');
    for (const action of await actions.all()) {
      await action.evaluate(el => window.scrollBy(0, el.getBoundingClientRect().bottom - innerHeight + 32));
      const [button, chat] = await Promise.all([action.boundingBox(), launcher.boundingBox()]);
      expect(button!.x + button!.width).toBeLessThanOrEqual(chat!.x);
    }
    const kit = page.getByRole('link', { name: 'Media kit (PDF)' });
    await kit.focus();
    await expect(kit).toBeFocused();
    await kit.click({ trial: true });
    await launcher.focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('#kayla-input')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(launcher).toBeFocused();
  });
}
