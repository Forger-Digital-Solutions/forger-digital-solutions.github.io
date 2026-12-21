/**
 * AccessibilityManager — Shared audio, contrast, reduced motion, and visual sound cues.
 */

export interface AccessibilitySettings {
  muted: boolean;
  volume: number;
  highContrast: boolean;
  reduceMotion: boolean;
  visualCaptions: boolean;
}

export interface VisualCueEvent {
  text: string;
  direction?: 'N' | 'NE' | 'E' | 'SE' | 'S' | 'SW' | 'W' | 'NW' | 'CENTER';
  severity: 'info' | 'warn' | 'danger';
  ttlMs: number;
}

export function detectReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

export function defaultAccessibilitySettings(): AccessibilitySettings {
  return {
    muted: false,
    volume: 0.7,
    highContrast: false,
    reduceMotion: detectReducedMotion(),
    visualCaptions: true,
  };
}

export class AccessibilityManager {
  private settings: AccessibilitySettings;
  private readonly listeners = new Set<(s: AccessibilitySettings) => void>();
  private readonly cueListeners = new Set<(cue: VisualCueEvent) => void>();

  constructor(initial?: Partial<AccessibilitySettings>) {
    this.settings = { ...defaultAccessibilitySettings(), ...initial };
    this.settings.volume = clamp01(this.settings.volume);
  }

  get(): AccessibilitySettings {
    return { ...this.settings };
  }

  update(patch: Partial<AccessibilitySettings>): AccessibilitySettings {
    this.settings = {
      ...this.settings,
      ...patch,
      volume: clamp01(patch.volume ?? this.settings.volume),
    };
    this.applyDomClasses();
    for (const l of this.listeners) l(this.get());
    return this.get();
  }

  onChange(listener: (s: AccessibilitySettings) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  onVisualCue(listener: (cue: VisualCueEvent) => void): () => void {
    this.cueListeners.add(listener);
    return () => this.cueListeners.delete(listener);
  }

  emitVisualCue(cue: VisualCueEvent): void {
    if (!this.settings.visualCaptions && cue.severity === 'info') return;
    for (const l of this.cueListeners) l(cue);
  }

  applyDomClasses(root?: HTMLElement | null): void {
    const target = root ?? (typeof document !== 'undefined' ? document.documentElement : null);
    if (!target) return;
    target.classList.toggle('fds-high-contrast', this.settings.highContrast);
    target.classList.toggle('fds-reduce-motion', this.settings.reduceMotion);
  }
}

function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0.7;
  return Math.max(0, Math.min(1, v));
}
