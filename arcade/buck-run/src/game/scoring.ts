import { MILESTONE_METERS } from './constants';

export const SCORE_VALUES = {
  perTenPixels: 2,
  acorn: 10,
  nearMiss: 25,
  bulletDodge: 30,
  feverActivate: 50,
  milestone: 100,
} as const;

export const CHUNK_BASE_POINTS: Record<string, number> = {
  road: 60,
  highway: 140,
  forest: 40,
  hunting: 70,
  stream: 90,
  meadow: 20,
  rest: 0,
};

export function chunkPoints(kind: string, tier: number, multiplier = 1): number {
  const base = CHUNK_BASE_POINTS[kind] ?? 0;
  const scaled = Math.round(base * (1 + 0.5 * Math.max(0, tier)));
  return Math.round(scaled * multiplier);
}

export function applyFeverMultiplier(points: number, feverActive: boolean): number {
  return feverActive ? points * 2 : points;
}

export function milestoneCountFor(distanceM: number): number {
  return Math.floor(Math.max(0, distanceM) / MILESTONE_METERS);
}

export function distanceMetersFor(worldY: number, startY: number, pixelsPerMeter: number): number {
  return Math.floor(Math.max(0, worldY - startY) / pixelsPerMeter);
}
