import { AudioManager } from '@fds/arcade-sdk';

export class HollowAudio {
  readonly bus: AudioManager;

  constructor(bus: AudioManager) {
    this.bus = bus;
  }

  playPickup(): void {
    this.bus.playTone({ freq: 440, endFreq: 587, duration: 0.1, type: 'sine', gain: 0.14 });
  }

  playClue(): void {
    this.bus.playTone({ freq: 330, duration: 0.18, type: 'triangle', gain: 0.16 });
    this.bus.playTone({ freq: 494, duration: 0.24, type: 'sine', gain: 0.15, delay: 0.08 });
  }

  playFireToggle(): void {
    this.bus.playNoiseBurst(0.18, 0.16, 1100);
  }

  playStalkerCue(severity: 'info' | 'warn' | 'danger'): void {
    if (severity === 'danger') {
      this.bus.playTone({ freq: 92, endFreq: 54, duration: 0.34, type: 'sawtooth', gain: 0.2 });
      this.bus.playNoiseBurst(0.22, 0.14, 480);
    } else if (severity === 'warn') {
      this.bus.playTone({ freq: 145, endFreq: 118, duration: 0.26, type: 'triangle', gain: 0.12 });
    } else {
      this.bus.playTone({ freq: 520, duration: 0.12, type: 'sine', gain: 0.1 });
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
