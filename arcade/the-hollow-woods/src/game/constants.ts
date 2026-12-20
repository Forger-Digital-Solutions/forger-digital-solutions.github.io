export const GAME_SLUG = 'the-hollow-woods';
export const GAME_TITLE = 'The Hollow Woods';
export const GAME_VERSION = '2.0.0-prototype';

export const VIEW_WIDTH = 960;
export const VIEW_HEIGHT = 600;
export const WORLD_WIDTH = 1600;
export const WORLD_HEIGHT = 1200;
export const MAP_SIZE = 1600;
export const CABIN_X = 800;
export const CABIN_Y = 600;
export const FIXED_DT = 1 / 60;

export const DAY_DURATION_SEC = 75;
export const NIGHT_DURATION_SEC = 50;
export const BROADCAST_DURATION_SEC = 35;

export type ThreatId = 'watcher' | 'mimic' | 'hollow-one';
export type WeatherId = 'clear' | 'mist' | 'rain';
export type PhaseId = 'day' | 'night' | 'broadcast';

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
    name: 'The Pale Stalker',
    archetype: 'Tests unlatched doors, shreds window boards, and recoils from focused glare.',
    counterplaySummary: 'Board cabin windows, set Bear Traps inside doorways, and sear it with your direct Flashlight beam or a Flare.',
    clues: [
      'Sawmill Ledger: "Three-toed gouges tore the steel table. Whatever came out of the west pines hates direct halogen glare."',
      'Watchtower Log: "It circled the homestead walls testing latches one by one. Planks buy seconds; steel jaw-traps buy a life."',
      'Root Chapel Note: "Three signal fuses power the Homestead Radio. When it broadcasts, hold the cabin until the rescue flare rises."',
    ],
    silhouetteColor: 0x0d1418,
    eyeColor: 0xd8f8ff,
  },
  mimic: {
    id: 'mimic',
    name: 'The Echo Mimic',
    archetype: 'Lures victims outside with phantom door knocks before lunging from flank windows.',
    counterplaySummary: 'Trust wall dust-ripples over distant echoes; reinforce both windows before starting the Radio Broadcast.',
    clues: [
      'Sawmill Ledger: "Heard my own voice calling from the logging road while the back latch rattled."',
      'Watchtower Log: "Do not open the front door for a knock without sweeping the beams first."',
      'Root Chapel Note: "Three signal fuses restore the cabin radio. Hold out thirty-five seconds once the signal climbs."',
    ],
    silhouetteColor: 0x1a1320,
    eyeColor: 0xffc05a,
  },
  'hollow-one': {
    id: 'hollow-one',
    name: 'The Hollow One',
    archetype: 'Relentless timberline hunter drawn to sprinting footsteps and generator noise.',
    counterplaySummary: 'Lay Bear Traps at breach points, dodge-dash past lunges, and burn Flares during the radio finale.',
    clues: [
      'Sawmill Ledger: "Branches snapped cleanly down the west trail—heavy stride, zero boot prints."',
      'Watchtower Log: "Bear traps clamp it down for four full seconds. Keep wood ready to re-board shattered frames."',
      'Root Chapel Note: "Install all three fuses in the Homestead Radio Console to summon extraction at dawn."',
    ],
    silhouetteColor: 0x0f1a14,
    eyeColor: 0x7ef0a8,
  },
};

export const ALL_THREAT_IDS: readonly ThreatId[] = ['watcher', 'mimic', 'hollow-one'];
