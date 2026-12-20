export const GAME_SLUG = 'territory-rush';
export const GAME_TITLE = 'Territory Rush';
export const GAME_VERSION = '2.0.0-proto';

export const GRID_COLS = 64;
export const GRID_ROWS = 40;
export const CELL_SIZE = 15;
export const BORDER_THICKNESS = 2;

export const WORLD_WIDTH = GRID_COLS * CELL_SIZE; // 960
export const VIEW_HEIGHT = GRID_ROWS * CELL_SIZE; // 600
export const FIXED_DT = 1 / 60;

export const INTERIOR_CELLS = (GRID_COLS - BORDER_THICKNESS * 2) * (GRID_ROWS - BORDER_THICKNESS * 2); // 60 * 36 = 2160

export const BASE_SPEED_CELLS = 15.2;
export const BOOST_SPEED_CELLS = 23.8;
export const INITIAL_SHIELDS = 3;
export const INVULN_AFTER_HIT_SEC = 1.5;
export const FREEZE_CORE_DURATION_SEC = 4.6;
export const CHAIN_WINDOW_SEC = 4.8;
export const CHAIN_MULTIPLIERS = [1, 1.5, 2, 3, 5] as const;

export interface SectorSpec {
  level: number;
  name: string;
  targetPercent: number;
  sparks: number;
  sentinels: number;
  seekers: number;
  pulsers: number;
  freezeCores: number;
  enemySpeedScale: number;
  accentHex: number;
  claimFillHex: string;
  claimBorderHex: string;
}

export const SECTORS: readonly SectorSpec[] = [
  {
    level: 1,
    name: 'THE GRID',
    targetPercent: 75,
    sparks: 2,
    sentinels: 0,
    seekers: 0,
    pulsers: 0,
    freezeCores: 2,
    enemySpeedScale: 1.0,
    accentHex: 0x24f0ff,
    claimFillHex: '#0b2d42',
    claimBorderHex: '#24f0ff',
  },
  {
    level: 2,
    name: 'PERIMETER BREACH',
    targetPercent: 75,
    sparks: 2,
    sentinels: 1,
    seekers: 1,
    pulsers: 0,
    freezeCores: 2,
    enemySpeedScale: 1.12,
    accentHex: 0x38d8ff,
    claimFillHex: '#0c3048',
    claimBorderHex: '#5ce1ff',
  },
  {
    level: 3,
    name: 'CORE OVERLOAD',
    targetPercent: 80,
    sparks: 2,
    sentinels: 1,
    seekers: 1,
    pulsers: 1,
    freezeCores: 2,
    enemySpeedScale: 1.24,
    accentHex: 0xffb830,
    claimFillHex: '#262410',
    claimBorderHex: '#ffb830',
  },
];

export function sectorForLevel(level: number): SectorSpec {
  if (level <= SECTORS.length) return SECTORS[Math.max(0, level - 1)]!;
  const extra = level - SECTORS.length;
  return {
    level,
    name: `OVERDRIVE S${level}`,
    targetPercent: Math.min(86, 80 + extra * 2),
    sparks: Math.min(4, 2 + Math.floor(extra / 2)),
    sentinels: Math.min(2, 1 + Math.floor(extra / 2)),
    seekers: 1,
    pulsers: Math.min(2, 1 + Math.floor(extra / 3)),
    freezeCores: 2,
    enemySpeedScale: Math.min(1.65, 1.24 + extra * 0.08),
    accentHex: 0x28f5a0,
    claimFillHex: '#0a3326',
    claimBorderHex: '#28f5a0',
  };
}
