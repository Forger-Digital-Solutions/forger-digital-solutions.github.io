/**
 * BetaAnalyticsClient — Privacy-conscious aggregate telemetry & moderated feedback transport
 * for FDS Arcade Public Beta titles.
 *
 * Privacy guarantees:
 * - Zero cookies, zero persistent user IDs, zero third-party tracking scripts.
 * - Sends only coarse aggregate game events (launch, session_complete, retry) and
 *   voluntary player feedback to Forger Digital Solutions' existing Cloudflare Worker.
 * - Silent on localhost/offline test runners (zero noisy CORS errors), with resilient
 *   fallback to a pre-filled GitHub Issue or Support Email if the network is unreachable.
 */

export type BetaGameSlug = 'buck-run' | 'jungle-swing' | 'ragdoll-rampage' | 'territory-rush';
export type BugCategory = 'none' | 'controls' | 'physics' | 'visual' | 'audio' | 'performance' | 'other';

export interface FeedbackSubmission {
  game: BetaGameSlug;
  vote: 'up' | 'down' | null;
  rating: number | null;
  bugCategory: BugCategory;
  comment: string;
  sessionSec?: number;
}

export interface FeedbackResult {
  ok: boolean;
  mode: 'server' | 'cooldown' | 'validation' | 'fallback';
  message: string;
  fallbackIssueUrl?: string;
}

export const DEFAULT_ARCADE_API_BASE = 'https://kayla-api.forgerdigitalsolutions.workers.dev';
const PRODUCTION_HOSTS = new Set(['forgerdigitalsolutions.com', 'www.forgerdigitalsolutions.com', 'forger-digital-solutions.github.io']);
const COOLDOWN_MS = 15_000;

export function detectClientType(): 'desktop' | 'mobile' {
  if (typeof window === 'undefined') return 'desktop';
  const coarse = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  return coarse || window.innerWidth <= 720 ? 'mobile' : 'desktop';
}

export function buildFallbackIssueUrl(input: FeedbackSubmission, gameTitle: string): string {
  const parts: string[] = [
    `**Game:** ${gameTitle} (\`${input.game}\`) — Public Beta`,
    `**Device:** ${detectClientType()}`,
  ];
  if (input.vote) parts.push(`**Verdict:** ${input.vote === 'up' ? '👍 Enjoyed it' : '👎 Needs improvement'}`);
  if (input.rating) parts.push(`**Rating:** ${input.rating}/5`);
  if (input.bugCategory !== 'none') parts.push(`**Bug Category:** ${input.bugCategory}`);
  if (input.comment.trim()) parts.push(`\n**Feedback:**\n${input.comment.trim().slice(0, 400)}`);
  const titlePrefix = input.bugCategory !== 'none' ? `[Beta Bug: ${gameTitle}]` : `[Beta Feedback: ${gameTitle}]`;
  const params = new URLSearchParams({
    title: `${titlePrefix} Player report`,
    body: parts.join('\n'),
  });
  return `https://github.com/Forger-Digital-Solutions/forger-digital-solutions.github.io/issues/new?${params.toString()}`;
}

export class BetaAnalyticsClient {
  readonly game: BetaGameSlug;
  readonly gameTitle: string;
  readonly apiBase: string;
  private readonly forceNetwork: boolean;
  private lastFeedbackAt = 0;

  constructor(game: BetaGameSlug, gameTitle: string, opts?: { apiBase?: string; forceNetwork?: boolean }) {
    this.game = game;
    this.gameTitle = gameTitle;
    this.apiBase = (opts?.apiBase ?? DEFAULT_ARCADE_API_BASE).replace(/\/+$/, '');
    this.forceNetwork = Boolean(opts?.forceNetwork);
  }

  private canTransmit(): boolean {
    if (this.forceNetwork) return true;
    if (typeof window === 'undefined' || typeof fetch !== 'function') return false;
    return PRODUCTION_HOSTS.has(window.location.hostname);
  }

  private postTelemetry(body: Record<string, unknown>): void {
    if (!this.canTransmit()) return;
    const url = `${this.apiBase}/api/arcade/telemetry`;
    const payload = JSON.stringify({ ...body, game: this.game, clientType: detectClientType() });
    try {
      void fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: payload,
        keepalive: true,
        mode: 'cors',
      }).catch(() => { /* telemetry is strictly non-blocking */ });
    } catch {
      // Ignore network errors cleanly
    }
  }

  trackLaunch(): void {
    this.postTelemetry({ event: 'launch' });
  }

  trackRetry(): void {
    this.postTelemetry({ event: 'retry' });
  }

  trackSessionComplete(durationSec: number, completed: boolean): void {
    const safeDur = Math.max(0, Math.min(7200, Math.round(Number.isFinite(durationSec) ? durationSec : 0)));
    this.postTelemetry({ event: 'session_complete', durationSec: safeDur, completed: Boolean(completed) });
  }

  async submitFeedback(input: Omit<FeedbackSubmission, 'game'>): Promise<FeedbackResult> {
    const vote = input.vote === 'up' || input.vote === 'down' ? input.vote : null;
    const rating = typeof input.rating === 'number' && input.rating >= 1 && input.rating <= 5 ? Math.round(input.rating) : null;
    const bugCategory: BugCategory = input.bugCategory ?? 'none';
    const comment = (input.comment ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim().slice(0, 400);
    const full: FeedbackSubmission = { game: this.game, vote, rating, bugCategory, comment, sessionSec: input.sessionSec ?? 0 };

    if (vote === null && rating === null && bugCategory === 'none' && comment.length === 0) {
      return { ok: false, mode: 'validation', message: 'Select 👍/👎, a star rating, a bug type, or write a short note first.' };
    }

    const now = Date.now();
    if (now - this.lastFeedbackAt < COOLDOWN_MS) {
      const waitSec = Math.ceil((COOLDOWN_MS - (now - this.lastFeedbackAt)) / 1000);
      return { ok: false, mode: 'cooldown', message: `Please wait ${waitSec}s before sending another note.` };
    }

    const fallbackIssueUrl = buildFallbackIssueUrl(full, this.gameTitle);

    if (!this.canTransmit()) {
      this.lastFeedbackAt = now;
      return {
        ok: true,
        mode: 'fallback',
        message: 'Preview mode: live feedback syncs automatically on forgerdigitalsolutions.com. You can also open a pre-filled report below.',
        fallbackIssueUrl,
      };
    }

    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 5000);
      try {
        const res = await fetch(`${this.apiBase}/api/arcade/feedback`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            game: this.game,
            vote,
            rating,
            bugCategory,
            comment,
            sessionSec: Math.max(0, Math.min(7200, Math.round(input.sessionSec ?? 0))),
            clientType: detectClientType(),
          }),
          signal: ctrl.signal,
          mode: 'cors',
        });
        if (res.ok) {
          this.lastFeedbackAt = now;
          return { ok: true, mode: 'server', message: 'Thank you! Your beta feedback was sent privately to Forger Digital Solutions.' };
        }
        if (res.status === 429) {
          return { ok: false, mode: 'cooldown', message: 'Rate limit reached — please try again in a minute.' };
        }
      } finally {
        clearTimeout(timer);
      }
    } catch {
      // Fall through cleanly to manual fallback link
    }

    return {
      ok: false,
      mode: 'fallback',
      message: 'Could not reach our feedback server right now. Use the pre-filled report link below so your note isn’t lost.',
      fallbackIssueUrl,
    };
  }
}
