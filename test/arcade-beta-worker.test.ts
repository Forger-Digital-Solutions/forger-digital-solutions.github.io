import { describe, expect, it } from 'vitest';
import { KaylaAbuseGuard } from '../worker/abuse-guard';

function makeMemoryDo() {
  const store = new Map<string, unknown>();
  return new KaylaAbuseGuard({
    storage: {
      async get<T>(key: string) {
        return store.get(key) as T | undefined;
      },
      async put(entries: Record<string, unknown>) {
        for (const [k, v] of Object.entries(entries)) store.set(k, v);
      },
    },
  });
}

describe('FDS Arcade V2 Worker — Privacy-Conscious Telemetry & Private Feedback', () => {
  it('records aggregate launches, retries, and completed sessions without PII', async () => {
    const guard = makeMemoryDo();
    const post = (path: string, body: unknown) =>
      guard.fetch(new Request(`https://guard.invalid${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      }));

    expect((await post('/arcade-telemetry', { game: 'jungle-swing', event: 'launch', clientType: 'desktop' })).status).toBe(200);
    expect((await post('/arcade-telemetry', { game: 'jungle-swing', event: 'retry', clientType: 'mobile' })).status).toBe(200);
    expect((await post('/arcade-telemetry', { game: 'jungle-swing', event: 'session_complete', durationSec: 84, completed: true, clientType: 'desktop' })).status).toBe(200);

    const statsRes = await guard.fetch(new Request('https://guard.invalid/arcade-stats'));
    const data = (await statsRes.json()) as { stats: Record<string, { launches: number; retries: number; sessions: number; completions: number; totalDurationSec: number; desktopEvents: number; mobileEvents: number }> };
    expect(data.stats['jungle-swing']!.launches).toBe(1);
    expect(data.stats['jungle-swing']!.retries).toBe(1);
    expect(data.stats['jungle-swing']!.sessions).toBe(1);
    expect(data.stats['jungle-swing']!.completions).toBe(1);
    expect(data.stats['jungle-swing']!.totalDurationSec).toBe(84);
    expect(data.stats['jungle-swing']!.desktopEvents).toBe(2);
    expect(data.stats['jungle-swing']!.mobileEvents).toBe(1);
  });

  it('stores moderated feedback privately with vote, 1-5 rating, bug category & length-capped comment', async () => {
    const guard = makeMemoryDo();
    const res = await guard.fetch(new Request('https://guard.invalid/arcade-feedback', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        game: 'ragdoll-rampage',
        vote: 'up',
        rating: 5,
        bugCategory: 'controls',
        comment: 'Great parry feel! ' + 'x'.repeat(500),
        clientType: 'desktop',
        sessionSec: 45,
      }),
    }));
    expect(res.status).toBe(200);

    const statsRes = await guard.fetch(new Request('https://guard.invalid/arcade-stats'));
    const data = (await statsRes.json()) as {
      stats: Record<string, { thumbsUp: number; ratingSum: number; ratingCount: number; bugCounts: Record<string, number> }>;
      recentFeedback: Array<{ game: string; comment: string; rating: number }>;
    };
    expect(data.stats['ragdoll-rampage']!.thumbsUp).toBe(1);
    expect(data.stats['ragdoll-rampage']!.ratingSum).toBe(5);
    expect(data.stats['ragdoll-rampage']!.ratingCount).toBe(1);
    expect(data.stats['ragdoll-rampage']!.bugCounts.controls).toBe(1);
    expect(data.recentFeedback[0]!.comment.length).toBe(400);
  });

  it('rejects unknown games and empty feedback submissions', async () => {
    const guard = makeMemoryDo();
    const badGame = await guard.fetch(new Request('https://guard.invalid/arcade-feedback', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ game: 'fds-casino', vote: 'up' }),
    }));
    expect(badGame.status).toBe(400);

    const emptyFb = await guard.fetch(new Request('https://guard.invalid/arcade-feedback', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ game: 'territory-rush', vote: null, rating: null, bugCategory: 'none', comment: '   ' }),
    }));
    expect(emptyFb.status).toBe(400);
  });
});
