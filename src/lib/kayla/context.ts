import type { KaylaPageContext } from '../../data/kayla/types';

/** Normalize Astro pathnames (which emit trailing slashes in static builds). */
function normalizePathname(pathname: string): string {
  if (!pathname || pathname === '/') return '/';
  const cleaned = pathname.split('?')[0].split('#')[0].replace(/\/+$/, '');
  return cleaned || '/';
}

const FLAGSHIP_ROUTE_ENTITY: Record<string, string> = {
  '/solutions/studio-intelligence-hub': 'studio-intelligence-hub',
  '/forgerems': 'forgerems',
  '/products/jaspilite': 'jaspilite',
  '/products/battleverse': 'battleverse',
  '/products/battleverse/arena': 'battleverse',
  '/products/battleverse/creator-studio': 'battleverse',
  '/products/forgeurworld': 'forgeurworld',
  '/models/hackmanite': 'hackmanite',
  '/models/hackmanite/prime': 'hackmanite',
  '/models/hackmanite/reasoning': 'hackmanite',
  '/models/alexandrite': 'alexandrite',
  '/models/cinnabar': 'cinnabar',
  '/models/cinnabar/oracle': 'cinnabar',
  '/research/project-forge': 'project-forge',
  '/studio/state-lines': 'state-lines',
  '/studio/devils-country': 'devils-country',
};

/**
 * Known `/projects/<slug>` page entities (active ForgerEMS plus retired deep links
 * retained for archival notice context). Kept inline so the browser KaylaCopilot
 * bundle never imports server-only entity/project catalogs.
 */
const KNOWN_PROJECT_SLUGS = new Set<string>([
  'forgerems',
  'codeforge',
  'forge-control',
  'dead-trails-west',
  'kayla-ai-publisher',
  'we-the-people',
  'farmstand-finder',
]);

export function getPageType(pathname: string): KaylaPageContext['pageType'] {
  const path = normalizePathname(pathname);
  if (path === '/') return 'home';
  if (path === '/projects') return 'projects';
  if (path.startsWith('/projects/') || FLAGSHIP_ROUTE_ENTITY[path]) return 'project';
  if (path === '/forged') return 'forged';
  if (path === '/downloads' || path === '/releases') return 'downloads';
  if (path === '/lab' || path === '/research/laboratory') return 'lab';
  if (path === '/notes' || path.startsWith('/notes/')) return 'notes';
  if (path === '/technology') return 'technology';
  if (path === '/about') return 'about';
  if (path === '/support/hardware') return 'hardware';
  if (path === '/support') return 'support';
  if (path === '/community-impact') return 'community';
  if (path === '/faq') return 'faq';
  if (path === '/privacy') return 'privacy';
  if (path === '/terms') return 'terms';
  return 'home';
}

export function getEntity(pathname: string): string | undefined {
  const path = normalizePathname(pathname);
  const flagship = FLAGSHIP_ROUTE_ENTITY[path];
  if (flagship) return flagship;
  if (path.startsWith('/projects/')) {
    const slug = path.replace('/projects/', '').split('/')[0];
    return slug && KNOWN_PROJECT_SLUGS.has(slug) ? slug : undefined;
  }
  if (path.startsWith('/notes/')) {
    return path.replace('/notes/', '').split('/')[0] || undefined;
  }
  return undefined;
}

export function buildPageContext(pathname: string): KaylaPageContext {
  const path = normalizePathname(pathname);
  return {
    route: path,
    pageType: getPageType(path),
    entity: getEntity(path)
  };
}
