import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { readFileSync } from 'node:fs';
import { projects } from '../../src/data/projects';

const releaseRecords = JSON.parse(readFileSync(new URL('../../content/releases/releases.json', import.meta.url), 'utf8')) as {
  releases: Array<{ product: string; version: string; setupKeepsUserFiles?: boolean }>;
  setupFileLossAlsoAffects?: string[];
};
const setupFileLossVersions: string[] = [
  ...releaseRecords.releases.filter((r) => r.product === 'ForgerEMS' && r.setupKeepsUserFiles === false).map((r) => r.version),
  ...(releaseRecords.setupFileLossAlsoAffects ?? []),
];

/** Newest ForgerEMS release, the one /forged lists first. Read from the data so publishing needs no test edit. */
const currentForgerems = (
  JSON.parse(readFileSync(new URL('../../content/releases/releases.json', import.meta.url), 'utf8')) as {
    releases: Array<{ id: string; detectsFakeCapacity?: boolean; artifacts: Array<{ filename: string; sha256: string }> }>;
  }
).releases.find((release) => release.id.startsWith('forgerems-'))!;

/**
 * Release-critical site coverage for the CI deployment gate (Operation Digital Forge).
 *
 * Certifies the six institutional primary navigation pillars, mobile menu aria
 * contract, interactive EcosystemGraph keyboard inspection, Forged archive
 * integrity flow (exact full SHA display, Copy SHA, Download ZIP), all 7
 * flagship ecosystem pages, every preserved legacy project detail route, and
 * WCAG 2.2 AA accessibility smoke checks.
 */

