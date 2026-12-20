import { AchievementService, type AchievementDef } from '@fds/arcade-sdk';

export interface TerritoryRunSummary {
  score: number;
  mode: 'endless' | 'daily';
  captures: number;
  squareCaptures: number;
  blastCaptures: number;
  maxBlastBatch: number;
  maxChain: number;
  largestArea: number;
  highestTier: number;
  hazardsDestroyed: number;
  durationSec: number;
}

export interface TerritoryCareerStats {
  runs: number;
  dailyRuns: number;
  bestScore: number;
  totalCaptures: number;
  totalSquareCaptures: number;
  totalBlastCaptures: number;
  totalHazardsDestroyed: number;
  bestChain: number;
}

export interface TerritoryAchievementCtx {
  run: TerritoryRunSummary;
  career: TerritoryCareerStats;
}

export const TERRITORY_ACHIEVEMENTS: readonly AchievementDef<TerritoryAchievementCtx>[] = [
  {
    id: 'tr-first-lock',
    title: 'First Circuit',
    description: 'Complete your first territory capture.',
    tier: 'bronze',
    check: (c) => c.run.captures >= 1 || c.career.totalCaptures >= 1,
  },
  {
    id: 'tr-square-architect',
    title: 'Clean Architect',
    description: 'Trigger a precision Square Capture (2.5x).',
    tier: 'bronze',
    check: (c) => c.run.squareCaptures >= 1 || c.career.totalSquareCaptures >= 1,
  },
  {
    id: 'tr-demolitionist',
    title: 'Circuit Breaker',
    description: 'Enclose and destroy a hazard with a Blast Capture.',
    tier: 'bronze',
    check: (c) => c.run.blastCaptures >= 1 || c.career.totalBlastCaptures >= 1,
  },
  {
    id: 'tr-triple-blast',
    title: 'EMP Sweep',
    description: 'Destroy 3 or more hazards inside a single Blast Capture.',
    tier: 'gold',
    check: (c) => c.run.maxBlastBatch >= 3,
  },
  {
    id: 'tr-chain-master',
    title: 'Chain Overlord',
    description: 'Reach a 5x Chain Capture multiplier in one run.',
    tier: 'silver',
    check: (c) => c.run.maxChain >= 5 || c.career.bestChain >= 5,
  },
  {
    id: 'tr-big-sweep',
    title: 'Mega Sector',
    description: 'Bank a single polygon larger than 28,000 px².',
    tier: 'silver',
    check: (c) => c.run.largestArea >= 28000,
  },
  {
    id: 'tr-overdrive',
    title: 'Overdrive Pilot',
    description: 'Reach Difficulty Tier 3 (Overdrive) in a single run.',
    tier: 'silver',
    check: (c) => c.run.highestTier >= 3,
  },
  {
    id: 'tr-apex',
    title: 'Apex Singularity',
    description: 'Survive into Difficulty Tier 4 (18,000+ pts).',
    tier: 'gold',
    check: (c) => c.run.highestTier >= 4 || c.career.bestScore >= 18000,
  },
  {
    id: 'tr-daily-runner',
    title: 'Daily Operator',
    description: 'Complete a deterministic Daily Challenge run.',
    tier: 'bronze',
    check: (c) => c.run.mode === 'daily' || c.career.dailyRuns >= 1,
  },
  {
    id: 'tr-veteran',
    title: 'Grid Veteran',
    description: 'Complete 50 lifetime territory captures.',
    tier: 'gold',
    check: (c) => c.career.totalCaptures >= 50,
  },
];

export function createTerritoryAchievements(): AchievementService<TerritoryAchievementCtx> {
  return new AchievementService(TERRITORY_ACHIEVEMENTS);
}
