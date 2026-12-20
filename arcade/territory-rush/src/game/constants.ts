export const GAME_SLUG = 'territory-rush';
export const GAME_TITLE = 'Territory Rush';
export const GAME_VERSION = '1.0.0';

/** Logical simulation coordinates (scroll-invariant corridor). */
export const WORLD_WIDTH = 960;
export const VIEW_HEIGHT = 600;
export const CORRIDOR_MARGIN_X = 42;
export const PLAYER_MIN_VIEW_Y = 72;
export const PLAYER_MAX_VIEW_Y = VIEW_HEIGHT - 64;

export const FIXED_DT = 1 / 60;
export const PLAYER_RADIUS = 13;
export const PLAYER_SPEED = 310;
export const TRAIL_STEP_PX = 7;
export const MAX_TRAIL_POINTS = 260;

/** Anti-exploit / geometry sanity thresholds. */
export const MIN_LOOP_VERTICES = 5;
export const MIN_LOOP_AREA = 750;
export const MIN_LOOP_PERIMETER = 110;
export const SQUARE_MIN_AREA = 2400;
export const SQUARE_MIN_EFFICIENCY = 0.7;
export const SQUARE_MIN_ASPECT = 0.6;
export const SQUARE_MULTIPLIER = 2.5;

export const BLAST_BONUS_PER_HAZARD = 250;
export const BLAST_SHIELD_SEC = 1.85;
export const CHAIN_WINDOW_SEC = 4.5;
export const CHAIN_MULTIPLIERS = [1, 1.5, 2, 3, 4, 5] as const;

export interface DifficultyTier {
  level: 1 | 2 | 3 | 4;
  name: string;
  minScore: number;
  scrollSpeed: number;
  spawnIntervalSec: number;
  droneSpeed: number;
  laserChance: number;
  droneChance: number;
  accentHex: number;
  gridHex: number;
}

export const DIFFICULTY_TIERS: readonly DifficultyTier[] = [
  {
    level: 1,
    name: 'SECTOR GRID',
    minScore: 0,
    scrollSpeed: 64,
    spawnIntervalSec: 1.55,
    droneSpeed: 98,
    laserChance: 0.12,
    droneChance: 0.34,
    accentHex: 0x22f3ff,
    gridHex: 0x102847,
  },
  {
    level: 2,
    name: 'PULSE CORRIDOR',
    minScore: 2500,
    scrollSpeed: 84,
    spawnIntervalSec: 1.28,
    droneSpeed: 124,
    laserChance: 0.24,
    droneChance: 0.42,
    accentHex: 0x3bf5a8,
    gridHex: 0x0e3338,
  },
  {
    level: 3,
    name: 'OVERDRIVE',
    minScore: 7500,
    scrollSpeed: 104,
    spawnIntervalSec: 1.05,
    droneSpeed: 152,
    laserChance: 0.3,
    droneChance: 0.48,
    accentHex: 0xffcf33,
    gridHex: 0x33240d,
  },
  {
    level: 4,
    name: 'APEX SINGULARITY',
    minScore: 18000,
    scrollSpeed: 126,
    spawnIntervalSec: 0.88,
    droneSpeed: 178,
    laserChance: 0.34,
    droneChance: 0.54,
    accentHex: 0xff3b9a,
    gridHex: 0x361028,
  },
];

export function tierForScore(score: number): DifficultyTier {
  let active = DIFFICULTY_TIERS[0]!;
  for (const tier of DIFFICULTY_TIERS) {
    if (score >= tier.minScore) active = tier;
  }
  return active;
}
