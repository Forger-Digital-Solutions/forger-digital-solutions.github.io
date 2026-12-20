import { AudioManager } from '@fds/arcade-sdk';

export class RagdollAudio {
  readonly bus: AudioManager;
  private ambienceOn = false;

  constructor(bus: AudioManager) {
    this.bus = bus;
  }

  startFoundryAmbience(): void {
    if (this.ambienceOn) return;
    this.ambienceOn = true;
    this.bus.startAmbience({ droneFreq: 52, droneGain: 0.015, windFreq: 240, windGain: 0.014 });
  }

  stopFoundryAmbience(): void {
    this.ambienceOn = false;
    this.bus.stopAmbience();
  }

  playWhoosh(heavy = false): void {
    this.bus.playNoiseBurst(heavy ? 0.1 : 0.06, heavy ? 0.16 : 0.11, heavy ? 1050 : 1800);
    this.bus.playTone({ freq: heavy ? 210 : 320, endFreq: 110, duration: 0.08, type: 'triangle', gain: 0.1 });
  }

  playHit(heavy = false): void {
    this.bus.playNoiseBurst(heavy ? 0.14 : 0.09, heavy ? 0.28 : 0.2, heavy ? 720 : 1100);
    this.bus.playTone({ freq: heavy ? 150 : 210, endFreq: 42, duration: heavy ? 0.18 : 0.11, type: 'sawtooth', gain: heavy ? 0.26 : 0.2 });
  }

  playBlock(): void {
    this.bus.playNoiseBurst(0.06, 0.14, 1500);
    this.bus.playTone({ freq: 440, endFreq: 280, duration: 0.08, type: 'square', gain: 0.14 });
  }

  playParry(): void {
    this.bus.playTone({ freq: 720, endFreq: 1180, duration: 0.16, type: 'triangle', gain: 0.24 });
    this.bus.playTone({ freq: 1080, endFreq: 1440, duration: 0.18, type: 'sine', gain: 0.18, delay: 0.04 });
  }

  playThrow(): void {
    this.bus.playNoiseBurst(0.14, 0.22, 920);
    this.bus.playTone({ freq: 180, endFreq: 420, duration: 0.16, type: 'triangle', gain: 0.2 });
  }

  playCrateBreak(): void {
    this.bus.playNoiseBurst(0.22, 0.26, 620);
    this.bus.playTone({ freq: 140, endFreq: 55, duration: 0.2, type: 'sawtooth', gain: 0.22 });
  }

  playBell(): void {
    this.bus.playTone({ freq: 880, endFreq: 860, duration: 0.42, type: 'triangle', gain: 0.22 });
    this.bus.playTone({ freq: 1320, endFreq: 1300, duration: 0.35, type: 'sine', gain: 0.14 });
  }

  playKo(): void {
    this.bus.playNoiseBurst(0.32, 0.3, 460);
    this.bus.playTone({ freq: 240, endFreq: 52, duration: 0.45, type: 'sawtooth', gain: 0.28 });
  }

  playVictory(): void {
    [392, 493.88, 587.33, 783.99].forEach((f, idx) => {
      this.bus.playTone({ freq: f, duration: 0.22, type: 'triangle', gain: 0.18, delay: idx * 0.08 });
    });
  }

  playClick(): void {
    this.bus.playTone({ freq: 480, endFreq: 620, duration: 0.05, type: 'triangle', gain: 0.12 });
  }
}
