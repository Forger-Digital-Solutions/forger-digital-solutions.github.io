/**
 * PerfMonitor — Rolling FPS / frame-time telemetry and adaptive quality tiering.
 */

export type QualityTier = 'high' | 'medium' | 'low';

export interface PerfSnapshot {
  fps: number;
  avgFrameMs: number;
  p95FrameMs: number;
  qualityTier: QualityTier;
  sampleCount: number;
}

export class PerfMonitor {
  private readonly samples: number[] = [];
  private readonly maxSamples: number;
  private qualityTier: QualityTier = 'high';
  private lowFramesStreak = 0;
  private highFramesStreak = 0;

  constructor(maxSamples = 120) {
    this.maxSamples = Math.max(20, maxSamples);
  }

  recordFrame(deltaMs: number): QualityTier {
    if (!Number.isFinite(deltaMs) || deltaMs <= 0 || deltaMs > 250) return this.qualityTier;
    this.samples.push(deltaMs);
    if (this.samples.length > this.maxSamples) this.samples.shift();

    if (deltaMs > 24) {
      this.lowFramesStreak++;
      this.highFramesStreak = 0;
    } else if (deltaMs < 18) {
      this.highFramesStreak++;
      this.lowFramesStreak = Math.max(0, this.lowFramesStreak - 1);
    }

    if (this.lowFramesStreak >= 30) {
      this.qualityTier = this.qualityTier === 'high' ? 'medium' : 'low';
      this.lowFramesStreak = 0;
    } else if (this.highFramesStreak >= 180 && this.qualityTier !== 'high') {
      this.qualityTier = this.qualityTier === 'low' ? 'medium' : 'high';
      this.highFramesStreak = 0;
    }
    return this.qualityTier;
  }

  getQualityTier(): QualityTier {
    return this.qualityTier;
  }

  getParticleScale(): number {
    if (this.qualityTier === 'low') return 0.35;
    if (this.qualityTier === 'medium') return 0.65;
    return 1.0;
  }

  snapshot(): PerfSnapshot {
    if (this.samples.length === 0) {
      return { fps: 60, avgFrameMs: 16.67, p95FrameMs: 16.67, qualityTier: this.qualityTier, sampleCount: 0 };
    }
    const sum = this.samples.reduce((a, b) => a + b, 0);
    const avg = sum / this.samples.length;
    const sorted = this.samples.slice().sort((a, b) => a - b);
    const p95 = sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * 0.95) - 1)] ?? avg;
    return {
      fps: Math.round((1000 / Math.max(1, avg)) * 10) / 10,
      avgFrameMs: Math.round(avg * 100) / 100,
      p95FrameMs: Math.round(p95 * 100) / 100,
      qualityTier: this.qualityTier,
      sampleCount: this.samples.length,
    };
  }

  reset(): void {
    this.samples.length = 0;
    this.lowFramesStreak = 0;
    this.highFramesStreak = 0;
    this.qualityTier = 'high';
  }
}
