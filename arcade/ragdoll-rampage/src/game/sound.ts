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
    this.bus.startAmbience({ droneFreq: 48, droneGain: 0.018, windFreq: 260, windGain: 0.018 });
  }

  stopFoundryAmbience(): void {
    this.ambienceOn = false;
    this.bus.stopAmbience();
  }

  playSwing(): void {
    this.bus.playNoiseBurst(0.06, 0.12, 1600);
    this.bus.playTone({ freq: 260, endFreq: 130, duration: 0.07, type: 'triangle', gain: 0.12 });
  }

  playHit(intensity = 0.7): void {
    this.bus.playNoiseBurst(0.11, 0.18 + intensity * 0.12, 900);
    this.bus.playTone({ freq: 185 - intensity * 45, endFreq: 48, duration: 0.14, type: 'sawtooth', gain: 0.24 });
  }

  playBounce(): void {
    this.bus.playTone({ freq: 180, endFreq: 680, duration: 0.18, type: 'sine', gain: 0.22 });
    this.bus.playTone({ freq: 340, endFreq: 920, duration: 0.14, type: 'triangle', gain: 0.14, delay: 0.04 });
  }

  playShotgun(): void {
    this.bus.playNoiseBurst(0.18, 0.3, 620);
    this.bus.playTone({ freq: 145, endFreq: 42, duration: 0.18, type: 'sawtooth', gain: 0.26 });
  }

  playArrow(): void {
    this.bus.playTone({ freq: 520, endFreq: 920, duration: 0.08, type: 'triangle', gain: 0.16 });
  }

  playExplosion(): void {
    this.bus.playNoiseBurst(0.36, 0.32, 520);
    this.bus.playTone({ freq: 120, endFreq: 32, duration: 0.38, type: 'sawtooth', gain: 0.28 });
  }

  playCollapse(): void {
    this.bus.playNoiseBurst(0.28, 0.24, 720);
    this.bus.playTone({ freq: 210, endFreq: 62, duration: 0.28, type: 'square', gain: 0.18 });
  }

  playPickup(): void {
    this.bus.playTone({ freq: 440, endFreq: 660, duration: 0.09, type: 'triangle', gain: 0.18 });
    this.bus.playTone({ freq: 660, endFreq: 880, duration: 0.11, type: 'sine', gain: 0.16, delay: 0.06 });
  }

  playKo(): void {
    this.bus.playTone({ freq: 360, endFreq: 720, duration: 0.16, type: 'triangle', gain: 0.22 });
    this.bus.playTone({ freq: 540, endFreq: 840, duration: 0.22, type: 'sine', gain: 0.2, delay: 0.07 });
  }

  playRingOut(): void {
    this.bus.playTone({ freq: 640, endFreq: 190, duration: 0.34, type: 'sine', gain: 0.2 });
    this.bus.playTone({ freq: 480, endFreq: 880, duration: 0.18, type: 'triangle', gain: 0.18, delay: 0.12 });
  }

  playMount(): void {
    this.bus.playTone({ freq: 110, endFreq: 230, duration: 0.18, type: 'sawtooth', gain: 0.18 });
  }

  playClick(): void {
    this.bus.playTone({ freq: 480, endFreq: 620, duration: 0.05, type: 'triangle', gain: 0.12 });
  }
}
