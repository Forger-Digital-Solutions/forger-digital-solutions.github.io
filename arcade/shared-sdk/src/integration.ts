/**
 * ArcadeIntegration — Website navigation links, fullscreen helper, and shared
 * local-records summary bridge so the /arcade/ hub displays player personal bests.
 */

import { probeBrowserStorage, type StorageLike } from './save';

export const FDS_ARCADE_HUB_URL = '/arcade/';
export const FDS_HOME_URL = '/';
export const FDS_ARCADE_SUMMARY_KEY = 'fds-arcade:hub-summary:v1';

export interface ArcadeGameSummary {
  slug: string;
  bestScore: number;
  bestLabel: string;
  runs: number;
  achievementsUnlocked: number;
  achievementsTotal: number;
  updatedAt: string;
}

export class ArcadeIntegration {
  readonly slug: string;
  readonly title: string;
  private readonly storage: StorageLike | null;

  constructor(slug: string, title: string, storage?: StorageLike | null) {
    this.slug = slug;
    this.title = title;
    this.storage = storage === undefined ? probeBrowserStorage() : storage;
  }

  publishHubSummary(summary: Omit<ArcadeGameSummary, 'slug' | 'updatedAt'>): boolean {
    if (!this.storage) return false;
    try {
      const existing = readAllArcadeSummaries(this.storage);
      existing[this.slug] = {
        ...summary,
        slug: this.slug,
        updatedAt: new Date().toISOString(),
      };
      this.storage.setItem(FDS_ARCADE_SUMMARY_KEY, JSON.stringify(existing));
      return true;
    } catch {
      return false;
    }
  }

  async toggleFullscreen(element?: HTMLElement | null): Promise<boolean> {
    if (typeof document === 'undefined') return false;
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
        return false;
      }
      const target = element ?? document.documentElement;
      if (typeof target.requestFullscreen === 'function') {
        await target.requestFullscreen();
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }
}

export function readAllArcadeSummaries(storage: StorageLike | null = probeBrowserStorage()): Record<string, ArcadeGameSummary> {
  if (!storage) return {};
  try {
    const raw = storage.getItem(FDS_ARCADE_SUMMARY_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return {};
    return parsed as Record<string, ArcadeGameSummary>;
  } catch {
    return {};
  }
}
