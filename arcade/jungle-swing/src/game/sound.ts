import { AudioManager } from '@fds/arcade-sdk';

export class JungleAudio {
  readonly bus: AudioManager;
  private ambienceOn = false;

  constructor(bus: AudioManager) {
    this.bus = bus;
  }

  startJungleAmbience(): void {
    if (this.ambienceOn) return;
    this.ambienceOn = true;
    this.bus.startAmbience({ droneFreq: 96, droneGain: 0.012, windFreq: 420, windGain: 0.022 });
  }

  stopJungleAmbience(): void {
    this.ambienceOn = false;
    this.bus.stopAmbience();
  }

  playJump(): void {
    this.bus.playTone({ freq: 270, endFreq: 540, duration: 0.11, type: 'triangle', gain: 0.16 });
  }

  playSlide(): void {
    this.bus.playNoiseBurst(0.14, 0.12, 950);
  }

  playVineGrab(): void {
    this.bus.playNoiseBurst(0.06, 0.14, 1400);
    this.bus.playTone({ freq: 220, endFreq: 350, duration: 0.09, type: 'sine', gain: 0.18 });
  }

  playVineRelease(sweetSpot: boolean, chain: number): void {
    const base = 360 + Math.min(chain, 6) * 55;
    this.bus.playTone({ freq: base, endFreq: base * 1.45, duration: 0.14, type: 'triangle', gain: sweetSpot ? 0.22 : 0.16 });
    if (sweetSpot) {
      this.bus.playTone({ freq: base * 1.5, endFreq: base * 2, duration: 0.16, type: 'sine', gain: 0.16, delay: 0.05 });
    }
  }

  playBounce(): void {
    this.bus.playTone({ freq: 185, endFreq: 760, duration: 0.2, type: 'sine', gain: 0.22 });
  }

  playBanana(combo: number): void {
    const f = 523.25 * Math.pow(1.06, Math.min(combo, 12));
    this.bus.playTone({ freq: f, endFreq: f * 1.18, duration: 0.08, type: 'sine', gain: 0.14 });
  }

  playCrumble(): void {
    this.bus.playNoiseBurst(0.14, 0.15, 580);
  }

  playCrash(): void {
    this.bus.playNoiseBurst(0.26, 0.26, 480);
    this.bus.playTone({ freq: 180, endFreq: 55, duration: 0.28, type: 'sawtooth', gain: 0.22 });
  }

  playFinish(): void {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
      this.bus.playTone({ freq: f, duration: 0.22, type: 'triangle', gain: 0.18, delay: idx * 0.08 });
    });
  }

  playClick(): void {
    this.bus.playTone({ freq: 520, endFreq: 680, duration: 0.05, type: 'triangle', gain: 0.12 });
  }
}
