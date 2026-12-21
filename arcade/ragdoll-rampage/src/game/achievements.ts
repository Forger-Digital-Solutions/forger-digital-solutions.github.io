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
  { id: 'rr-roadkill', title: 'Iron Hog Express', description: 'Knock out an opponent using the armored buggy.', tier: 'bronze', check: (c) => c.run.vehicleKos >= 1 || c.career.totalVehicleKos >= 1 },
  { id: 'rr-environmental', title: 'OSHA Violation', description: 'Send a foe into a spinning saw or explosive barrel.', tier: 'silver', check: (c) => c.run.hazardKos >= 1 || c.career.totalHazardKos >= 1 },
  { id: 'rr-demolition', title: 'Structural Failure', description: 'Collapse a steel catwalk during combat.', tier: 'bronze', check: (c) => c.run.catwalksCollapsed >= 1 },
  { id: 'rr-grapple', title: 'Heavy Lifter', description: 'Hurl a crate or enemy with a Brawler grapple throw.', tier: 'bronze', check: (c) => c.run.grappleThrows >= 1 },
  { id: 'rr-wave-3', title: 'Arena Regular', description: 'Survive to Wave 3 in Arena Survival.', tier: 'silver', check: (c) => c.run.wave >= 3 || c.career.bestWave >= 3 },
  { id: 'rr-wave-5', title: 'Pit Champion', description: 'Reach Wave 5 against escalating AI styles.', tier: 'gold', check: (c) => c.run.wave >= 5 || c.career.bestWave >= 5 },
  { id: 'rr-wrecker', title: 'Scrap Wrecker', description: 'Smash 25 destructible props across your career.', tier: 'silver', check: (c) => c.career.totalPropsSmashed >= 25 },
];

export function createRagdollAchievements(): AchievementService<RagdollAchievementCtx> {
  return new AchievementService(RAGDOLL_ACHIEVEMENTS);
}
