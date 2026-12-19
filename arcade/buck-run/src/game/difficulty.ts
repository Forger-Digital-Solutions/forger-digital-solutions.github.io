/** Difficulty scales with chunk index. It rises fairly, then grows slowly forever. */

export function tierAt(chunkIndex: number): number {
  if (chunkIndex <= 0) return 0;
  return Math.min(1, chunkIndex / 26);
}

export function difficultyAt(chunkIndex: number): number {
  const tier = tierAt(chunkIndex);
  const late = Math.max(0, chunkIndex - 26) * 0.005;
  return Math.min(1.3, tier + late);
}

/** Extra speed pressure after the main difficulty curve is complete. */
export function lateSpeedMultiplier(chunkIndex: number): number {
  return 1 + Math.min(0.22, Math.max(0, chunkIndex - 26) * 0.004);
}

export function laneSpeed(
  rngValue: number,
  kind: 'road' | 'highway',
  chunkIndex: number,
  tier: number,
): number {
  const base = 78 + 80 * tier + rngValue * 18;
  const roadFactor = kind === 'highway' ? 1.12 : 1;
  return Math.round(base * roadFactor * lateSpeedMultiplier(chunkIndex) * 10) / 10;
}

/** First-time player guidance: these are the fixed early chunks. */
export const INTRO_KINDS = [
  'road',
  'meadow',
  'hunting',
  'rest',
  'stream',
  'rest',
  'highway',
  'rest',
  'forest',
  'road',
  'hunting',
  'rest',
] as const;
