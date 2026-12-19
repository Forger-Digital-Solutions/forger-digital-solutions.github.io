import { getBrowserStorage, type StorageLike } from './storage';

/**
 * Privacy-conscious analytics with a local, aggregate-only store.
 *
 * No network request is made by this module. If the FDS site provides a
 * consented analytics adapter at window.fdsBuckRunAnalytics, allowlisted,
 * non-personal events are forwarded to it. Local browser totals are NOT
 * website traffic and must never be presented as such.
 */

export const ANALYTICS_KEY = 'buck-run:analytics:v1';

export const ALLOWED_ANALYTICS_EVENTS = [
  'game_start',
  'session_complete',
  'daily_start',
  'achievement_unlocked',
  'gameplay_error',
] as const;

export type AnalyticsEventName = (typeof ALLOWED_ANALYTICS_EVENTS)[number];
export type DeviceCategory = 'desktop' | 'mobile' | 'tablet' | 'other';
export type AnalyticsValue = string | number | boolean;
export type AnalyticsProps = Record<string, AnalyticsValue>;

export interface AnalyticsAdapter {
  track(event: string, props?: AnalyticsProps): void;
}

export interface LocalAnalyticsTotals {
  gameStarts: number;
  sessionsCompleted: number;
  totalSessionMs: number;
  dailyStarts: number;
  returningSessions: number;
  achievementsUnlocked: number;
  errors: number;
  byDevice: Record<DeviceCategory, number>;
  byMode: { classic: number; daily: number };
  lastEventDate: string;
}

declare global {
  interface Window {
    fdsBuckRunAnalytics?: AnalyticsAdapter;
  }
}

export function createEmptyTotals(): LocalAnalyticsTotals {
  return {
    gameStarts: 0,
    sessionsCompleted: 0,
    totalSessionMs: 0,
    dailyStarts: 0,
    returningSessions: 0,
    achievementsUnlocked: 0,
    errors: 0,
    byDevice: { desktop: 0, mobile: 0, tablet: 0, other: 0 },
    byMode: { classic: 0, daily: 0 },
    lastEventDate: '',
  };
}

export function normalizeAnalyticsTotals(raw: unknown): LocalAnalyticsTotals {
  const base = createEmptyTotals();
  if (typeof raw !== 'object' || raw === null) return base;
  const source = raw as Record<string, unknown>;
  const num = (value: unknown): number =>
    typeof value === 'number' && Number.isFinite(value) && value >= 0 ? Math.floor(value) : 0;

  base.gameStarts = num(source.gameStarts);
  base.sessionsCompleted = num(source.sessionsCompleted);
  base.totalSessionMs = num(source.totalSessionMs);
  base.dailyStarts = num(source.dailyStarts);
  base.returningSessions = num(source.returningSessions);
  base.achievementsUnlocked = num(source.achievementsUnlocked);
  base.errors = num(source.errors);
  base.lastEventDate = typeof source.lastEventDate === 'string' ? source.lastEventDate.slice(0, 10) : '';

  if (typeof source.byDevice === 'object' && source.byDevice !== null) {
    const devices = source.byDevice as Record<string, unknown>;
    base.byDevice.desktop = num(devices.desktop);
    base.byDevice.mobile = num(devices.mobile);
    base.byDevice.tablet = num(devices.tablet);
    base.byDevice.other = num(devices.other);
  }
  if (typeof source.byMode === 'object' && source.byMode !== null) {
    const modes = source.byMode as Record<string, unknown>;
    base.byMode.classic = num(modes.classic);
    base.byMode.daily = num(modes.daily);
  }
  return base;
}

export function detectDeviceCategory(): DeviceCategory {
  if (typeof navigator === 'undefined' || typeof window === 'undefined') return 'other';
  const ua = navigator.userAgent || '';
  const touch = (navigator.maxTouchPoints ?? 0) > 0;
  if (/ipad|tablet|playbook|silk/i.test(ua)) return 'tablet';
  if (/mobi|iphone|ipod|android.*mobile/i.test(ua)) return 'mobile';
  if (touch && Math.min(window.innerWidth, window.innerHeight) >= 600) return 'tablet';
  if (/android/i.test(ua)) return 'tablet';
  if (ua) return 'desktop';
  return 'other';
}

export function scoreBucket(score: number): string {
  if (score < 500) return '0-499';
  if (score < 1500) return '500-1499';
  if (score < 3000) return '1500-2999';
  if (score < 6000) return '3000-5999';
  return '6000+';
}

export function durationBucket(ms: number): string {
  const seconds = Math.max(0, ms) / 1000;
  if (seconds < 30) return '0-29s';
  if (seconds < 120) return '30-119s';
  if (seconds < 300) return '2-4m';
  if (seconds < 600) return '5-9m';
  return '10m+';
}

