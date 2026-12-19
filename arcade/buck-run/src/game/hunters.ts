import type { RandomSource } from './rng';

export type HunterArchetype = 'rookie' | 'experienced' | 'sniper';

export interface HunterProfile {
  type: HunterArchetype;
  label: string;
  /** Aim time in seconds at chunk 0. */
  aimBase: number;
  /** Shortest aim time at maximum difficulty (never below the fairness floor). */
  aimMin: number;
  reloadBase: number;
  reloadMin: number;
  range: number;
  /** 0 = aims at current position, 1 = full lead prediction. */
  predict: number;
  errorRadius: number;
  deliberateMissChance: number;
  bulletSpeed: number;
  /** Fraction of the aim phase that remains after the target locks. */
  lockFraction: number;
  color: number;
}

export const HUNTER_PROFILES: Record<HunterArchetype, HunterProfile> = {
  rookie: {
    type: 'rookie',
    label: 'Rookie Hunter',
    aimBase: 2.3,
    aimMin: 1.55,
    reloadBase: 2.9,
    reloadMin: 2.0,
    range: 370,
    predict: 0,
    errorRadius: 78,
    deliberateMissChance: 0.28,
    bulletSpeed: 540,
    lockFraction: 0.4,
    color: 0xffc247,
  },
  experienced: {
    type: 'experienced',
    label: 'Experienced Hunter',
    aimBase: 1.65,
    aimMin: 1.2,
    reloadBase: 2.2,
    reloadMin: 1.6,
    range: 440,
    predict: 0.62,
    errorRadius: 34,
    deliberateMissChance: 0,
    bulletSpeed: 650,
    lockFraction: 0.36,
    color: 0xff6b4a,
  },
  sniper: {
    type: 'sniper',
    label: 'Sniper Hunter',
    aimBase: 2.5,
    aimMin: 1.7,
    reloadBase: 3.2,
    reloadMin: 2.35,
    range: 590,
    predict: 0.82,
    errorRadius: 12,
    deliberateMissChance: 0,
    bulletSpeed: 780,
    lockFraction: 0.4,
    color: 0xb388ff,
  },
};

export function clampTier(tier: number): number {
  return Math.max(0, Math.min(1, tier));
}

export function aimDuration(type: HunterArchetype, tier: number): number {
  const p = HUNTER_PROFILES[type];
  return Math.max(p.aimMin, p.aimBase - (p.aimBase - p.aimMin) * clampTier(tier));
}

export function reloadDuration(type: HunterArchetype, tier: number): number {
  const p = HUNTER_PROFILES[type];
  return Math.max(p.reloadMin, p.reloadBase - (p.reloadBase - p.reloadMin) * clampTier(tier));
}

export function detectionRange(type: HunterArchetype, tier: number): number {
  return HUNTER_PROFILES[type].range + 30 * clampTier(tier);
}

/** At most two hunters may aim at the same time, even late in a run. */
export function maxActiveAimers(chunkIndex: number): number {
  return chunkIndex < 7 ? 1 : 2;
}

export function huntersPerChunk(chunkIndex: number, tier: number): number {
  const t = clampTier(tier);
  return 1 + (t > 0.25 ? 1 : 0) + (chunkIndex >= 10 ? 1 : 0);
}

export function hunterTypeWeights(chunkIndex: number, tier: number): Array<[HunterArchetype, number]> {
  const t = clampTier(tier);
  return [
    ['rookie', Math.max(0.12, 0.68 - 0.5 * t)],
    ['experienced', 0.24 + 0.28 * t],
    ['sniper', chunkIndex >= 2 ? 0.06 + 0.3 * t : 0],
  ];
}

export function chooseHunterType(rng: RandomSource, chunkIndex: number, tier: number): HunterArchetype {
  const weights = hunterTypeWeights(chunkIndex, tier);
  const total = weights.reduce((sum, [, weight]) => sum + weight, 0);
  let roll = rng.next() * total;
  for (const [type, weight] of weights) {
    roll -= weight;
    if (roll <= 0) return type;
  }
  return 'rookie';
}

/**
 * Radius of the random aim offset at lock time. A deliberate miss for a Rookie
 * is always far enough from the player to be a harmless, funny miss.
 */
export function rollAimError(
  rng: RandomSource,
  type: HunterArchetype,
  tier: number,
): { radius: number; deliberate: boolean } {
  const profile = HUNTER_PROFILES[type];
  const t = clampTier(tier);
  if (rng.next() < profile.deliberateMissChance) {
    return { radius: 118 + rng.next() * 46, deliberate: true };
  }
  const scaled = profile.errorRadius * (1 - 0.18 * t);
  return { radius: scaled * (0.55 + 0.6 * rng.next()), deliberate: false };
}
