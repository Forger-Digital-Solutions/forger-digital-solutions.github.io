import { AudioManager } from '@fds/arcade-sdk';

export class TerritoryAudio {
  readonly bus: AudioManager;
  private ambienceOn = false;

  constructor(bus: AudioManager) {
    this.bus = bus;
  }

  startCorridorHum(): void {
    if (this.ambienceOn) return;
    this.ambienceOn = true;
    this.bus.startAmbience({ droneFreq: 82.4, droneGain: 0.018, windFreq: 980, windGain: 0.012 });
  }

  stopCorridorHum(): void {
    this.ambienceOn = false;
    this.bus.stopAmbience();
  }

  playCapture(chain: number, isSquare: boolean): void {
    const base = 330 * Math.pow(1.122, Math.min(8, Math.max(0, chain - 1)));
    this.bus.playTone({ freq: base, endFreq: base * 1.25, duration: 0.14, type: 'triangle', gain: 0.2 });
    if (isSquare) {
      this.bus.playTone({ freq: base * 1.5, endFreq: base * 2, duration: 0.22, type: 'sine', gain: 0.24, delay: 0.04 });
      this.bus.playTone({ freq: base * 2, duration: 0.26, type: 'triangle', gain: 0.18, delay: 0.09 });
    }
  }

  playBlast(destroyed: number): void {
    this.bus.playNoiseBurst(0.22, 0.24, 1400);
    this.bus.playTone({ freq: 140, endFreq: 52, duration: 0.26, type: 'sawtooth', gain: 0.26 });
    const chime = 520 + Math.min(4, destroyed) * 90;
    this.bus.playTone({ freq: chime, endFreq: chime * 1.5, duration: 0.24, type: 'sine', gain: 0.22, delay: 0.05 });
  }

  playTierUp(): void {
    const notes = [440, 554.37, 659.25, 880];
    notes.forEach((f, idx) => {
      this.bus.playTone({ freq: f, duration: 0.16, type: 'triangle', gain: 0.18, delay: idx * 0.06 });
    });
  }

  playDeath(): void {
    this.bus.playNoiseBurst(0.28, 0.22, 620);
    this.bus.playTone({ freq: 280, endFreq: 58, duration: 0.36, type: 'sawtooth', gain: 0.24 });
  }

  playClick(): void {
    this.bus.playTone({ freq: 620, endFreq: 760, duration: 0.06, type: 'sine', gain: 0.12 });
  }
}
