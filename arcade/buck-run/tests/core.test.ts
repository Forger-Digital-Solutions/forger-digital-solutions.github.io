import { describe, expect, it, vi, afterEach } from 'vitest';
import { ACHIEVEMENTS, BUCKS, evaluateAchievements, evaluateBucks, getAchievement, getBuck } from '../src/game/achievements';
import {
  ALLOWED_ANALYTICS_EVENTS,
  ANALYTICS_KEY,
  AnalyticsClient,
  createEmptyTotals,
  detectDeviceCategory,
  durationBucket,
  normalizeAnalyticsTotals,
  sanitizeExternalProps,
  scoreBucket,
  type AnalyticsAdapter,
  type AnalyticsProps,
} from '../src/game/analytics';
import { FEVER_DURATION, HOP_DURATION, MIN_WARNING_SECONDS, ROW_H, START_X, START_Y, VIEW_W } from '../src/game/constants';
import { dailySeed, formatDailyLabel, previousUtcDate, secondsUntilNextUtcDay, utcDateString } from '../src/game/daily';
import {
  INTRO_KINDS,
  difficultyAt,
  laneSpeed,
  lateSpeedMultiplier,
  tierAt,
} from '../src/game/difficulty';
import { FEVER_ENERGY, addFever, canActivateFever, feverFraction } from '../src/game/fever';
import {
  HUNTER_PROFILES,
  aimDuration,
  chooseHunterType,
  detectionRange,
  hunterTypeWeights,
  huntersPerChunk,
  maxActiveAimers,
  reloadDuration,
  rollAimError,
} from '../src/game/hunters';
import { isSoftwareWebGLRendererName } from '../src/game/renderer';
import { Rng, forkSeed, hashString, mulberry32, type RandomSource } from '../src/game/rng';
import {
  CHUNK_BASE_POINTS,
  SCORE_VALUES,
  applyFeverMultiplier,
  chunkPoints,
  distanceMetersFor,
  milestoneCountFor,
} from '../src/game/scoring';
import { createRunStats, type RunStats } from '../src/game/stats';
import {
  MIN_VEHICLE_GAP,
  VEHICLE_SPECS,
  VEHICLE_TRACK,
  VEHICLE_TRACK_START,
  buildLaneTraffic,
  laneVehicleCount,
  laneXAt,
  pickVehicleType,
  vehicleWeights,
  type VehicleType,
} from '../src/game/traffic';
import {
  SAVE_KEY,
  clearSave,
  createDefaultSave,
  loadSave,
  normalizeSave,
  persistSave,
  recordRun,
  selectBuck,
  updateSettings,
  type StorageLike,
} from '../src/game/storage';

class MemoryStorage implements StorageLike {
  data = new Map<string, string>();
  getItem(key: string): string | null {
    return this.data.has(key) ? (this.data.get(key) as string) : null;
  }
  setItem(key: string, value: string): void {
    this.data.set(key, value);
  }
  removeItem(key: string): void {
    this.data.delete(key);
  }
}

