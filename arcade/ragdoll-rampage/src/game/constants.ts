export const GAME_SLUG = 'ragdoll-rampage';
export const GAME_TITLE = 'Ragdoll Rampage';
export const GAME_VERSION = '3.0.0-fighter-prototype';

export const VIEW_WIDTH = 1120;
export const VIEW_HEIGHT = 630;
export const ARENA_WIDTH = VIEW_WIDTH;
export const ARENA_HEIGHT = VIEW_HEIGHT;
export const FIXED_DT = 1 / 60;

// Focused Fighting Ring Geometry (generous ring-out edges on left & right!)
export const RING_LEFT = 140;
export const RING_RIGHT = 980;
export const RING_FLOOR_Y = 485;
export const RING_OUT_Y = VIEW_HEIGHT + 75;
export const GRAVITY = 1750;

export type FightingStyleId = 'brawler' | 'marksman' | 'road-warrior';
export type ArenaId = 'scrapyard' | 'foundry-bridge' | 'pit-crucible';

export interface OpponentSpec {
  round: number;
  name: string;
  title: string;
  maxHp: number;
  scale: number;
  moveSpeed: number;
  vestColor: number;
  trimColor: number;
  gloveColor: number;
  skinColor: number;
  blockChance: number;
  aggression: number;
  heavyDamage: number;
}

export const TOURNAMENT_ROSTER: readonly OpponentSpec[] = [
  {
    round: 1,
    name: 'RUSTY',
    title: 'SCRAPYARD BRAWLER',
    maxHp: 110,
    scale: 1.0,
    moveSpeed: 230,
    vestColor: 0xd96b27,
    trimColor: 0xf5b82e,
    gloveColor: 0xf5b82e,
    skinColor: 0xe6b89c,
    blockChance: 0.18,
    aggression: 0.55,
    heavyDamage: 16,
  },
  {
    round: 2,
    name: 'VIPER',
    title: 'GUARD STRIKER',
    maxHp: 125,
    scale: 0.98,
    moveSpeed: 295,
    vestColor: 0x7c3aed,
    trimColor: 0x2dd4bf,
    gloveColor: 0x2dd4bf,
    skinColor: 0xd9a684,
    blockChance: 0.52, // Teaches Grab/Throw (L) to break guard!
    aggression: 0.72,
    heavyDamage: 18,
  },
  {
    round: 3,
    name: 'CRUSHER',
    title: 'HEAVY ENFORCER',
    maxHp: 160,
    scale: 1.2,
    moveSpeed: 195,
    vestColor: 0x475569,
    trimColor: 0xff6b35,
    gloveColor: 0xe03a2f,
    skinColor: 0xcf9b78,
    blockChance: 0.28,
    aggression: 0.65,
    heavyDamage: 24,
  },
  {
    round: 4,
    name: 'IRONCLAD',
    title: 'PIT CHAMPION',
    maxHp: 185,
    scale: 1.12,
    moveSpeed: 275,
    vestColor: 0xb91c1c,
    trimColor: 0xffd166,
    gloveColor: 0xffd166,
    skinColor: 0xdcb092,
    blockChance: 0.45,
    aggression: 0.82,
    heavyDamage: 22,
  },
];
