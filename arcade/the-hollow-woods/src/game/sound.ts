import { AudioManager } from '@fds/arcade-sdk';
import type { PhaseId, WeatherId } from './constants';

export class HollowAudio {
  readonly bus: AudioManager;
  private ambienceMode: string | null = null;

  constructor(bus: AudioManager) {
    this.bus = bus;
  }

  syncAmbience(phase: PhaseId, weather: WeatherId): void {
    const key = `${phase}:${weather}`;
    if (this.ambienceMode === key) return;
    this.ambienceMode = key;
    this.bus.startAmbience({
      droneFreq: phase === 'broadcast' ? 62 : phase === 'night' ? 48 : 66,
      droneGain: phase === 'broadcast' ? 0.042 : phase === 'night' ? 0.032 : 0.014,
      windFreq: weather === 'rain' ? 620 : weather === 'mist' ? 280 : 370,
      windGain: weather === 'rain' ? 0.05 : phase !== 'day' ? 0.04 : 0.02,
    });
  }

  stopAmbience(): void {
    this.ambienceMode = null;
    this.bus.stopAmbience();
  }

  playPickup(): void {
    this.bus.playTone({ freq: 410, endFreq: 560, duration: 0.09, type: 'sine', gain: 0.14 });
  }

  playFuse(): void {
    this.bus.playTone({ freq: 330, endFreq: 660, duration: 0.18, type: 'triangle', gain: 0.18 });
    this.bus.playTone({ freq: 660, endFreq: 880, duration: 0.22, type: 'sine', gain: 0.16, delay: 0.08 });
  }

  playDoor(): void {
    this.bus.playNoiseBurst(0.11, 0.18, 420);
    this.bus.playTone({ freq: 140, endFreq: 75, duration: 0.12, type: 'square', gain: 0.14 });
  }

  playBoard(): void {
    this.bus.playNoiseBurst(0.08, 0.2, 850);
    this.bus.playTone({ freq: 220, endFreq: 110, duration: 0.1, type: 'triangle', gain: 0.18 });
  }

  playTrapSnap(): void {
    this.bus.playNoiseBurst(0.16, 0.28, 1200);
    this.bus.playTone({ freq: 580, endFreq: 140, duration: 0.18, type: 'sawtooth', gain: 0.22 });
  }

  playFlare(): void {
    this.bus.playNoiseBurst(0.28, 0.22, 1600);
    this.bus.playTone({ freq: 480, endFreq: 320, duration: 0.25, type: 'sawtooth', gain: 0.12 });
  }

  playDash(): void {
    this.bus.playNoiseBurst(0.09, 0.14, 1100);
  }

  playClue(): void {
    this.bus.playTone({ freq: 293.66, duration: 0.2, type: 'triangle', gain: 0.16 });
    this.bus.playTone({ freq: 440, duration: 0.28, type: 'sine', gain: 0.15, delay: 0.09 });
  }

  playFlashlightClick(): void {
    this.bus.playTone({ freq: 920, endFreq: 640, duration: 0.04, type: 'square', gain: 0.1 });
  }

  playStalkerCue(severity: 'info' | 'warn' | 'danger'): void {
    if (severity === 'danger') {
      this.bus.playTone({ freq: 84, endFreq: 44, duration: 0.42, type: 'sawtooth', gain: 0.24 });
      this.bus.playNoiseBurst(0.26, 0.18, 460);
    } else if (severity === 'warn') {
      this.bus.playTone({ freq: 138, endFreq: 108, duration: 0.28, type: 'triangle', gain: 0.14 });
      this.bus.playNoiseBurst(0.14, 0.1, 660);
    } else {
      this.bus.playTone({ freq: 480, duration: 0.12, type: 'sine', gain: 0.1 });
    }
  }

  playDamage(): void {
    this.bus.playNoiseBurst(0.3, 0.28, 520);
    this.bus.playTone({ freq: 112, endFreq: 40, duration: 0.36, type: 'sawtooth', gain: 0.26 });
  }

  playVictory(): void {
    [392, 493.88, 587.33, 783.99].forEach((f, idx) => {
      this.bus.playTone({ freq: f, duration: 0.26, type: 'triangle', gain: 0.18, delay: idx * 0.09 });
    });
  }
}
