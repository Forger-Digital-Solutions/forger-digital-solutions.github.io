/**
 * GameLifecycle — Fixed-timestep 60 Hz simulation accumulator + state transitions
 * (boot, menu, playing, paused, gameover) with visibility-change auto-pause and cleanup.
 */

export type LifecycleState = 'boot' | 'menu' | 'playing' | 'paused' | 'gameover';

export class GameLifecycle {
  private state: LifecycleState = 'boot';
  private accumulatorSec = 0;
  readonly fixedStepSec: number;
  readonly maxFrameDeltaSec: number;
  private readonly listeners = new Set<(next: LifecycleState, prev: LifecycleState) => void>();
  private readonly cleanups: Array<() => void> = [];

  constructor(fixedHz = 60, maxFrameDeltaSec = 0.1) {
    this.fixedStepSec = 1 / fixedHz;
    this.maxFrameDeltaSec = maxFrameDeltaSec;
  }

  getState(): LifecycleState {
    return this.state;
  }

  transition(next: LifecycleState): void {
    if (this.state === next) return;
    const prev = this.state;
    this.state = next;
    if (next !== 'playing') {
      this.accumulatorSec = 0;
    }
    for (const l of this.listeners) l(next, prev);
  }

  onTransition(listener: (next: LifecycleState, prev: LifecycleState) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** Advance fixed-timestep accumulator cleanly; returns interpolation alpha in [0, 1). */
  stepFrame(deltaSec: number, onFixedTick: (dt: number) => void): { ticks: number; alpha: number } {
    if (this.state !== 'playing') return { ticks: 0, alpha: 0 };
    const clamped = Math.max(0, Math.min(this.maxFrameDeltaSec, Number.isFinite(deltaSec) ? deltaSec : 0));
    this.accumulatorSec += clamped;
    let ticks = 0;
    const maxTicksPerFrame = 6;
    while (this.accumulatorSec >= this.fixedStepSec && ticks < maxTicksPerFrame) {
      onFixedTick(this.fixedStepSec);
      this.accumulatorSec -= this.fixedStepSec;
      ticks++;
      if (this.state !== 'playing') {
        this.accumulatorSec = 0;
        break;
      }
    }
    return { ticks, alpha: this.accumulatorSec / this.fixedStepSec };
  }

  bindVisibilityAutoPause(onAutoPause?: () => void, onVisibilityChange?: (hidden: boolean) => void): void {
    if (typeof document === 'undefined') return;
    const handler = () => {
      onVisibilityChange?.(document.hidden);
      if (document.hidden && this.state === 'playing') {
        this.transition('paused');
        onAutoPause?.();
      }
    };
    document.addEventListener('visibilitychange', handler);
    this.cleanups.push(() => document.removeEventListener('visibilitychange', handler));
  }

  dispose(): void {
    for (const fn of this.cleanups) fn();
    this.cleanups.length = 0;
    this.listeners.clear();
  }
}
