import { FEVER_MAX } from './constants';

export const FEVER_ENERGY = {
  nearMiss: 12,
  bulletDodge: 16,
  acorn: 3,
  forestCross: 5,
  roadCross: 8,
  highwayCross: 12,
  huntingCross: 10,
  streamCross: 12,
  milestone: 6,
} as const;

export function addFever(current: number, amount: number, active: boolean): number {
  if (active || amount <= 0) return Math.max(0, Math.min(FEVER_MAX, current));
  return Math.max(0, Math.min(FEVER_MAX, current + amount));
}

export function canActivateFever(meter: number, active: boolean, remaining: number): boolean {
  return !active && meter >= FEVER_MAX && remaining <= 0;
}

/** Remaining Fever fraction, 1 at activation falling to 0 at the end. */
export function feverFraction(remaining: number, duration: number): number {
  if (remaining <= 0 || duration <= 0) return 0;
  return Math.max(0, Math.min(1, remaining / duration));
}
