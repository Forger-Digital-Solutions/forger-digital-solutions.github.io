import type { KaylaProductRelationship } from './types';

export const productRelationships: KaylaProductRelationship[] = [
  {
    from: 'forgerems',
    to: 'forged',
    relation: 'publishedThrough',
    description: 'ForgerEMS is listed through Forged and Downloads, with Windows packages and verified SHA-256 digests sourced from GitHub Releases.'
  },
  {
    from: 'studio-intelligence-hub',
    to: 'project-forge',
    relation: 'supports',
    description: 'FDS Studio Intelligence Hub pilots are powered by Project Forge structured knowledge graphs and evaluation methodology.'
  },
  {
    from: 'jaspilite',
    to: 'alexandrite',
    relation: 'companionTo',
    description: 'Jaspilite is FDS’s autonomous software engineering workbench (Auto, Meld, Solo modes) using local models, customer-provided API keys, and verified provider integrations alongside FDS’s long-horizon Alexandrite research direction.'
  },
  {
    from: 'battleverse',
    to: 'cinnabar',
    relation: 'companionTo',
    description: 'Forge BattleVerse (Arena and Creator Studio) pairs structured fictional combat simulation with Cinnabar’s anime, manga, and visual storytelling research direction.'
  },
  {
    from: 'forgeurworld',
    to: 'hackmanite',
    relation: 'companionTo',
    description: 'ForgeUrWorld Roblox Plugin focuses on Roblox Studio worldbuilding workflows while Hackmanite targets specialized game-development intelligence.'
  }
];

export function getRelationshipsForApp(appId: string): KaylaProductRelationship[] {
  return productRelationships.filter(r => r.from === appId || r.to === appId);
}
