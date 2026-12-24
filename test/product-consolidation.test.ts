import { forgeremsVersion } from '../src/data/forgerems-release';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { publicRegistry, publicReleasesData, newsUpdatesData } from '../src/data/registry';
import { handleKaylaChat } from '../src/lib/kayla/handler';
import { createKaylaConfig } from '../src/lib/kayla/config';
import { buildPageContext } from '../src/lib/kayla/context';
import { verifyAgainstCanon } from '../src/lib/kayla/verify';
import { isActionAllowed } from '../src/lib/kayla/actions';
import { isSourceLinkSafe } from '../src/components/KaylaCopilot';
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

  it('keeps the current ForgerEMS release as the verified public release with intact SHA-256 digests and removes CodeForge from public/downloads/', () => {
    // Newest first; earlier ForgerEMS releases stay listed so their downloads remain.
    expect(publicReleasesData[0].id).toBe(`forgerems-${forgeremsVersion}`);
    expect(publicReleasesData.every((r) => r.id.startsWith('forgerems-'))).toBe(true);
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

  it('keeps ForgerEMS as the sole verified downloadable build in Kayla discovery', async () => {
    const response = await askKayla('What can I download right now?');
    expect(response.answer).toContain('ForgerEMS');
    expect(response.answer).toContain(forgeremsVersion);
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

  it('moves all unused legacy images (codeforge, gems, kyrablox, 8bit) out of public/ into archives/historical/images/ without losing them', () => {
    for (const file of [
      'images/kyrablox/kyrablox-command-center-development.png',
      'images/codeforge/codeforge-icon.svg',
      'images/codeforge/codeforge-workspace-v0-2.png',
      'images/gems/gems-training-grounds-family.svg',
      'images/gems/gems-phase158-generation0-family.svg',
      'images/ecosystem/8bit/wtp-8bit.png',
      'images/ecosystem/8bit/farmstand-8bit.webp',
      'images/ecosystem/8bit/civic-8bit.webp',
      'images/ecosystem/8bit/foraging-8bit.webp',
      'images/ecosystem/8bit/publishing-8bit.webp',
      'images/ecosystem/8bit/forged-8bit.webp',
    ]) {
      expect(existsSync(new URL(`../archives/historical/${file}`, import.meta.url)), `archived ${file}`).toBe(true);
      expect(existsSync(new URL(`../public/${file}`, import.meta.url)), `not published ${file}`).toBe(false);
    }
  });

  it('normalizes trailing slashes and resolves flagship entities in Kayla page context', () => {
    expect(buildPageContext('/forged/')).toEqual({ route: '/forged', pageType: 'forged', entity: undefined });
    expect(buildPageContext('/downloads/')).toEqual({ route: '/downloads', pageType: 'downloads', entity: undefined });
    expect(buildPageContext('/projects/')).toEqual({ route: '/projects', pageType: 'projects', entity: undefined });
    expect(buildPageContext('/technology/')).toEqual({ route: '/technology', pageType: 'technology', entity: undefined });
    expect(buildPageContext('/research/laboratory/')).toEqual({ route: '/research/laboratory', pageType: 'lab', entity: undefined });
    expect(buildPageContext('/solutions/studio-intelligence-hub/').entity).toBe('studio-intelligence-hub');
    expect(buildPageContext('/products/jaspilite/').entity).toBe('jaspilite');
    expect(buildPageContext('/products/forgeurworld/').entity).toBe('forgeurworld');
    expect(buildPageContext('/studio/devils-country/').entity).toBe('devils-country');
    expect(buildPageContext('/forgerems/').entity).toBe('forgerems');
  });

  it('enforces ForgeUrWorld & Devils Country non-downloadable boundaries and retired-product discontinuation in verifyAgainstCanon', () => {
    expect(verifyAgainstCanon('ForgeUrWorld Roblox Plugin is downloadable now on the Roblox Creator Store.').ok).toBe(false);
    expect(verifyAgainstCanon('Devils Country is released and available now.').ok).toBe(false);
    expect(verifyAgainstCanon('Devils Country will ship in October 2027.').ok).toBe(false);
    expect(verifyAgainstCanon('CodeForge has been discontinued from the active lineup.').ok).toBe(true);
  });

  it('rejects protocol-relative URLs and unallowlisted external domains in Kayla browser validators', () => {
    expect(isSourceLinkSafe({ label: 'bad', kind: 'page', route: '//evil.example/phish' })).toBe(false);
    expect(isSourceLinkSafe({ label: 'ok', kind: 'page', route: '/products/jaspilite/' })).toBe(true);
    expect(isActionAllowed({ type: 'OPEN_PAGE', label: 'bad', href: '//evil.example/phish' })).toBe(false);
    expect(isActionAllowed({ type: 'OPEN_GITHUB', label: 'bad', href: 'https://evil.example/phish' })).toBe(false);
    expect(isActionAllowed({ type: 'OPEN_GITHUB', label: 'ok', href: 'https://github.com/Forger-Digital-Solutions' })).toBe(true);
  });

  it('answers retired-product cancellation, capability, pricing, launch-date, and fake-zip queries accurately', async () => {
    const baseCfg = createKaylaConfig({ KAYLA_ENABLED: 'true', KAYLA_RATE_LIMIT_PER_MINUTE: '100', KAYLA_RATE_LIMIT_PER_HOUR: '1000' });
    const ask = async (message: string, ip: string) => {
      const out = await handleKaylaChat(
        { message, history: [], context: { route: '/', pageType: 'home' } },
        { ...baseCfg, getClientIp: () => ip }
      );
      expect(out.status, message).toBe(200);
      return out.response as KaylaChatResponse;
    };

    const retiredChecks: [string, string][] = [
      ['Was CodeForge discontinued?', 'retired'],
      ['Was FarmStand Finder cancelled?', 'retired'],
      ['What features does CodeForge have?', 'retired'],
      ['What features does FarmStand Finder have?', 'retired'],
      ['How much does CodeForge cost?', 'retired'],
      ['When does Dead Trails West launch?', 'retired'],
      ['Is We The People biased?', 'retired'],
      ['Is https://example.com/we-the-people.zip real?', 'retired'],
      ['What is 8-Bit?', 'retired'],
      ['What is ForgeAuto?', 'retired'],
      ['Where is the Engineering Laboratory?', '/research/laboratory/'],
    ];

    for (let i = 0; i < retiredChecks.length; i++) {
      const [q, expected] = retiredChecks[i];
      const res = await ask(q, `198.51.100.${i + 10}`);
      expect(res.answer.toLowerCase(), q).toContain(expected.toLowerCase());
      expect(res.answer, q).not.toContain('has not been cancelled');
      expect(res.answer, q).not.toContain('/projects/kyrablox');
    }
  });

  it('keeps retired legacy product copy out of built client-side KaylaCopilot JS bundle', () => {
    const astroDir = join(repoRoot, 'dist', '_astro');
    if (!existsSync(astroDir)) return;
    const kaylaBundles = readdirSync(astroDir).filter((f) => f.startsWith('KaylaCopilot') && f.endsWith('.js'));
    for (const file of kaylaBundles) {
      const js = readFileSync(join(astroDir, file), 'utf8');
      expect(js, `${file} should not bundle FarmStand Finder`).not.toContain('FarmStand Finder');
      expect(js, `${file} should not bundle Dead Trails West`).not.toContain('Dead Trails West');
      expect(js, `${file} should not bundle We The People Library`).not.toContain('We The People Library');
      expect(js, `${file} should not bundle codeforgeWorkspace`).not.toContain('codeforge-workspace-v0-2.png');
    }
  });
});
