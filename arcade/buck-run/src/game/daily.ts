import { GAME_VERSION } from './constants';

/** UTC calendar day in YYYY-MM-DD form. */
export function utcDateString(date: Date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

/**
 * Daily Challenge seed. The same UTC date and game version always produce the
 * same seed, so every player receives the same world layout for that day.
 */
export function dailySeed(date: Date | string = new Date(), version: string = GAME_VERSION): string {
  const day = typeof date === 'string' ? date : utcDateString(date);
  return `buck-run:daily:v${version}:${day}`;
}

export function previousUtcDate(date: Date = new Date()): string {
  const copy = new Date(date.getTime());
  copy.setUTCDate(copy.getUTCDate() - 1);
  return utcDateString(copy);
}

export function formatDailyLabel(date: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date);
}

/** Seconds until the next UTC midnight. */
export function secondsUntilNextUtcDay(date: Date = new Date()): number {
  const next = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + 1);
  return Math.max(0, Math.floor((next - date.getTime()) / 1000));
}
