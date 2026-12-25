import { forgeremsVersion, forgeremsPlatforms, hasLinuxBuild } from './forgerems-release';
import type { ProjectImage } from '../types';
import { visualAssets } from './visuals';
import { manifestById, canonicalStatusLabels, type CanonicalStatus } from './manifest';

export type ProductPricingModel = 'released' | 'free' | 'paid' | 'donation' | 'coming-soon' | 'private-beta' | 'public-beta' | 'unavailable';

export type ProductVisual = ProjectImage & { state: 'release' | 'development' | 'research' | 'conceptual' };

export interface Product {
  name: string;
  slug: string;
  tagline: string;
  description: string;
  category: string;
  platform: string[];
  status: ProductPricingModel;
  version?: string;
  price?: string;
  pricingModel: ProductPricingModel;
  icon?: string;
  image?: string;
  gallery?: string[];
  visual?: ProductVisual;
  projectSlug?: string;
  downloadUrl?: string;
  distributionPaused?: boolean;
  distributionNotice?: string;
  upgradeUrl?: string;
  purchaseUrl?: string;
  docsUrl?: string;
  releaseNotesUrl?: string;
  featured?: boolean;
  comingSoon?: boolean;
  videoUrl?: string;
  /** Locally hosted poster frame shown before the visitor opts into the embed. */
  videoPoster?: string;
}

/**
 * Shelf products are derived from the canonical product manifest so names,
 * versions, taglines, and download routes can never drift between pages.
 */
const productPricingByStatus: Record<CanonicalStatus, ProductPricingModel> = {
  'public-release': 'released',
  'public-preview': 'public-beta',
  'active-development': 'coming-soon',
  'active-ai-research': 'unavailable',
  'private-development': 'private-beta',
  concept: 'coming-soon',
};

const buildProduct = (
  id: string,
  { description, platform, ...overrides }: Partial<Product> & { description: string; platform: string[] }
): Product => {
  const entry = manifestById[id];
  if (!entry) throw new Error(`manifest entry missing for product: ${id}`);
  return {
    name: entry.name,
    slug: entry.id,
    tagline: entry.tagline,
    description,
    category: entry.category,
    platform,
    status: productPricingByStatus[entry.canonicalStatus],
    version: entry.version,
    pricingModel: 'free',
    projectSlug: entry.projectUrl?.replace('/projects/', ''),
    downloadUrl: entry.distributionPaused ? undefined : entry.releaseUrl,
    distributionPaused: entry.distributionPaused,
    distributionNotice: entry.distributionNotice,
    docsUrl: entry.docsUrl,
    featured: false,
    comingSoon: false,
    ...overrides,
  };
};

// NOTE: the CodeForge record below is retained ONLY as a retired-legacy canonical
// record (Kayla's verifier uses it to answer retired-product questions truthfully).
// It is not featured, offers no download or upgrade path, and is never rendered
// on public product shelves (forged.astro filters by ACTIVE_SHELF_SLUGS).
export const products: Product[] = [
  buildProduct('codeforge', {
    description:
      'CodeForge inspects repositories, plans engineering work, edits code through controlled tools, runs checks, and reviews the result. Dynamic routing selects only verified zero-cost cloud models, and ForgeZero fails closed instead of silently falling back to paid or local-model inference.',
    platform: ['Windows', 'CLI', 'VS Code'],
    releaseNotesUrl: 'https://github.com/Forger-Digital-Solutions/CodeForge',
    visual: visualAssets.codeforgeWorkspace,
    featured: false,
  }),
  buildProduct('forgerems', {
    description:
      `Forger Engineering Maintenance Suite brings USB toolkit creation, drive validation, USB and port intelligence, system information, driver guidance, and local-first diagnostics into one ${forgeremsPlatforms} technician application.`,
    platform: hasLinuxBuild ? ['Windows', 'Linux'] : ['Windows'],
    downloadUrl: `https://github.com/Forger-Digital-Solutions/ForgerEMS/releases/tag/${forgeremsVersion}`,
    releaseNotesUrl: `https://github.com/Forger-Digital-Solutions/ForgerEMS/releases/tag/${forgeremsVersion}`,
    docsUrl: 'https://github.com/Forger-Digital-Solutions/ForgerEMS#readme',
    videoUrl: 'https://www.youtube-nocookie.com/embed/ILKWS2dNIrg',
    videoPoster: '/images/forgerems/forgerems-preview-poster.jpg',
    featured: true,
  }),
];

export const statusLabels = canonicalStatusLabels;

export const featuredProducts = products.filter((p) => p.featured);