function stats(overrides: Partial<RunStats> = {}): RunStats {
  return { ...createRunStats(overrides.mode ?? 'classic'), ...overrides };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('deterministic RNG', () => {
  it('produces the same sequence for the same seed and different sequences for other seeds', () => {
    const a = new Rng('seed-a');
    const b = new Rng('seed-a');
    const c = new Rng('seed-b');
    const seqA = Array.from({ length: 8 }, () => a.next());
    const seqB = Array.from({ length: 8 }, () => b.next());
    const seqC = Array.from({ length: 8 }, () => c.next());
    expect(seqA).toEqual(seqB);
    expect(seqA).not.toEqual(seqC);
    for (const value of seqA) {
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });

  it('keeps range, int, chance, pick, and sign helpers inside their contracts', () => {
    const rng = new Rng('helpers');
    for (let i = 0; i < 200; i++) {
      const value = rng.range(10, 20);
      expect(value).toBeGreaterThanOrEqual(10);
      expect(value).toBeLessThan(20);
      const n = rng.int(1, 4);
      expect(Number.isInteger(n)).toBe(true);
      expect(n).toBeGreaterThanOrEqual(1);
      expect(n).toBeLessThanOrEqual(4);
      expect(['a', 'b', 'c']).toContain(rng.pick(['a', 'b', 'c'] as const));
      expect([-1, 1]).toContain(rng.sign());
    }
    expect(rng.chance(0)).toBe(false);
    expect(rng.chance(1)).toBe(true);
  });

  it('hashes strings with FNV-1a and forks seeds with stable labels', () => {
    expect(hashString('')).toBe(0x811c9dc5);
    expect(hashString('buck')).toBe(hashString('buck'));
    expect(hashString('buck')).not.toBe(hashString('run'));
    expect(forkSeed('base', 2)).toBe('base:2');
    const source = mulberry32(1234);
    expect(source()).toBe(mulberry32(1234)());
  });
});

describe('daily challenge seeds', () => {
  it('derives the seed from UTC date and game version', () => {
    expect(dailySeed('2026-12-19')).toBe('buck-run:daily:v1.0.0:2026-12-19');
    expect(dailySeed('2026-12-19')).toBe(dailySeed('2026-12-19'));
    expect(dailySeed('2026-12-19')).not.toBe(dailySeed('2026-12-20'));
    expect(utcDateString(new Date('2026-12-19T23:59:59Z'))).toBe('2026-12-19');
    const instant = new Date('2026-12-19T23:00:00Z');
    expect(dailySeed(instant)).toBe('buck-run:daily:v1.0.0:2026-12-19');
    expect(dailySeed(instant, '1.2.3')).toBe('buck-run:daily:v1.2.3:2026-12-19');
  });

  it('handles UTC day rollover and labels', () => {
    expect(previousUtcDate(new Date('2026-01-01T10:00:00Z'))).toBe('2025-12-31');
    expect(secondsUntilNextUtcDay(new Date('2026-12-19T23:00:00Z'))).toBe(3600);
    expect(secondsUntilNextUtcDay(new Date('2026-12-19T23:59:59.500Z'))).toBe(0);
    expect(formatDailyLabel(new Date('2026-12-19T12:00:00Z'))).toBe('Dec 19, 2026');
  });
});

describe('difficulty scaling', () => {
  it('rises over the first 26 chunks and only creeps upward afterwards', () => {
    expect(tierAt(0)).toBe(0);
    expect(tierAt(13)).toBeCloseTo(0.5, 5);
    expect(tierAt(26)).toBe(1);
    expect(tierAt(500)).toBe(1);
    expect(tierAt(-3)).toBe(0);
    expect(difficultyAt(52)).toBeCloseTo(1.13, 5);
    expect(difficultyAt(1000)).toBe(1.3);
    expect(lateSpeedMultiplier(0)).toBe(1);
    expect(lateSpeedMultiplier(100)).toBeGreaterThan(1);
    expect(lateSpeedMultiplier(1000)).toBeLessThanOrEqual(1.22);
  });

  it('speeds up lanes with tier, late chunks, and highway factor', () => {
    const roadSlow = laneSpeed(0, 'road', 5, 0.2);
    const roadFast = laneSpeed(0, 'road', 25, 1);
    expect(roadFast).toBeGreaterThan(roadSlow);
    expect(laneSpeed(0.5, 'highway', 10, 0.5)).toBeGreaterThan(laneSpeed(0.5, 'road', 10, 0.5));
    expect(laneSpeed(0, 'road', 0, 0)).toBe(78);
    expect(laneSpeed(1, 'road', 0, 0)).toBe(96);
  });

  it('keeps the hand-authored intro order', () => {
    expect(INTRO_KINDS.slice(0, 7)).toEqual(['road', 'meadow', 'hunting', 'rest', 'stream', 'rest', 'highway']);
    expect(INTRO_KINDS.length).toBe(12);
  });
});

describe('hunter archetypes', () => {
  it('defines three distinct archetypes with fair warning floors', () => {
    const types = Object.keys(HUNTER_PROFILES).sort();
    expect(types).toEqual(['experienced', 'rookie', 'sniper']);
    for (const type of types as Array<keyof typeof HUNTER_PROFILES>) {
      const profile = HUNTER_PROFILES[type];
      expect(aimDuration(type, 0)).toBeCloseTo(profile.aimBase, 5);
      expect(aimDuration(type, 1)).toBeCloseTo(profile.aimMin, 5);
      expect(aimDuration(type, 99)).toBeGreaterThanOrEqual(MIN_WARNING_SECONDS);
      expect(aimDuration(type, -5)).toBeCloseTo(profile.aimBase, 5);
      expect(reloadDuration(type, 0)).toBeCloseTo(profile.reloadBase, 5);
      expect(reloadDuration(type, 99)).toBeGreaterThanOrEqual(profile.reloadMin);
      expect(detectionRange(type, 0)).toBe(profile.range);
      expect(detectionRange(type, 1)).toBe(profile.range + 30);

      // The final lock window must leave time for several hops of counterplay.
      const lockWindow = aimDuration(type, 1) * profile.lockFraction;
      expect(lockWindow).toBeGreaterThanOrEqual(HOP_DURATION * 4);
    }
    expect(HUNTER_PROFILES.rookie.errorRadius).toBeGreaterThan(HUNTER_PROFILES.experienced.errorRadius);
    expect(HUNTER_PROFILES.experienced.errorRadius).toBeGreaterThan(HUNTER_PROFILES.sniper.errorRadius);
    expect(HUNTER_PROFILES.rookie.deliberateMissChance).toBeGreaterThan(0);
    expect(HUNTER_PROFILES.sniper.deliberateMissChance).toBe(0);
    expect(HUNTER_PROFILES.experienced.predict).toBeGreaterThan(HUNTER_PROFILES.rookie.predict);
    expect(HUNTER_PROFILES.sniper.predict).toBeGreaterThan(HUNTER_PROFILES.experienced.predict);
  });

  it('caps simultaneous aimers and grows hunter counts fairly', () => {
    expect(maxActiveAimers(0)).toBe(1);
    expect(maxActiveAimers(6)).toBe(1);
    expect(maxActiveAimers(7)).toBe(2);
    expect(maxActiveAimers(100)).toBe(2);
    expect(huntersPerChunk(0, 0)).toBe(1);
    expect(huntersPerChunk(10, 0.5)).toBe(3);
    expect(huntersPerChunk(2, 0.1)).toBe(1);
  });

  it('never chooses snipers in the first hunting chunks and falls back safely', () => {
    for (const chunkIndex of [0, 1]) {
      const weights = hunterTypeWeights(chunkIndex, 0.1);
      expect(weights.find(([type]) => type === 'sniper')?.[1]).toBe(0);
      for (let i = 0; i < 20; i++) {
        const type = chooseHunterType(new Rng(`h-${chunkIndex}-${i}`), chunkIndex, 0.1);
        expect(type).not.toBe('sniper');
      }
    }
    const constant = (value: number): RandomSource => ({
      next: () => value,
      range: (min) => min,
      chance: () => false,
      pick: (items) => items[0],
    });
    // A roll near the top of the table lands on the last archetype with a positive weight.
    expect(chooseHunterType(constant(0.999), 0, 0)).toBe('experienced');
    expect(pickVehicleType(constant(0.999), 0)).toBe('tractor');
  });

  it('rolls deliberate rookie misses well away from the buck', () => {
    const rng = new Rng('aim-error');
    let deliberateMisses = 0;
    let normalShots = 0;
    for (let i = 0; i < 400; i++) {
      const rookie = rollAimError(rng, 'rookie', 0.2);
      if (rookie.deliberate) {
        deliberateMisses++;
        expect(rookie.radius).toBeGreaterThanOrEqual(118);
        expect(rookie.radius).toBeLessThanOrEqual(164);
      } else {
        normalShots++;
        expect(rookie.radius).toBeLessThanOrEqual(HUNTER_PROFILES.rookie.errorRadius * 1.15);
      }
      const sniper = rollAimError(rng, 'sniper', 0.2);
      expect(sniper.deliberate).toBe(false);
      expect(sniper.radius).toBeLessThanOrEqual(HUNTER_PROFILES.sniper.errorRadius * 1.15);
    }
    expect(deliberateMisses).toBeGreaterThan(50);
    expect(normalShots).toBeGreaterThan(100);
  });
});

describe('traffic generation', () => {
  const vehicles = Object.keys(VEHICLE_SPECS) as VehicleType[];

  it('defines varied footprints for all five vehicle types', () => {
    expect(vehicles.sort()).toEqual(['delivery', 'emergency', 'pickup', 'sedan', 'tractor']);
    const widths = new Set(vehicles.map((type) => VEHICLE_SPECS[type].width));
    expect(widths.size).toBe(vehicles.length);
    expect(VEHICLE_SPECS.delivery.width).toBeGreaterThan(VEHICLE_SPECS.sedan.width);
    expect(VEHICLE_SPECS.tractor.height).toBeGreaterThan(VEHICLE_SPECS.sedan.height);
  });

  it('only introduces delivery trucks and emergency vehicles at higher tiers', () => {
    expect(vehicleWeights(0).find(([type]) => type === 'delivery')?.[1]).toBe(0);
    expect(vehicleWeights(0).find(([type]) => type === 'emergency')?.[1]).toBe(0);
    expect(vehicleWeights(1).find(([type]) => type === 'emergency')?.[1]).toBeGreaterThan(0);
    expect(laneVehicleCount('road', 0)).toBe(2);
    expect(laneVehicleCount('road', 0.7)).toBe(4);
    expect(laneVehicleCount('highway', 0)).toBe(3);
    expect(laneVehicleCount('highway', 1)).toBe(5);
  });

  it('always leaves a gap of at least 96 px between vehicles in a lane', () => {
    for (let seed = 0; seed < 40; seed++) {
      const rng = new Rng(`traffic-${seed}`);
      for (const kind of ['road', 'highway'] as const) {
        for (const tier of [0, 0.5, 1]) {
          const lane = buildLaneTraffic(rng, kind, tier);
          expect(lane.length).toBe(laneVehicleCount(kind, tier));
          const entries = lane
            .map((seedEntry) => ({ ...seedEntry, width: VEHICLE_SPECS[seedEntry.type].width }))
            .sort((a, b) => a.pos - b.pos);
          for (let i = 0; i < entries.length; i++) {
            const current = entries[i];
            const next = entries[(i + 1) % entries.length];
            const nextPos = i === entries.length - 1 ? next.pos + VEHICLE_TRACK : next.pos;
            expect(nextPos - current.pos - (current.width + next.width) / 2).toBeGreaterThanOrEqual(MIN_VEHICLE_GAP - 1e-6);
            expect(current.pos).toBeGreaterThanOrEqual(0);
            expect(current.pos).toBeLessThan(VEHICLE_TRACK);
          }
        }
      }
    }
  });

  it('is deterministic for the same seed and re-arms near-miss state through the circular track', () => {
    const laneA = buildLaneTraffic(new Rng('lane-a'), 'highway', 0.6);
    const laneB = buildLaneTraffic(new Rng('lane-a'), 'highway', 0.6);
    const laneC = buildLaneTraffic(new Rng('lane-b'), 'highway', 0.6);
    expect(laneA).toEqual(laneB);
    expect(laneA).not.toEqual(laneC);

    const start = laneXAt(0, 1, 100, 0);
    expect(start).toBe(VEHICLE_TRACK_START);
    const wrapped = laneXAt(0, 1, 100, 1000);
    expect(wrapped).toBeGreaterThanOrEqual(VEHICLE_TRACK_START);
    expect(wrapped).toBeLessThan(VEHICLE_TRACK_START + VEHICLE_TRACK);
    expect(laneXAt(100, 1, 100, 1)).toBe(laneXAt(100, -1, 100, -1));
  });
});

describe('scoring and fever math', () => {
  it('scales chunk crossings by tier and Fever multiplier', () => {
    expect(CHUNK_BASE_POINTS.road).toBe(60);
    expect(chunkPoints('road', 0)).toBe(60);
    expect(chunkPoints('road', 1)).toBe(90);
    expect(chunkPoints('road', 1, 2)).toBe(180);
    expect(chunkPoints('highway', 1)).toBe(210);
    expect(chunkPoints('rest', 1)).toBe(0);
    expect(chunkPoints('unknown', 1)).toBe(0);
    expect(applyFeverMultiplier(30, false)).toBe(30);
    expect(applyFeverMultiplier(30, true)).toBe(60);
  });

  it('converts world pixels into metres and milestones', () => {
    expect(distanceMetersFor(START_Y + 160, START_Y, 16)).toBe(10);
    expect(distanceMetersFor(START_Y - 50, START_Y, 16)).toBe(0);
    expect(milestoneCountFor(99.9)).toBe(0);
    expect(milestoneCountFor(100)).toBe(1);
    expect(milestoneCountFor(250)).toBe(2);
    expect(SCORE_VALUES).toMatchObject({ perTenPixels: 2, acorn: 10, nearMiss: 25, bulletDodge: 30, feverActivate: 50, milestone: 100 });
  });

  it('caps Fever charge and only allows activation from a full meter', () => {
    expect(addFever(95, 12, false)).toBe(100);
    expect(addFever(50, 10, true)).toBe(50);
    expect(addFever(50, -5, false)).toBe(50);
    expect(addFever(50, FEVER_ENERGY.nearMiss, false)).toBe(62);
    expect(canActivateFever(99.9, false, 0)).toBe(false);
    expect(canActivateFever(100, true, 2)).toBe(false);
    expect(canActivateFever(100, false, 1)).toBe(false);
    expect(canActivateFever(100, false, 0)).toBe(true);
    expect(feverFraction(FEVER_DURATION / 2, FEVER_DURATION)).toBeCloseTo(0.5, 5);
    expect(feverFraction(0, FEVER_DURATION)).toBe(0);
    expect(feverFraction(2, 0)).toBe(0);
    expect(feverFraction(10, FEVER_DURATION)).toBe(1);
  });
});

describe('achievements and unlockable bucks', () => {
  it('ships twelve unique achievements and five cosmetic bucks', () => {
    expect(ACHIEVEMENTS.length).toBeGreaterThanOrEqual(12);
    expect(new Set(ACHIEVEMENTS.map((a) => a.id)).size).toBe(ACHIEVEMENTS.length);
    expect(BUCKS.map((b) => b.id)).toEqual(['classic', 'albino', 'golden', 'midnight', 'sunglasses']);
    expect(getAchievement('first_crossing')?.name).toBe('First Crossing');
    expect(getBuck('golden')?.name).toBe('Golden Buck');
    expect(getAchievement('nope')).toBeUndefined();
    expect(getBuck('nope')).toBeUndefined();
  });

  it('does not unlock anything on a blank run', () => {
    expect(evaluateAchievements(stats())).toEqual([]);
    expect(evaluateBucks({ run: stats(), career: { totalAcorns: 0, totalFeverActivations: 0, bestScore: 0 } })).toEqual(['classic']);
  });

  it('evaluates each achievement condition at its boundary', () => {
    expect(evaluateAchievements(stats({ roadsCrossed: 1 }))).toContain('first_crossing');
    expect(evaluateAchievements(stats({ roadsCrossed: 5, highwaysCrossed: 3 }))).toContain('road_warrior');
    expect(evaluateAchievements(stats({ roadsCrossed: 4, highwaysCrossed: 3 }))).not.toContain('road_warrior');
    expect(evaluateAchievements(stats({ bulletsDodged: 8 }))).toContain('bullet_dodger');
    expect(evaluateAchievements(stats({ feverActivations: 1 }))).toContain('buck_fever');
    expect(evaluateAchievements(stats({ feverActivations: 3 }))).toContain('fever_pitch');
    expect(evaluateAchievements(stats({ highwaysCrossed: 1 }))).toContain('highway_survivor');
    expect(evaluateAchievements(stats({ nearMisses: 5 }))).toContain('close_call');
    expect(evaluateAchievements(stats({ acorns: 15 }))).toContain('acorn_collector');
    expect(evaluateAchievements(stats({ distanceM: 250, damageTaken: 0 }))).toContain('untouchable');
    expect(evaluateAchievements(stats({ distanceM: 250, damageTaken: 1 }))).not.toContain('untouchable');
    expect(evaluateAchievements(stats({ distanceM: 750 }))).toContain('forest_legend');
    expect(evaluateAchievements(stats({ mode: 'classic', score: 3000 }))).not.toContain('open_season_champion');
    expect(evaluateAchievements(stats({ mode: 'daily', score: 3000 }))).toContain('open_season_champion');
    expect(evaluateAchievements(stats({ streamsClean: 1 }))).toContain('dry_hooves');
    expect(evaluateAchievements(stats({ roadsCrossed: 8, feverActivations: 3, distanceM: 750, streamsClean: 1, mode: 'daily', score: 3000 })).length).toBeGreaterThanOrEqual(8);
  });

  it('unlocks cosmetic bucks from run and career thresholds', () => {
    expect(evaluateBucks({ run: stats({ distanceM: 250 }), career: { totalAcorns: 0, totalFeverActivations: 0, bestScore: 0 } })).toContain('albino');
    expect(evaluateBucks({ run: stats(), career: { totalAcorns: 30, totalFeverActivations: 5, bestScore: 2500 } })).toEqual(
      expect.arrayContaining(['classic', 'golden', 'midnight', 'sunglasses']),
    );
    expect(evaluateBucks({ run: stats(), career: { totalAcorns: 29, totalFeverActivations: 4, bestScore: 2499 } })).toEqual(['classic']);
  });
});

describe('storage and save handling', () => {
  it('works without storage and never throws on malformed data', () => {
    const empty = loadSave(null);
    expect(empty.persistent).toBe(false);
    expect(empty.save.selectedBuck).toBe('classic');
    expect(empty.save.unlockedBucks).toEqual(['classic']);
    expect(persistSave(null, empty.save)).toBe(false);
    expect(clearSave(null)).toBe(false);

    const broken = new MemoryStorage();
    broken.setItem(SAVE_KEY, '{not valid json');
    const brokenLoad = loadSave(broken);
    expect(brokenLoad.persistent).toBe(false);
    expect(brokenLoad.save.unlockedBucks).toEqual(['classic']);

    const failing: StorageLike = {
      getItem: () => null,
      setItem: () => {
        throw new Error('QuotaExceeded');
      },
      removeItem: () => {
        throw new Error('blocked');
      },
    };
    expect(loadSave(failing).persistent).toBe(true);
    expect(persistSave(failing, empty.save)).toBe(false);
    expect(clearSave(failing)).toBe(false);
  });

  it('normalizes untrusted saved JSON and clamps settings', () => {
    const normalized = normalizeSave({
      settings: { muted: 'yes', volume: 9, reduceMotion: true },
      selectedBuck: 'midnight',
      unlockedBucks: ['golden', 'golden', 'hacker'],
      unlockedAchievements: ['first_crossing', 42, 'first_crossing'],
      classic: { bestScore: -20, bestDistanceM: 12.9 },
      daily: { '2026-12-19': { bestScore: 77.8, bestDistanceM: 9 }, bad: { bestScore: 999 } },
      career: { runs: 3.9, totalAcorns: 'many', bestScore: 120.5 },
    });
    expect(normalized.settings).toEqual({ muted: false, volume: 1, reduceMotion: true });
    expect(normalized.selectedBuck).toBe('classic');
    expect(normalized.unlockedBucks).toEqual(['classic', 'golden']);
    expect(normalized.unlockedAchievements).toEqual(['first_crossing']);
    expect(normalized.classic).toEqual({ bestScore: 0, bestDistanceM: 12 });
    expect(Object.keys(normalized.daily)).toEqual(['2026-12-19']);
    expect(normalized.daily['2026-12-19']).toEqual({ bestScore: 77, bestDistanceM: 9 });
    expect(normalized.career.runs).toBe(3);
    expect(normalized.career.totalAcorns).toBe(0);
    expect(normalized.career.bestScore).toBeCloseTo(120.5, 5);
  });

  it('persists and reloads a save through a storage-like object', () => {
    const memory = new MemoryStorage();
    const save = createDefaultSave(false);
    save.classic = { bestScore: 420, bestDistanceM: 88 };
    expect(persistSave(memory, save)).toBe(true);
    const loaded = loadSave(memory);
    expect(loaded.persistent).toBe(true);
    expect(loaded.save.classic).toEqual({ bestScore: 420, bestDistanceM: 88 });
    expect(clearSave(memory)).toBe(true);
    expect(loadSave(memory).save.classic.bestScore).toBe(0);
  });

  it('records runs, bests, achievements, buck unlocks, and career totals', () => {
    const save = createDefaultSave(false);
    const run = createRunStats('classic');
    Object.assign(run, {
      score: 300,
      distanceM: 260,
      acorns: 12,
      nearMisses: 5,
      roadsCrossed: 1,
      durationSec: 42,
      feverActivations: 1,
      damageTaken: 0,
      bulletsDodged: 2,
    });
    const first = recordRun(save, run, evaluateAchievements(run));
    expect(first.newBest).toBe(true);
    expect(first.save.classic).toEqual({ bestScore: 300, bestDistanceM: 260 });
    expect(first.save.career.runs).toBe(1);
    expect(first.save.career.totalAcorns).toBe(12);
    expect(first.save.career.totalTimeSec).toBe(42);
    expect(first.save.career.bestScore).toBe(300);
    expect(first.newBucks).toEqual(['albino']);
    expect(first.save.unlockedBucks).toEqual(['classic', 'albino']);
    expect(first.newAchievements.sort()).toEqual(['buck_fever', 'close_call', 'first_crossing', 'untouchable']);
    // The original save must not be mutated.
    expect(save.classic.bestScore).toBe(0);
    expect(save.unlockedAchievements).toEqual([]);

    const worse = recordRun(first.save, { ...run, score: 100, distanceM: 10, acorns: 0 });
    expect(worse.newBest).toBe(false);
    expect(worse.newDailyBest).toBe(false);
    expect(worse.newAchievements).not.toContain('first_crossing');
    expect(worse.newBucks).toEqual([]);
    expect(worse.save.classic.bestScore).toBe(300);
    expect(worse.save.career.runs).toBe(2);
    expect(worse.save.career.totalAcorns).toBe(12);

    const daily = recordRun(worse.save, { ...run, mode: 'daily', score: 900, distanceM: 300, acorns: 18 }, [], '2026-12-19');
    expect(daily.newBest).toBe(false);
    expect(daily.newDailyBest).toBe(true);
    expect(daily.save.daily['2026-12-19']).toEqual({ bestScore: 900, bestDistanceM: 300 });
    expect(daily.save.career.dailyRuns).toBe(1);
    // 12 + 18 = 30 career acorns unlocks Golden Buck.
    expect(daily.newBucks).toContain('golden');
    const repeatDaily = recordRun(daily.save, { ...run, mode: 'daily', score: 500, distanceM: 400 }, [], '2026-12-19');
    expect(repeatDaily.newDailyBest).toBe(false);
    expect(repeatDaily.save.daily['2026-12-19']).toEqual({ bestScore: 900, bestDistanceM: 400 });
  });

  it('selects only unlocked bucks and clamps settings updates', () => {
    const save = createDefaultSave(false);
    expect(selectBuck(save, 'albino')).toBe(save);
    const withAlbino = { ...save, unlockedBucks: [...save.unlockedBucks, 'albino' as const] };
    expect(selectBuck(withAlbino, 'albino').selectedBuck).toBe('albino');
    const loud = updateSettings(withAlbino, { volume: 5, muted: true });
    expect(loud.settings).toEqual({ muted: true, volume: 1, reduceMotion: false });
    const quiet = updateSettings(loud, { volume: -2 });
    expect(quiet.settings.volume).toBe(0);
  });
});

describe('privacy-conscious analytics', () => {
  it('uses an allowlist and aggregates local totals only', () => {
    const storage = new MemoryStorage();
    const client = new AnalyticsClient(storage, null);
    expect(client.localOnly).toBe(true);
    client.track('game_start', { mode: 'classic', device: 'desktop' });
    client.track('game_start', { mode: 'daily', device: 'mobile', secret: 'drop-me' } as AnalyticsProps);
    client.track('daily_start', { mode: 'daily', device: 'mobile' });
    client.track('session_complete', { mode: 'classic', duration_ms: 65000, score: 1750, device: 'desktop' });
    client.track('achievement_unlocked', { achievement_id: 'first_crossing', device: 'desktop' });
    client.track('gameplay_error', { error_kind: 'runtime', device: 'desktop' });
    client.track('page_view', { mode: 'classic' });
    const totals = client.getTotals();
    expect(totals.gameStarts).toBe(2);
    expect(totals.byMode).toEqual({ classic: 1, daily: 1 });
    expect(totals.byDevice).toEqual({ desktop: 1, mobile: 1, tablet: 0, other: 0 });
    expect(totals.sessionsCompleted).toBe(1);
    expect(totals.totalSessionMs).toBe(65000);
    expect(totals.dailyStarts).toBe(1);
    expect(totals.achievementsUnlocked).toBe(1);
    expect(totals.errors).toBe(1);
    // First-ever game start is not "returning"; the second one is.
    expect(totals.returningSessions).toBe(1);

    const reloaded = new AnalyticsClient(storage, null);
    reloaded.track('game_start', { mode: 'classic', device: 'desktop' });
    expect(reloaded.getTotals().gameStarts).toBe(3);
    expect(reloaded.getTotals().returningSessions).toBe(2);
    expect(new Set(ALLOWED_ANALYTICS_EVENTS)).toEqual(new Set(['game_start', 'session_complete', 'daily_start', 'achievement_unlocked', 'gameplay_error']));
  });

  it('forwards only sanitized coarse props to an optional external adapter', () => {
    const calls: Array<{ event: string; props?: AnalyticsProps }> = [];
    const adapter: AnalyticsAdapter = { track: (event, props) => calls.push({ event, props }) };
    const client = new AnalyticsClient(new MemoryStorage(), adapter);
    expect(client.localOnly).toBe(false);
    client.track('session_complete', { mode: 'classic', duration_ms: 400000, score: 3600, device: 'mobile', user_id: 'abc', email: 'a@b.c' } as AnalyticsProps);
    client.track('gameplay_error', { error_kind: 'runtime', email: 'nope' } as AnalyticsProps);
    client.track('gameplay_error', { error_kind: 'Bad Value!' } as AnalyticsProps);
    client.track('game_start', { mode: 'daily', device: 'tablet' });
    client.track('unknown_event', { mode: 'classic' });
    expect(calls).toEqual([
      { event: 'session_complete', props: { mode: 'classic', device: 'mobile', score_bucket: '3000-5999', duration_bucket: '5-9m' } },
      { event: 'gameplay_error', props: { error_kind: 'runtime' } },
      { event: 'gameplay_error', props: {} },
      { event: 'game_start', props: { mode: 'daily', device: 'tablet' } },
    ]);
    expect(sanitizeExternalProps('session_complete', { score: 10, duration_ms: 5000 })).toEqual({
      score_bucket: '0-499',
      duration_bucket: '0-29s',
    });
    expect(sanitizeExternalProps('achievement_unlocked', { achievement_id: 'first_crossing' })).toEqual({ achievement_id: 'first_crossing' });
    expect(sanitizeExternalProps('achievement_unlocked', { achievement_id: 'DROP TABLE' })).toEqual({});
  });

  it('does not call the external adapter when a privacy signal is present or when it throws', () => {
    vi.stubGlobal('navigator', { globalPrivacyControl: true, userAgent: 'test' });
    const calls: string[] = [];
    const privateClient = new AnalyticsClient(new MemoryStorage(), { track: (event) => calls.push(event) });
    expect(privateClient.localOnly).toBe(true);
    privateClient.track('game_start', { mode: 'classic', device: 'desktop' });
    expect(calls).toEqual([]);
    expect(privateClient.getTotals().gameStarts).toBe(1);

    vi.stubGlobal('navigator', { userAgent: 'test', maxTouchPoints: 0 });
    const throwing: AnalyticsAdapter = {
      track: () => {
        throw new Error('adapter down');
      },
    };
    const robust = new AnalyticsClient(new MemoryStorage(), throwing);
    expect(() => robust.track('game_start', { mode: 'classic', device: 'desktop' })).not.toThrow();
    expect(robust.getTotals().gameStarts).toBe(1);
  });

  it('normalizes corrupted totals and buckets values predictably', () => {
    const normalized = normalizeAnalyticsTotals({ gameStarts: -5, sessionsCompleted: 2.9, lastEventDate: '2026-12-19T00:00:00Z', byDevice: { mobile: 3, tablet: 'x' } });
    expect(normalized.gameStarts).toBe(0);
    expect(normalized.sessionsCompleted).toBe(2);
    expect(normalized.lastEventDate).toBe('2026-12-19');
    expect(normalized.byDevice).toEqual({ desktop: 0, mobile: 3, tablet: 0, other: 0 });
    expect(normalizeAnalyticsTotals(null)).toEqual(createEmptyTotals());

    expect(scoreBucket(0)).toBe('0-499');
    expect(scoreBucket(500)).toBe('500-1499');
    expect(scoreBucket(1500)).toBe('1500-2999');
    expect(scoreBucket(3000)).toBe('3000-5999');
    expect(scoreBucket(6000)).toBe('6000+');
    expect(durationBucket(0)).toBe('0-29s');
    expect(durationBucket(30000)).toBe('30-119s');
    expect(durationBucket(120000)).toBe('2-4m');
    expect(durationBucket(300000)).toBe('5-9m');
    expect(durationBucket(600000)).toBe('10m+');

    const keyCheck = new MemoryStorage();
    const client = new AnalyticsClient(keyCheck, null);
    client.track('game_start', { device: 'other', mode: 'classic' });
    expect(keyCheck.data.has(ANALYTICS_KEY)).toBe(true);
    expect(JSON.parse(keyCheck.data.get(ANALYTICS_KEY) as string).gameStarts).toBe(1);
  });

  it('detects coarse device categories without fingerprinting', () => {
    vi.stubGlobal('window', { innerWidth: 390, innerHeight: 844 });
    vi.stubGlobal('navigator', { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Mobile/15E148', maxTouchPoints: 5 });
    expect(detectDeviceCategory()).toBe('mobile');
    vi.stubGlobal('window', { innerWidth: 1365, innerHeight: 820 });
    vi.stubGlobal('navigator', { userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130 Safari/537', maxTouchPoints: 0 });
    expect(detectDeviceCategory()).toBe('desktop');
    vi.stubGlobal('window', { innerWidth: 820, innerHeight: 1180 });
    vi.stubGlobal('navigator', { userAgent: 'Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X)', maxTouchPoints: 5 });
    expect(detectDeviceCategory()).toBe('tablet');
  });

  it('keeps geometry sanity constants intact for the HUD tests', () => {
    expect(ROW_H).toBe(48);
    expect(START_X).toBe(VIEW_W / 2);
    expect(START_Y).toBe(ROW_H * 1.5);
    expect(FEVER_DURATION).toBeCloseTo(5.5, 5);
  });
});

describe('renderer selection', () => {
  it('detects known software WebGL rasterizers without rejecting hardware names', () => {
    expect(isSoftwareWebGLRendererName('ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)')).toBe(true);
    expect(isSoftwareWebGLRendererName('llvmpipe (LLVM 17.0.6, 256 bits)')).toBe(true);
    expect(isSoftwareWebGLRendererName('Microsoft Basic Render Driver')).toBe(true);
    expect(isSoftwareWebGLRendererName('WebKit WebGL')).toBe(false);
    expect(isSoftwareWebGLRendererName('ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Direct3D11 vs_5_0 ps_5_0, D3D11)')).toBe(false);
    expect(isSoftwareWebGLRendererName('Apple M4')).toBe(false);
  });
});
