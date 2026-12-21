import {
  defaultAccessibilitySettings,
  SaveManager,
  type AccessibilitySettings,
  type StorageLike,
  type VersionedSave,
} from '@fds/arcade-sdk';
import type { TerritoryCareerStats, TerritoryRunSummary } from './achievements';

export const TERRITORY_SAVE_KEY = 'fds:territory-rush:save:v1';

export interface TerritorySaveData extends VersionedSave {
  settings: AccessibilitySettings;
  tutorialSeen: boolean;
  endlessBest: number;
  dailyBest: Record<string, number>;
  unlockedAchievements: string[];
  career: TerritoryCareerStats;
}

export function createDefaultTerritorySave(): TerritorySaveData {
  return {
    schemaVersion: 1,
    updatedAt: new Date().toISOString(),
    settings: defaultAccessibilitySettings(),
    tutorialSeen: false,
    endlessBest: 0,
    dailyBest: {},
    unlockedAchievements: [],
    career: {
      runs: 0,
      dailyRuns: 0,
      bestScore: 0,
      totalCaptures: 0,
      totalSquareCaptures: 0,
      totalBlastCaptures: 0,
      totalHazardsDestroyed: 0,
      bestChain: 0,
    },
  };
}

function posInt(v: unknown): number {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0;
}

export function normalizeTerritorySave(raw: unknown): TerritorySaveData {
  const base = createDefaultTerritorySave();
  if (typeof raw !== 'object' || raw === null) return base;
  const o = raw as Record<string, unknown>;
  const rs = typeof o.settings === 'object' && o.settings !== null ? (o.settings as Record<string, unknown>) : {};
  const rc = typeof o.career === 'object' && o.career !== null ? (o.career as Record<string, unknown>) : {};
  const rd = typeof o.dailyBest === 'object' && o.dailyBest !== null ? (o.dailyBest as Record<string, unknown>) : {};
  const dailyBest: Record<string, number> = {};
  for (const [k, v] of Object.entries(rd)) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(k)) dailyBest[k] = posInt(v);
  }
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
    tutorialSeen: typeof o.tutorialSeen === 'boolean' ? o.tutorialSeen : false,
    endlessBest: posInt(o.endlessBest),
    dailyBest,
    unlockedAchievements: Array.isArray(o.unlockedAchievements)
      ? Array.from(new Set(o.unlockedAchievements.filter((x): x is string => typeof x === 'string')))
      : [],
    career: {
      runs: posInt(rc.runs),
      dailyRuns: posInt(rc.dailyRuns),
      bestScore: posInt(rc.bestScore),
      totalCaptures: posInt(rc.totalCaptures),
      totalSquareCaptures: posInt(rc.totalSquareCaptures),
      totalBlastCaptures: posInt(rc.totalBlastCaptures),
      totalHazardsDestroyed: posInt(rc.totalHazardsDestroyed),
      bestChain: posInt(rc.bestChain),
    },
  };
}

export function createTerritorySaveManager(storage?: StorageLike | null): SaveManager<TerritorySaveData> {
  return new SaveManager({
    storageKey: TERRITORY_SAVE_KEY,
    currentVersion: 1,
    createDefault: createDefaultTerritorySave,
    normalize: normalizeTerritorySave,
    storage,
  });
}

export function applyRunToSave(
  save: TerritorySaveData,
  run: TerritoryRunSummary,
  dailyDateKey?: string,
): { next: TerritorySaveData; isNewBest: boolean } {
  const next: TerritorySaveData = structuredClone(save);
  let isNewBest = false;
  if (run.mode === 'daily' && dailyDateKey) {
    const prev = next.dailyBest[dailyDateKey] ?? 0;
    isNewBest = run.score > prev;
    next.dailyBest[dailyDateKey] = Math.max(prev, run.score);
    next.career.dailyRuns += 1;
  } else {
    isNewBest = run.score > next.endlessBest;
    next.endlessBest = Math.max(next.endlessBest, run.score);
  }
  next.career.runs += 1;
  next.career.bestScore = Math.max(next.career.bestScore, run.score);
  next.career.totalCaptures += run.captures;
  next.career.totalSquareCaptures += run.squareCaptures;
  next.career.totalBlastCaptures += run.blastCaptures;
  next.career.totalHazardsDestroyed += run.hazardsDestroyed;
  next.career.bestChain = Math.max(next.career.bestChain, run.maxChain);
  return { next, isNewBest };
}
