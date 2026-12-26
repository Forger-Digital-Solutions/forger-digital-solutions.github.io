/**
 * Canonical internal routes accepted by Kayla's action validator.
 *
 * Kept in a zero-dependency module so client bundles (KaylaCopilot.ts ->
 * actions.ts -> action-validator.ts) only pull in this route list and never
 * drag server-only canonical entity catalogs or historical project records
 * into browser JavaScript.
 *
 * Retired legacy product notices (/projects/codeforge, /projects/forge-control,
 * /projects/dead-trails-west, /projects/kayla-ai-publisher, /projects/we-the-people,
 * /projects/farmstand-finder) and redirected legacy routes (/lab) are deliberately
 * excluded so Kayla never emits or validates actions pointing to retired pages.
 */
export const CANONICAL_INTERNAL_ROUTES = [
  '/',
  '/models',
  '/models/alexandrite',
  '/models/hackmanite',
  '/models/hackmanite/prime',
  '/models/hackmanite/reasoning',
  '/model-cards',
  '/evaluations',
  '/products',
  '/products/jaspilite',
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
  '/studio/devils-country',
  '/studio/productions',
  '/arcade',
  '/arcade/buck-run',
  '/arcade/jungle-swing',
  '/arcade/territory-rush',
  '/arcade/ragdoll-rampage',
  '/company',
  '/partners',
  '/press',
  '/contact',
  '/trust',
  '/news',
  '/projects',
  '/projects/forgerems',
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
