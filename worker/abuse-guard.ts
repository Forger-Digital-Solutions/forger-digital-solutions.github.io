interface StorageLike {
  get<T>(key: string): Promise<T | undefined>;
  put(entries: Record<string, unknown>): Promise<void>;
}
interface DurableStateLike { storage: StorageLike; }

interface RateState { minuteStart: number; minuteCount: number; hourStart: number; hourCount: number; }
interface BudgetState { day: string; count: number; }
interface ConcurrencyLease { id: string; expires: number; }

export type ArcadeGameSlug = 'buck-run' | 'jungle-swing' | 'ragdoll-rampage' | 'territory-rush';
export type ArcadeBugCategory = 'none' | 'controls' | 'physics' | 'visual' | 'audio' | 'performance' | 'other';

export interface ArcadeGameCounters {
  launches: number;
  sessions: number;
  totalDurationSec: number;
  retries: number;
  completions: number;
  desktopEvents: number;
  mobileEvents: number;
  thumbsUp: number;
  thumbsDown: number;
  ratingSum: number;
  ratingCount: number;
  ratingHistogram: Record<'1' | '2' | '3' | '4' | '5', number>;
  bugCounts: Record<ArcadeBugCategory, number>;
}

export interface ArcadeFeedbackRecord {
  id: string;
  at: string;
  game: ArcadeGameSlug;
  vote: 'up' | 'down' | null;
  rating: number | null;
  bugCategory: ArcadeBugCategory;
  comment: string;
  clientType: 'desktop' | 'mobile';
  sessionSec: number;
}

const VALID_GAMES: readonly ArcadeGameSlug[] = ['buck-run', 'jungle-swing', 'ragdoll-rampage', 'territory-rush'];
const VALID_BUGS: readonly ArcadeBugCategory[] = ['none', 'controls', 'physics', 'visual', 'audio', 'performance', 'other'];

function emptyCounters(): ArcadeGameCounters {
  return {
    launches: 0,
    sessions: 0,
    totalDurationSec: 0,
    retries: 0,
    completions: 0,
    desktopEvents: 0,
    mobileEvents: 0,
    thumbsUp: 0,
    thumbsDown: 0,
    ratingSum: 0,
    ratingCount: 0,
    ratingHistogram: { '1': 0, '2': 0, '3': 0, '4': 0, '5': 0 },
    bugCounts: { none: 0, controls: 0, physics: 0, visual: 0, audio: 0, performance: 0, other: 0 },
  };
}

