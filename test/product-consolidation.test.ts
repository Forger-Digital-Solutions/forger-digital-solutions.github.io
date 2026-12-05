import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { publicRegistry, publicReleasesData, newsUpdatesData } from '../src/data/registry';
import { handleKaylaChat } from '../src/lib/kayla/handler';
import { createKaylaConfig } from '../src/lib/kayla/config';
import type { KaylaChatResponse } from '../src/data/kayla/types';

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
  'src/pages/research/laboratory.astro',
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

describe('Kayla Public Product Discovery Consolidation', () => {
  const endpoint = {
    providerConfig: { provider: '' },
    kaylaConfig: { ...createKaylaConfig({}), enabled: false, provider: '' },
    consumeRequestAllowance: async () => true,
    consumeAIAllowance: async () => false,
  };

  async function askKayla(message: string): Promise<KaylaChatResponse> {
    const res = await handleKaylaChat(
      { message, history: [], context: { route: '/', pageType: 'home' } },
      endpoint
    );
    expect(res.status).toBe(200);
    return res.response as KaylaChatResponse;
  }

  const PUBLIC_DISCOVERY_PROMPTS = [
    'What products does FDS make?',
    'What does FDS build?',
    'What can I download right now?',
    'What can I actually use right now?',
    'Where should I start?',
    'Which product should I use?',
    'What is on Forged?',
    'What games does FDS make?',
    'What is on the roadmap?',
    'Explain all of FDS to me',
    'Which projects are visible publicly but not released?',
    'What is Kayla?',
  ];

  it('never leaks any of the six discontinued legacy products in public discovery responses or actions', async () => {
    for (const prompt of PUBLIC_DISCOVERY_PROMPTS) {
      const response = await askKayla(prompt);
      for (const pattern of DISCONTINUED_PATTERNS) {
        expect(response.answer, `Legacy leak (${pattern}) on "${prompt}": ${response.answer}`).not.toMatch(pattern);
      }
      for (const action of response.actions || []) {
        expect(action.href || '', `Legacy action href on "${prompt}"`).not.toMatch(
          /\/projects\/(codeforge|forge-control|dead-trails-west|kayla-ai-publisher|we-the-people|farmstand-finder)/i
        );
      }
    }
  });

  it('honestly discloses retired status with replacement routes when asked directly about discontinued products', async () => {
    const retiredQueries: [string, string][] = [
      ['CodeForge', '/products/jaspilite/'],
      ['Forge Control', '/products/jaspilite/'],
      ['Dead Trails West', '/studio/state-lines/'],
      ['Kayla AI Publisher', '/models/cinnabar/'],
      ['We The People Library', '/products/'],
      ['FarmStand Finder', '/products/'],
    ];
    for (const [name, expectedReplacementHref] of retiredQueries) {
      const idRes = await askKayla(`What is ${name}?`);
      expect(idRes.answer.toLowerCase(), `Identity query for ${name}`).toContain('retired');
      expect((idRes.actions || []).some((a) => a.href === expectedReplacementHref), `Replacement route for ${name}`).toBe(true);
      for (const action of idRes.actions || []) {
        expect(action.href || '').not.toMatch(/\/projects\/(codeforge|forge-control|dead-trails-west|kayla-ai-publisher|we-the-people|farmstand-finder)/i);
      }

      const dlRes = await askKayla(`Can I download ${name}?`);
      expect(dlRes.answer.toLowerCase(), `Download query for ${name}`).toContain('no');
      expect(dlRes.answer.toLowerCase(), `Download query for ${name}`).toContain('retired');
    }
  });

  it('keeps ForgerEMS v1.2.4-preview.1 as the sole verified downloadable build in Kayla discovery', async () => {
    const response = await askKayla('What can I download right now?');
    expect(response.answer).toContain('ForgerEMS');
    expect(response.answer).toContain('v1.2.4-preview.1');
    expect(response.answer).not.toMatch(/CodeForge/i);
  });
});

describe('Phase V legacy route & asset consolidation', () => {
  it('redirects the retired /lab route to the Engineering Laboratory with a static, noindex redirect document', () => {
    const lab = read('src/pages/lab.astro');
    expect(lab).toContain('<meta name="robots" content="noindex, follow" />');
    expect(lab).toContain('<link rel="canonical" href={canonical} />');
    expect(lab).toContain("const destination = '/research/laboratory/'");
    expect(lab).toContain('http-equiv="refresh"');
    expect(read('astro.config.mjs')).toContain("!page.endsWith('/lab/')");
  });

  it('preserves the /lab engineering evidence, release history and decision loop on /research/laboratory/', () => {
    const lab = read('src/pages/research/laboratory.astro');
    for (const marker of ['Engineering Evidence', 'Shipped software', 'Question to iteration', 'Non-conflation research governance']) {
      expect(lab, marker).toContain(marker);
    }
    expect(lab).not.toContain('href="/lab"');
  });

  it('keeps /technology as a current, accurate technology map linked from the Developers navigation', () => {
    expect(read('src/components/Header.astro')).toContain("href: '/technology'");
    expect(read('src/pages/technology.astro')).toContain('Technology in context');
  });

  it('moves unreferenced legacy images out of public/ into archives/historical/images/ without losing them', () => {
    for (const file of [
      'images/kyrablox/kyrablox-command-center-development.png',
      'images/ecosystem/8bit/wtp-8bit.png',
      'images/ecosystem/8bit/farmstand-8bit.webp',
      'images/gems/gems-training-grounds-family.svg',
    ]) {
      expect(existsSync(new URL(`../archives/historical/${file}`, import.meta.url)), `archived ${file}`).toBe(true);
      expect(existsSync(new URL(`../public/${file}`, import.meta.url)), `not published ${file}`).toBe(false);
    }
  });

  it('keeps every image still referenced by the ecosystem map published', () => {
    for (const slug of ['intelligence', 'forged', 'publishing', 'applications', 'gaming', 'foraging', 'civic', 'systems', 'forgerems']) {
      expect(existsSync(new URL(`../public/images/ecosystem/8bit/${slug}-8bit.webp`, import.meta.url)), slug).toBe(true);
    }
  });
});
