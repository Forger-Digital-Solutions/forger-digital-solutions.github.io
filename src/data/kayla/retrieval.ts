import type { KaylaKnowledgeResult, KaylaPageContext } from './types';
import { forgerems } from './apps/forgerems';
import { faqs } from './support';
import { fds } from './company/fds';
import { founder } from './company/founder';
import { apps } from './apps';
import { roadmap } from './roadmap';
import { community } from './community';
import { downloads } from './downloads';
import { releases } from './releases';
import { githubRepos } from './github';
import { officialSites } from './sites';
import { matchEntity, distinctiveTokens } from './entities';
import { siteConfig } from '../../config/site';
import publicStatusRaw from '../../../content/public-status/registry.json';

export interface KaylaDocument {
  id: string;
  type: KaylaKnowledgeResult['type'];
  title: string;
  text: string;
  route?: string;
  entityId?: string;
  tags: string[];
  weight: number;
}

export interface KaylaScoredResult {
  doc: KaylaDocument;
  score: number;
}

const FUZZY_THRESHOLD = 0.6;

function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenize(text: string): string[] {
  return normalizeText(text).split(' ').filter(t => t.length > 0);
}

function levenshteinDistance(a: string, b: string): number {
  if (a === b) return 0;
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;

  const matrix: number[][] = [];
  for (let i = 0; i <= b.length; i++) {
    matrix[i] = [i];
  }
  for (let j = 0; j <= a.length; j++) {
    matrix[0][j] = j;
  }
  for (let i = 1; i <= b.length; i++) {
    for (let j = 1; j <= a.length; j++) {
      if (b.charAt(i - 1) === a.charAt(j - 1)) {
        matrix[i][j] = matrix[i - 1][j - 1];
      } else {
        matrix[i][j] = Math.min(
          matrix[i - 1][j - 1] + 1,
          matrix[i][j - 1] + 1,
          matrix[i - 1][j] + 1
        );
      }
    }
  }
  return matrix[b.length][a.length];
}

export function fuzzySimilarity(a: string, b: string): number {
  const normalizedA = normalizeText(a);
  const normalizedB = normalizeText(b);
  if (normalizedA === normalizedB) return 1;
  if (normalizedA.length === 0 || normalizedB.length === 0) return 0;

  const distance = levenshteinDistance(normalizedA, normalizedB);
  const maxLen = Math.max(normalizedA.length, normalizedB.length);
  return 1 - distance / maxLen;
}

function fuzzyTokenMatch(queryToken: string, targetTokens: string[]): number {
  let bestScore = 0;
  for (const target of targetTokens) {
    if (target === queryToken) return 1;
    if (target.startsWith(queryToken) || queryToken.startsWith(target)) {
      bestScore = Math.max(bestScore, 0.85);
      continue;
    }
    if (queryToken.length >= 3) {
      const sim = fuzzySimilarity(queryToken, target);
      if (sim >= FUZZY_THRESHOLD) {
        bestScore = Math.max(bestScore, sim);
      }
    }
  }
  return bestScore;
}

