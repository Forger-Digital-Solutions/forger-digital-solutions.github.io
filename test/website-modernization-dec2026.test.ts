import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { getRegistryEntry } from '../src/data/registry';
import { handleKaylaChat } from '../src/lib/kayla/handler';
import { createKaylaConfig } from '../src/lib/kayla/config';
import type { KaylaChatResponse } from '../src/data/kayla/types';

const repoRoot = fileURLToPath(new URL('..', import.meta.url));
const read = (rel: string) => readFileSync(join(repoRoot, rel), 'utf8');

function walkFiles(dir: string, acc: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) walkFiles(full, acc);
    else if (/\.(astro|ts|js|mjs|json)$/i.test(name)) acc.push(full);
  }
  return acc;
}

describe('December 2026 Website Modernization — Governance, Disclosure & Routing', () => {
  it('eliminates legacy Gmail routing from all public source and content files', () => {
    const files = [
      ...walkFiles(join(repoRoot, 'src')),
      ...walkFiles(join(repoRoot, 'content')),
    ];
    for (const file of files) {
      const text = readFileSync(file, 'utf8');
      expect(text, `Legacy Gmail address leaked in ${file}`).not.toContain('forgerdigisolsupport@gmail.com');
    }
  });

  it('publishes /partners/ with strict zero-fake-sponsor disclosures and zero pending-application leaks', () => {
    const partnersPath = join(repoRoot, 'src/pages/partners/index.astro');
    expect(existsSync(partnersPath)).toBe(true);
    const src = read('src/pages/partners/index.astro');
    expect(src).toContain('None Publicly Announced');
    expect(src).toContain('not endorsements');
    expect(src).toContain('Game Development, Publishing & Web Portals');
    expect(src).toContain('AI Research, Evaluation & Developer Tooling');
    expect(src).toContain('Cloud Compute & Research Infrastructure');
    expect(src).toContain('Hardware, Workstations & Studio Equipment');
    expect(src).toContain('/contact/?track=sponsorship-grants');
    // Must NEVER leak private pending grant/sponsorship applications publicly
    expect(src).not.toMatch(/Rokoko|Logitech|SanDisk|Nebius|Runpod|Together AI|ElevenLabs|Lenovo|Devin for Indie/i);
  });

  it('publishes /press/ with verified studio facts, copyable boilerplates, and existing brand assets', () => {
    const pressPath = join(repoRoot, 'src/pages/press/index.astro');
    expect(existsSync(pressPath)).toBe(true);
    const src = read('src/pages/press/index.astro');
    expect(src).toContain('December 2025');
    expect(src).toContain('Edward Schmidt');
    expect(src).toContain('New Jersey, United States');
    expect(src).toContain('/contact/?track=media-press');
    for (const asset of [
      'public/images/brand/fds-logo-sm.webp',
      'public/images/brand/fds-logo.png',
      'public/images/brand/edward-schmidt.png',
      'public/images/arcade/buck-run-hero.webp',
      'public/arcade/jungle-swing/keyart.jpg',
      'public/arcade/territory-rush/keyart.webp',
      'public/arcade/ragdoll-rampage/keyart.webp',
    ]) {
      expect(existsSync(join(repoRoot, asset)), `Missing referenced press asset: ${asset}`).toBe(true);
    }
  });

  it('updates Privacy Policy for Zoho Mail and FDS Arcade Public Beta aggregate telemetry & moderated feedback', () => {
    const privacy = read('src/pages/privacy.astro');
    expect(privacy).toContain('December 21, 2026');
    expect(privacy).toContain('Zoho Mail');
    expect(privacy).toContain('FDS Arcade Public Beta');
    expect(privacy).toContain('aggregate gameplay counters');
    expect(privacy).toContain('SHA-256');
    expect(privacy).not.toContain('provided by Google');
  });

  it('registers FDS Arcade V2 and updates Devils Country UE5 historical scope while fixing broken link', () => {
    const arcade = getRegistryEntry('fds-arcade');
    expect(arcade.development_status).toBe('public-release');
    expect(arcade.availability).toBe('public-release');
    expect(arcade.route).toBe('/arcade/');

    const dc = getRegistryEntry('devils-country');
    expect(dc.development_status).toBe('private-development');
    expect(dc.availability).toBe('private-development');
    expect(dc.public_summary).toContain('Unreal Engine 5');
    expect(dc.public_summary).toContain('Civil War');

    const dcPage = read('src/pages/studio/devils-country.astro');
    expect(dcPage).not.toContain('/contact/?track=studio-partnership');
    expect(dcPage).toContain('/contact/?track=sponsorship-grants');
    expect(dcPage).toContain('Unreal Engine 5');
    expect(dcPage).toContain('Civil War');
    expect(dcPage).toContain('No Spoilers, No Fake Gameplay');
  });

  it('routes Kayla inquiries accurately to /partners/, /press/, and /arcade/ with honest sponsor disclosures', async () => {
    const endpoint = {
      providerConfig: { provider: '' },
      kaylaConfig: { ...createKaylaConfig({}), enabled: false, provider: '' },
      consumeRequestAllowance: async () => true,
      consumeAIAllowance: async () => false,
    };
    const ask = async (message: string) => {
      const res = await handleKaylaChat(
        { message, history: [], context: { route: '/', pageType: 'home' } },
        endpoint
      );
      expect(res.status).toBe(200);
      return res.response as KaylaChatResponse;
    };

    const partnerRes = await ask('Who sponsors Forger Digital Solutions and how can we partner?');
    expect(partnerRes.answer).toContain('0 external corporate sponsors');
    expect(partnerRes.answer).toContain('contact@forgerdigitalsolutions.com');
    expect((partnerRes.actions || []).some((a) => a.href === '/partners/')).toBe(true);

    const pressRes = await ask('Where is the FDS press kit and fact sheet?');
    expect(pressRes.answer).toContain('/press/');
    expect((pressRes.actions || []).some((a) => a.href === '/press/')).toBe(true);

    const arcadeRes = await ask('Tell me about FDS Arcade and Jungle Swing');
    expect(arcadeRes.answer).toContain('Buck Run');
    expect(arcadeRes.answer).toContain('Jungle Swing');
    expect((arcadeRes.actions || []).some((a) => a.href === '/arcade/')).toBe(true);
  });
});
