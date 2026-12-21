import {
  defaultAccessibilitySettings,
  SaveManager,
  type AccessibilitySettings,
  type StorageLike,
  type VersionedSave,
} from '@fds/arcade-sdk';
import type { ArenaId, FightingStyleId } from './constants';
import type { RagdollCareerStats, RagdollRunSummary } from './achievements';

export const RAGDOLL_SAVE_KEY = 'fds:ragdoll-rampage:save:v1';

export interface RagdollSaveData extends VersionedSave {
  settings: AccessibilitySettings;
  selectedStyle: FightingStyleId;
  selectedArena: ArenaId;
  bestScore: number;
  unlockedAchievements: string[];
  career: RagdollCareerStats;
}

export function createDefaultRagdollSave(): RagdollSaveData {
  return {
    schemaVersion: 1,
    updatedAt: new Date().toISOString(),
    settings: defaultAccessibilitySettings(),
    selectedStyle: 'brawler',
    selectedArena: 'scrapyard',
    bestScore: 0,
    unlockedAchievements: [],
    career: {
      runs: 0,
      bestScore: 0,
      bestWave: 1,
      totalKos: 0,
      totalVehicleKos: 0,
      totalHazardKos: 0,
      totalPropsSmashed: 0,
    },
  };
}

function n0(v: unknown, fallback = 0): number {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : fallback;
}

export function normalizeRagdollSave(raw: unknown): RagdollSaveData {
  const base = createDefaultRagdollSave();
  if (typeof raw !== 'object' || raw === null) return base;
  const o = raw as Record<string, unknown>;
  const rs = typeof o.settings === 'object' && o.settings !== null ? (o.settings as Record<string, unknown>) : {};
  const rc = typeof o.career === 'object' && o.career !== null ? (o.career as Record<string, unknown>) : {};
  const validStyles: FightingStyleId[] = ['brawler', 'marksman', 'road-warrior'];
  const validArenas: ArenaId[] = ['scrapyard', 'foundry-bridge', 'pit-crucible'];
  return {
    schemaVersion: 1,
    updatedAt: typeof o.updatedAt === 'string' ? o.updatedAt : base.updatedAt,
    settings: {
      muted: typeof rs.muted === 'boolean' ? rs.muted : base.settings.muted,
      volume: typeof rs.volume === 'number' && Number.isFinite(rs.volume) ? Math.max(0, Math.min(1, rs.volume)) : base.settings.volume,
      highContrast: typeof rs.highContrast === 'boolean' ? rs.highContrast : base.settings.highContrast,
      reduceMotion: typeof rs.reduceMotion === 'boolean' ? rs.reduceMotion : base.settings.reduceMotion,
      visualCaptions: typeof rs.visualCaptions === 'boolean' ? rs.visualCaptions : base.settings.visualCaptions,
    },
    selectedStyle: validStyles.includes(o.selectedStyle as FightingStyleId) ? (o.selectedStyle as FightingStyleId) : 'brawler',
    selectedArena: validArenas.includes(o.selectedArena as ArenaId) ? (o.selectedArena as ArenaId) : 'scrapyard',
    bestScore: n0(o.bestScore),
    unlockedAchievements: Array.isArray(o.unlockedAchievements)
      ? Array.from(new Set(o.unlockedAchievements.filter((x): x is string => typeof x === 'string')))
      : [],
    career: {
      runs: n0(rc.runs),
      bestScore: n0(rc.bestScore),
      bestWave: Math.max(1, n0(rc.bestWave, 1)),
      totalKos: n0(rc.totalKos),
      totalVehicleKos: n0(rc.totalVehicleKos),
      totalHazardKos: n0(rc.totalHazardKos),
      totalPropsSmashed: n0(rc.totalPropsSmashed),
    },
  };
}

export function createRagdollSaveManager(storage?: StorageLike | null): SaveManager<RagdollSaveData> {
  return new SaveManager({
    storageKey: RAGDOLL_SAVE_KEY,
    currentVersion: 1,
    createDefault: createDefaultRagdollSave,
    normalize: normalizeRagdollSave,
    storage,
  });
}

export function applyRagdollRunToSave(save: RagdollSaveData, run: RagdollRunSummary): { next: RagdollSaveData; isNewBest: boolean } {
  const next = structuredClone(save);
  const isNewBest = run.score > next.bestScore;
  next.bestScore = Math.max(next.bestScore, run.score);
  next.career.runs += 1;
  next.career.bestScore = Math.max(next.career.bestScore, run.score);
  next.career.bestWave = Math.max(next.career.bestWave, run.wave);
  next.career.totalKos += run.kos;
  next.career.totalVehicleKos += run.vehicleKos;
  next.career.totalHazardKos += run.hazardKos;
  next.career.totalPropsSmashed += run.propsSmashed;
  return { next, isNewBest };
}
