import { AchievementService, type AchievementDef } from '@fds/arcade-sdk';
import type { ThreatId } from './constants';

export interface HollowRunSummary {
  score: number;
  survivedNights: number;
  cluesFound: number;
  correctDeduction: boolean;
  victory: boolean;
  threat: ThreatId;
  itemsCrafted: number;
  mutedPlay: boolean;
  durationSec: number;
}

export interface HollowCareerStats {
  runs: number;
  victories: number;
  bestScore: number;
  threatsIdentified: ThreatId[];
  totalCluesFound: number;
}

export interface HollowAchievementCtx {
  run: HollowRunSummary;
  career: HollowCareerStats;
}

export const HOLLOW_ACHIEVEMENTS: readonly AchievementDef<HollowAchievementCtx>[] = [
  { id: 'hw-first-clue', title: 'Field Investigator', description: 'Uncover your first supernatural clue in the woods.', tier: 'bronze', check: (c) => c.run.cluesFound >= 1 || c.career.totalCluesFound >= 1 },
  { id: 'hw-night-1', title: 'First Dawn', description: 'Survive your first full night in The Hollow Woods.', tier: 'bronze', check: (c) => c.run.survivedNights >= 1 },
  { id: 'hw-deduced', title: 'True Deduction', description: 'Correctly identify the hidden forest threat in your Journal.', tier: 'silver', check: (c) => c.run.correctDeduction },
  { id: 'hw-craftsman', title: 'Woodland Prepper', description: 'Craft at least 2 survival tools in a single run.', tier: 'bronze', check: (c) => c.run.itemsCrafted >= 2 },
  { id: 'hw-all-three', title: 'Cryptid Archivist', description: 'Correctly identify all 3 threats across runs.', tier: 'gold', check: (c) => c.career.threatsIdentified.length >= 3 },
  { id: 'hw-victory', title: 'Out of the Hollow', description: 'Survive 3 nights and escape with a confirmed deduction.', tier: 'gold', check: (c) => c.run.victory || c.career.victories >= 1 },
];

export function createHollowAchievements(): AchievementService<HollowAchievementCtx> {
  return new AchievementService(HOLLOW_ACHIEVEMENTS);
}
