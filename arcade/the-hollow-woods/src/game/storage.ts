import {
  defaultAccessibilitySettings,
  SaveManager,
  type AccessibilitySettings,
  type StorageLike,
  type VersionedSave,
} from '@fds/arcade-sdk';
import { ALL_THREAT_IDS, type ThreatId } from './constants';
import type { HollowCareerStats, HollowRunSummary } from './achievements';

export const HOLLOW_SAVE_KEY = 'fds:the-hollow-woods:save:v1';

export interface HollowSaveData extends VersionedSave {
  settings: AccessibilitySettings;
  bestScore: number;
  dailyBest: Record<string, number>;
  unlockedAchievements: string[];
  career: HollowCareerStats;
}

export function createDefaultHollowSave(): HollowSaveData {
  return {
    schemaVersion: 1,
    updatedAt: new Date().toISOString(),
    settings: defaultAccessibilitySettings(),
    bestScore: 0,
    dailyBest: {},
    unlockedAchievements: [],
    career: {
      runs: 0,
      victories: 0,
      bestScore: 0,
      threatsIdentified: [],
      totalCluesFound: 0,
    },
  };
}

function n0(v: unknown): number {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0;
}

export function normalizeHollowSave(raw: unknown): HollowSaveData {
  const base = createDefaultHollowSave();
  if (typeof raw !== 'object' || raw === null) return base;
  const o = raw as Record<string, unknown>;
  const rs = typeof o.settings === 'object' && o.settings !== null ? (o.settings as Record<string, unknown>) : {};
  const rc = typeof o.career === 'object' && o.career !== null ? (o.career as Record<string, unknown>) : {};
  const rd = typeof o.dailyBest === 'object' && o.dailyBest !== null ? (o.dailyBest as Record<string, unknown>) : {};
  const dailyBest: Record<string, number> = {};
  for (const [k, v] of Object.entries(rd)) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(k)) dailyBest[k] = n0(v);
  }
  const threats = Array.isArray(rc.threatsIdentified)
    ? Array.from(new Set(rc.threatsIdentified.filter((t): t is ThreatId => ALL_THREAT_IDS.includes(t as ThreatId))))
    : [];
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
    dailyBest,
    unlockedAchievements: Array.isArray(o.unlockedAchievements)
      ? Array.from(new Set(o.unlockedAchievements.filter((x): x is string => typeof x === 'string')))
      : [],
    career: {
      runs: n0(rc.runs),
      victories: n0(rc.victories),
      bestScore: n0(rc.bestScore),
      threatsIdentified: threats,
      totalCluesFound: n0(rc.totalCluesFound),
    },
  };
}

export function createHollowSaveManager(storage?: StorageLike | null): SaveManager<HollowSaveData> {
  return new SaveManager({
    storageKey: HOLLOW_SAVE_KEY,
    currentVersion: 1,
    createDefault: createDefaultHollowSave,
    normalize: normalizeHollowSave,
    storage,
  });
}

export function applyHollowRunToSave(
  save: HollowSaveData,
  run: HollowRunSummary,
  dailyDateKey?: string,
): { next: HollowSaveData; isNewBest: boolean } {
  const next = structuredClone(save);
  const isNewBest = run.score > next.bestScore;
  next.bestScore = Math.max(next.bestScore, run.score);
  if (dailyDateKey) {
    next.dailyBest[dailyDateKey] = Math.max(next.dailyBest[dailyDateKey] ?? 0, run.score);
  }
  next.career.runs += 1;
  if (run.victory) next.career.victories += 1;
  next.career.bestScore = Math.max(next.career.bestScore, run.score);
  next.career.totalCluesFound += run.cluesFound;
  if (run.correctDeduction && !next.career.threatsIdentified.includes(run.threat)) {
    next.career.threatsIdentified.push(run.threat);
  }
  return { next, isNewBest };
}