export class KaylaAbuseGuard {
  constructor(private readonly state: DurableStateLike) {}

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (request.method === 'GET' && url.pathname === '/ping') return Response.json({ ready: true });
    if (request.method === 'GET' && url.pathname === '/ai-budget-status') {
      const current = await this.state.storage.get<BudgetState>('ai-budget');
      return Response.json({ day: current?.day ?? null, count: current?.count ?? 0 });
    }
    if (request.method === 'GET' && url.pathname === '/arcade-stats') {
      return this.readArcadeStats();
    }
    if (request.method !== 'POST') return Response.json({ allowed: false }, { status: 405 });
    let input: Record<string, unknown>;
    try { input = await request.json() as Record<string, unknown>; } catch { return Response.json({ allowed: false }, { status: 400 }); }
    if (url.pathname === '/rate') return this.consumeRate(input);
    if (url.pathname === '/ai-budget') return this.consumeBudget(input);
    if (url.pathname === '/concurrency-acquire') return this.acquireConcurrency(input);
    if (url.pathname === '/concurrency-release') return this.releaseConcurrency(input);
    if (url.pathname === '/arcade-telemetry') return this.recordArcadeTelemetry(input);
    if (url.pathname === '/arcade-feedback') return this.recordArcadeFeedback(input);
    return Response.json({ allowed: false }, { status: 404 });
  }

  private async readArcadeStats(): Promise<Response> {
    const stats = (await this.state.storage.get<Record<string, ArcadeGameCounters>>('arcade-stats')) || {};
    const feedback = (await this.state.storage.get<ArcadeFeedbackRecord[]>('arcade-feedback')) || [];
    const normalized: Record<ArcadeGameSlug, ArcadeGameCounters> = {
      'buck-run': { ...emptyCounters(), ...(stats['buck-run'] || {}) },
      'jungle-swing': { ...emptyCounters(), ...(stats['jungle-swing'] || {}) },
      'ragdoll-rampage': { ...emptyCounters(), ...(stats['ragdoll-rampage'] || {}) },
      'territory-rush': { ...emptyCounters(), ...(stats['territory-rush'] || {}) },
    };
    return Response.json({ ok: true, updatedAt: new Date().toISOString(), stats: normalized, feedbackCount: feedback.length, recentFeedback: feedback.slice(-100).reverse() });
  }

  private async recordArcadeTelemetry(input: Record<string, unknown>): Promise<Response> {
    const game = input.game as ArcadeGameSlug;
    if (!VALID_GAMES.includes(game)) return Response.json({ ok: false, error: 'Invalid game' }, { status: 400 });
    const event = typeof input.event === 'string' ? input.event : '';
    if (event !== 'launch' && event !== 'session_complete' && event !== 'retry') {
      return Response.json({ ok: false, error: 'Invalid event' }, { status: 400 });
    }
    const clientType = input.clientType === 'mobile' ? 'mobile' : 'desktop';
    const durationSec = boundedInt(input.durationSec, 0, 7200, 0);
    const completed = Boolean(input.completed);

    const all = (await this.state.storage.get<Record<string, ArcadeGameCounters>>('arcade-stats')) || {};
    const cur = { ...emptyCounters(), ...(all[game] || {}) };
    cur.ratingHistogram = { ...emptyCounters().ratingHistogram, ...(cur.ratingHistogram || {}) };
    cur.bugCounts = { ...emptyCounters().bugCounts, ...(cur.bugCounts || {}) };

    if (event === 'launch') cur.launches += 1;
    else if (event === 'retry') cur.retries += 1;
    else if (event === 'session_complete') {
      cur.sessions += 1;
      cur.totalDurationSec += durationSec;
      if (completed) cur.completions += 1;
    }
    if (clientType === 'mobile') cur.mobileEvents += 1;
    else cur.desktopEvents += 1;

    all[game] = cur;
    await this.state.storage.put({ 'arcade-stats': all });
    return Response.json({ ok: true });
  }

  private async recordArcadeFeedback(input: Record<string, unknown>): Promise<Response> {
    const game = input.game as ArcadeGameSlug;
    if (!VALID_GAMES.includes(game)) return Response.json({ ok: false, error: 'Invalid game' }, { status: 400 });

    const vote = input.vote === 'up' || input.vote === 'down' ? input.vote : null;
    const rawRating = typeof input.rating === 'number' && Number.isFinite(input.rating) ? Math.round(input.rating) : null;
    const rating = rawRating !== null && rawRating >= 1 && rawRating <= 5 ? rawRating : null;
    const bugCategory: ArcadeBugCategory = VALID_BUGS.includes(input.bugCategory as ArcadeBugCategory)
      ? (input.bugCategory as ArcadeBugCategory)
      : 'none';
    const comment = typeof input.comment === 'string'
      ? input.comment.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim().slice(0, 400)
      : '';
    const clientType = input.clientType === 'mobile' ? 'mobile' : 'desktop';
    const sessionSec = boundedInt(input.sessionSec, 0, 7200, 0);

    if (vote === null && rating === null && bugCategory === 'none' && comment.length === 0) {
      return Response.json({ ok: false, error: 'Empty feedback submission' }, { status: 400 });
    }

    const all = (await this.state.storage.get<Record<string, ArcadeGameCounters>>('arcade-stats')) || {};
    const cur = { ...emptyCounters(), ...(all[game] || {}) };
    cur.ratingHistogram = { ...emptyCounters().ratingHistogram, ...(cur.ratingHistogram || {}) };
    cur.bugCounts = { ...emptyCounters().bugCounts, ...(cur.bugCounts || {}) };

    if (vote === 'up') cur.thumbsUp += 1;
    if (vote === 'down') cur.thumbsDown += 1;
    if (rating !== null) {
      cur.ratingSum += rating;
      cur.ratingCount += 1;
      const key = String(rating) as '1' | '2' | '3' | '4' | '5';
      cur.ratingHistogram[key] = (cur.ratingHistogram[key] || 0) + 1;
    }
    if (bugCategory !== 'none') {
      cur.bugCounts[bugCategory] = (cur.bugCounts[bugCategory] || 0) + 1;
    }
    all[game] = cur;

    const existing = (await this.state.storage.get<ArcadeFeedbackRecord[]>('arcade-feedback')) || [];
    const record: ArcadeFeedbackRecord = {
      id: typeof input.id === 'string' ? input.id.slice(0, 48) : crypto.randomUUID(),
      at: new Date().toISOString(),
      game,
      vote,
      rating,
      bugCategory,
      comment,
      clientType,
      sessionSec,
    };
    existing.push(record);
    const trimmed = existing.length > 400 ? existing.slice(existing.length - 400) : existing;

    await this.state.storage.put({ 'arcade-stats': all, 'arcade-feedback': trimmed });
    return Response.json({ ok: true, id: record.id });
  }

  private async acquireConcurrency(input: Record<string, unknown>): Promise<Response> {
    const now = finite(input.now, Date.now());
    const limit = boundedInt(input.limit, 1, 64, 8);
    const id = typeof input.id === 'string' ? input.id.slice(0, 64) : '';
    if (!id) return Response.json({ allowed: false });
    const ttlMs = 90_000;
    let leases = await this.state.storage.get<ConcurrencyLease[]>('leases') || [];
    leases = leases.filter(lease => lease.expires > now && lease.id !== id);
    if (leases.length >= limit) {
      const soonest = Math.max(1, Math.ceil(Math.min(...leases.map(l => l.expires)) - now) / 1000);
      return Response.json({ allowed: false, retryAfterSeconds: soonest });
    }
    leases.push({ id, expires: now + ttlMs });
    await this.state.storage.put({ leases });
    return Response.json({ allowed: true });
  }

  private async releaseConcurrency(input: Record<string, unknown>): Promise<Response> {
    const id = typeof input.id === 'string' ? input.id.slice(0, 64) : '';
    if (!id) return Response.json({ allowed: false });
    const leases = (await this.state.storage.get<ConcurrencyLease[]>('leases') || []).filter(lease => lease.id !== id);
    await this.state.storage.put({ leases });
    return Response.json({ allowed: true });
  }

  private async consumeRate(input: Record<string, unknown>): Promise<Response> {
    const now = finite(input.now, Date.now());
    const minuteLimit = boundedInt(input.minuteLimit, 1, 100, 5);
    const hourLimit = boundedInt(input.hourLimit, minuteLimit, 1000, 20);
    const minuteMs = 60_000;
    const hourMs = 3_600_000;
    const current = await this.state.storage.get<RateState>('rate') || { minuteStart: now, minuteCount: 0, hourStart: now, hourCount: 0 };
    if (now - current.minuteStart >= minuteMs || now < current.minuteStart) { current.minuteStart = now; current.minuteCount = 0; }
    if (now - current.hourStart >= hourMs || now < current.hourStart) { current.hourStart = now; current.hourCount = 0; }
    const allowed = current.minuteCount < minuteLimit && current.hourCount < hourLimit;
    if (allowed) { current.minuteCount += 1; current.hourCount += 1; await this.state.storage.put({ rate: current }); }
    return Response.json({ allowed, retryAfterSeconds: allowed ? 0 : Math.max(1, Math.ceil(Math.min(current.minuteStart + minuteMs, current.hourStart + hourMs) - now) / 1000) });
  }

  private async consumeBudget(input: Record<string, unknown>): Promise<Response> {
    const limit = boundedInt(input.limit, 1, 10_000, 40);
    const now = new Date(finite(input.now, Date.now()));
    const day = now.toISOString().slice(0, 10);
    const current = await this.state.storage.get<BudgetState>('ai-budget') || { day, count: 0 };
    if (current.day !== day) { current.day = day; current.count = 0; }
    const allowed = current.count < limit;
    if (allowed) { current.count += 1; await this.state.storage.put({ 'ai-budget': current }); }
    return Response.json({ allowed });
  }
}

function finite(value: unknown, fallback: number): number { return typeof value === 'number' && Number.isFinite(value) ? value : fallback; }
function boundedInt(value: unknown, min: number, max: number, fallback: number): number { const parsed = typeof value === 'number' ? Math.floor(value) : NaN; return Number.isFinite(parsed) && parsed >= min && parsed <= max ? parsed : fallback; }

export async function createLimiterIdentifier(salt: string, rawIp: string): Promise<string | null> {
  if (!salt || salt.length < 16 || !rawIp || rawIp.length > 128 || /[\r\n]/.test(rawIp)) return null;
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${salt}\u0000${rawIp}`));
  return [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, '0')).join('');
}