test.describe('Site release-critical surfaces', () => {
  test.use({ permissions: ['clipboard-read', 'clipboard-write'] });

  test('A. primary navigation reaches every institutional pillar', async ({ page }) => {
    test.setTimeout(90_000);
    const navTargets = [
      { label: 'Models', href: '/models/', marker: 'main h1' },
      { label: 'Products', href: '/products/', marker: 'main h1' },
      { label: 'Solutions', href: '/solutions/', marker: 'main h1' },
      { label: 'Research', href: '/research/', marker: 'main h1' },
      { label: 'Developers', href: '/developers/', marker: 'main h1' },
      { label: 'Studio', href: '/studio/', marker: 'main h1' },
      { label: 'Company', href: '/company/', marker: 'main h1' },
    ];

    for (const target of navTargets) {
      await page.goto('/');
      const link = page.locator('.nav-group__link', { hasText: target.label }).first();
      await expect(link).toHaveAttribute('href', target.href);
      await link.click();
      await expect(page).toHaveURL(new RegExp(`${target.href.replace(/\/$/, '')}/?$`));
      await expect(page.locator(target.marker).first()).toBeVisible();
    }
  });

  test('B. mobile menu toggles with the correct aria-expanded state', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');

    const menuButton = page.locator('.mobile-menu-btn');
    await expect(menuButton).toBeVisible();
    await expect(menuButton).toHaveAttribute('aria-expanded', 'false');
    await expect(menuButton).toHaveAttribute('aria-controls', 'site-navigation');

    const nav = page.locator('#site-navigation');
    await menuButton.click();
    await expect(menuButton).toHaveAttribute('aria-expanded', 'true');
    await expect(nav).toHaveClass(/active/);
    await expect(nav).toBeVisible();

    await menuButton.click();
    await expect(menuButton).toHaveAttribute('aria-expanded', 'false');
    await expect(nav).not.toHaveClass(/active/);
  });

  test('C. interactive ecosystem graph nodes are keyboard-inspectable and update live inspector', async ({ page }) => {
    await page.addInitScript(() => {
      try { window.localStorage.setItem('fds_support_dismissed_at', String(Date.now())); } catch { /* ignore */ }
    });
    await page.goto('/company/');

    const graph = page.locator('.eco-arch');
    await expect(graph).toBeVisible();
    const nodes = graph.locator('.eco-node');
    await expect(nodes).toHaveCount(11);
    await expect(page.locator('#eco-inspector [data-field="name"]')).toHaveText('FDS Studio Intelligence Hub');

    const hackNode = graph.locator('.eco-node[data-eco-id="hackmanite"]');
    await hackNode.focus();
    await expect(hackNode).toBeFocused();
    await hackNode.click();
    await expect(hackNode).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#eco-inspector [data-field="name"]')).toHaveText('Hackmanite');
    await expect(page.locator('#eco-inspector [data-field="cta"]')).toHaveAttribute('href', '/models/hackmanite/');

    const fuwNode = graph.locator('.eco-node[data-eco-id="forgeurworld"]');
    await fuwNode.click();
    await expect(page.locator('#eco-inspector [data-field="name"]')).toHaveText('ForgeUrWorld Roblox Plugin');
    await expect(page.locator('#eco-inspector [data-field="cta"]')).toHaveAttribute('href', '/products/forgeurworld/');

    const stateLinesNode = graph.locator('.eco-node[data-eco-id="state-lines"]');
    await stateLinesNode.click();
    await expect(page.locator('#eco-inspector [data-field="name"]')).toHaveText('State Lines');
    await expect(page.locator('#eco-inspector [data-field="cta"]')).toHaveAttribute('href', '/studio/state-lines/');

    const dcNode = graph.locator('.eco-node[data-eco-id="devils-country"]');
    await dcNode.click();
    await expect(page.locator('#eco-inspector [data-field="name"]')).toHaveText('Devils Country');
    await expect(page.locator('#eco-inspector [data-field="cta"]')).toHaveAttribute('href', '/studio/devils-country/');
  });

  test('D. Forged & Downloads SHA-256 verification flow: ForgerEMS present, CodeForge download completely removed', async ({ page, request }) => {
    await page.goto('/forged');

    // Discontinued legacy products must not appear on /forged
    await expect(page.locator('main')).not.toContainText('CodeForge');
    await expect(page.locator('main')).not.toContainText('Dead Trails West');

    const shaCode = page.locator('.archive-card__sha').first();
    const sha = await shaCode.textContent();
    expect(sha).toMatch(/^[0-9A-Fa-f]{64}$/);
    expect(sha).toBe(currentForgerems.artifacts[0].sha256);
    for (const artifact of currentForgerems.artifacts) {
      await expect(page.locator(`[id="sha-${artifact.filename}"]`)).toHaveText(artifact.sha256);
    }

    // Copy SHA must put the exact full SHA on the clipboard — no truncation.
    const copyButton = page.locator('.archive-copy').first();
    await copyButton.click();
    await expect(copyButton).toHaveText(/Copied ✓/);
    const clipboard = await page.evaluate(() => navigator.clipboard.readText());
    expect(clipboard).toBe(sha);

    // /downloads/ must show ForgerEMS and zero CodeForge download cards or links
    await page.goto('/downloads/');
    await expect(page.locator('main')).toContainText('ForgerEMS');
    await expect(page.locator('main')).not.toContainText('CodeForge');
    await expect(page.locator('main')).not.toContainText('CodeForge-source-6b0770b.zip');

    // Direct CodeForge download URL must NOT be publicly served anymore (moved out of public/)
    const zip = await request.get('/downloads/codeforge/CodeForge-source-6b0770b.zip');
    expect(zip.status()).toBe(404);
  });

  // While the offered release cannot detect fake-capacity drives, every page with its downloads says so.
  test('D2. every page offering a ForgerEMS download states the drive-check limitation', async ({ page }) => {
    test.skip(currentForgerems.detectsFakeCapacity !== false, 'the current release detects fake capacity');
    for (const path of ['/forgerems/', '/downloads/', '/forged/', '/projects/forgerems/']) {
      await page.goto(path);
      await expect(page.locator('main'), path).toContainText(/cannot detect a fake-capacity drive/i);
    }
  });

  test('D3. every page offering a ForgerEMS download shows the data-loss warning on desktop and phone', async ({ page }) => {
    test.skip(setupFileLossVersions.length === 0, 'no listed release removes files');
    for (const viewport of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
      await page.setViewportSize(viewport);
      for (const path of ['/forgerems/', '/downloads/', '/forged/', '/projects/forgerems/', '/releases/', '/research/laboratory/']) {
        await page.goto(path);
        const warning = page.locator('[data-forgerems-data-loss]').first();
        await expect(warning, path).toBeVisible();
        for (const version of setupFileLossVersions) await expect(warning, path).toContainText(version);
        await expect(warning, path).toContainText(/back up your usb drive first/i);
        await expect(warning, path).toContainText(/dedicated USB drive/i);
        expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), path).toBeLessThanOrEqual(0);
      }
    }
  });

  test('E. every consolidated flagship/core page and archived legacy route renders without 404', async ({ page }) => {
    test.setTimeout(90_000);
    const flagshipRoutes = [
      { path: '/models/alexandrite/', text: 'Alexandrite' },
      { path: '/models/hackmanite/', text: 'Hackmanite' },
      { path: '/models/cinnabar/', text: 'Cinnabar' },
      { path: '/products/jaspilite/', text: 'Jaspilite' },
      { path: '/products/battleverse/', text: 'BattleVerse' },
      { path: '/products/battleverse/arena/', text: 'BattleVerse Arena' },
      { path: '/products/battleverse/creator-studio/', text: 'Creator Studio' },
      { path: '/products/forgeurworld/', text: 'ForgeUrWorld Roblox Plugin' },
      { path: '/forgerems/', text: 'ForgerEMS' },
      { path: '/solutions/', text: 'Personalized AI workforces' },
      { path: '/solutions/studio-intelligence-hub/', text: 'Studio Intelligence Hub' },
      { path: '/solutions/gaming-studios/', text: 'Gaming Studios' },
      { path: '/solutions/enterprise-private-ai/', text: 'Enterprise' },
      { path: '/research/project-forge/', text: 'Project Forge' },
      { path: '/studio/state-lines/', text: 'State Lines' },
      { path: '/studio/devils-country/', text: 'Devils Country' },
      { path: '/evaluations/', text: 'Evaluations' },
      { path: '/trust/', text: 'Trust' },
      { path: '/docs/', text: 'Documentation' },
      { path: '/downloads/', text: 'Downloads' },
    ];

    for (const item of flagshipRoutes) {
      await page.goto(item.path);
      await expect(page.locator('main h1').first(), `${item.path} heading`).toBeVisible();
      await expect(page.locator('main')).toContainText(item.text);
    }

    for (const project of projects) {
      await page.goto(`/projects/${project.slug}`);
      await expect(page.locator('main h1').first(), `${project.name} page heading`).toBeVisible();
      await expect(page.locator('main')).toContainText(project.name);
      if (project.slug !== 'forgerems') {
        await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex, nofollow');
      }
    }
  });

  test('F. accessibility smoke on flagship and portfolio pages', async ({ page }) => {
    test.setTimeout(90_000);
    for (const path of ['/solutions/studio-intelligence-hub/', '/models/', '/projects', '/docs/']) {
      await page.goto(path);
      const results = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa'])
        .exclude('iframe')
        .analyze();

      const criticalViolations = results.violations.filter(
        (v) => v.impact === 'critical' || v.impact === 'serious'
      );
      expect(criticalViolations, `Critical/Serious a11y issues on ${path}`).toEqual([]);
    }
  });
});
