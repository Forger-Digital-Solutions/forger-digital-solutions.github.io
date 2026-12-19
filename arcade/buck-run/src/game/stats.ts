import type { GameMode } from './constants';

/** Per-run statistics. Used for achievements, results, and the save file. */
export interface RunStats {
  mode: GameMode;
  score: number;
  distanceM: number;
  acorns: number;
  nearMisses: number;
  bulletsDodged: number;
  roadsCrossed: number;
  highwaysCrossed: number;
  forestsCrossed: number;
  huntingCrossed: number;
  streamsCrossed: number;
  streamsClean: number;
  feverActivations: number;
  damageTaken: number;
  dodges: number;
  trapsTriggered: number;
  durationSec: number;
}

export function createRunStats(mode: GameMode): RunStats {
  return {
    mode,
    score: 0,
    distanceM: 0,
    acorns: 0,
    nearMisses: 0,
    bulletsDodged: 0,
    roadsCrossed: 0,
    highwaysCrossed: 0,
    forestsCrossed: 0,
    huntingCrossed: 0,
    streamsCrossed: 0,
    streamsClean: 0,
    feverActivations: 0,
    damageTaken: 0,
    dodges: 0,
    trapsTriggered: 0,
    durationSec: 0,
  };
}
