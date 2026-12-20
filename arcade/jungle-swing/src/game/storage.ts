import {
  defaultAccessibilitySettings,
  SaveManager,
  type AccessibilitySettings,
  type StorageLike,
  type VersionedSave,
} from '@fds/arcade-sdk';
import type { JungleCareerStats, JungleRunSummary } from './achievements';

export const JUNGLE_SAVE_KEY = 'fds:jungle-swing:save:v1';

export interface JungleSaveData extends VersionedSave {
  settings: AccessibilitySettings;
  bestScore: number;
  unlockedAchievements: string[];
  career: JungleCareerStats;
}

export function createDefaultJungleSave(): JungleSaveData {
  return {
    schemaVersion: 1,
    updatedAt: new Date().toISOString(),
    settings: defaultAccessibilitySettings(),
    bestScore: 0,
    unlockedAchievements: [],
    career: {
      runs: 0,
      bestScore: 0,
      bestDistanceM: 0,
      bestSwingChain: 0,
      totalBananas: 0,
      coursesCleared: 0,
    },
  };
}

function n0(v: unknown): number {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0;
}

export function normalizeJungleSave(raw: unknown): JungleSaveData {
  const base = createDefaultJungleSave();
  if (typeof raw !== 'object' || raw === null) return base;
  const o = raw as Record<string, unknown>;
  const rs = typeof o.settings === 'object' && o.settings !== null ? (o.settings as Record<string, unknown>) : {};
  const rc = typeof o.career === 'object' && o.career !== null ? (o.career as Record<string, unknown>) : {};
  return {
    schemaVersion: 1,
    updatedAt: typeof o.updatedAt === 'string' ? o.updatedAt : base.updatedAt,
    settings: {
      muted: typeof rs.muted === 'boolean' ? rs.muted : base.settings.muted,
      volume: typeof rs.volume === 'number' && Number.isFinite(rs.volume) ? Math.max(0, Math.min(1, rs.volume)) : base.settings.volume,
      highContrast: typeof rs.highContrast === 'boolean' ? rs.highContrast : base.settings.highContrast,
      reduceMotion: typeof rs.reduceMotion === 'boolean' ? rs.reduceMotion : base.settings.reduceMotion,
      visualCaptions: typeof rs.visualCaptions === 'boolean' ? rs.visualCaptions : true,
    },
    bestScore: n0(o.bestScore),
    unlockedAchievements: Array.isArray(o.unlockedAchievements)
      ? Array.from(new Set(o.unlockedAchievements.filter((x): x is string => typeof x === 'string')))
      : [],
    career: {
      runs: n0(rc.runs),
      bestScore: n0(rc.bestScore),
      bestDistanceM: n0(rc.bestDistanceM),
      bestSwingChain: n0(rc.bestSwingChain),
      totalBananas: n0(rc.totalBananas),
      coursesCleared: n0(rc.coursesCleared),
    },
  };
}

export function createJungleSaveManager(storage?: StorageLike | null): SaveManager<JungleSaveData> {
  return new SaveManager({
    storageKey: JUNGLE_SAVE_KEY,
    currentVersion: 1,
    createDefault: createDefaultJungleSave,
    normalize: normalizeJungleSave,
    storage,
  });
}

export function applyJungleRunToSave(save: JungleSaveData, run: JungleRunSummary): { next: JungleSaveData; isNewBest: boolean } {
  const next = structuredClone(save);
  const isNewBest = run.score > next.bestScore;
  next.bestScore = Math.max(next.bestScore, run.score);
  next.career.runs += 1;
  next.career.bestScore = Math.max(next.career.bestScore, run.score);
  next.career.bestDistanceM = Math.max(next.career.bestDistanceM, run.distanceM);
  next.career.bestSwingChain = Math.max(next.career.bestSwingChain, run.maxSwingChain);
  next.career.totalBananas += run.bananas;
  if (run.courseCleared) next.career.coursesCleared += 1;
  return { next, isNewBest };
}