function buildEntityIndex(): Map<string, KaylaDocument> {
  const index = new Map<string, KaylaDocument>();

  function addDoc(doc: KaylaDocument) {
    index.set(doc.id, doc);
  }

  addDoc({
    id: 'fds-company',
    type: 'company',
    title: fds.name,
    text: `${fds.name} ${fds.shortName} ${fds.description}`,
    route: '/about',
    tags: ['fds', 'forger digital solutions', 'company', 'about'],
    weight: 1.0
  });

  addDoc({
    id: 'fds-mission',
    type: 'company',
    title: 'FDS Mission',
    text: fds.mission,
    route: '/about',
    tags: ['mission', 'fds'],
    weight: 0.9
  });

  addDoc({
    id: 'fds-vision',
    type: 'company',
    title: 'FDS Vision',
    text: `${fds.vision.current} ${fds.vision.longTerm}`,
    route: '/about',
    tags: ['vision', 'fds', 'future', 'long-term'],
    weight: 0.9
  });

  addDoc({
    id: 'fds-philosophy',
    type: 'company',
    title: 'FDS Philosophy',
    text: fds.philosophy.join(' '),
    route: '/about',
    tags: ['philosophy', 'fds', 'principles'],
    weight: 0.8
  });

  addDoc({
    id: 'fds-research',
    type: 'company',
    title: 'FDS Research Goals',
    text: fds.publicResearchGoals.join(' '),
    route: '/about',
    tags: ['research', 'goals', 'fds', 'ai'],
    weight: 0.8
  });

  addDoc({
    id: 'fds-community',
    type: 'company',
    title: 'FDS Community Goals',
    text: fds.communityGoals.join(' '),
    route: '/community-impact',
    tags: ['community', 'goals', 'fds'],
    weight: 0.8
  });

  addDoc({
    id: 'fds-ecosystem',
    type: 'company',
    title: 'FDS Product Ecosystem',
    text: fds.productEcosystem.join(' '),
    route: '/projects',
    tags: ['ecosystem', 'products', 'apps', 'fds'],
    weight: 0.9
  });

  addDoc({
    id: 'fds-forged',
    type: 'company',
    title: 'Forged Storefront',
    text: fds.forged,
    route: '/forged',
    tags: ['forged', 'store', 'storefront', 'downloads', 'products'],
    weight: 0.9
  });

  addDoc({
    id: 'fds-support',
    type: 'company',
    title: 'Support FDS',
    text: `Support FDS via Cash App ${fds.cashAppHandle} or Ko-fi. Hardware donations via ${fds.supportEmail}.`,
    route: '/support',
    tags: ['support', 'donate', 'cash app', 'kofi', 'ko-fi', 'fds'],
    weight: 0.9
  });

  addDoc({
    id: 'founder-bio',
    type: 'founder',
    title: founder.name,
    text: `${founder.name} ${founder.role} ${founder.publicBio} ${founder.foundingStory}`,
    route: '/about',
    tags: ['founder', 'edward schmidt', 'who founded', 'bio', 'story'],
    weight: 1.0
  });

  addDoc({
    id: 'founder-vision',
    type: 'founder',
    title: `${founder.name} Vision`,
    text: `${founder.fdsVision} ${founder.developmentPhilosophy}`,
    route: '/about',
    tags: ['founder', 'vision', 'philosophy'],
    weight: 0.8
  });

  addDoc({
    id: 'founder-motivation',
    type: 'founder',
    title: `${founder.name} Motivation`,
    text: founder.motivation,
    route: '/about',
    tags: ['founder', 'motivation', 'why', 'purpose'],
    weight: 0.8
  });

  const retiredPublicIds = new Set([
    'codeforge',
    'forge-control',
    'dead-trails-west',
    'kayla-ai-publisher',
    'we-the-people',
    'farmstand-finder',
  ]);

  for (const app of apps) {
    if (retiredPublicIds.has(app.id)) continue;
    const tags = [
      app.id,
      app.name.toLowerCase(),
      ...app.name.toLowerCase().split(/[\s\/]+/),
      ...(app.features || []).map(f => f.toLowerCase()),
      app.category.toLowerCase(),
      app.status.toLowerCase()
    ];

    addDoc({
      id: `app-${app.id}`,
      type: 'app',
      title: app.name,
      text: `${app.name} ${app.tagline} ${app.description}`,
      route: app.url,
      entityId: app.id,
      tags,
      weight: 1.0
    });

    if (app.description) {
      addDoc({
        id: `app-${app.id}-desc`,
        type: 'app',
        title: `${app.name} Details`,
        text: app.description,
        route: app.url,
        entityId: app.id,
        tags,
        weight: 0.9
      });
    }

    if (app.roadmap) {
      addDoc({
        id: `app-${app.id}-roadmap`,
        type: 'app',
        title: `${app.name} Roadmap`,
        text: app.roadmap,
        route: app.url,
        entityId: app.id,
        tags: [...tags, 'roadmap'],
        weight: 0.8
      });
    }

    if (app.downloads && app.downloads.length > 0) {
      addDoc({
        id: `download-${app.id}`,
        type: 'download',
        title: `Download ${app.name}`,
        text: `Download ${app.name} from ${app.downloads.join(' ')}`,
        route: app.downloads[0],
        entityId: app.id,
        tags: [...tags, 'download'],
        weight: 1.0
      });
    }

    if (app.docs) {
      addDoc({
        id: `docs-${app.id}`,
        type: 'app',
        title: `${app.name} Documentation`,
        text: `Documentation for ${app.name} available on GitHub`,
        route: app.docs,
        entityId: app.id,
        tags: [...tags, 'docs', 'documentation', 'github'],
        weight: 0.7
      });
    }
  }

  for (const dl of downloads) {
    if (retiredPublicIds.has(dl.appId) || retiredPublicIds.has(dl.id)) continue;
    addDoc({
      id: `dl-${dl.id}`,
      type: 'download',
      title: `Download ${dl.name}`,
      text: `${dl.name} ${dl.version || ''} for ${dl.platform || 'multiple platforms'}`,
      route: dl.href,
      entityId: dl.appId,
      tags: [dl.id, dl.name.toLowerCase(), 'download'],
      weight: 1.0
    });
  }

  for (const item of roadmap) {
    if (retiredPublicIds.has(item.id)) continue;
    addDoc({
      id: `roadmap-${item.id}`,
      type: 'roadmap',
      title: item.name,
      text: `${item.name} (${item.status}): ${item.summary}`,
      route: `/projects/${item.id}`,
      entityId: item.id,
      tags: [item.id, item.name.toLowerCase(), 'roadmap', item.status],
      weight: 0.9
    });
  }

  for (const release of releases) {
    if (retiredPublicIds.has(release.appId)) continue;
    addDoc({
      id: `release-${release.appId}`,
      type: 'release',
      title: `${release.appId} Release`,
      text: `${release.appId} ${release.version} (${release.status}): ${release.notes || ''}`,
      route: release.downloads?.[0],
      entityId: release.appId,
      tags: [release.appId, 'release', release.status, release.version],
      weight: 0.9
    });
  }

  for (const repo of githubRepos) {
    if (retiredPublicIds.has(repo.project.toLowerCase())) continue;
    addDoc({
      id: `github-${repo.repositoryName}`,
      type: 'github',
      title: `${repo.project} GitHub`,
      text: `${repo.project}: ${repo.description} Repository: ${repo.url}`,
      route: repo.url,
      entityId: repo.project.toLowerCase(),
      tags: [repo.project.toLowerCase(), 'github', 'repository', 'source'],
      weight: 0.8
    });
  }

  for (const site of officialSites) {
    addDoc({
      id: `site-${site.id}`,
      type: 'general',
      title: site.name,
      text: `Official FDS site: ${site.name} at ${site.origin}`,
      route: site.origin,
      tags: [site.id, 'official', 'site', 'fds'],
      weight: 0.7
    });
  }

  addDoc({
    id: 'community-impact',
    type: 'community',
    title: 'Community Impact',
    text: community.status + ' — affordable communities, gardens, technology reuse.',
    route: '/community-impact',
    tags: ['community', 'impact', 'affordable', 'gardens'],
    weight: 0.8
  });

  addDoc({
    id: 'hardware-donations',
    type: 'community',
    title: 'Hardware Donations',
    text: 'Donate laptops, workstations, GPUs, servers, and other usable equipment to support FDS.',
    route: '/support/hardware',
    tags: ['hardware', 'donate', 'donation', 'equipment', 'computer'],
    weight: 0.9
  });

  for (const f of faqs) {
    addDoc({
      id: `faq-${f.q.toLowerCase().replace(/\s+/g, '-').slice(0, 40)}`,
      type: 'faq',
      title: f.q,
      text: f.a,
      tags: tokenize(f.q),
      weight: 1.0
    });
  }

  addDoc({
    id: 'forged-page',
    type: 'app',
    title: 'Forged',
    text: fds.forged,
    route: '/forged',
    tags: ['forged', 'store', 'storefront', 'downloads', 'products'],
    weight: 0.9
  });

  addDoc({
    id: 'forgerems-product',
    type: 'app',
    title: 'ForgerEMS',
    text: `${forgerems.name} ${forgerems.tagline} ${forgerems.description} Public preview builds are hosted on GitHub Releases. Status: ${forgerems.status}`,
    route: forgerems.url,
    entityId: 'forgerems',
    tags: ['forgerems', 'forger ems', 'ems', 'toolkit', 'ventoy', 'windows', 'download'],
    weight: 1.0
  });

  addDoc({
    id: 'forgerems-download',
    type: 'download',
    title: 'Download ForgerEMS',
    text: `Download ForgerEMS version ${forgerems.lastUpdated} for Windows from ${forgerems.download}`,
    route: forgerems.download,
    entityId: 'forgerems',
    tags: ['forgerems', 'download', 'installer', 'ventoy'],
    weight: 1.0
  });

  addDoc({
    id: 'kayla-copilot',
    type: 'general',
    title: 'Kayla',
    text: 'Kayla is the embedded read-only AI assistant on the Forger Digital Solutions website, focused on the FDS Studio Intelligence Hub pilot, code security and Trust Center disclosures, MCP-compatible tools like Cursor, FDS model families (Alexandrite, Hackmanite, Cinnabar), core products (ForgerEMS, Jaspilite, Forge BattleVerse, ForgeUrWorld Roblox Plugin), verified releases, navigation, and support. Kayla is NOT the retired standalone Kayla AI Publisher product and has no live external data.',
    route: '/',
    entityId: 'kayla-copilot',
    tags: ['kayla', 'copilot', 'kayla copilot', 'assistant', 'guide'],
    weight: 1.0
  });

  // Flagship commercial services, models, applications, research & studio records
  const flagshipRegistryIds = new Set([
    'studio-intelligence-hub',
    'alexandrite',
    'hackmanite',
    'hackmanite-prime',
    'hackmanite-reasoning',
    'cinnabar',
    'jaspilite',
    'battleverse',
    'battleverse-arena',
    'battleverse-creator-studio',
    'forgeurworld',
    'project-forge',
    'state-lines',
    'devils-country',
    'fds-arcade',
  ]);
  for (const entry of publicStatusRaw.entries) {
    if (!flagshipRegistryIds.has(entry.id)) continue;
    addDoc({
      id: `registry-${entry.id}`,
      type: entry.category === 'application' || entry.category === 'commercial-direction' ? 'app' : 'general',
      title: entry.name,
      text: `${entry.name} (${entry.division}). Status: ${entry.development_status}; availability: ${entry.availability}. ${entry.public_summary} ${entry.commercial_direction || ''} Limitations: ${entry.known_limitations.join(' ')} Non-claims: ${entry.non_claims.join(' ')}`,
      route: entry.route,
      entityId: entry.id,
      tags: [entry.id, entry.name.toLowerCase(), entry.division.toLowerCase(), entry.category],
      weight: 1.0
    });
  }

  addDoc({
    id: 'fds-solutions',
    type: 'general',
    title: 'Studio Intelligence Hub & Commercial Solutions',
    text: 'FDS Studio Intelligence Hub is Forger Digital Solutions’ lead commercial offering: a managed four-week engineering intelligence pilot powered by Project Forge for Roblox Studio (Luau) and Unreal Engine (C++) studios, currently in testing on FDS’s own Roblox and Unreal projects. It connects source code, technical documentation, and design specs (scoped engine references are in development) via external MCP-compatible tools—Cursor connection has been tested while the full workflow is still in testing—without requiring Jaspilite. Cannot modify your repository — read-only by design, with isolated project data and customer-owned API keys. Blueprint logic indexing is not yet implemented. First five Founding Studios receive 50% off the applicable pilot fee; pricing is discussed during the pilot assessment.',
    route: '/solutions/studio-intelligence-hub/',
    tags: ['solutions', 'studio intelligence hub', 'pilot', 'founding studio', 'roblox', 'unreal', 'cursor', 'mcp', 'studio', 'enterprise', 'private ai', 'workforce', 'gaming studio', 'animation studio'],
    weight: 1.0
  });

  addDoc({
    id: 'fds-trust',
    type: 'general',
    title: 'FDS Trust Center',
    text: 'Forger Digital Solutions does not claim SOC 2, ISO 27001, HIPAA, FedRAMP, or third-party enterprise security certifications. Studio Intelligence Hub pilots enforce read-only project access (cannot modify your repository), isolated per-project data, customer-owned AI provider API keys, zero training on studio code or documentation without explicit written permission, and defined data-deletion procedures.',
    route: '/trust/',
    tags: ['trust', 'trust center', 'security', 'soc 2', 'soc2', 'iso 27001', 'hipaa', 'fedramp', 'certification', 'certifications', 'compliance', 'audit', 'read-only', 'safe'],
    weight: 1.0
  });

  addDoc({
    id: 'fds-contact',
    type: 'general',
    title: 'Contact FDS & Pilot Booking',
    text: `Book a Studio Intelligence Hub pilot call, apply as a Founding Studio, or reach Forger Digital Solutions via /contact/, ${siteConfig.contactEmail} (partnerships, pilots & press), or ${fds.supportEmail} (support & hardware donations).`,
    route: '/contact/',
    tags: ['contact', 'book', 'pilot call', 'schedule', 'email', 'inquiry'],
    weight: 1.0
  });

  addDoc({
    id: 'fds-partners',
    type: 'general',
    title: 'Partnerships, Sponsorships & Grants',
    text: `Forger Digital Solutions welcomes non-dilutive grants, cloud compute credits, hardware collaborations, web-game distribution for FDS Arcade, and research partnerships via /partners/ and ${siteConfig.contactEmail}. FDS is independently bootstrapped and currently lists 0 publicly announced corporate sponsors or formal external partners.`,
    route: '/partners/',
    tags: ['partners', 'partnerships', 'sponsors', 'sponsorships', 'grants', 'credits', 'publishing', 'hardware sponsorship'],
    weight: 1.0
  });

  addDoc({
    id: 'fds-press',
    type: 'general',
    title: 'Press & Studio Fact Sheet',
    text: `Official Forger Digital Solutions studio fact sheet, copy-ready boilerplates, verified public milestones (FDS Arcade V2, ForgerEMS preview, Studio Intelligence Hub pilot scope, Devils Country in Unreal Engine 5 private development), approved brand assets, and press contact (${siteConfig.contactEmail}) live on /press/.`,
    route: '/press/',
    tags: ['press', 'media', 'press kit', 'fact sheet', 'boilerplate', 'brand assets', 'logo', 'journalist'],
    weight: 1.0
  });

  addDoc({
    id: 'fds-api-licensing',
    type: 'general',
    title: 'Developers, Planned APIs & Commercial Licensing',
    text: 'Forger Digital Solutions does not currently operate a public inference API, API key portal, or billing console. Planned Hackmanite and Cinnabar model APIs, SDKs, and commercial model licensing pathways (grounded in Apache-2.0 upstream bases for Hackmanite) are open for early scoping via /contact/.',
    route: '/developers/',
    tags: ['api', 'sdk', 'licensing', 'commercial', 'preview', 'tester', 'developers'],
    weight: 1.0
  });

  return index;
}

