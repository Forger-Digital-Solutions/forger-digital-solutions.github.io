import { BUCKS, evaluateAchievements, evaluateBucks, type BuckId } from './achievements';
import { GAME_VERSION } from './constants';
import type { RunStats } from './stats';

export const SAVE_KEY = 'buck-run:save:v1';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface Settings {
  muted: boolean;
  volume: number;
  reduceMotion: boolean;
}

export interface BestEntry {
  bestScore: number;
  bestDistanceM: number;
}

export interface CareerStats {
  runs: number;
  totalScore: number;
  bestScore: number;
  bestDistanceM: number;
  totalAcorns: number;
  totalBulletDodges: number;
  totalNearMisses: number;
  totalFeverActivations: number;
  totalDodges: number;
  totalDamageTaken: number;
  totalTimeSec: number;
  dailyRuns: number;
  totalRoadsCrossed: number;
  totalHighwaysCrossed: number;
  totalStreamsClean: number;
}

export interface SaveData {
  version: number;
  settings: Settings;
  selectedBuck: BuckId;
  unlockedBucks: BuckId[];
  unlockedAchievements: string[];
  classic: BestEntry;
  daily: Record<string, BestEntry>;
  career: CareerStats;
}

export interface LoadedSave {
  save: SaveData;
  persistent: boolean;
}

export interface RunRecordResult {
  save: SaveData;
  newBest: boolean;
  newDailyBest: boolean;
  newBucks: BuckId[];
  newAchievements: string[];
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

export function getBrowserStorage(): StorageLike | null {
  if (typeof window === 'undefined') return null;
  try {
    const storage = window.localStorage;
    const probe = '__buck_run_storage_probe__';
    storage.setItem(probe, '1');
    storage.removeItem(probe);
    return storage;
  } catch {
    return null;
  }
}

export function createCareerStats(): CareerStats {
  return {
    runs: 0,
    totalScore: 0,
    bestScore: 0,
    bestDistanceM: 0,
    totalAcorns: 0,
    totalBulletDodges: 0,
    totalNearMisses: 0,
    totalFeverActivations: 0,
    totalDodges: 0,
    totalDamageTaken: 0,
    totalTimeSec: 0,
    dailyRuns: 0,
    totalRoadsCrossed: 0,
    totalHighwaysCrossed: 0,
    totalStreamsClean: 0,
  };
}

export function createDefaultSave(reducedMotion = prefersReducedMotion()): SaveData {
  return {
    version: 1,
    settings: { muted: false, volume: 0.7, reduceMotion: reducedMotion },
    selectedBuck: 'classic',
    unlockedBucks: ['classic'],
    unlockedAchievements: [],
    classic: { bestScore: 0, bestDistanceM: 0 },
    daily: {},
    career: createCareerStats(),
  };
}

function asNumber(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : fallback;
}

function asStringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
}

function asBestEntry(value: unknown): BestEntry {
  const source = typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
  return {
    bestScore: Math.floor(asNumber(source.bestScore)),
    bestDistanceM: Math.floor(asNumber(source.bestDistanceM)),
  };
}

/** Merge unknown stored JSON into a valid save. Never throws. */
export function normalizeSave(raw: unknown): SaveData {
  const base = createDefaultSave();
  if (typeof raw !== 'object' || raw === null) return base;
  const source = raw as Record<string, unknown>;

  const rawSettings = typeof source.settings === 'object' && source.settings !== null ? (source.settings as Record<string, unknown>) : {};
  const settings: Settings = {
    muted: typeof rawSettings.muted === 'boolean' ? rawSettings.muted : base.settings.muted,
    volume:
      typeof rawSettings.volume === 'number' && Number.isFinite(rawSettings.volume)
        ? Math.max(0, Math.min(1, rawSettings.volume))
        : base.settings.volume,
    reduceMotion:
      typeof rawSettings.reduceMotion === 'boolean' ? rawSettings.reduceMotion : base.settings.reduceMotion,
  };

  const validBuckIds = new Set(BUCKS.map((buck) => buck.id));
  const unlockedBucks = Array.from(
    new Set<BuckId>([
      'classic',
      ...(asStringArray(source.unlockedBucks).filter((id): id is BuckId => validBuckIds.has(id as BuckId))),
    ]),
  );
  const selectedBuck =
    typeof source.selectedBuck === 'string' && unlockedBucks.includes(source.selectedBuck as BuckId)
      ? (source.selectedBuck as BuckId)
      : 'classic';

  const rawCareer = typeof source.career === 'object' && source.career !== null ? (source.career as Record<string, unknown>) : {};
  const career = createCareerStats();
  (Object.keys(career) as Array<keyof CareerStats>).forEach((key) => {
    const value = rawCareer[key];
    career[key] = key === 'bestScore' || key === 'bestDistanceM' ? asNumber(value) : Math.floor(asNumber(value));
  });

  const daily: Record<string, BestEntry> = {};
  const rawDaily = typeof source.daily === 'object' && source.daily !== null ? (source.daily as Record<string, unknown>) : {};
  for (const [key, value] of Object.entries(rawDaily)) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(key)) daily[key] = asBestEntry(value);
  }

  return {
    version: 1,
    settings,
    selectedBuck,
    unlockedBucks,
    unlockedAchievements: Array.from(new Set(asStringArray(source.unlockedAchievements))),
    classic: asBestEntry(source.classic),
    daily,
    career,
  };
}

