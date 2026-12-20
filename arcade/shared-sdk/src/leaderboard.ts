/**
 * LeaderboardClient — Local personal-best records store.
 * Public remote leaderboards are intentionally disabled until server-side validation
 * and abuse protection exist; never rely on client-generated checksums for trust.
 */

import { probeBrowserStorage, type StorageLike } from './save';

export interface LocalRecordEntry {
  mode: string;
  score: number;
  detail: string;
  recordedAt: string;
}

export class LeaderboardClient {
  readonly gameSlug: string;
  readonly publicLeaderboardEnabled = false;
  readonly publicLeaderboardReason =
    'Public competitive leaderboards are security-gated pending server-side validation and anti-abuse protection.';
  private readonly storageKey: string;
  private readonly storage: StorageLike | null;

  constructor(gameSlug: string, storage?: StorageLike | null) {
    this.gameSlug = gameSlug;
    this.storageKey = `fds-arcade:records:${gameSlug}:v1`;
    this.storage = storage === undefined ? probeBrowserStorage() : storage;
  }

  listRecords(mode?: string): LocalRecordEntry[] {
    if (!this.storage) return [];
    try {
      const raw = this.storage.getItem(this.storageKey);
      if (!raw) return [];
      const parsed: unknown = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      const clean = parsed.filter(
        (item): item is LocalRecordEntry =>
          typeof item === 'object' &&
          item !== null &&
          typeof (item as LocalRecordEntry).mode === 'string' &&
          typeof (item as LocalRecordEntry).score === 'number' &&
          Number.isFinite((item as LocalRecordEntry).score),
      );
      const filtered = mode ? clean.filter((e) => e.mode === mode) : clean;
      return filtered.sort((a, b) => b.score - a.score);
    } catch {
      return [];
    }
  }

  recordLocalScore(mode: string, score: number, detail = '', maxPerMode = 10): { isNewBest: boolean; bestScore: number } {
    const safeScore = Math.max(0, Math.floor(Number.isFinite(score) ? score : 0));
    const existing = this.listRecords();
    const modeRecords = existing.filter((e) => e.mode === mode);
    const prevBest = modeRecords.length > 0 ? Math.max(...modeRecords.map((e) => e.score)) : 0;
    const isNewBest = safeScore > prevBest;

    const others = existing.filter((e) => e.mode !== mode);
    const nextMode = [
      ...modeRecords,
      { mode, score: safeScore, detail, recordedAt: new Date().toISOString() },
    ]
      .sort((a, b) => b.score - a.score)
      .slice(0, maxPerMode);

    if (this.storage) {
      try {
        this.storage.setItem(this.storageKey, JSON.stringify([...others, ...nextMode]));
      } catch {
        // Ignore quota errors gracefully
      }
    }
    return { isNewBest, bestScore: Math.max(prevBest, safeScore) };
  }

  getBestScore(mode: string): number {
    const records = this.listRecords(mode);
    return records.length > 0 ? records[0]!.score : 0;
  }
}
