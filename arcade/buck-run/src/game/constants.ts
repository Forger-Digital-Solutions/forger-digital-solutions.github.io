/** Shared gameplay constants. Logical canvas size is 960 x 640. */
export const VIEW_W = 960;
export const VIEW_H = 640;
export const ROW_H = 48;

export const START_X = VIEW_W / 2;
export const START_Y = ROW_H * 1.5; // row 1 centre: 72

export const PLAYER_HALF_W = 13;
export const PLAYER_HALF_H = 10;
export const PLAYER_MIN_X = 26;
export const PLAYER_MAX_X = VIEW_W - 26;

export const MAX_HEARTS = 3;
export const HIT_INVULN = 1.8;
export const HIT_ANIM = 0.35;
export const CELEBRATE_TIME = 0.75;

export const HOP_DURATION = 0.105;
export const DODGE_DURATION = 0.16;
export const DODGE_STEPS = 2;
export const DODGE_COOLDOWN = 2.0;
export const WATER_GRACE = 0.6;

export const FEVER_MAX = 100;
export const FEVER_DURATION = 5.5;
export const FEVER_TIME_SCALE = 0.52;
export const FEVER_DODGE_COOLDOWN = 1.0;

export const PIXELS_PER_METER = 16;
export const MILESTONE_METERS = 100;
export const GAME_VERSION = '1.0.0';

export const NEAR_MISS_MARGIN = 11;
export const BULLET_HALF = 5;
export const BULLET_DODGE_RADIUS = 72;
export const MIN_WARNING_SECONDS = 1.2;

export type GameMode = 'classic' | 'daily';
export type Direction = 'up' | 'down' | 'left' | 'right';

export const DIRECTIONS: Direction[] = ['up', 'down', 'left', 'right'];

export const DIRECTION_VECTORS: Record<Direction, { x: number; y: number }> = {
  up: { x: 0, y: 1 },
  down: { x: 0, y: -1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};