export function loadSave(storage: StorageLike | null = getBrowserStorage()): LoadedSave {
  if (!storage) return { save: createDefaultSave(), persistent: false };
  try {
    const raw = storage.getItem(SAVE_KEY);
    if (!raw) return { save: createDefaultSave(), persistent: true };
    return { save: normalizeSave(JSON.parse(raw)), persistent: true };
  } catch {
    return { save: createDefaultSave(), persistent: false };
  }
}

export function persistSave(storage: StorageLike | null, save: SaveData): boolean {
  if (!storage) return false;
  try {
    storage.setItem(SAVE_KEY, JSON.stringify(save));
    return true;
  } catch {
    return false;
  }
}

export function clearSave(storage: StorageLike | null): boolean {
  if (!storage) return false;
  try {
    storage.removeItem(SAVE_KEY);
    return true;
  } catch {
    return false;
  }
}

/**
 * Apply a finished run to the save. Pure with respect to the input: returns a
 * new save object and lists newly unlocked achievements, buck skins, and bests.
 */
export function recordRun(
  save: SaveData,
  run: RunStats,
  unlockedAchievements: string[] = evaluateAchievements(run),
  dailyDate?: string,
): RunRecordResult {
  const next: SaveData = JSON.parse(JSON.stringify(save)) as SaveData;
  const career = next.career;

  let newBest = false;
  let newDailyBest = false;

  if (run.mode === 'daily' && dailyDate) {
    const previous = next.daily[dailyDate] ?? { bestScore: 0, bestDistanceM: 0 };
    newDailyBest = run.score > previous.bestScore;
    next.daily[dailyDate] = {
      bestScore: Math.max(previous.bestScore, run.score),
      bestDistanceM: Math.max(previous.bestDistanceM, run.distanceM),
    };
    career.dailyRuns++;
  } else {
    newBest = run.score > next.classic.bestScore;
    next.classic = {
      bestScore: Math.max(next.classic.bestScore, run.score),
      bestDistanceM: Math.max(next.classic.bestDistanceM, run.distanceM),
    };
  }

  career.runs++;
  career.totalScore += run.score;
  career.bestScore = Math.max(career.bestScore, run.score);
  career.bestDistanceM = Math.max(career.bestDistanceM, run.distanceM);
  career.totalAcorns += run.acorns;
  career.totalBulletDodges += run.bulletsDodged;
  career.totalNearMisses += run.nearMisses;
  career.totalFeverActivations += run.feverActivations;
  career.totalDodges += run.dodges;
  career.totalDamageTaken += run.damageTaken;
  career.totalTimeSec += run.durationSec;
  career.totalRoadsCrossed += run.roadsCrossed;
  career.totalHighwaysCrossed += run.highwaysCrossed;
  career.totalStreamsClean += run.streamsClean;

  const existingAchievements = new Set(next.unlockedAchievements);
  const newAchievements = Array.from(new Set(unlockedAchievements)).filter((id) => !existingAchievements.has(id));
  next.unlockedAchievements = Array.from(new Set([...next.unlockedAchievements, ...unlockedAchievements]));

  const existingBucks = new Set(next.unlockedBucks);
  const evaluatedBucks = evaluateBucks({
    run,
    career: {
      totalAcorns: career.totalAcorns,
      totalFeverActivations: career.totalFeverActivations,
      bestScore: career.bestScore,
    },
  });
  const newBucks = evaluatedBucks.filter((id) => !existingBucks.has(id));
  next.unlockedBucks = Array.from(new Set<BuckId>([...next.unlockedBucks, ...evaluatedBucks]));

  return { save: next, newBest, newDailyBest, newBucks, newAchievements };
}

export function selectBuck(save: SaveData, buck: BuckId): SaveData {
  if (!save.unlockedBucks.includes(buck)) return save;
  return { ...save, selectedBuck: buck };
}

export function updateSettings(save: SaveData, patch: Partial<Settings>): SaveData {
  const settings: Settings = { ...save.settings, ...patch };
  settings.volume = Math.max(0, Math.min(1, settings.volume));
  return { ...save, settings };
}

export { GAME_VERSION };
