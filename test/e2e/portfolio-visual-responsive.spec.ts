import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test.describe('Phase III-C Studio Intelligence Hub & FDS visual system', () => {
  test('homepage introduces six projects and labels the ForgerEMS preview', async ({ page }) => {
    await page.goto('/');
    const main = page.locator('main');
    await expect(main.locator('h1')).toContainText('Tools for builders.');
    await expect(main.locator('.release')).toContainText(/unsigned preview/i);
    await expect(main.locator('figure')).toContainText(/development still/i);
    await expect(main.locator('[data-flagship="forgerems"]')).toContainText(/public preview/i);
    await expect(main.locator('a[href="#portfolio"]')).toBeVisible();
    await expect(main.locator('#portfolio [data-flagship] strong')).toHaveText([
      'Devil’s Country', 'Hackmanite', 'Jaspilite', 'Alexandrite', 'ForgeUrWorld', 'ForgerEMS',
    ]);
    await expect(main).not.toContainText(/state[ -]?lines|cinnabar|battle[ -]?verse/i);
    // Verify internal pilot prices never appear on the rendered homepage
    const bodyText = await main.innerText();
    expect(bodyText).not.toMatch(/\$(?:1,500|750|2,500|1,250|3,500|1,750)\b/);

    // Verify model provenance on the dedicated page
    await page.goto('/models/hackmanite/');
    await expect(page.locator('main')).toContainText('Qwen/Qwen3.8-27B');
    await expect(page.locator('main')).toContainText('openai/gpt-oss-120b');

    await page.goto('/studio/devils-country/');
    await expect(page.locator('main')).toContainText('Devil’s Country');
  });

  test('Studio Intelligence Hub investigation explorer switches between Roblox Luau and Unreal C++ questions cleanly', async ({ page }) => {
    await page.goto('/solutions/studio-intelligence-hub/');
    await expect(page.locator('main h1')).toContainText("Your Game Studio's Knowledge. Connected.");
    await expect(page.locator('main')).toContainText('Blueprint');
    await expect(page.locator('main')).toContainText('50% off');

    const trace = page.locator('[data-hub-trace]').first();
    await expect(trace).toBeVisible();

    const firstTab = trace.locator('#hub-page-q-tab-combat-damage');
    const secondTab = trace.locator('#hub-page-q-tab-vehicle-dependencies');
    await expect(firstTab).toHaveAttribute('aria-selected', 'true');
    await expect(trace.locator('#hub-page-q-panel-combat-damage')).toBeVisible();

    await secondTab.click();
    await expect(secondTab).toHaveAttribute('aria-selected', 'true');
    await expect(trace.locator('#hub-page-q-panel-vehicle-dependencies')).toBeVisible();
    await expect(trace.locator('#hub-page-q-panel-combat-damage')).toBeHidden();
  });

  test('Jaspilite workbench switches cleanly between Auto, Meld, and Solo modes', async ({ page }) => {
    await page.addInitScript(() => {
      try { window.localStorage.setItem('fds_support_dismissed_at', String(Date.now())); } catch { /* ignore */ }
    });
    await page.goto('/products/jaspilite/');
    const bench = page.locator('[data-jasp-bench]').first();
    await expect(bench).toBeVisible();

    const autoTab = bench.locator('#jasp-tab-auto');
    const meldTab = bench.locator('#jasp-tab-meld');
    const soloTab = bench.locator('#jasp-tab-solo');

    await expect(autoTab).toHaveAttribute('aria-selected', 'true');
    await expect(bench.locator('#jasp-panel-auto')).toBeVisible();

    await meldTab.click();
    await expect(meldTab).toHaveAttribute('aria-selected', 'true');
    await expect(bench.locator('#jasp-panel-meld')).toBeVisible();
    await expect(bench.locator('#jasp-panel-auto')).toBeHidden();

    await soloTab.click();
    await expect(soloTab).toHaveAttribute('aria-selected', 'true');
    await expect(bench.locator('#jasp-panel-solo')).toBeVisible();
    await expect(bench.locator('#jasp-panel-meld')).toBeHidden();
  });

  test('documentation hub filters guides in real time without page reload', async ({ page }) => {
    await page.goto('/docs/');
    const input = page.locator('#docs-filter-input');
    const count = page.locator('#docs-filter-count');
    await expect(input).toBeVisible();

    await input.fill('ForgeUrWorld');
    await expect(count).toContainText('Showing 1 of');
    await expect(page.locator('#forgerems-forgeurworld')).toBeVisible();

    await input.fill('zzzz-no-match');
    await expect(page.locator('#docs-empty-state')).toBeVisible();

    await input.fill('');
    await expect(page.locator('#docs-empty-state')).toBeHidden();
  });

  test('maintains zero horizontal overflow across mobile, tablet, laptop, and desktop viewports on homepage and Hub landing page', async ({ page }) => {
    test.setTimeout(90_000);
    for (const route of ['/', '/solutions/studio-intelligence-hub/']) {
      await page.goto(route);
      for (const width of [320, 360, 375, 390, 768, 1024, 1280, 1440, 1920]) {
        await page.setViewportSize({ width, height: 900 });
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth
        );
        expect(overflow, `${route} horizontal overflow at ${width}px`).toBeLessThanOrEqual(1);
      }
    }
  });

  test('passes serious WCAG 2.2 AA accessibility checks across homepage, Studio Intelligence Hub, Solutions, Partners, Press, Privacy, Products, and Contact', async ({ page }) => {
    test.setTimeout(90_000);
    for (const route of ['/', '/solutions/studio-intelligence-hub/', '/solutions/', '/partners/', '/press/', '/privacy', '/studio/devils-country/', '/products/', '/contact/']) {
      await page.goto(route);
      const results = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa'])
        .exclude('iframe')
        .analyze();
      const serious = results.violations.filter(
        (violation) => violation.impact === 'critical' || violation.impact === 'serious'
      );
      expect(serious, `Serious accessibility issues on ${route}`).toEqual([]);
    }
  });

  test('interactive Alexandrite convergence, Hackmanite workforce, and Commercial Inquiry Composer work cleanly', async ({ page }) => {
    test.setTimeout(90_000);

    // Alexandrite 7-stage explorer
    await page.goto('/models/alexandrite/');
    await page.locator('#alex-tab-05').click();
    await expect(page.locator('#alex-stage-panel [data-alex-field="step"]')).toHaveText('STAGE 05 / 07');

    // Hackmanite 10-role workforce explorer
    await page.goto('/models/hackmanite/');
    await page.locator('#hack-wf-tab-multiplayer-engineer').click();
    await expect(page.locator('#hack-wf-panel [data-wf-field="role"]')).toHaveText('Multiplayer Engineer');

    // Commercial Inquiry Composer honors ?track=founding-studio query parameter
    await page.goto('/contact/?track=founding-studio');
    const hubTrack = page.locator('[data-track-id="studio-intelligence-hub"]');
    await expect(hubTrack).toHaveAttribute('aria-checked', 'true');
    const foundingMailto = await page.locator('[data-inquiry-mailto]').getAttribute('href');
    expect(foundingMailto).toContain('mailto:contact@forgerdigitalsolutions.com');
    expect(foundingMailto).toContain('Founding');

    // Commercial Inquiry Composer honors ?track=enterprise query parameter
    await page.goto('/contact/?track=enterprise');
    const entTrack = page.locator('[data-track-id="enterprise"]');
    await expect(entTrack).toHaveAttribute('aria-checked', 'true');
    const mailtoHref = await page.locator('[data-inquiry-mailto]').getAttribute('href');
    expect(mailtoHref).toContain('mailto:contact@forgerdigitalsolutions.com');
    expect(mailtoHref).toContain('Enterprise');

    // Legacy ?track=studio-partnership alias resolves cleanly to sponsorship-grants
    await page.goto('/contact/?track=studio-partnership');
    await expect(page.locator('[data-track-id="sponsorship-grants"]')).toHaveAttribute('aria-checked', 'true');
    const partnerMailto = await page.locator('[data-inquiry-mailto]').getAttribute('href');
    expect(partnerMailto).toContain('mailto:contact@forgerdigitalsolutions.com');
    expect(partnerMailto).toContain('Partnership');
  });

  test('integrated Frontier interactive flagship showcases respond cleanly across Hackmanite and Project Forge', async ({ page }) => {
    test.setTimeout(90_000);

    // Hackmanite wireframe-to-PBR discipline selector & focal callout frame
    await page.goto('/models/hackmanite/');
    await page.locator('[data-hack-tab="topology"]').click();
    await expect(page.locator('[data-hack-focus]')).toContainText('Clean geometry');
    await expect(page.locator('[data-hack-tag]')).toContainText('Mesh & Topology');
    await page.locator('[data-hack-tab="shaders"]').click();
    await expect(page.locator('[data-hack-focus]')).toContainText('Materials, shaders');
    await expect(page.locator('[data-hack-tag]')).toContainText('Lighting & PBR');
    await expect(page.locator('[data-hack-frame]')).toHaveCSS('width', /.+/);

    // Project Forge interactive 8-stage progression rail
    await page.goto('/research/project-forge/');
    await page.locator('[data-pf-stage="6"]').click();
    await expect(page.locator('[data-pf-step]')).toContainText('Stage 07 of 08');
  });
});
