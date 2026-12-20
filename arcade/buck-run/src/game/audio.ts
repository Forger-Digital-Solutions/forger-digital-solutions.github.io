export type SoundName =
  | 'ui_click'
  | 'ui_back'
  | 'step'
  | 'dodge'
  | 'acorn'
  | 'near_miss'
  | 'vehicle_horn'
  | 'hunter_aim'
  | 'hunter_lock'
  | 'bullet_fire_rookie'
  | 'bullet_fire_experienced'
  | 'bullet_fire_sniper'
  | 'bullet_dodge'
  | 'hit'
  | 'death'
  | 'fever_start'
  | 'fever_end'
  | 'chunk'
  | 'milestone'
  | 'trap'
  | 'splash'
  | 'respawn'
  | 'gameover_music';

interface ToneOptions {
  freq: number;
  endFreq?: number;
  type?: OscillatorType;
  duration: number;
  volume?: number;
  delay?: number;
  attack?: number;
  pan?: number;
}

interface NoiseOptions {
  duration: number;
  volume?: number;
  filter?: BiquadFilterType;
  freq?: number;
  endFreq?: number;
  q?: number;
  delay?: number;
}

/**
 * Tiny Web Audio synthesizer. Every sound is generated at runtime, so the game
 * ships with no third-party music or sample assets. All calls are guarded: a
 * missing or locked AudioContext never interrupts gameplay.
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private ambienceGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private birdTimer: ReturnType<typeof setInterval> | null = null;
  private muted = false;
  private volume = 0.7;
  private ducked = false;
  private ambienceStarted = false;

  constructor(muted = false, volume = 0.7) {
    this.muted = muted;
    this.volume = Math.max(0, Math.min(1, volume));
  }

  /** Must be called from a user gesture at least once (Play button / first tap). */
  unlock(): void {
    if (typeof window === 'undefined') return;
    try {
      if (!this.ctx) {
        const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!Ctor) return;
        this.ctx = new Ctor();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.muted ? 0 : this.volume;
        this.master.connect(this.ctx.destination);
        this.noiseBuffer = this.createNoiseBuffer(this.ctx);
        this.startAmbience();
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => undefined);
      }
    } catch {
      this.ctx = null;
    }
  }

  setVolume(volume: number): void {
    this.volume = Math.max(0, Math.min(1, volume));
    this.applyMasterGain();
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    this.applyMasterGain();
  }

  setDucked(ducked: boolean): void {
    this.ducked = ducked;
    if (this.ambienceGain && this.ctx) {
      try {
        this.ambienceGain.gain.setTargetAtTime(ducked ? 0 : 0.55, this.ctx.currentTime, 0.08);
      } catch {
        // Ignore automation errors.
      }
    }
  }

  dispose(): void {
    if (this.birdTimer !== null) {
      clearInterval(this.birdTimer);
      this.birdTimer = null;
    }
    if (this.ctx) {
      try {
        void this.ctx.close();
      } catch {
        // Ignore close errors.
      }
      this.ctx = null;
    }
    this.master = null;
    this.ambienceGain = null;
    this.noiseBuffer = null;
    this.ambienceStarted = false;
  }

  private applyMasterGain(): void {
    if (!this.master || !this.ctx) return;
    try {
      this.master.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.02);
    } catch {
      // Ignore automation errors.
    }
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * 2);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  private startAmbience(): void {
    if (this.ambienceStarted || !this.ctx || !this.master || !this.noiseBuffer) return;
    try {
      const source = this.ctx.createBufferSource();
      source.buffer = this.noiseBuffer;
      source.loop = true;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 460;
      filter.Q.value = 0.7;
      const gain = this.ctx.createGain();
      gain.gain.value = this.ducked ? 0 : 0.55;
      source.connect(filter);
      filter.connect(gain);
      gain.connect(this.master);
      source.start();
      this.ambienceGain = gain;
      this.ambienceStarted = true;
      this.birdTimer = setInterval(() => {
        if (!this.ctx || this.ctx.state !== 'running' || this.muted || this.ducked) return;
        if (Math.random() < 0.25) return;
        void this.chirp();
      }, 3600);
    } catch {
      this.ambienceStarted = false;
    }
  }

  private chirp(): void {
    // Unlock can be triggered by any gesture; startAmbience runs exactly once.
    const base = this.ctx ? this.ctx.currentTime : 0;
    if (!base) return;
    const start = base + 0.05 + Math.random() * 0.4;
    const pitch = 1700 + Math.random() * 900;
    this.toneAt(start, { freq: pitch, endFreq: pitch * 1.22, type: 'sine', duration: 0.09, volume: 0.035 });
    this.toneAt(start + 0.13, { freq: pitch * 1.18, endFreq: pitch * 0.94, type: 'sine', duration: 0.11, volume: 0.03 });
    if (Math.random() < 0.5) {
      this.toneAt(start + 0.28, { freq: pitch * 1.05, endFreq: pitch * 1.3, type: 'sine', duration: 0.07, volume: 0.025 });
    }
  }

  private toneAt(startTime: number, options: ToneOptions): void {
    if (!this.ctx || !this.master) return;
    try {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = options.type ?? 'sine';
      osc.frequency.setValueAtTime(Math.max(20, options.freq), startTime);
      if (options.endFreq) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, options.endFreq), startTime + options.duration);
      }
      const peak = Math.max(0.0001, (options.volume ?? 0.2) * 0.55);
      const attack = options.attack ?? 0.008;
      gain.gain.setValueAtTime(0.0001, startTime);
      gain.gain.linearRampToValueAtTime(peak, startTime + Math.min(attack, options.duration * 0.4));
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + options.duration);
      if (options.pan !== undefined && typeof this.ctx.createStereoPanner === 'function') {
        const panner = this.ctx.createStereoPanner();
        panner.pan.value = Math.max(-1, Math.min(1, options.pan));
        osc.connect(gain);
        gain.connect(panner);
        panner.connect(this.master);
      } else {
        osc.connect(gain);
        gain.connect(this.master);
      }
      osc.start(startTime);
      osc.stop(startTime + options.duration + 0.03);
    } catch {
      // A failed sound is never fatal.
    }
  }

  private noiseAt(startTime: number, options: NoiseOptions): void {
    if (!this.ctx || !this.master || !this.noiseBuffer) return;
    try {
      const source = this.ctx.createBufferSource();
      source.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = options.filter ?? 'bandpass';
      filter.frequency.setValueAtTime(Math.max(40, options.freq ?? 1200), startTime);
      if (options.endFreq) {
        filter.frequency.exponentialRampToValueAtTime(Math.max(40, options.endFreq), startTime + options.duration);
      }
      filter.Q.value = options.q ?? 0.8;
      const gain = this.ctx.createGain();
      const peak = Math.max(0.0001, (options.volume ?? 0.2) * 0.55);
      gain.gain.setValueAtTime(0.0001, startTime);
      gain.gain.linearRampToValueAtTime(peak, startTime + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + options.duration);
      source.connect(filter);
      filter.connect(gain);
      gain.connect(this.master);
      source.start(startTime, Math.random() * 0.8, options.duration + 0.05);
    } catch {
      // Ignore playback errors.
    }
  }

  private tone(options: ToneOptions): void {
    if (!this.ctx) return;
    this.toneAt(this.ctx.currentTime + (options.delay ?? 0), options);
  }

  private noise(options: NoiseOptions): void {
    if (!this.ctx) return;
    this.noiseAt(this.ctx.currentTime + (options.delay ?? 0), options);
  }

  play(name: SoundName): void {
    if (!this.ctx || this.ctx.state !== 'running' || this.muted) return;
    switch (name) {
      case 'ui_click':
        this.tone({ freq: 520, endFreq: 760, type: 'triangle', duration: 0.07, volume: 0.14 });
        break;
      case 'ui_back':
        this.tone({ freq: 560, endFreq: 360, type: 'triangle', duration: 0.08, volume: 0.12 });
        break;
      case 'step':
        this.noise({ duration: 0.055, volume: 0.07, filter: 'lowpass', freq: 420, endFreq: 240 });
        this.tone({ freq: 120, endFreq: 70, type: 'sine', duration: 0.06, volume: 0.09 });
        break;
      case 'dodge':
        this.noise({ duration: 0.18, volume: 0.18, filter: 'bandpass', freq: 480, endFreq: 1900, q: 1.2 });
        this.tone({ freq: 300, endFreq: 660, type: 'triangle', duration: 0.1, volume: 0.08 });
        break;
      case 'acorn':
        this.tone({ freq: 880, type: 'triangle', duration: 0.09, volume: 0.16 });
        this.tone({ freq: 1320, type: 'triangle', duration: 0.14, volume: 0.14, delay: 0.07 });
        break;
      case 'near_miss':
        this.noise({ duration: 0.24, volume: 0.18, filter: 'bandpass', freq: 1300, endFreq: 320, q: 0.9 });
        this.tone({ freq: 1040, endFreq: 760, type: 'sine', duration: 0.16, volume: 0.09, delay: 0.03 });
        break;
      case 'vehicle_horn':
        this.tone({ freq: 330, type: 'sawtooth', duration: 0.2, volume: 0.045 });
        this.tone({ freq: 415, type: 'sawtooth', duration: 0.2, volume: 0.04 });
        break;
      case 'hunter_aim':
        this.tone({ freq: 660, type: 'square', duration: 0.09, volume: 0.045 });
        this.tone({ freq: 880, type: 'square', duration: 0.11, volume: 0.05, delay: 0.16 });
        break;
      case 'hunter_lock':
        this.tone({ freq: 1120, type: 'square', duration: 0.055, volume: 0.055 });
        this.tone({ freq: 1120, type: 'square', duration: 0.055, volume: 0.04, delay: 0.09 });
        break;
      case 'bullet_fire_rookie':
        this.noise({ duration: 0.2, volume: 0.28, filter: 'bandpass', freq: 900, endFreq: 250, q: 0.7 });
        this.tone({ freq: 150, endFreq: 55, type: 'sine', duration: 0.16, volume: 0.22 });
        break;
      case 'bullet_fire_experienced':
        this.noise({ duration: 0.24, volume: 0.34, filter: 'bandpass', freq: 1400, endFreq: 280, q: 0.7 });
        this.tone({ freq: 170, endFreq: 50, type: 'sine', duration: 0.2, volume: 0.26 });
        break;
      case 'bullet_fire_sniper':
        this.noise({ duration: 0.34, volume: 0.38, filter: 'bandpass', freq: 2200, endFreq: 220, q: 0.8 });
        this.tone({ freq: 210, endFreq: 42, type: 'sine', duration: 0.28, volume: 0.3 });
        this.tone({ freq: 1900, endFreq: 520, type: 'sawtooth', duration: 0.16, volume: 0.05, delay: 0.04 });
        break;
      case 'bullet_dodge':
        this.tone({ freq: 1480, endFreq: 1980, type: 'sine', duration: 0.14, volume: 0.12 });
        this.noise({ duration: 0.12, volume: 0.09, filter: 'highpass', freq: 1800 });
        break;
      case 'hit':
        this.noise({ duration: 0.18, volume: 0.34, filter: 'lowpass', freq: 520, endFreq: 140 });
        this.tone({ freq: 190, endFreq: 70, type: 'triangle', duration: 0.28, volume: 0.28 });
        this.tone({ freq: 420, endFreq: 260, type: 'square', duration: 0.16, volume: 0.06, delay: 0.04 });
        break;
      case 'death':
        this.tone({ freq: 420, endFreq: 90, type: 'sawtooth', duration: 0.65, volume: 0.2 });
        this.tone({ freq: 210, endFreq: 48, type: 'triangle', duration: 0.8, volume: 0.24, delay: 0.08 });
        this.noise({ duration: 0.3, volume: 0.24, filter: 'lowpass', freq: 600, endFreq: 100 });
        break;
      case 'fever_start':
        [523, 659, 784, 1047, 1319, 1568].forEach((freq, index) => {
          this.tone({ freq, type: 'triangle', duration: 0.2, volume: 0.15, delay: index * 0.065 });
        });
        this.noise({ duration: 0.55, volume: 0.12, filter: 'highpass', freq: 900, endFreq: 4200 });
        break;
      case 'fever_end':
        [1047, 784, 659, 523].forEach((freq, index) => {
          this.tone({ freq, type: 'triangle', duration: 0.16, volume: 0.1, delay: index * 0.06 });
        });
        break;
      case 'chunk':
        [659, 784, 988].forEach((freq, index) => {
          this.tone({ freq, type: 'triangle', duration: 0.15, volume: 0.14, delay: index * 0.075 });
        });
        break;
      case 'milestone':
        [523, 784, 1047, 1319].forEach((freq, index) => {
          this.tone({ freq, type: 'triangle', duration: 0.18, volume: 0.13, delay: index * 0.085 });
        });
        break;
      case 'trap':
        this.noise({ duration: 0.12, volume: 0.3, filter: 'bandpass', freq: 2600, endFreq: 1200, q: 2 });
        this.tone({ freq: 980, endFreq: 340, type: 'square', duration: 0.15, volume: 0.1 });
        break;
      case 'splash':
        this.noise({ duration: 0.42, volume: 0.26, filter: 'lowpass', freq: 1100, endFreq: 240 });
        this.tone({ freq: 260, endFreq: 480, type: 'sine', duration: 0.16, volume: 0.07, delay: 0.05 });
        break;
      case 'respawn':
        this.tone({ freq: 420, endFreq: 700, type: 'triangle', duration: 0.14, volume: 0.1 });
        break;
      case 'gameover_music':
        this.playGameOverMusic();
        break;
    }
  }

  /** A short, original, slightly mournful arcade jingle. */
  playGameOverMusic(): void {
    if (!this.ctx || this.ctx.state !== 'running' || this.muted) return;
    const melody: Array<[number, number]> = [
      [392, 0.0],
      [440, 0.26],
      [523, 0.52],
      [440, 0.84],
      [349, 1.1],
      [330, 1.42],
      [294, 1.72],
    ];
    melody.forEach(([freq, delay]) => {
      this.tone({ freq, type: 'triangle', duration: 0.3, volume: 0.15, delay: delay + 0.08 });
    });
    this.tone({ freq: 196, type: 'triangle', duration: 0.55, volume: 0.17, delay: 2.08 });
    this.tone({ freq: 247, type: 'triangle', duration: 0.55, volume: 0.13, delay: 2.08 });
    this.tone({ freq: 147, type: 'sine', duration: 0.8, volume: 0.2, delay: 2.5 });
    this.tone({ freq: 220, type: 'sine', duration: 0.8, volume: 0.1, delay: 2.5 });
  }
}
