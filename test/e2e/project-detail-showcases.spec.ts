import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const retiredLegacyRoutes = [
  { route: '/projects/codeforge', name: 'CodeForge', replacementHref: '/products/jaspilite/' },
  { route: '/projects/forge-control', name: 'Forge Control', replacementHref: '/products/jaspilite/' },
  { route: '/projects/dead-trails-west', name: 'Dead Trails West', replacementHref: '/studio/productions/' },
  { route: '/projects/kayla-ai-publisher', name: 'Kayla AI Publisher', replacementHref: '/models/cinnabar/' },
  { route: '/projects/we-the-people', name: 'We The People Library', replacementHref: '/products/' },
  { route: '/projects/farmstand-finder', name: 'FarmStand Finder', replacementHref: '/products/' },
];

const consolidatedCoreRoutes = [
  { route: '/projects/forgerems', heading: /ForgerEMS/ },
  { route: '/products/forgeurworld/', heading: /ForgeUrWorld Roblox Plugin/ },
  { route: '/studio/devils-country/', heading: /Devils Country/ },
];

test.describe('Consolidated product pages & retired legacy migration notices', () => {
  for (const legacy of retiredLegacyRoutes) {
    test(`${legacy.route} serves an accessible noindex archival migration notice`, async ({ page }) => {
      await page.goto(legacy.route);

      await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex, nofollow');
      const notice = page.locator('.retired-notice');
      await expect(notice).toBeVisible();
      await expect(notice.locator('h1')).toContainText(legacy.name);
      await expect(notice.locator(`a[href="${legacy.replacementHref}"]`)).toBeVisible();
      await expect(notice).toContainText('No public download, active checkout, or product listing is offered here');
    });
  }

  test('consolidated core routes and retired migration notices remain inside the viewport from phone to wide desktop', async ({ page }) => {
    test.setTimeout(90_000);
    const routesToCheck = [
      ...consolidatedCoreRoutes.map((r) => r.route),
      '/projects/codeforge',
      '/projects/dead-trails-west',
    ];
    for (const route of routesToCheck) {
      await page.goto(route);
      for (const width of [360, 390, 768, 1280, 1920]) {
        await page.setViewportSize({ width, height: 900 });
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        expect(overflow, `${route} horizontal overflow at ${width}px`).toBeLessThanOrEqual(1);
      }
    }
  });

  test('consolidated product and archived routes have no serious accessibility violations', async ({ page }) => {
    test.setTimeout(90_000);
    for (const route of [
      '/projects/forgerems',
      '/products/forgeurworld/',
      '/studio/devils-country/',
      '/projects/codeforge',
      '/projects/dead-trails-west',
    ]) {
      await page.goto(route);
      const results = await new AxeBuilder({ page })
        .include('main')
        .withTags(['wcag2a', 'wcag2aa'])
        .analyze();
      const serious = results.violations.filter((violation) => violation.impact === 'critical' || violation.impact === 'serious');
      expect(serious, `Serious accessibility issues on ${route}`).toEqual([]);
    }
  });
});
