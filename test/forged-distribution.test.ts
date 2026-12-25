import { forgeremsRelease, forgeremsVersion } from '../src/data/forgerems-release';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { products, featuredProducts } from '../src/data/products';

const homepage = readFileSync(new URL('../src/pages/index.astro', import.meta.url), 'utf8');
const forgedPage = readFileSync(new URL('../src/pages/forged.astro', import.meta.url), 'utf8');
const productCard = readFileSync(new URL('../src/components/ProductCard.astro', import.meta.url), 'utf8');

describe('FDS Software Distribution Architecture', () => {
  it('ensures homepage is not a raw download directory and links to /forged via the Also from FDS strip', () => {
    // Old raw available list should not be present
    expect(homepage).not.toContain('class="available"');
    expect(homepage).not.toContain('class="available__list"');
    expect(homepage).not.toContain("import { products } from '../data/products'");

    // Compact Also from FDS strip guides visitors to /products/ and /forged
    expect(homepage).toContain('id="also-from-fds"');
    expect(homepage).toContain('href="/forged"');
    expect(homepage).toContain('Releases (Forged)');
    expect(homepage).toContain('/products/');
  });

  it('validates truthful allowlisted products metadata', () => {
    expect(products.length).toBe(2);

    const codeforge = products.find((p) => p.slug === 'codeforge');
    expect(codeforge).toBeDefined();
    expect(codeforge?.version).toBe('v0.2.0');
    expect(codeforge?.status).toBe('released');
    expect(codeforge?.pricingModel).toBe('free');
    expect(codeforge?.downloadUrl).toBeUndefined();
    expect(codeforge?.distributionPaused).toBe(true);
    expect(codeforge?.distributionNotice).toContain('temporarily paused');
    // Retired legacy record: no upgrade path, never featured.
    expect(codeforge?.upgradeUrl).toBeUndefined();
    expect(codeforge?.featured).toBe(false);

    const forgerems = products.find((p) => p.slug === 'forgerems');
    expect(forgerems).toBeDefined();
    expect(forgerems?.version).toBe(forgeremsVersion);
    expect(forgerems?.status).toBe('public-beta');
    expect(forgerems?.downloadUrl).toBe(`https://github.com/Forger-Digital-Solutions/ForgerEMS/releases/tag/${forgeremsVersion}`);
  });

  it('forged shelf displays verified distribution badges, ForgerEMS SHA-256 verification, and no retired CodeForge promotion', () => {
    expect(forgedPage).toContain('class="distribution-badges"');
    expect(forgedPage).toContain('Verified Public Builds');
    expect(forgedPage).toContain('Local-First Engineering');
    expect(forgedPage).toContain('Standalone {forgeremsPlatforms} Binaries');
    expect(forgedPage).toContain('<ProductCard');
    expect(forgedPage).toContain('Application downloads');
    expect(forgedPage).toContain('Project archives');
    expect(forgedPage).toContain('SHA-256 Checksums Published');
    // The page takes the release from content/releases/releases.json, not from a literal.
    expect(forgedPage).toContain('forgeremsRelease.artifacts');
    expect(forgeremsRelease.id).toBe(`forgerems-${forgeremsRelease.version}`);
    for (const artifact of forgeremsRelease.artifacts) expect(artifact.sha256).toMatch(/^[0-9a-f]{64}$/i);
    expect(forgedPage).not.toContain('CodeForge');
  });

  it('separates download action from commercial upgrade action in ProductCard', () => {
    expect(productCard).toContain('product.downloadUrl');
    expect(productCard).toContain('Download {product.name}');
    expect(productCard).toContain('product.upgradeUrl');
    expect(productCard).toContain('Upgrade & Licensing');
  });

  it('keeps the CodeForge release out of canonical download records while paused', () => {
    const codeforgeRelease = products.find((product) => product.slug === 'codeforge');
    expect(codeforgeRelease?.distributionPaused).toBe(true);
    expect(codeforgeRelease?.downloadUrl).toBeUndefined();
    expect(codeforgeRelease?.releaseNotesUrl).not.toContain('/releases/');
  });
});
