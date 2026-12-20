/**
 * AchievementService — Shared achievement definitions, evaluation, and unlock notifications.
 */

export interface AchievementDef<TContext> {
  id: string;
  title: string;
  description: string;
  tier: 'bronze' | 'silver' | 'gold';
  check: (ctx: TContext) => boolean;
}

export interface AchievementUnlockEvent {
  id: string;
  title: string;
  description: string;
  tier: 'bronze' | 'silver' | 'gold';
  unlockedAt: string;
}

export class AchievementService<TContext> {
  private readonly defs: readonly AchievementDef<TContext>[];
  private readonly listeners = new Set<(event: AchievementUnlockEvent) => void>();

  constructor(defs: readonly AchievementDef<TContext>[]) {
    this.defs = defs;
  }

  list(): readonly AchievementDef<TContext>[] {
    return this.defs;
  }

  onUnlock(listener: (event: AchievementUnlockEvent) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  evaluate(alreadyUnlocked: readonly string[], ctx: TContext): {
    allUnlocked: string[];
    newlyUnlocked: AchievementUnlockEvent[];
  } {
    const unlockedSet = new Set(alreadyUnlocked);
    const newlyUnlocked: AchievementUnlockEvent[] = [];
    const now = new Date().toISOString();

    for (const def of this.defs) {
      if (unlockedSet.has(def.id)) continue;
      if (def.check(ctx)) {
        unlockedSet.add(def.id);
        const event: AchievementUnlockEvent = {
          id: def.id,
          title: def.title,
          description: def.description,
          tier: def.tier,
          unlockedAt: now,
        };
        newlyUnlocked.push(event);
        for (const listener of this.listeners) {
          try {
            listener(event);
          } catch {
            // Isolate UI listener failures from simulation logic
          }
        }
      }
    }

    return {
      allUnlocked: Array.from(unlockedSet),
      newlyUnlocked,
    };
  }
}
