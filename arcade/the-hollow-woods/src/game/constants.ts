export const GAME_SLUG = 'the-hollow-woods';
export const GAME_TITLE = 'The Hollow Woods';
export const GAME_VERSION = '1.0.0';

export const VIEW_WIDTH = 960;
export const VIEW_HEIGHT = 600;
export const MAP_SIZE = 1440;
export const CAMP_X = MAP_SIZE * 0.5;
export const CAMP_Y = MAP_SIZE * 0.5;
export const FIXED_DT = 1 / 60;

export const DAY_DURATION_SEC = 42;
export const NIGHT_DURATION_SEC = 46;
export const TARGET_NIGHTS = 3;

export type ThreatId = 'watcher' | 'mimic' | 'hollow-one';
export type WeatherId = 'clear' | 'mist' | 'rain';
export type CampfireState = 'extinguished' | 'banked' | 'stoked';
export type AlertState = 'dormant' | 'observant' | 'suspicious' | 'searching' | 'hunting';

export interface ThreatSpec {
  id: ThreatId;
  name: string;
  archetype: string;
  counterplaySummary: string;
  clues: readonly [string, string, string];
  silhouetteColor: number;
  eyeColor: number;
}

export const THREAT_SPECS: Record<ThreatId, ThreatSpec> = {
  watcher: {
    id: 'watcher',
    name: 'The Watcher',
    archetype: 'Stalks from pitch shadow; recoils from strong light.',
    counterplaySummary: 'Keep the campfire STOKED and sweep your lantern beam toward its pale reflecting eyes.',
    clues: [
      'Deep vertical claw gouges high on pine bark facing the camp clearing.',
      'A ring of frost-cold ash circling the timber edge where light fades.',
      'Ranger note: "Never let the embers die. It cannot bear direct lantern glare."',
    ],
    silhouetteColor: 0x0b0f14,
    eyeColor: 0xd9f7ff,
  },
  mimic: {
    id: 'mimic',
    name: 'The Mimic',
    archetype: 'Drawn to bright campfires and projects deceptive directional echoes.',
    counterplaySummary: 'BANK or EXTINGUISH the fire when it approaches; distrust distant voice echoes and relocate.',
    clues: [
      'Two sets of identical boot tracks circling the ranger cabin in opposite directions.',
      'A static-warped field radio replaying your own footsteps from the wrong compass bearing.',
      'Ranger note: "Bright flames call it in. Snuff the fire and do not chase voices in the mist."',
    ],
    silhouetteColor: 0x18131d,
    eyeColor: 0xffb84d,
  },
  'hollow-one': {
    id: 'hollow-one',
    name: 'The Hollow One',
    archetype: 'Near-blind predator that hunts strictly by sound and sprinting movement.',
    counterplaySummary: 'Hold CROUCH / STILL when ripples pulse nearby, avoid sprinting, and toss Noise Decoys away.',
    clues: [
      'Thick branches snapped cleanly along a quiet deer path with zero tracks in the mud.',
      'Still rainwater puddles vibrating in concentric rings whenever footsteps fall nearby.',
      'Ranger note: "Lights mean nothing to it. Freeze utterly still or throw a decoy to lead it off."',
    ],
    silhouetteColor: 0x101a14,
    eyeColor: 0x7ef0a8,
  },
};

export const ALL_THREAT_IDS: readonly ThreatId[] = ['watcher', 'mimic', 'hollow-one'];
