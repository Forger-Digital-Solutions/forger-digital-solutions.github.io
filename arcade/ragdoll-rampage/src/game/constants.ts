export const GAME_SLUG = 'ragdoll-rampage';
export const GAME_TITLE = 'Ragdoll Rampage';
export const GAME_VERSION = '2.0.0-prototype';

export const ARENA_WIDTH = 1120;
export const ARENA_HEIGHT = 630;
export const FIXED_DT = 1 / 60;
export const RING_OUT_Y = ARENA_HEIGHT + 58;

export type FightingStyleId = 'brawler' | 'marksman' | 'road-warrior';
export type WeaponPickupId = 'none' | 'mega-hammer' | 'blunderbuss' | 'kinetic-bow';
export type EnemyKind = 'scrapper' | 'boomer' | 'sniper' | 'juggernaut';

export interface FightingStyleSpec {
  id: FightingStyleId;
  name: string;
  tagline: string;
  primaryRole: string;
  runSpeed: number;
  jumpSpeed: number;
  maxHp: number;
  primaryCooldownSec: number;
  secondaryCooldownSec: number;
  primaryColor: number;
  visorColor: number;
  unlockKills: number;
}

export const FIGHTING_STYLES: readonly FightingStyleSpec[] = [
  {
    id: 'brawler',
    name: 'Brawler',
    tagline: 'Snappy hydraulic haymakers, double-hop, & meteor ground slam.',
    primaryRole: 'Heavy comic knockback swings, barrel punches, and shockwave slams.',
    runSpeed: 7.4,
    jumpSpeed: 13.8,
    maxHp: 130,
    primaryCooldownSec: 0.34,
    secondaryCooldownSec: 1.25,
    primaryColor: 0xe8483c,
    visorColor: 0xffd166,
    unlockKills: 0,
  },
  {
    id: 'marksman',
    name: 'Marksman',
    tagline: 'Kinetic longbow bolts that blast foes into Ring-Out pits & barrels.',
    primaryRole: 'Fast aimed bow shots, triple-bolt spread, and nimble air mobility.',
    runSpeed: 8.1,
    jumpSpeed: 14.4,
    maxHp: 105,
    primaryCooldownSec: 0.36,
    secondaryCooldownSec: 1.15,
    primaryColor: 0x3298ff,
    visorColor: 0x7ef9ff,
    unlockKills: 0,
  },
  {
    id: 'road-warrior',
    name: 'Road Warrior',
    tagline: 'Spawns by the Iron Hog buggy — turbo ram jumps & wrecking wrench.',
    primaryRole: 'Suspension buggy rams that send ragdolls soaring off the deck.',
    runSpeed: 7.2,
    jumpSpeed: 13.6,
    maxHp: 120,
    primaryCooldownSec: 0.36,
    secondaryCooldownSec: 1.2,
    primaryColor: 0xf5b82e,
    visorColor: 0x52ffa8,
    unlockKills: 0,
  },
];

export type ArenaId = 'scrapyard' | 'foundry-bridge' | 'pit-crucible';

