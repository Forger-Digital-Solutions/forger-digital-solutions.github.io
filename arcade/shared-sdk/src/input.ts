/**
 * InputManager — Unified keyboard, mouse, and floating touch thumbstick state.
 * Designed for deterministic polling inside a fixed-timestep game loop.
 */

export interface Vector2 {
  x: number;
  y: number;
}

export interface InputSnapshot {
  move: Vector2;
  pointerActive: boolean;
  pointerPos: Vector2;
  actionPrimary: boolean;
  actionSecondary: boolean;
  contextualPressed: boolean;
  pausePressed: boolean;
  retryPressed: boolean;
}

export class InputManager {
  private readonly keysDown = new Set<string>();
  private readonly edgeQueued = new Set<string>();
  private pauseQueued = false;
  private retryQueued = false;
  private contextualQueued = false;
  private pointerActive = false;
  private pointerPos: Vector2 = { x: 0, y: 0 };
  private touchMove: Vector2 = { x: 0, y: 0 };
  private touchPrimary = false;
  private touchSecondary = false;
  private readonly cleanups: Array<() => void> = [];

  attach(target: Window | HTMLElement = typeof window !== 'undefined' ? window : (null as unknown as Window)): void {
    if (!target || typeof target.addEventListener !== 'function') return;

    const isTextFieldFocus = (): boolean => {
      if (typeof document === 'undefined') return false;
      const el = document.activeElement;
      if (!el) return false;
      const tag = el.tagName;
      return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
    };

    const isModalButtonFocus = (): boolean => {
      if (typeof document === 'undefined') return false;
      const el = document.activeElement;
      if (!el) return false;
      const tag = el.tagName;
      if (tag !== 'BUTTON' && tag !== 'A') return false;
      return Boolean(el.closest('#ui-root, nav'));
    };

    const onKeyDown = (e: Event) => {
      const ke = e as KeyboardEvent;
      const code = ke.code || ke.key;

      // Never hijack typing inside form inputs/sliders, and allow Space/Enter on focused modal buttons.
      if (isTextFieldFocus() && code !== 'Escape') return;
      if ((code === 'Space' || code === 'Enter') && isModalButtonFocus()) return;

      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
        ke.preventDefault();
      }
      if (!this.keysDown.has(code)) {
        this.edgeQueued.add(code);
        if (code === 'Escape' || code === 'KeyP') this.pauseQueued = true;
        if (code === 'KeyR') this.retryQueued = true;
        if (code === 'KeyE' || code === 'KeyF') this.contextualQueued = true;
      }
      this.keysDown.add(code);
    };

    const onKeyUp = (e: Event) => {
      const ke = e as KeyboardEvent;
      this.keysDown.delete(ke.code || ke.key);
    };

    const onBlur = () => {
      this.keysDown.clear();
      this.clearTransient();
      this.pointerActive = false;
      this.touchMove = { x: 0, y: 0 };
      this.touchPrimary = false;
      this.touchSecondary = false;
    };

    target.addEventListener('keydown', onKeyDown, { passive: false });
    target.addEventListener('keyup', onKeyUp);
    if (typeof window !== 'undefined') {
      window.addEventListener('blur', onBlur);
      this.cleanups.push(() => window.removeEventListener('blur', onBlur));
    }
    this.cleanups.push(() => {
      target.removeEventListener('keydown', onKeyDown);
      target.removeEventListener('keyup', onKeyUp);
    });
  }

  setPointer(x: number, y: number, active: boolean): void {
    this.pointerPos = { x, y };
    this.pointerActive = active;
  }

  setTouchVector(x: number, y: number): void {
    const mag = Math.hypot(x, y);
    if (mag > 1) {
      this.touchMove = { x: x / mag, y: y / mag };
    } else if (mag < 0.08) {
      this.touchMove = { x: 0, y: 0 };
    } else {
      this.touchMove = { x, y };
    }
  }

  setTouchActions(primary: boolean, secondary = false): void {
    this.touchPrimary = primary;
    this.touchSecondary = secondary;
  }

  triggerContextual(): void {
    this.contextualQueued = true;
  }

  triggerPause(): void {
    this.pauseQueued = true;
  }

  triggerRetry(): void {
    this.retryQueued = true;
  }

  isKeyDown(code: string): boolean {
    return this.keysDown.has(code);
  }

  /** Clear queued edge-triggered presses and shortcut latches across state/pause transitions. */
  clearTransient(): void {
    this.edgeQueued.clear();
    this.pauseQueued = false;
    this.retryQueued = false;
    this.contextualQueued = false;
  }

  /** Consume a one-shot edge-triggered keypress (fires once per physical press, never repeats while held). */
  consumeKeyPress(code: string): boolean {
    if (!this.edgeQueued.has(code)) return false;
    this.edgeQueued.delete(code);
    return true;
  }

  /** Poll current input state and consume one-shot edge triggers. */
  poll(): InputSnapshot {
    let kx = 0;
    let ky = 0;
    if (this.keysDown.has('ArrowLeft') || this.keysDown.has('KeyA')) kx -= 1;
    if (this.keysDown.has('ArrowRight') || this.keysDown.has('KeyD')) kx += 1;
    if (this.keysDown.has('ArrowUp') || this.keysDown.has('KeyW')) ky -= 1;
    if (this.keysDown.has('ArrowDown') || this.keysDown.has('KeyS')) ky += 1;

    let mx = kx !== 0 || ky !== 0 ? kx : this.touchMove.x;
    let my = kx !== 0 || ky !== 0 ? ky : this.touchMove.y;
    const len = Math.hypot(mx, my);
    if (len > 1) {
      mx /= len;
      my /= len;
    }

    const snap: InputSnapshot = {
      move: { x: mx, y: my },
      pointerActive: this.pointerActive,
      pointerPos: { ...this.pointerPos },
      actionPrimary: this.keysDown.has('Space') || this.keysDown.has('KeyJ') || this.touchPrimary,
      actionSecondary: this.keysDown.has('ShiftLeft') || this.keysDown.has('ShiftRight') || this.keysDown.has('KeyK') || this.touchSecondary,
      contextualPressed: this.contextualQueued,
      pausePressed: this.pauseQueued,
      retryPressed: this.retryQueued,
    };

    this.contextualQueued = false;
    this.pauseQueued = false;
    this.retryQueued = false;
    return snap;
  }

  detach(): void {
    for (const fn of this.cleanups) fn();
    this.cleanups.length = 0;
    this.keysDown.clear();
    this.edgeQueued.clear();
  }
}
