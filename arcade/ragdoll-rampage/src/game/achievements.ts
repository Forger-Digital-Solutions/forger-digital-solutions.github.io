import { AchievementService, type AchievementDef } from '@fds/arcade-sdk';
import type { FightingStyleId } from './constants';

export interface RagdollRunSummary {
  score: number;
  wave: number;
  kos: number;
  style: FightingStyleId;
  vehicleKos: number;
  hazardKos: number;
  propsSmashed: number;
  catwalksCollapsed: number;
  grappleThrows: number;
  parriesLanded?: number;
  maxCombo?: number;
  victory?: boolean;
  durationSec: number;
}

export interface RagdollCareerStats {
  runs: number;
  bestScore: number;
  bestWave: number;
  totalKos: number;
  totalVehicleKos: number;
  totalHazardKos: number;
  totalPropsSmashed: number;
}

export interface RagdollAchievementCtx {
  run: RagdollRunSummary;
  career: RagdollCareerStats;
}

export const RAGDOLL_ACHIEVEMENTS: readonly AchievementDef<RagdollAchievementCtx>[] = [
  { id: 'rr-first-ko', title: 'Scrapyard Scrapper', description: 'Score your first physics KO.', tier: 'bronze', check: (c) => c.run.kos >= 1 || c.career.totalKos >= 1 },
  { id: 'rr-roadkill', title: 'Iron Guard', description: 'Land a timed Perfect Parry to stagger a rival.', tier: 'bronze', check: (c) => (c.run.parriesLanded ?? 0) >= 1 },
  { id: 'rr-environmental', title: 'Ring-Out Ruler', description: 'Launch a rival clean off the foundry deck for a Ring-Out KO.', tier: 'silver', check: (c) => c.run.hazardKos >= 1 || c.career.totalHazardKos >= 1 },
  { id: 'rr-demolition', title: 'Combo Crusher', description: 'Chain a 3-hit melee combo in a single exchange.', tier: 'bronze', check: (c) => (c.run.maxCombo ?? 0) >= 3 },
  { id: 'rr-grapple', title: 'Heavy Lifter', description: 'Hurl a rival with a Power Throw (L).', tier: 'bronze', check: (c) => c.run.grappleThrows >= 1 },
  { id: 'rr-wave-3', title: 'Arena Regular', description: 'Reach Round 3 of the foundry tournament.', tier: 'silver', check: (c) => c.run.wave >= 3 || c.career.bestWave >= 3 },
  { id: 'rr-wave-5', title: 'Pit Champion', description: 'Defeat all 4 rivals to claim the Foundry Championship.', tier: 'gold', check: (c) => Boolean(c.run.victory) || c.run.kos >= 4 },
  { id: 'rr-wrecker', title: 'Scrap Wrecker', description: 'Smash 10 destructible foundry crates across your career.', tier: 'silver', check: (c) => c.career.totalPropsSmashed >= 10 || c.run.propsSmashed >= 4 },
];

export function createRagdollAchievements(): AchievementService<RagdollAchievementCtx> {
  return new AchievementService(RAGDOLL_ACHIEVEMENTS);
}
