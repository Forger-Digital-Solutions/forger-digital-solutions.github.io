import { AudioManager } from '@fds/arcade-sdk';

export class HollowAudio {
  readonly bus: AudioManager;
  private ambienceMode: string | null = null;

  constructor(bus: AudioManager) {
    this.bus = bus;
  }

  syncAmbience(phase: 'day' | 'night', weather: 'clear' | 'mist' | 'rain'): void {
    const key = `${phase}:${weather}`;
    if (this.ambienceMode === key) return;
    this.ambienceMode = key;
    this.bus.startAmbience({
      droneFreq: phase === 'night' ? 54 : 68,
      droneGain: phase === 'night' ? 0.032 : 0.014,
      windFreq: weather === 'rain' ? 620 : weather === 'mist' ? 290 : 380,
      windGain: weather === 'rain' ? 0.055 : phase === 'night' ? 0.042 : 0.025,
    });
  }

  stopAmbience(): void {
    this.ambienceMode = null;
    this.bus.stopAmbience();
  }

  playPickup(): void {
    this.bus.playTone({ freq: 392, endFreq: 523, duration: 0.1, type: 'sine', gain: 0.14 });
  }

  playClue(): void {
    this.bus.playTone({ freq: 293.66, duration: 0.2, type: 'triangle', gain: 0.16 });
    this.bus.playTone({ freq: 440, duration: 0.28, type: 'sine', gain: 0.15, delay: 0.09 });
  }

  playFireToggle(): void {
    this.bus.playNoiseBurst(0.22, 0.18, 920);
    this.bus.playTone({ freq: 110, endFreq: 72, duration: 0.16, type: 'triangle', gain: 0.1 });
  }

  playStalkerCue(severity: 'info' | 'warn' | 'danger'): void {
    if (severity === 'danger') {
      this.bus.playTone({ freq: 86, endFreq: 48, duration: 0.38, type: 'sawtooth', gain: 0.22 });
      this.bus.playNoiseBurst(0.24, 0.16, 460);
    } else if (severity === 'warn') {
      this.bus.playTone({ freq: 138, endFreq: 112, duration: 0.28, type: 'triangle', gain: 0.13 });
      this.bus.playNoiseBurst(0.12, 0.09, 680);
    } else {
      this.bus.playTone({ freq: 480, duration: 0.12, type: 'sine', gain: 0.1 });
    }
  }

  playDamage(): void {
    this.bus.playNoiseBurst(0.28, 0.26, 520);
    this.bus.playTone({ freq: 110, endFreq: 42, duration: 0.35, type: 'sawtooth', gain: 0.25 });
  }

  playVictory(): void {
    [392, 493.88, 587.33, 783.99].forEach((f, idx) => {
      this.bus.playTone({ freq: f, duration: 0.24, type: 'triangle', gain: 0.16, delay: idx * 0.09 });
    });
  }
}