const entityIndex = buildEntityIndex();

/**
 * Entity resolution delegates to the phrase-based matcher in entities.ts.
 * The previous implementation compared every query token against every alias
 * token with a 0.6 Levenshtein threshold, so a bare stopword resolved a
 * project and any mention of Forger resolved CodeForge.
 */
export function resolveEntity(query: string): string | undefined {
  return matchEntity(query);
}

function scoreDocument(query: string, queryTokens: string[], doc: KaylaDocument, context?: KaylaPageContext): number {
  let score = 0;
  const titleTokens = tokenize(doc.title);
  const textTokens = tokenize(doc.text);
  const tagTokens = doc.tags;

  for (const qt of queryTokens) {
    for (const tt of titleTokens) {
      if (tt === qt) score += 15;
      else if (fuzzyTokenMatch(qt, [tt]) >= FUZZY_THRESHOLD) score += 8;
    }

    for (const tt of tagTokens) {
      if (tt === qt) score += 12;
      else if (tt.includes(qt) || qt.includes(tt)) score += 6;
      else if (fuzzyTokenMatch(qt, [tt]) >= FUZZY_THRESHOLD) score += 5;
    }

    for (const tt of textTokens) {
      if (tt === qt) score += 5;
      else if (tt.startsWith(qt) || qt.startsWith(tt)) score += 3;
      else if (fuzzyTokenMatch(qt, [tt]) >= FUZZY_THRESHOLD && qt.length >= 3) score += 2;
    }
  }

  const normalizedQuery = normalizeText(query);
  const normalizedTitle = normalizeText(doc.title);
  if (normalizedTitle.includes(normalizedQuery) || normalizedQuery.includes(normalizedTitle)) {
    score += 20;
  }

  if (context?.entity && doc.entityId === context.entity) {
    score += 25;
  }

  score *= doc.weight;

  return score;
}

