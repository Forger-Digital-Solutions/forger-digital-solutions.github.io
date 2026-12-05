import { projects } from '../projects';
import { products } from '../products';
import { statusMeta } from '../status';
import { siteConfig } from '../../config/site';
import { canonicalRelations, deniedRelations } from './semantic-relations';
import { projectAvailability, standaloneDownloads } from './availability';
import { sha256 } from '../../lib/kayla/hash';
import type { ProjectStatusValue } from '../../types';
import publicStatusRaw from '../../../content/public-status/registry.json';

/**
 * Canonical Knowledge Registry for Kayla.
 *
 * This module is the single read-only, typed abstraction exposing published FDS
 * facts to Kayla Copilot, drift validators, and the production Worker.
 *
 * It does NOT create a second database or copy strings. Every field is either
 * read directly or derived from the repository's canonical owners:
 *   - src/data/projects.ts   -> project identity, status, routes, descriptions
 *   - src/data/products.ts   -> released/downloadable software & versions
 *   - src/data/status.ts     -> status semantics & descriptions
 *   - src/config/site.ts     -> site URLs, founder, donation channels
 *   - semantic-relations.ts  -> explicit allowed and denied relationships
 */

export interface CanonicalEntity {
  id: string;
  kind: 'project' | 'product' | 'company' | 'assistant' | 'page';
  name: string;
  shortName?: string;
  status?: string;
  category?: string;
  route?: string;
  downloadable: boolean;
  releaseVersion?: string;
  downloadRoute?: string;
  githubUrl?: string;
  docsUrl?: string;
  tags: string[];
}

export interface CanonicalStatusEntry {
  status: ProjectStatusValue;
  short: string;
  description: string;
  projects: string[];
}

export interface CanonicalReleaseMetadata {
  productId: string;
  name: string;
  version: string;
  status: string;
  platform: string[];
  downloadUrl: string;
  docsUrl?: string;
  releaseNotesUrl?: string;
}

export interface CanonicalExternalLink {
  id: string;
  label: string;
  url: string;
  kind: 'github' | 'release' | 'donation' | 'social' | 'contact';
}

/** Canonical internal routes published on the site. */
export const CANONICAL_INTERNAL_ROUTES = [
  '/',
  '/models',
  '/models/alexandrite',
  '/models/hackmanite',
  '/models/hackmanite/prime',
  '/models/hackmanite/reasoning',
  '/models/cinnabar',
  '/models/cinnabar/oracle',
  '/model-cards',
  '/evaluations',
  '/products',
  '/products/jaspilite',
  '/products/battleverse',
  '/products/battleverse/arena',
  '/products/battleverse/creator-studio',
  '/products/forgeurworld',
  '/solutions',
  '/solutions/studio-intelligence-hub',
  '/solutions/game-developers',
  '/solutions/gaming-studios',
  '/solutions/anime-manga-creators',
  '/solutions/animation-studios',
  '/solutions/software-engineering',
  '/solutions/enterprise-private-ai',
  '/research',
  '/research/project-forge',
  '/research/gaming',
  '/research/animation',
  '/research/artificial-intelligence',
  '/research/training',
  '/research/laboratory',
  '/research/publications',
  '/developers',
  '/docs',
  '/downloads',
  '/releases',
  '/changelog',
  '/studio',
  '/studio/state-lines',
  '/studio/devils-country',
  '/studio/productions',
  '/company',
  '/contact',
  '/trust',
  '/news',
  '/projects',
  '/projects/codeforge',
  '/projects/forgerems',
  '/projects/forge-control',
  '/projects/dead-trails-west',
  '/projects/kayla-ai-publisher',
  '/projects/we-the-people',
  '/projects/farmstand-finder',
  '/forged',
  '/forgerems',
  '/about',
  '/technology',
  '/notes',
  '/support',
  '/support/hardware',
  '/community-impact',
  '/faq',
  '/privacy',
  '/terms'
] as const;

