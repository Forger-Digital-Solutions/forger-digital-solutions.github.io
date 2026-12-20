/**
 * AudioManager — Procedural Web Audio synthesizer bus with gesture unlock,
 * clean mute/volume control, noise buffer generation, and zero external audio dependencies.
 */

export interface ToneOptions {
  freq: number;
  endFreq?: number;
  duration: number;
  type?: OscillatorType;
  gain?: number;
  delay?: number;
}

export class AudioManager {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private muted = false;
  private volume = 0.7;

  setMuted(muted: boolean): void {
    this.muted = muted;
    this.syncGain();
  }

  setVolume(volume: number): void {
    this.volume = Math.max(0, Math.min(1, Number.isFinite(volume) ? volume : 0.7));
    this.syncGain();
  }

  isMuted(): boolean {
    return this.muted;
  }

  getVolume(): number {
    return this.volume;
  }

  unlock(): boolean {
    if (typeof window === 'undefined') return false;
    try {
      if (!this.ctx) {
        const AudioCtor =
          window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtor) return false;
        this.ctx = new AudioCtor();
        this.master = this.ctx.createGain();
        this.master.connect(this.ctx.destination);
        this.syncGain();
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return true;
    } catch {
      return false;
    }
  }

  playTone(opts: ToneOptions): void {
    if (this.muted || this.volume <= 0.001) return;
    if (!this.ctx || !this.master) {
      if (!this.unlock() || !this.ctx || !this.master) return;
    }
    try {
      const now = this.ctx.currentTime + (opts.delay ?? 0);
      const osc = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      osc.type = opts.type ?? 'triangle';
      osc.frequency.setValueAtTime(Math.max(20, opts.freq), now);
      if (opts.endFreq !== undefined) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.endFreq), now + Math.max(0.01, opts.duration));
      }
      const peak = Math.max(0.001, Math.min(1, opts.gain ?? 0.25));
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(peak, now + 0.008);
      env.gain.exponentialRampToValueAtTime(0.0001, now + Math.max(0.02, opts.duration));
      osc.connect(env);
      env.connect(this.master);
      osc.start(now);
      osc.stop(now + opts.duration + 0.02);
    } catch {
      // Ignore Web Audio state races in headless environments
    }
  }

  playNoiseBurst(duration = 0.14, gain = 0.18, filterFreq = 900): void {
    if (this.muted || this.volume <= 0.001) return;
    if (!this.ctx || !this.master) {
      if (!this.unlock() || !this.ctx || !this.master) return;
    }
    try {
      const sampleRate = this.ctx.sampleRate;
      const length = Math.max(1, Math.floor(sampleRate * duration));
      const buffer = this.ctx.createBuffer(1, length, sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = (Math.random() * 2 - 1) * (1 - i / length);
      }
      const src = this.ctx.createBufferSource();
      src.buffer = buffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = filterFreq;
      const env = this.ctx.createGain();
      const now = this.ctx.currentTime;
      env.gain.setValueAtTime(Math.max(0.001, gain), now);
      env.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      src.connect(filter);
      filter.connect(env);
      env.connect(this.master);
      src.start(now);
      src.stop(now + duration + 0.02);
    } catch {
      // Ignore in restricted audio contexts
    }
  }

  suspend(): void {
    if (this.ctx && this.ctx.state === 'running') {
      void this.ctx.suspend();
    }
  }

  resume(): void {
    if (this.ctx && this.ctx.state === 'suspended' && !this.muted) {
      void this.ctx.resume();
    }
  }

  dispose(): void {
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
      this.master = null;
    }
  }

  private syncGain(): void {
    if (!this.master || !this.ctx) return;
    this.master.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.015);
  }
}
