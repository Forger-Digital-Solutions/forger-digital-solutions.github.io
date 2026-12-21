/**
 * AudioManager — Procedural Web Audio synthesizer bus with gesture unlock,
 * soft DynamicsCompressor anti-clipping limiter, clean node disposal,
 * optional filtered atmospheric ambience, and clean visibility suspend/resume.
 */

export interface ToneOptions {
  freq: number;
  endFreq?: number;
  duration: number;
  type?: OscillatorType;
  gain?: number;
  delay?: number;
}

export interface AmbienceOptions {
  droneFreq?: number;
  droneGain?: number;
  windFreq?: number;
  windGain?: number;
}

export class AudioManager {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private muted = false;
  private volume = 0.7;
  private activeVoices = 0;
  private readonly maxVoices = 18;
  private ambienceNodes: AudioNode[] = [];
  private ambienceSources: Array<OscillatorNode | AudioBufferSourceNode> = [];
  private pendingAmbience: AmbienceOptions | null = null;

  setMuted(muted: boolean): void {
    this.muted = muted;
    this.syncGain();
    if (!this.muted && this.volume > 0.001 && this.pendingAmbience && this.ambienceSources.length === 0) {
      this.startAmbience(this.pendingAmbience);
    }
  }

  setVolume(volume: number): void {
    this.volume = Math.max(0, Math.min(1, Number.isFinite(volume) ? volume : 0.7));
    this.syncGain();
    if (!this.muted && this.volume > 0.001 && this.pendingAmbience && this.ambienceSources.length === 0) {
      this.startAmbience(this.pendingAmbience);
    }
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
        if (typeof this.ctx.createDynamicsCompressor === 'function') {
          this.compressor = this.ctx.createDynamicsCompressor();
          this.compressor.threshold.value = -14;
          this.compressor.knee.value = 18;
          this.compressor.ratio.value = 6;
          this.compressor.attack.value = 0.004;
          this.compressor.release.value = 0.12;
          this.master.connect(this.compressor);
          this.compressor.connect(this.ctx.destination);
        } else {
          this.master.connect(this.ctx.destination);
        }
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
    if (this.muted || this.volume <= 0.001 || this.activeVoices >= this.maxVoices) return;
    if (!this.ctx || !this.master) {
      if (!this.unlock() || !this.ctx || !this.master) return;
    }
    if (this.ctx.state !== 'running') return;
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
      this.activeVoices++;
      osc.onended = () => {
        this.activeVoices = Math.max(0, this.activeVoices - 1);
        try {
          osc.disconnect();
          env.disconnect();
        } catch {
          // Ignore double-disconnect
        }
      };
      osc.start(now);
      osc.stop(now + opts.duration + 0.025);
    } catch {
      // Ignore Web Audio state races in headless environments
    }
  }

  playNoiseBurst(duration = 0.14, gain = 0.18, filterFreq = 900): void {
    if (this.muted || this.volume <= 0.001 || this.activeVoices >= this.maxVoices) return;
    if (!this.ctx || !this.master) {
      if (!this.unlock() || !this.ctx || !this.master) return;
    }
    if (this.ctx.state !== 'running') return;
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
      this.activeVoices++;
      src.onended = () => {
        this.activeVoices = Math.max(0, this.activeVoices - 1);
        try {
          src.disconnect();
          filter.disconnect();
          env.disconnect();
        } catch {
          // Ignore double-disconnect
        }
      };
      src.start(now);
      src.stop(now + duration + 0.025);
    } catch {
      // Ignore in restricted audio contexts
    }
  }

  /** Start a subtle, zero-asset procedural ambient bed (wind noise + low atmospheric drone). */
  startAmbience(opts: AmbienceOptions = {}): void {
    this.stopAmbience();
    this.pendingAmbience = { ...opts };
    if (this.muted || this.volume <= 0.001) return;
    if (!this.ctx || !this.master) {
      if (!this.unlock() || !this.ctx || !this.master) return;
    }
    try {
      const windGainVal = opts.windGain ?? 0.035;
      if (windGainVal > 0.001) {
        const sr = this.ctx.sampleRate;
        const len = sr * 2;
        const buf = this.ctx.createBuffer(1, len, sr);
        const ch = buf.getChannelData(0);
        let last = 0;
        for (let i = 0; i < len; i++) {
          const white = Math.random() * 2 - 1;
          last = (last + 0.03 * white) / 1.03;
          ch[i] = last * 3.2;
        }
        const src = this.ctx.createBufferSource();
        src.buffer = buf;
        src.loop = true;
        const filt = this.ctx.createBiquadFilter();
        filt.type = 'bandpass';
        filt.frequency.value = opts.windFreq ?? 340;
        filt.Q.value = 1.4;
        const g = this.ctx.createGain();
        g.gain.value = windGainVal;
        src.connect(filt);
        filt.connect(g);
        g.connect(this.master);
        src.start();
        this.ambienceSources.push(src);
        this.ambienceNodes.push(src, filt, g);
      }

      const droneGainVal = opts.droneGain ?? 0.022;
      if (droneGainVal > 0.001 && opts.droneFreq) {
        const osc = this.ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.value = Math.max(30, opts.droneFreq);
        const g = this.ctx.createGain();
        g.gain.value = droneGainVal;
        osc.connect(g);
        g.connect(this.master);
        osc.start();
        this.ambienceSources.push(osc);
        this.ambienceNodes.push(osc, g);
      }
    } catch {
      // Ignore in restricted audio environments
    }
  }

  stopAmbience(): void {
    this.pendingAmbience = null;
    for (const s of this.ambienceSources) {
      try { s.stop(); } catch { /* ignore */ }
    }
    for (const n of this.ambienceNodes) {
      try { n.disconnect(); } catch { /* ignore */ }
    }
    this.ambienceSources = [];
    this.ambienceNodes = [];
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
    this.stopAmbience();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
      this.master = null;
      this.compressor = null;
    }
  }

  private syncGain(): void {
    if (!this.master || !this.ctx) return;
    this.master.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.015);
  }
}