/** Canonical external links verified against siteConfig and product records. */
export const CANONICAL_EXTERNAL_LINKS: CanonicalExternalLink[] = [
  { id: 'github-org', label: 'GitHub Organization', url: siteConfig.githubUrl, kind: 'github' },
  { id: 'github-codeforge', label: 'CodeForge Repository', url: 'https://github.com/Forger-Digital-Solutions/CodeForge', kind: 'github' },
  { id: 'github-forgerems', label: 'ForgerEMS Repository', url: 'https://github.com/forger-digital-solutions/ForgerEMS', kind: 'github' },
  { id: 'forgerems-releases', label: 'ForgerEMS Releases', url: 'https://github.com/Forger-Digital-Solutions/ForgerEMS/releases', kind: 'release' },
  { id: 'support-cashapp', label: 'Cash App', url: `https://cash.app/${siteConfig.cashAppHandle}`, kind: 'donation' },
  { id: 'support-kofi', label: 'Ko-fi', url: 'https://ko-fi.com/forgerdigitalsolutions', kind: 'donation' }
];

/** Canonical entities mapped from primary owners. */
function buildCanonicalEntities(): CanonicalEntity[] {
  const result: CanonicalEntity[] = [];

  // Company
  result.push({
    id: 'fds',
    kind: 'company',
    name: siteConfig.name,
    route: '/about',
    downloadable: false,
    tags: ['fds', 'company', 'forger digital solutions']
  });

  // Assistant
  result.push({
    id: 'kayla-copilot',
    kind: 'assistant',
    name: 'Kayla Copilot',
    route: '/',
    downloadable: false,
    tags: ['kayla copilot', 'assistant', 'guide']
  });

  // Projects
  for (const p of projects) {
    const avail = projectAvailability.find((a) => a.slug === p.slug);
    result.push({
      id: p.slug,
      kind: 'project',
      name: p.name,
      shortName: p.shortName,
      status: p.status,
      category: p.category,
      route: `/projects/${p.slug}`,
      downloadable: Boolean(avail?.publiclyDownloadable),
      releaseVersion: avail?.releaseVersion,
      downloadRoute: avail?.officialDownloadRoute,
      githubUrl: p.githubUrl,
      docsUrl: p.documentationUrl,
      tags: p.tags
    });
  }

  // Standalone products (e.g. ForgerEMS)
  for (const s of standaloneDownloads) {
    const prod = products.find((item) => item.slug === s.slug);
    if (prod) {
      result.push({
        id: prod.slug,
        kind: 'product',
        name: prod.name,
        status: prod.status,
        category: prod.category,
        route: '/forged',
        downloadable: true,
        releaseVersion: prod.version,
        downloadRoute: prod.downloadUrl,
        docsUrl: prod.docsUrl,
        tags: [prod.category.toLowerCase(), ...prod.platform.map(plat => plat.toLowerCase())]
      });
    }
  }

  // Core pages
  const pageEntries: { id: string; name: string; route: string }[] = [
    { id: 'forged', name: 'Forged', route: '/forged' },
    { id: 'lab', name: 'Lab', route: '/research/laboratory' },
    { id: 'notes', name: 'Notes', route: '/notes' },
    { id: 'technology', name: 'Technology', route: '/technology' },
    { id: 'support', name: 'Support', route: '/support' },
    { id: 'about', name: 'About', route: '/about' },
    { id: 'projects', name: 'Projects', route: '/projects' }
  ];

  for (const pg of pageEntries) {
    result.push({
      id: pg.id,
      kind: 'page',
      name: pg.name,
      route: pg.route,
      downloadable: false,
      tags: [pg.id, 'page']
    });
  }

  // Consolidated flagship offerings, models, applications, research & studio productions
  const flagshipIds = new Set([
    'studio-intelligence-hub',
    'jaspilite',
    'battleverse',
    'forgeurworld',
    'hackmanite',
    'alexandrite',
    'cinnabar',
    'project-forge',
    'state-lines',
    'devils-country',
  ]);
  const existingIds = new Set(result.map((entry) => entry.id));
  for (const entry of publicStatusRaw.entries) {
    if (!flagshipIds.has(entry.id) || existingIds.has(entry.id)) continue;
    result.push({
      id: entry.id,
      kind: entry.category === 'application' || entry.category === 'commercial-direction' ? 'product' : 'project',
      name: entry.name,
      status: entry.development_status,
      category: entry.division,
      route: entry.route,
      downloadable: entry.availability === 'public-preview' || entry.availability === 'public-release',
      tags: [entry.id, entry.name.toLowerCase(), entry.division.toLowerCase(), entry.category],
    });
  }

  return result;
}

