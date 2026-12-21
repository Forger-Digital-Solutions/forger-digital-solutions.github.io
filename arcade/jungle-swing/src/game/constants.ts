export const GAME_SLUG = 'jungle-swing';
export const GAME_TITLE = 'Jungle Swing';
export const GAME_VERSION = '1.0.0-prototype';

export const VIEW_WIDTH = 960;
export const VIEW_HEIGHT = 560;
export const FIXED_DT = 1 / 60;

export const GRAVITY = 1580; // px/s² — crisp arcade gravity
export const BASE_RUN_SPEED = 315; // px/s forward canopy momentum
export const MAX_RUN_SPEED = 455;
export const JUMP_VELOCITY = -655;
export const BOUNCE_VELOCITY = -885;
export const FALL_PIT_Y = VIEW_HEIGHT + 85;
export const COURSE_FINISH_X = 11400; // Handcrafted 6-zone Jungle Course -> Endless Canopy!

export type ModeId = 'course' | 'endless';
export type PlatformKind = 'earth' | 'canopy-branch' | 'ruin-bridge' | 'collapsing' | 'temple';
export type HazardKind = 'log-overhead' | 'boar' | 'croc' | 'hornbill';

export interface ZoneDef {
  startX: number;
  name: string;
}

export const COURSE_ZONES: readonly ZoneDef[] = [
  { startX: 0, name: 'SUNLIT TRAIL' },
  { startX: 1650, name: 'WATERFALL CROSSING' },
  { startX: 3450, name: 'TRIPLE VINE CHASM' },
  { startX: 5450, name: 'ANCIENT RUIN SPLIT' },
  { startX: 7550, name: 'CANOPY GAUNTLET' },
  { startX: 9700, name: 'SUN TEMPLE ASCENT' },
];