function privacySignalEnabled(): boolean {
  if (typeof navigator === 'undefined') return false;
  const nav = navigator as Navigator & { globalPrivacyControl?: boolean };
  if (nav.globalPrivacyControl === true) return true;
  if (typeof window !== 'undefined') {
    const win = window as Window & { doNotTrack?: string };
    const dnt = win.doNotTrack ?? (navigator as Navigator & { doNotTrack?: string }).doNotTrack;
    if (dnt === '1' || dnt === 'yes') return true;
  }
  return false;
}

/** Remove anything that is not on the allowlist before an optional external hand-off. */
export function sanitizeExternalProps(event: AnalyticsEventName, props: AnalyticsProps): AnalyticsProps {
  const out: AnalyticsProps = {};
  if (props.mode === 'classic' || props.mode === 'daily') out.mode = props.mode;
  if (props.device === 'desktop' || props.device === 'mobile' || props.device === 'tablet' || props.device === 'other') {
    out.device = props.device;
  }
  if (typeof props.score === 'number' && event === 'session_complete') out.score_bucket = scoreBucket(props.score);
  if (event === 'session_complete' || event === 'daily_start') {
    const ms = typeof props.duration_ms === 'number' ? props.duration_ms : 0;
    out.duration_bucket = durationBucket(ms);
  }
  if (event === 'achievement_unlocked' && typeof props.achievement_id === 'string' && /^[a-z0-9_]{1,48}$/.test(props.achievement_id)) {
    out.achievement_id = props.achievement_id;
  }
  if (event === 'gameplay_error' && typeof props.error_kind === 'string' && /^[a-z0-9_]{1,48}$/.test(props.error_kind)) {
    out.error_kind = props.error_kind;
  }
  return out;
}

export class AnalyticsClient implements AnalyticsAdapter {
  private totals: LocalAnalyticsTotals;
  private readonly storage: StorageLike | null;
  private readonly external: AnalyticsAdapter | null;
  private readonly privacySignal: boolean;

  constructor(
    storage: StorageLike | null = getBrowserStorage(),
    external: AnalyticsAdapter | null = typeof window !== 'undefined' ? window.fdsBuckRunAnalytics ?? null : null,
  ) {
    this.storage = storage;
    this.external = external;
    this.privacySignal = privacySignalEnabled();
    this.totals = this.load();
  }

  get localOnly(): boolean {
    return this.privacySignal || !this.external;
  }

  getTotals(): LocalAnalyticsTotals {
    return JSON.parse(JSON.stringify(this.totals)) as LocalAnalyticsTotals;
  }

  track(event: string, props: AnalyticsProps = {}): void {
    if (!(ALLOWED_ANALYTICS_EVENTS as readonly string[]).includes(event)) return;
    const name = event as AnalyticsEventName;
    const device: DeviceCategory =
      props.device === 'desktop' || props.device === 'mobile' || props.device === 'tablet' || props.device === 'other'
        ? props.device
        : 'other';
    const mode = props.mode === 'daily' ? 'daily' : 'classic';
    const today = new Date().toISOString().slice(0, 10);
    const wasEmpty = this.totals.gameStarts === 0;

    switch (name) {
      case 'game_start':
        this.totals.gameStarts++;
        this.totals.byDevice[device]++;
        this.totals.byMode[mode]++;
        if (!wasEmpty || this.totals.lastEventDate !== '') this.totals.returningSessions++;
        break;
      case 'session_complete':
        this.totals.sessionsCompleted++;
        this.totals.totalSessionMs += typeof props.duration_ms === 'number' ? Math.max(0, Math.round(props.duration_ms)) : 0;
        break;
      case 'daily_start':
        this.totals.dailyStarts++;
        break;
      case 'achievement_unlocked':
        this.totals.achievementsUnlocked++;
        break;
      case 'gameplay_error':
        this.totals.errors++;
        break;
    }
    this.totals.lastEventDate = today;
    this.save();

    if (this.external && !this.privacySignal) {
      try {
        this.external.track(name, sanitizeExternalProps(name, props));
      } catch {
        // An analytics failure must never affect gameplay.
      }
    }
  }

  private load(): LocalAnalyticsTotals {
    if (!this.storage) return createEmptyTotals();
    try {
      const raw = this.storage.getItem(ANALYTICS_KEY);
      return raw ? normalizeAnalyticsTotals(JSON.parse(raw)) : createEmptyTotals();
    } catch {
      return createEmptyTotals();
    }
  }

  private save(): void {
    if (!this.storage) return;
    try {
      this.storage.setItem(ANALYTICS_KEY, JSON.stringify(this.totals));
    } catch {
      // Storage may be disabled or full; local totals are best-effort.
    }
  }
}
