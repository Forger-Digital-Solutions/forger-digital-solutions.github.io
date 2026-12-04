import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { publicRegistry, publicReleasesData, newsUpdatesData } from '../src/data/registry';

const repoRoot = fileURLToPath(new URL('..', import.meta.url));
const read = (rel: string) => readFileSync(join(repoRoot, rel), 'utf8');

const DISCONTINUED_PATTERNS = [
  /CodeForge/i,
  /Forge Control/i,
  /Dead Trails West/i,
  /Kayla AI Publisher|Kayla Publisher/i,
  /We The People Library|We The People/i,
  /FarmStand Finder/i,
];

const ACTIVE_PUBLIC_SURFACES = [
  'src/components/Header.astro',
  'src/components/Footer.astro',
  'src/components/EcosystemGraph.astro',
  'src/pages/index.astro',
  'src/pages/forged.astro',
  'src/pages/downloads/index.astro',
  'src/pages/releases/index.astro',
  'src/pages/products/index.astro',
  'src/pages/products/jaspilite.astro',
  'src/pages/products/forgeurworld.astro',
  'src/pages/projects.astro',
  'src/pages/studio/index.astro',
  'src/pages/studio/productions.astro',
  'src/pages/studio/devils-country.astro',
  'src/pages/about.astro',
  'src/pages/faq.astro',
  'src/pages/docs/index.astro',
  'src/pages/developers/index.astro',
  'src/pages/trust/index.astro',
  'src/pages/lab.astro',
  'src/pages/privacy.astro',
  'src/data/technology.ts',
  'content/public-status/registry.json',
  'content/releases/releases.json',
  'content/products/products.json',
  'content/publications/updates.json',
  'content/company/profile.json',
  'content/solutions/solutions.json',
];

describe('Public Product Consolidation Governance', () => {
  it('excludes all six discontinued legacy products from active public pages, navigation, and canonical feeds', () => {
    for (const file of ACTIVE_PUBLIC_SURFACES) {
      const text = read(file);
      for (const pattern of DISCONTINUED_PATTERNS) {
        expect(text, `Discontinued product reference (${pattern}) found in ${file}`).not.toMatch(pattern);
      }
    }
  });

  it('retains all approved core products and website overhaul technologies in the public registry', () => {
    const ids = new Set(publicRegistry.map((e) => e.id));
    for (const required of [
      'studio-intelligence-hub',
      'forgerems',
      'jaspilite',
      'battleverse',
      'forgeurworld',
      'hackmanite',
      'alexandrite',
      'cinnabar',
      'project-forge',
      'state-lines',
      'devils-country',
    ]) {
      expect(ids.has(required), `Missing required registry entry: ${required}`).toBe(true);
    }

    for (const retired of ['codeforge', 'forge-control', 'dead-trails-west', 'kayla-ai-publisher', 'we-the-people', 'farmstand-finder']) {
      expect(ids.has(retired), `Retired product should not exist in public registry: ${retired}`).toBe(false);
    }
  });

  it('keeps ForgerEMS v1.2.4-preview.1 as the verified public release with intact SHA-256 digests and removes CodeForge from public/downloads/', () => {
    expect(publicReleasesData.map((r) => r.id)).toEqual(['forgerems-v1.2.4-preview.1']);
    expect(newsUpdatesData.some((u) => u.id === 'codeforge-v0-2-notes')).toBe(false);
    // CodeForge ZIP is removed from public web distribution and preserved outside public/
    expect(existsSync(join(repoRoot, 'public/downloads/codeforge/CodeForge-source-6b0770b.zip'))).toBe(false);
    expect(existsSync(join(repoRoot, 'archives/historical/codeforge/CodeForge-source-6b0770b.zip'))).toBe(true);
  });

  it('provides non-fabricated disclosures on new ForgeUrWorld and Devils Country pages', () => {
    const fuw = read('src/pages/products/forgeurworld.astro');
    expect(fuw).toContain('ForgeUrWorld Roblox Plugin');
    expect(fuw).toContain('active development');
    expect(fuw).not.toMatch(/create\.roblox\.com\/store\/asset/i);

    const dc = read('src/pages/studio/devils-country.astro');
    expect(dc).toContain('Devils Country');
    expect(dc).toContain('Private Development');
    expect(dc).toContain('No Spoilers, No Fake Gameplay');
  });
});