export const CANONICAL_ENTITIES = buildCanonicalEntities();

/** Derived release metadata from products.ts */
export const CANONICAL_RELEASES: CanonicalReleaseMetadata[] = products
  .filter((p): p is typeof p & { downloadUrl: string; version: string } => Boolean(p.downloadUrl && p.version && !p.comingSoon))
  .map((p) => ({
    productId: p.slug,
    name: p.name,
    version: p.version,
    status: p.status,
    platform: p.platform,
    downloadUrl: p.downloadUrl,
    docsUrl: p.docsUrl,
    releaseNotesUrl: p.releaseNotesUrl
  }));

/** Lookup an entity by its stable canonical ID. */
export function getCanonicalEntity(id: string): CanonicalEntity | undefined {
  return CANONICAL_ENTITIES.find((e) => e.id === id);
}

/**
 * Returns a complete, deterministic, JSON-serializable representation of all
 * public canonical knowledge.
 */
export function getCanonicalKnowledgeManifest() {
  return {
    schemaVersion: '1.0.0',
    entities: CANONICAL_ENTITIES.map((e) => ({
      id: e.id,
      kind: e.kind,
      name: e.name,
      status: e.status ?? null,
      route: e.route ?? null,
      downloadable: e.downloadable,
      releaseVersion: e.releaseVersion ?? null,
      downloadRoute: e.downloadRoute ?? null
    })),
    releases: CANONICAL_RELEASES.map((r) => ({
      productId: r.productId,
      name: r.name,
      version: r.version,
      status: r.status,
      downloadUrl: r.downloadUrl
    })),
    projects: projects.map((p) => ({
      id: p.id,
      slug: p.slug,
      name: p.name,
      status: p.status,
      category: p.category,
      route: `/projects/${p.slug}`,
      githubUrl: p.githubUrl ?? null,
      websiteUrl: p.websiteUrl ?? null,
      documentationUrl: p.documentationUrl ?? null
    })),
    products: products.map((p) => ({
      slug: p.slug,
      name: p.name,
      version: p.version ?? null,
      status: p.status,
      pricingModel: p.pricingModel,
      downloadUrl: p.downloadUrl ?? null,
      docsUrl: p.docsUrl ?? null,
      projectSlug: p.projectSlug ?? null
    })),
    statuses: Object.entries(statusMeta).map(([status, meta]) => ({
      status,
      short: meta.short,
      description: meta.description
    })),
    routes: [...CANONICAL_INTERNAL_ROUTES],
    relations: canonicalRelations.map((r) => ({
      subject: r.subject,
      predicate: r.predicate,
      object: r.object
    })),
    deniedRelations: deniedRelations.map((d) => ({
      subject: d.subject,
      predicate: d.predicate,
      object: d.object,
      reason: d.reason
    }))
  };
}

/**
 * Computes a deterministic, 16-character SHA-256 hex digest representing the
 * exact state of public canonical knowledge.
 */
let cachedKnowledgeVersion: string | null = null;

export function getCanonicalKnowledgeVersion(): string {
  if (cachedKnowledgeVersion) return cachedKnowledgeVersion;
  const manifest = getCanonicalKnowledgeManifest();
  const serialized = JSON.stringify(manifest);
  cachedKnowledgeVersion = sha256(serialized).slice(0, 16);
  return cachedKnowledgeVersion;
}

/** Reset cached knowledge version (used in tests that inject mutations). */
export function resetKnowledgeVersionCache(): void {
  cachedKnowledgeVersion = null;
}
