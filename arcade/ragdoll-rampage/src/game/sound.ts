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
    this.bus.startAmbience({ droneFreq: 48, droneGain: 0.02, windFreq: 260, windGain: 0.022 });
  }

  stopFoundryAmbience(): void {
    this.ambienceOn = false;
    this.bus.stopAmbience();
  }

  playHit(intensity = 0.7): void {
    this.bus.playNoiseBurst(0.11, 0.16 + intensity * 0.12, 950);
    this.bus.playTone({ freq: 170 - intensity * 45, endFreq: 55, duration: 0.12, type: 'sawtooth', gain: 0.22 });
  }

  playArrow(): void {
    this.bus.playTone({ freq: 520, endFreq: 860, duration: 0.08, type: 'triangle', gain: 0.16 });
  }

  playExplosion(): void {
    this.bus.playNoiseBurst(0.35, 0.3, 540);
    this.bus.playTone({ freq: 120, endFreq: 34, duration: 0.36, type: 'sawtooth', gain: 0.28 });
  }

  playCollapse(): void {
    this.bus.playNoiseBurst(0.26, 0.24, 720);
    this.bus.playTone({ freq: 210, endFreq: 68, duration: 0.28, type: 'square', gain: 0.18 });
  }

  playKo(): void {
    this.bus.playTone({ freq: 340, endFreq: 680, duration: 0.18, type: 'triangle', gain: 0.22 });
    this.bus.playTone({ freq: 510, endFreq: 760, duration: 0.22, type: 'sine', gain: 0.18, delay: 0.07 });
  }

  playMount(): void {
    this.bus.playTone({ freq: 110, endFreq: 210, duration: 0.18, type: 'sawtooth', gain: 0.18 });
  }

  playClick(): void {
    this.bus.playTone({ freq: 480, endFreq: 620, duration: 0.05, type: 'triangle', gain: 0.12 });
  }
}
