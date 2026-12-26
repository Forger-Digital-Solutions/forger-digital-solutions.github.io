import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const homepage = readFileSync(new URL('../src/pages/index.astro', import.meta.url), 'utf8');
const header = readFileSync(new URL('../src/components/Header.astro', import.meta.url), 'utf8');
const footer = readFileSync(new URL('../src/components/Footer.astro', import.meta.url), 'utf8');
const hackmanitePage = readFileSync(new URL('../src/pages/models/hackmanite/index.astro', import.meta.url), 'utf8');
const productsPage = readFileSync(new URL('../src/pages/products/index.astro', import.meta.url), 'utf8');
const ecosystemGraph = readFileSync(new URL('../src/components/EcosystemGraph.astro', import.meta.url), 'utf8');
const productShowcase = readFileSync(new URL('../src/components/ProductShowcase.astro', import.meta.url), 'utf8');

describe('homepage portfolio presentation contract', () => {
  it('keeps the company wordmark, optimized header/footer logos, seven institutional domains, and keeps the studio pilot accessible', () => {
    expect(header).toContain('Forger Digital Solutions');
    expect(header).toContain('/images/brand/fds-logo-sm.webp');
    expect(header).toContain('/images/brand/fds-logo-sm.png');
    expect(header).not.toContain('/images/brand/fds-logo.png');
    expect(footer).toContain('/images/brand/fds-logo-sm.webp');
    expect(footer).toContain('/images/brand/fds-logo-sm.png');
    expect(footer).not.toContain('/images/brand/fds-logo.png');
    expect(header).toContain('/solutions/studio-intelligence-hub/');
    expect(header).toContain('Partnerships');
    for (const domain of ['Solutions', 'Models', 'Products', 'Research', 'Developers', 'Studio', 'Company']) {
      expect(header).toContain(domain);
    }
    for (const route of ['/solutions/', '/models/', '/products/', '/research/', '/developers/', '/studio/', '/company/', '/downloads/', '/contact/']) {
      expect(header).toContain(route);
    }
    expect(header).not.toContain('Support FDS');
  });

  it('shares the flagship directory and preserves Arcade and partnership entry points', () => {
    for (const source of [homepage, productsPage]) expect(source).toContain('<Portfolio');
    expect(ecosystemGraph).toContain('getRegistryEntry(item.id).route');
    expect(homepage).toContain('<BuckRunSpotlight');
    expect(homepage).toContain('/partners/');
  });

  it('labels non-claims, conceptual visuals, and model boundaries honestly on their dedicated pages', () => {
    expect(hackmanitePage).toContain('Qwen/Qwen3.8-27B');
    expect(hackmanitePage).toContain('openai/gpt-oss-120b');
    expect(productShowcase).toContain('not a product screenshot');
    expect(productShowcase).toContain('Potential integrations · unverified');
    expect(productShowcase).toContain('not gameplay footage');
  });
});
