export const GAME_SLUG = 'ragdoll-rampage';
export const GAME_TITLE = 'Ragdoll Rampage';
export const GAME_VERSION = '1.0.0';

export const ARENA_WIDTH = 1120;
export const ARENA_HEIGHT = 630;
export const FIXED_DT = 1 / 60;

export type FightingStyleId = 'brawler' | 'marksman' | 'road-warrior';

export interface FightingStyleSpec {
  id: FightingStyleId;
  name: string;
  tagline: string;
  primaryRole: string;
  moveForce: number;
  jumpImpulse: number;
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
    tagline: 'Hydraulic gauntlets, massive knockback, and grapple throws.',
    primaryRole: 'Close-range haymakers, physical crate/foe throws, and ground slam shockwaves.',
    moveForce: 0.0082,
    jumpImpulse: -0.072,
    maxHp: 120,
    primaryCooldownSec: 0.42,
    secondaryCooldownSec: 1.35,
    primaryColor: 0xe8483c,
    visorColor: 0xffd166,
    unlockKills: 0,
  },
  {
    id: 'marksman',
    name: 'Marksman',
    tagline: 'Kinetic recurve longbow with high-impulse pinning arrows.',
    primaryRole: 'Aimed parabolic bow shots that launch foes into arena saws and fuel barrels.',
    moveForce: 0.0086,
    jumpImpulse: -0.076,
    maxHp: 95,
    primaryCooldownSec: 0.48,
    secondaryCooldownSec: 1.05,
    primaryColor: 0x3298ff,
    visorColor: 0x7ef9ff,
    unlockKills: 0,
  },
  {
    id: 'road-warrior',
    name: 'Road Warrior',
    tagline: 'Starts near the Iron Hog buggy with boosted torque & ram armor.',
    primaryRole: 'High-speed vehicle rams, suspension jumps, and contextual mount/dismount brawling.',
    moveForce: 0.0078,
    jumpImpulse: -0.07,
    maxHp: 110,
    primaryCooldownSec: 0.44,
    secondaryCooldownSec: 1.5,
    primaryColor: 0xf5b82e,
    visorColor: 0x52ffa8,
    unlockKills: 0,
  },
];

export type ArenaId = 'scrapyard' | 'foundry-bridge' | 'pit-crucible';

export interface ArenaSpec {
  id: ArenaId;
  name: string;
  subtitle: string;
  skyTop: number;
  skyBottom: number;
  steelTint: number;
  sawPositions: Array<{ x: number; y: number; r: number }>;
  catwalkPlatforms: Array<{ x: number; y: number; w: number; h: number; collapsible: boolean }>;
  cratePositions: Array<{ x: number; y: number; explosive: boolean }>;
  playerSpawn: { x: number; y: number };
  vehicleSpawn: { x: number; y: number };
}

export const ARENAS: readonly ArenaSpec[] = [
  {
    id: 'scrapyard',
    name: 'Ironworks Yard',
    subtitle: 'Open scrapyard floor, destructible crates, and central gantry.',
    skyTop: 0x1a1311,
    skyBottom: 0x35221a,
    steelTint: 0x5c534c,
    sawPositions: [{ x: 1030, y: 560, r: 34 }],
    catwalkPlatforms: [
      { x: 350, y: 405, w: 210, h: 18, collapsible: true },
      { x: 760, y: 405, w: 210, h: 18, collapsible: true },
    ],
    cratePositions: [
      { x: 420, y: 530, explosive: false },
      { x: 468, y: 530, explosive: true },
      { x: 720, y: 530, explosive: false },
      { x: 760, y: 365, explosive: true },
    ],
    playerSpawn: { x: 135, y: 500 },
    vehicleSpawn: { x: 220, y: 515 },
  },
  {
    id: 'foundry-bridge',
    name: 'Foundry Catwalk',
    subtitle: 'Twin collapsible steel spans over dual grinder pits.',
    skyTop: 0x151018,
    skyBottom: 0x3a1c16,
    steelTint: 0x61555c,
    sawPositions: [
      { x: 120, y: 560, r: 34 },
      { x: 1000, y: 560, r: 34 },
    ],
    catwalkPlatforms: [
      { x: 560, y: 375, w: 280, h: 18, collapsible: true },
      { x: 240, y: 445, w: 165, h: 18, collapsible: false },
      { x: 880, y: 445, w: 165, h: 18, collapsible: false },
    ],
    cratePositions: [
      { x: 520, y: 335, explosive: true },
      { x: 600, y: 335, explosive: false },
      { x: 560, y: 530, explosive: false },
      { x: 860, y: 405, explosive: true },
    ],
    playerSpawn: { x: 240, y: 382 },
    vehicleSpawn: { x: 340, y: 515 },
  },
  {
    id: 'pit-crucible',
    name: 'The Crucible',
    subtitle: 'Tight multi-tier scrap pit packed with fuel barrels and rams.',
    skyTop: 0x10161d,
    skyBottom: 0x26313a,
    steelTint: 0x4d5d6b,
    sawPositions: [{ x: 560, y: 568, r: 38 }],
    catwalkPlatforms: [
      { x: 320, y: 415, w: 220, h: 18, collapsible: true },
      { x: 800, y: 415, w: 220, h: 18, collapsible: true },
      { x: 560, y: 295, w: 210, h: 18, collapsible: true },
    ],
    cratePositions: [
      { x: 320, y: 375, explosive: true },
      { x: 800, y: 375, explosive: true },
      { x: 560, y: 255, explosive: true },
      { x: 430, y: 530, explosive: false },
      { x: 690, y: 530, explosive: false },
    ],
    playerSpawn: { x: 115, y: 500 },
    vehicleSpawn: { x: 210, y: 515 },
  },
];

export function getStyleSpec(id: FightingStyleId): FightingStyleSpec {
  return FIGHTING_STYLES.find((s) => s.id === id) ?? FIGHTING_STYLES[0]!;
}

export function getArenaSpec(id: ArenaId): ArenaSpec {
  return ARENAS.find((a) => a.id === id) ?? ARENAS[0]!;
}
