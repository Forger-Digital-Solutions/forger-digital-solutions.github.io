/**
 * DailyChallengeService — Deterministic UTC calendar challenge seed generator.
 */

export function utcDateKey(date: Date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

export function formatUtcDateLabel(date: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date);
}

export function secondsUntilNextUtcMidnight(date: Date = new Date()): number {
  const next = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + 1);
  return Math.max(0, Math.floor((next - date.getTime()) / 1000));
}

export class DailyChallengeService {
  readonly gameSlug: string;
  readonly rulesetVersion: string;

  constructor(gameSlug: string, rulesetVersion: string = '1.0') {
    this.gameSlug = gameSlug;
    this.rulesetVersion = rulesetVersion;
  }

  getDateKey(date: Date = new Date()): string {
    return utcDateKey(date);
  }

  getSeed(date: Date | string = new Date()): string {
    const day = typeof date === 'string' ? date : utcDateKey(date);
    return `fds:${this.gameSlug}:daily:v${this.rulesetVersion}:${day}`;
  }

  getCountdownLabel(date: Date = new Date()): string {
    const total = secondsUntilNextUtcMidnight(date);
    const hrs = Math.floor(total / 3600);
    const mins = Math.floor((total % 3600) / 60);
    return `${hrs}h ${String(mins).padStart(2, '0')}m`;
  }
}