export interface FloorDeckSpec {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface BouncePadSpec {
  x: number;
  y: number;
  w: number;
  launchVy: number;
  launchVx: number;
}

export interface ArenaSpec {
  id: ArenaId;
  name: string;
  subtitle: string;
  skyTop: number;
  skyBottom: number;
  steelTint: number;
  floors: FloorDeckSpec[];
  bouncePads: BouncePadSpec[];
  sawPositions: Array<{ x: number; y: number; r: number }>;
  catwalkPlatforms: Array<{ x: number; y: number; w: number; h: number; collapsible: boolean; chainAnchors?: [number, number] }>;
  cratePositions: Array<{ x: number; y: number; explosive: boolean }>;
  playerSpawn: { x: number; y: number };
  vehicleSpawn: { x: number; y: number };
  enemySpawns: Array<{ x: number; y: number }>;
}

export const ARENAS: readonly ArenaSpec[] = [
  {
    id: 'scrapyard',
    name: 'Scrapyard Pit',
    subtitle: 'Twin Ring-Out drop edges, hydraulic bounce pads, & Iron Hog.',
    skyTop: 0x1a1311,
    skyBottom: 0x382319,
    steelTint: 0x5c534c,
    floors: [
      { x: 560, y: 582, w: 860, h: 48 }, // Ring-out pits on left (<130) & right (>990)!
    ],
    bouncePads: [
      { x: 205, y: 552, w: 68, launchVy: -17.5, launchVx: 3.4 },
      { x: 915, y: 552, w: 68, launchVy: -17.5, launchVx: -3.4 },
    ],
    sawPositions: [{ x: 560, y: 566, r: 28 }],
    catwalkPlatforms: [
      { x: 355, y: 395, w: 220, h: 18, collapsible: true, chainAnchors: [275, 435] },
      { x: 765, y: 395, w: 220, h: 18, collapsible: true, chainAnchors: [685, 845] },
    ],
    cratePositions: [
      { x: 390, y: 530, explosive: true },
      { x: 465, y: 530, explosive: false },
      { x: 715, y: 530, explosive: true },
      { x: 765, y: 356, explosive: true },
    ],
    playerSpawn: { x: 265, y: 492 },
    vehicleSpawn: { x: 335, y: 506 },
    enemySpawns: [
      { x: 810, y: 470 },
      { x: 765, y: 330 },
      { x: 640, y: 470 },
      { x: 355, y: 330 },
    ],
  },
  {
    id: 'foundry-bridge',
    name: 'Hanging Gantry',
    subtitle: 'Chain-suspended center bridge over a lethal Ring-Out abyss.',
    skyTop: 0x151018,
    skyBottom: 0x3b1d17,
    steelTint: 0x62555d,
    floors: [
      { x: 185, y: 576, w: 270, h: 52 },
      { x: 935, y: 576, w: 270, h: 52 },
    ],
    bouncePads: [
      { x: 278, y: 544, w: 62, launchVy: -18.2, launchVx: 5.5 },
      { x: 842, y: 544, w: 62, launchVy: -18.2, launchVx: -5.5 },
    ],
    sawPositions: [{ x: 112, y: 548, r: 28 }],
    catwalkPlatforms: [
      { x: 560, y: 446, w: 330, h: 20, collapsible: true, chainAnchors: [425, 695] },
      { x: 560, y: 298, w: 230, h: 18, collapsible: true, chainAnchors: [470, 650] },
    ],
    cratePositions: [
      { x: 500, y: 406, explosive: true },
      { x: 620, y: 406, explosive: true },
      { x: 560, y: 260, explosive: true },
      { x: 920, y: 520, explosive: false },
    ],
    playerSpawn: { x: 190, y: 486 },
    vehicleSpawn: { x: 540, y: 392 },
    enemySpawns: [
      { x: 925, y: 472 },
      { x: 560, y: 236 },
      { x: 635, y: 386 },
      { x: 880, y: 472 },
    ],
  },
  {
    id: 'pit-crucible',
    name: 'Crucible Boss',
    subtitle: 'High-stakes center super-launcher & Scrap Juggernaut showdown.',
    skyTop: 0x10161d,
    skyBottom: 0x26323d,
    steelTint: 0x4d5d6b,
    floors: [
      { x: 300, y: 582, w: 370, h: 48 },
      { x: 820, y: 582, w: 370, h: 48 },
    ],
    bouncePads: [
      { x: 560, y: 518, w: 84, launchVy: -19.5, launchVx: 0 },
    ],
    sawPositions: [
      { x: 215, y: 556, r: 28 },
      { x: 905, y: 556, r: 28 },
    ],
    catwalkPlatforms: [
      { x: 315, y: 402, w: 220, h: 18, collapsible: true, chainAnchors: [230, 400] },
      { x: 805, y: 402, w: 220, h: 18, collapsible: true, chainAnchors: [720, 890] },
      { x: 560, y: 280, w: 230, h: 18, collapsible: true, chainAnchors: [470, 650] },
    ],
    cratePositions: [
      { x: 315, y: 362, explosive: true },
      { x: 805, y: 362, explosive: true },
      { x: 560, y: 240, explosive: true },
      { x: 430, y: 530, explosive: true },
      { x: 690, y: 530, explosive: true },
    ],
    playerSpawn: { x: 270, y: 492 },
    vehicleSpawn: { x: 350, y: 506 },
    enemySpawns: [
      { x: 815, y: 472 },
      { x: 805, y: 332 },
      { x: 560, y: 218 },
      { x: 705, y: 472 },
    ],
  },
];

export function getStyleSpec(id: FightingStyleId): FightingStyleSpec {
  return FIGHTING_STYLES.find((s) => s.id === id) ?? FIGHTING_STYLES[0]!;
}

export function getArenaSpec(id: ArenaId): ArenaSpec {
  return ARENAS.find((a) => a.id === id) ?? ARENAS[0]!;
}
