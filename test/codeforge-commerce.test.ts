import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const upgradePage = read('src/pages/codeforge/upgrade.astro');
const signInPage = read('src/pages/codeforge/sign-in.astro');
const astroConfig = read('astro.config.mjs');

// CodeForge was retired from the public lineup. These guards keep the legacy
// commerce/auth routes fail-closed so they can never silently regress into a
// live sign-in, pricing, plan, or checkout surface.
describe('Retired CodeForge commerce & auth routes', () => {
  it('serves static retirement notices with noindex and sitemap exclusion', () => {
    for (const page of [upgradePage, signInPage]) {
      expect(page).toContain('noindex={true}');
      expect(page).toContain('CodeForge has been retired.');
      expect(page).toContain('href="/products/jaspilite/"');
    }
    expect(astroConfig).toContain("!page.includes('/codeforge/upgrade')");
    expect(astroConfig).toContain("!page.includes('/codeforge/sign-in')");
  });

  it('publishes no pricing, plans, checkout, download, or authentication flow', () => {
    for (const page of [upgradePage, signInPage]) {
      expect(page).not.toMatch(/\$\s?\d|checkout session|entitlement|CodeForge Free|Expanded CodeForge|signed license/i);
      expect(page).not.toMatch(/\/v1\/auth|cloud\.forgerdigitalsolutions|PUBLIC_CODEFORGE_AUTH_URL|CodeForge\/releases/);
      expect(page).not.toMatch(/data-codeforge-auth|<script/);
    }
  });

  it('preserves the original page sources as historical assets outside src/ and public/', () => {
    for (const file of ['sign-in.astro.txt', 'upgrade.astro.txt', 'codeforge-plans.ts.txt']) {
      expect(existsSync(new URL(`../archives/historical/codeforge/pages/${file}`, import.meta.url)), file).toBe(true);
    }
    expect(existsSync(new URL('../src/data/codeforge-plans.ts', import.meta.url))).toBe(false);
  });
});