/**
 * A document must share at least one meaningful word with the question.
 * Without this, stopword overlap alone made unrelated FAQ entries the top
 * result — a question about model benchmarks returned the contact-us answer.
 */
function isRelevant(doc: KaylaDocument, meaningful: string[]): boolean {
  if (meaningful.length === 0) return false;
  const haystack = new Set([...tokenize(doc.title), ...tokenize(doc.text), ...doc.tags.flatMap(tag => tokenize(tag))]);
  // Space-free forms so a run-together typo ("WeThePeple") still reaches the
  // document whose title is "We The People".
  const squashed = [normalizeText(doc.title).replace(/\s+/g, ''), ...doc.tags.map(tag => normalizeText(tag).replace(/\s+/g, ''))]
    .filter((value) => value.length >= 5);
  return meaningful.some((token) => {
    if (haystack.has(token)) return true;
    for (const candidate of haystack) {
      if (candidate.length >= 5 && token.length >= 5 && fuzzySimilarity(token, candidate) >= 0.85) return true;
    }
    if (token.length >= 6) {
      for (const candidate of squashed) {
        if (fuzzySimilarity(token, candidate) >= 0.8) return true;
      }
    }
    return false;
  });
}

export function retrieveKnowledge(query: string, context?: KaylaPageContext, limit = 5): KaylaScoredResult[] {
  const queryTokens = tokenize(query);
  if (queryTokens.length === 0) return [];
  const meaningful = distinctiveTokens(query);

  const results: KaylaScoredResult[] = [];

  for (const doc of entityIndex.values()) {
    const score = scoreDocument(query, queryTokens, doc, context);
    if (score > 10 && isRelevant(doc, meaningful)) {
      results.push({ doc, score });
    }
  }

  results.sort((a, b) => b.score - a.score);

  if (results.length === 0 && context?.entity) {
    const entityDoc = entityIndex.get(`app-${context.entity}`);
    if (entityDoc) {
      return [{ doc: entityDoc, score: 30 }];
    }
  }

  return results.slice(0, limit);
}

export function getDocumentsByIds(ids: string[]): KaylaDocument[] {
  return ids.map(id => entityIndex.get(id)).filter((d): d is KaylaDocument => Boolean(d));
}

export function getDocument(id: string): KaylaDocument | undefined {
  return entityIndex.get(id);
}

export function toKnowledgeResult(scored: KaylaScoredResult): KaylaKnowledgeResult {
  return {
    type: scored.doc.type,
    title: scored.doc.title,
    snippet: scored.doc.text,
    score: scored.score,
    id: scored.doc.id,
    route: scored.doc.route,
    sourceType: scored.doc.type
  };
}

export function getRetrievalIndexSize(): number {
  return entityIndex.size;
}

export function getAllDocuments(): KaylaDocument[] {
  return Array.from(entityIndex.values());
}

export { entityIndex };
