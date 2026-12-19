import type { RunStats } from './stats';

export type BuckId = 'classic' | 'albino' | 'golden' | 'midnight' | 'sunglasses';

export interface BuckDefinition {
  id: BuckId;
  name: string;
  tagline: string;
  unlockText: string;
  icon: string;
}

export interface AchievementDefinition {
  id: string;
  name: string;
  description: string;
  icon: string;
  condition: (run: RunStats) => boolean;
}

export interface BuckUnlockContext {
  run: RunStats;
  career: {
    totalAcorns: number;
    totalFeverActivations: number;
    bestScore: number;
  };
}

export const BUCKS: BuckDefinition[] = [
  {
    id: 'classic',
    name: 'Classic Buck',
    tagline: 'The original woodland legend.',
    unlockText: 'Available from the start.',
    icon: 'deer',
  },
  {
    id: 'albino',
    name: 'Albino Buck',
    tagline: 'Ghost of the treeline.',
    unlockText: 'Reach 250 m in one run.',
    icon: 'snow',
  },
  {
    id: 'golden',
    name: 'Golden Buck',
    tagline: 'Worth more than the bounty.',
    unlockText: 'Collect 30 acorns across all runs.',
    icon: 'star',
  },
  {
    id: 'midnight',
    name: 'Midnight Buck',
    tagline: 'Owns the night shift.',
    unlockText: 'Activate Buck Fever 5 times across all runs.',
    icon: 'moon',
  },
  {
    id: 'sunglasses',
    name: 'Sunglasses Buck',
    tagline: 'Too cool to be hunted.',
    unlockText: 'Score 2,500 points in one run.',
    icon: 'cool',
  },
];

export const ACHIEVEMENTS: AchievementDefinition[] = [
  {
    id: 'first_crossing',
    name: 'First Crossing',
    description: 'Complete a country road.',
    icon: 'road',
    condition: (run) => run.roadsCrossed >= 1,
  },
  {
    id: 'road_warrior',
    name: 'Road Warrior',
    description: 'Cross 8 road chunks in one run.',
    icon: 'roads',
    condition: (run) => run.roadsCrossed + run.highwaysCrossed >= 8,
  },
  {
    id: 'bullet_dodger',
    name: 'Bullet Dodger',
    description: 'Dodge 8 bullets in one run.',
    icon: 'bullet',
    condition: (run) => run.bulletsDodged >= 8,
  },
  {
    id: 'buck_fever',
    name: 'Buck Fever',
    description: 'Activate Buck Fever for the first time.',
    icon: 'bolt',
    condition: (run) => run.feverActivations >= 1,
  },
  {
    id: 'highway_survivor',
    name: 'Highway Survivor',
    description: 'Cross a multi-lane highway.',
    icon: 'highway',
    condition: (run) => run.highwaysCrossed >= 1,
  },
  {
    id: 'close_call',
    name: 'Close Call',
    description: 'Record 5 vehicle near misses in one run.',
    icon: 'wind',
    condition: (run) => run.nearMisses >= 5,
  },
  {
    id: 'acorn_collector',
    name: 'Acorn Collector',
    description: 'Collect 15 acorns in one run.',
    icon: 'acorn',
    condition: (run) => run.acorns >= 15,
  },
  {
    id: 'untouchable',
    name: 'Untouchable',
    description: 'Reach 250 m in one run without taking damage.',
    icon: 'shield',
    condition: (run) => run.distanceM >= 250 && run.damageTaken === 0,
  },
  {
    id: 'forest_legend',
    name: 'Forest Legend',
    description: 'Travel 750 m in one run.',
    icon: 'tree',
    condition: (run) => run.distanceM >= 750,
  },
  {
    id: 'open_season_champion',
    name: 'Open Season Champion',
    description: 'Score 3,000 points in a Daily Challenge.',
    icon: 'trophy',
    condition: (run) => run.mode === 'daily' && run.score >= 3000,
  },
  {
    id: 'fever_pitch',
    name: 'Fever Pitch',
    description: 'Activate Buck Fever 3 times in one run.',
    icon: 'flame',
    condition: (run) => run.feverActivations >= 3,
  },
  {
    id: 'dry_hooves',
    name: 'Dry Hooves',
    description: 'Cross a stream without falling in.',
    icon: 'water',
    condition: (run) => run.streamsClean >= 1,
  },
];

export function evaluateAchievements(run: RunStats): string[] {
  return ACHIEVEMENTS.filter((achievement) => achievement.condition(run)).map((achievement) => achievement.id);
}

export function evaluateBucks(context: BuckUnlockContext): BuckId[] {
  const { run, career } = context;
  const unlocked: BuckId[] = ['classic'];
  if (run.distanceM >= 250) unlocked.push('albino');
  if (career.totalAcorns >= 30) unlocked.push('golden');
  if (career.totalFeverActivations >= 5) unlocked.push('midnight');
  if (Math.max(run.score, career.bestScore) >= 2500) unlocked.push('sunglasses');
  return unlocked;
}

export function getAchievement(id: string): AchievementDefinition | undefined {
  return ACHIEVEMENTS.find((achievement) => achievement.id === id);
}

export function getBuck(id: string): BuckDefinition | undefined {
  return BUCKS.find((buck) => buck.id === id);
}
