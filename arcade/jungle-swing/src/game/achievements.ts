import { AchievementService, type AchievementDef } from '@fds/arcade-sdk';

export interface JungleRunSummary {
  score: number;
  bananas: number;
  distanceM: number;
  maxSwingChain: number;
  vinesGrabbed: number;
  courseCleared: boolean;
  durationSec: number;
}

export interface JungleCareerStats {
  runs: number;
  bestScore: number;
  bestDistanceM: number;
  bestSwingChain: number;
  totalBananas: number;
  coursesCleared: number;
}

export interface JungleAchievementCtx {
  run: JungleRunSummary;
  career: JungleCareerStats;
}

export const JUNGLE_ACHIEVEMENTS: readonly AchievementDef<JungleAchievementCtx>[] = [
  { id: 'js-first-vine', title: 'Vine Rookie', description: 'Grab and launch off your first jungle vine.', tier: 'bronze', check: (c) => c.run.vinesGrabbed >= 1 },
  { id: 'js-chain-3', title: 'Canopy Acrobat', description: 'Chain 3 consecutive swing-to-swing vine transfers.', tier: 'silver', check: (c) => c.run.maxSwingChain >= 3 || c.career.bestSwingChain >= 3 },
  { id: 'js-bananas-40', title: 'Golden Harvest', description: 'Collect 40 bananas in a single run.', tier: 'bronze', check: (c) => c.run.bananas >= 40 },
  { id: 'js-temple', title: 'Sun Temple Champion', description: 'Reach the Sun Temple Finish Arch.', tier: 'gold', check: (c) => c.run.courseCleared || c.career.coursesCleared >= 1 },
  { id: 'js-hoard-150', title: 'Canopy Collector', description: 'Collect 150 bananas across your career.', tier: 'silver', check: (c) => c.career.totalBananas >= 150 },
];

export function createJungleAchievements(): AchievementService<JungleAchievementCtx> {
  return new AchievementService(JUNGLE_ACHIEVEMENTS);
}
