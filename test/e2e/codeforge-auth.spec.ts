import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

// CodeForge was retired from the public FDS lineup (Operation Digital Forge).
// The legacy sign-in route must stay fail-closed: no OAuth start link, no
// callback-state handling, no credential surface — only a retirement notice.
test.describe('Retired CodeForge sign-in route', () => {
  test('renders a retirement notice and never starts an authentication flow', async ({ page }) => {
    await page.goto('/codeforge/sign-in');
    await expect(page.getByRole('heading', { name: 'CodeForge has been retired.' })).toBeVisible();
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex, nofollow');
    await expect(page.locator('a[href*="/v1/auth"], a[href*="cloud.forgerdigitalsolutions.com"], [data-codeforge-auth-start]')).toHaveCount(0);
    expect(await page.locator('body').textContent()).not.toMatch(/client_secret|access_token|gho_|ghp_|Continue with GitHub/i);
  });

  test('ignores foreign return/redirect/callback parameters and callback states', async ({ page }) => {
    for (const query of [
      'return=https%3A%2F%2Fevil.example%2Fsteal',
      'redirect=https%3A%2F%2Fevil.example%2Fsteal',
      'next=https%3A%2F%2Fevil.example%2Fsteal',
      'callback=https%3A%2F%2Fevil.example%2Fsteal',
      'auth=success',
      'auth=denied',
    ]) {
      await page.goto(`/codeforge/sign-in?${query}`);
      await expect(page).toHaveURL(/\/codeforge\/sign-in/);
      await expect(page.getByRole('heading', { name: 'CodeForge has been retired.' })).toBeVisible();
      await expect(page.getByRole('status')).toHaveCount(0);
      await expect(page.locator('a[href*="evil.example"]')).toHaveCount(0);
    }
  });

  test('remains usable on a narrow viewport and passes the accessibility audit', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/codeforge/sign-in');
    await expect(page.getByRole('heading', { name: 'CodeForge has been retired.' })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    const results = await new AxeBuilder({ page }).include('#main-content').analyze();
    expect(results.violations).toEqual([]);
  });
});
