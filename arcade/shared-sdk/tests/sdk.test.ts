import { describe, expect, it } from 'vitest';
import {
  AccessibilityManager,
  AchievementService,
  ArcadeIntegration,
  AudioManager,
  BetaAnalyticsClient,
  buildFallbackIssueUrl,
  DailyChallengeService,
  GameLifecycle,
  InputManager,
  isSoftwareWebGLRendererName,
  LeaderboardClient,
  LOCAL_STORAGE_WARNING,
  MAX_IMPORT_BYTES,
  PerfMonitor,
  readAllArcadeSummaries,
  SaveManager,
  SeededRng,
  type StorageLike,
  type VersionedSave,
} from '../src/index';

class MemoryStorage implements StorageLike {
  private readonly map = new Map<string, string>();
  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
}

interface TestSave extends VersionedSave {
  bestScore: number;
  unlocked: string[];
}

describe('@fds/arcade-sdk', () => {
  it('SeededRng produces bit-identical streams for equal seeds and distinct streams for different seeds', () => {
    const a = new SeededRng('territory-rush:2026-12-20');
    const b = new SeededRng('territory-rush:2026-12-20');
    const c = new SeededRng('territory-rush:2026-12-21');
    const seqA = Array.from({ length: 20 }, () => a.next());
    const seqB = Array.from({ length: 20 }, () => b.next());
    const seqC = Array.from({ length: 20 }, () => c.next());
    expect(seqA).toEqual(seqB);
    expect(seqA).not.toEqual(seqC);
    expect(a.shuffle([1, 2, 3, 4, 5])).toEqual(b.shuffle([1, 2, 3, 4, 5]));
  });

  it('SaveManager handles versioned saves, schema migration, corruption recovery, export/import, and null storage', () => {
    const store = new MemoryStorage();
    const createDefault = (): TestSave => ({
      schemaVersion: 2,
      updatedAt: '2026-12-20T00:00:00.000Z',
      bestScore: 0,
      unlocked: [],
    });
    const normalize = (raw: unknown): TestSave => {
      const obj = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {};
      return {
        schemaVersion: 2,
        updatedAt: typeof obj.updatedAt === 'string' ? obj.updatedAt : '2026-12-20T00:00:00.000Z',
        bestScore: typeof obj.bestScore === 'number' && Number.isFinite(obj.bestScore) ? Math.max(0, obj.bestScore) : 0,
        unlocked: Array.isArray(obj.unlocked) ? obj.unlocked.filter((x): x is string => typeof x === 'string') : [],
      };
    };

    const mgr = new SaveManager<TestSave>({
      storageKey: 'fds:test:v2',
      currentVersion: 2,
      createDefault,
      normalize,
      migrate: (raw, fromVer) => ({
        schemaVersion: 2,
        updatedAt: new Date().toISOString(),
        bestScore: fromVer === 1 && typeof raw.score === 'number' ? raw.score : 0,
        unlocked: [],
      }),
      storage: store,
    });

    // Legacy v1 save migration
    store.setItem('fds:test:v2', JSON.stringify({ schemaVersion: 1, score: 4200 }));
    const migrated = mgr.load();
    expect(migrated.migrated).toBe(true);
    expect(migrated.data.bestScore).toBe(4200);
    expect(migrated.data.schemaVersion).toBe(2);

    // Export and import round-trip
    const exported = mgr.exportJson(migrated.data);
    mgr.clear();
    const imported = mgr.importJson(exported);
    expect(imported.ok).toBe(true);
    if (imported.ok) expect(imported.data.bestScore).toBe(4200);

    // Corrupted JSON recovery + quarantine backup
    store.setItem('fds:test:v2', '{not-valid-json');
    const recovered = mgr.load();
    expect(recovered.recoveredFromCorruption).toBe(true);
    expect(recovered.data.bestScore).toBe(0);
    expect(store.getItem('fds:test:v2:corrupt-backup')).toBe('{not-valid-json');

    // Oversized and malformed importJson rejection
    expect(mgr.importJson('x'.repeat(MAX_IMPORT_BYTES + 10)).ok).toBe(false);
    expect(mgr.importJson(JSON.stringify({ format: 'fds-arcade-save', key: 'fds:test:v2', payload: [1, 2, 3] })).ok).toBe(false);

    // Storage unavailable fallback
    const memOnly = new SaveManager<TestSave>({
      storageKey: 'fds:test:v2',
      currentVersion: 2,
      createDefault,
      normalize,
      storage: null,
    });
    expect(memOnly.load().persistent).toBe(false);
    expect(LOCAL_STORAGE_WARNING.length).toBeGreaterThan(20);
  });

  it('DailyChallengeService generates deterministic UTC seeds', () => {
    const daily = new DailyChallengeService('territory-rush', '1.0');
    expect(daily.getSeed('2026-12-20')).toBe('fds:territory-rush:daily:v1.0:2026-12-20');
    expect(daily.getSeed(new Date('2026-12-20T15:45:00Z'))).toBe('fds:territory-rush:daily:v1.0:2026-12-20');
  });

  it('AchievementService unlocks newly satisfied milestones once and emits events', () => {
    const svc = new AchievementService<{ score: number }>([
      { id: 'first-1k', title: '1K', description: 'Score 1,000', tier: 'bronze', check: (c) => c.score >= 1000 },
      { id: 'pro-5k', title: '5K', description: 'Score 5,000', tier: 'gold', check: (c) => c.score >= 5000 },
    ]);
    const events: string[] = [];
    svc.onUnlock((e) => events.push(e.id));
    const r1 = svc.evaluate([], { score: 1500 });
    expect(r1.newlyUnlocked.map((x) => x.id)).toEqual(['first-1k']);
    const r2 = svc.evaluate(r1.allUnlocked, { score: 6000 });
    expect(r2.newlyUnlocked.map((x) => x.id)).toEqual(['pro-5k']);
    expect(events).toEqual(['first-1k', 'pro-5k']);
  });

  it('LeaderboardClient keeps public leaderboards strictly disabled while tracking local bests', () => {
    const lb = new LeaderboardClient('territory-rush', new MemoryStorage());
    expect(lb.publicLeaderboardEnabled).toBe(false);
    expect(lb.recordLocalScore('endless', 1200).isNewBest).toBe(true);
    expect(lb.recordLocalScore('endless', 900).isNewBest).toBe(false);
    expect(lb.recordLocalScore('endless', 2500).isNewBest).toBe(true);
    expect(lb.getBestScore('endless')).toBe(2500);
  });

  it('PerfMonitor adapts quality tier smoothly under sustained frame drops and recovers', () => {
    const perf = new PerfMonitor();
    expect(perf.getQualityTier()).toBe('high');
    for (let i = 0; i < 32; i++) perf.recordFrame(32);
    expect(perf.getQualityTier()).toBe('medium');
    for (let i = 0; i < 185; i++) perf.recordFrame(15);
    expect(perf.getQualityTier()).toBe('high');
    expect(perf.snapshot().fps).toBeGreaterThan(45);
  });

  it('GameLifecycle runs exact fixed-timestep ticks and resets cleanly on pause', () => {
    const lc = new GameLifecycle(60);
    lc.transition('playing');
    let ticks = 0;
    const res = lc.stepFrame(0.05, () => {
      ticks++;
    });
    expect(res.ticks).toBe(3);
    expect(ticks).toBe(3);
    lc.transition('paused');
    expect(lc.stepFrame(0.05, () => ticks++).ticks).toBe(0);
  });

  it('InputManager normalizes diagonal touch vectors and consumes one-shot edge triggers', () => {
    const input = new InputManager();
    input.setTouchVector(2, 2);
    input.triggerContextual();
    input.triggerPause();
    const s1 = input.poll();
    expect(Math.hypot(s1.move.x, s1.move.y)).toBeCloseTo(1, 5);
    expect(s1.contextualPressed).toBe(true);
    expect(s1.pausePressed).toBe(true);
    const s2 = input.poll();
    expect(s2.contextualPressed).toBe(false);
    expect(s2.pausePressed).toBe(false);
  });

  it('AccessibilityManager, AudioManager, and ArcadeIntegration operate cleanly in headless mode', () => {
    const a11y = new AccessibilityManager({ visualCaptions: true, highContrast: false });
    const cues: string[] = [];
    a11y.onVisualCue((c) => cues.push(c.text));
    a11y.emitVisualCue({ text: 'Branch snap east', direction: 'E', severity: 'warn', ttlMs: 1200 });
    expect(cues).toEqual(['Branch snap east']);

    const audio = new AudioManager();
    audio.setMuted(true);
    expect(audio.isMuted()).toBe(true);
    audio.playTone({ freq: 440, duration: 0.1 }); // Safe no-op in headless Node

    const store = new MemoryStorage();
    const integration = new ArcadeIntegration('territory-rush', 'Territory Rush', store);
    integration.publishHubSummary({ bestScore: 8400, bestLabel: '8,400 pts', runs: 4, achievementsUnlocked: 3, achievementsTotal: 10 });
    expect(readAllArcadeSummaries(store)['territory-rush']?.bestScore).toBe(8400);
  });

  it('detects software WebGL rasterizers and supports edge-triggered key consumption', () => {
    expect(isSoftwareWebGLRendererName('Google SwiftShader')).toBe(true);
    expect(isSoftwareWebGLRendererName('ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device))')).toBe(true);
    expect(isSoftwareWebGLRendererName('NVIDIA GeForce RTX 4070')).toBe(false);

    const listeners: Record<string, Array<(e: unknown) => void>> = {};
    const fakeTarget = {
      addEventListener: (ev: string, fn: (e: unknown) => void) => { (listeners[ev] ??= []).push(fn); },
      removeEventListener: () => {},
    } as unknown as HTMLElement;
    const inp = new InputManager();
    inp.attach(fakeTarget);
    // Simulate held KeyL generating repeated keydown events
    listeners.keydown?.forEach((fn) => fn({ code: 'KeyL', preventDefault: () => {} }));
    listeners.keydown?.forEach((fn) => fn({ code: 'KeyL', preventDefault: () => {} }));
    expect(inp.consumeKeyPress('KeyL')).toBe(true);
    expect(inp.consumeKeyPress('KeyL')).toBe(false);
    listeners.keyup?.forEach((fn) => fn({ code: 'KeyL' }));
    listeners.keydown?.forEach((fn) => fn({ code: 'KeyL', preventDefault: () => {} }));
    expect(inp.consumeKeyPress('KeyL')).toBe(true);
  });

  it('BetaAnalyticsClient validates feedback, enforces anti-spam cooldown, and builds safe fallback links', async () => {
    const client = new BetaAnalyticsClient('jungle-swing', 'Jungle Swing');
    const empty = await client.submitFeedback({ vote: null, rating: null, bugCategory: 'none', comment: '  ' });
    expect(empty.ok).toBe(false);
    expect(empty.mode).toBe('validation');

    const ok = await client.submitFeedback({ vote: 'up', rating: 5, bugCategory: 'controls', comment: 'Vine swing feels great!' });
    expect(ok.ok).toBe(true);
    expect(ok.fallbackIssueUrl).toContain('github.com/Forger-Digital-Solutions/forger-digital-solutions.github.io/issues/new');

    const throttled = await client.submitFeedback({ vote: 'down', rating: 2, bugCategory: 'none', comment: 'Second rapid submit' });
    expect(throttled.ok).toBe(false);
    expect(throttled.mode).toBe('cooldown');

    const issueUrl = buildFallbackIssueUrl({ game: 'ragdoll-rampage', vote: 'up', rating: 4, bugCategory: 'physics', comment: 'Fun parry' }, 'Ragdoll Rampage');
    expect(issueUrl).toContain('Ragdoll');
  });
});
