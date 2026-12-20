import Phaser from 'phaser';
import {
  CORRIDOR_MARGIN_X,
  FIXED_DT,
  PLAYER_RADIUS,
  VIEW_HEIGHT,
  WORLD_WIDTH,
} from './constants';
import type { EngineEvent, SteerInput, TerritoryRushEngine } from './engine';
import type { AccessibilitySettings, GameLifecycle, PerfMonitor } from '@fds/arcade-sdk';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: number;
}

interface FloatingCallout {
  text: Phaser.GameObjects.Text;
  vy: number;
  age: number;
  ttl: number;
}

export interface TerritorySceneCallbacks {
  getEngine: () => TerritoryRushEngine | null;
  getInput: () => SteerInput;
  getAccessibility: () => AccessibilitySettings;
  lifecycle: GameLifecycle;
  perf: PerfMonitor;
  onEngineEvents: (events: EngineEvent[]) => void;
  onHudTick: (engine: TerritoryRushEngine) => void;
}

const MAX_PARTICLES = 140;

export class TerritoryRushScene extends Phaser.Scene {
  private readonly cb: TerritorySceneCallbacks;
  private bgGfx!: Phaser.GameObjects.Graphics;
  private fxGfx!: Phaser.GameObjects.Graphics;
  private entityGfx!: Phaser.GameObjects.Graphics;
  private particles: Particle[] = [];
  private callouts: FloatingCallout[] = [];
  private shakeTimer = 0;
  private shakeAmp = 0;
  private pulseTime = 0;
  private hudSyncCounter = 0;

  constructor(cb: TerritorySceneCallbacks) {
    super('TerritoryRushScene');
    this.cb = cb;
  }

  create(): void {
    this.cameras.main.setBackgroundColor(0x050811);
    this.bgGfx = this.add.graphics();
    this.fxGfx = this.add.graphics();
    this.entityGfx = this.add.graphics();
  }

  clearEffects(): void {
    this.particles.length = 0;
    for (const c of this.callouts) c.text.destroy();
    this.callouts.length = 0;
    this.shakeTimer = 0;
    this.shakeAmp = 0;
  }

  private spawnBurst(vx: number, vy: number, color: number, count: number, speed = 175): void {
    const scaled = Math.max(4, Math.round(count * this.cb.perf.getParticleScale()));
    for (let i = 0; i < scaled; i++) {
      if (this.particles.length >= MAX_PARTICLES) this.particles.shift();
      const angle = (Math.PI * 2 * i) / scaled + Math.random() * 0.45;
      const spd = speed * (0.45 + Math.random() * 0.8);
      this.particles.push({
        x: vx,
        y: vy,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd,
        life: 0,
        maxLife: 0.32 + Math.random() * 0.34,
        size: 2.2 + Math.random() * 2.8,
        color,
      });
    }
  }

  private spawnCallout(x: number, y: number, label: string, hexColor: string): void {
    const cx = Math.max(96, Math.min(WORLD_WIDTH - 96, x));
    const cy = Math.max(48, Math.min(VIEW_HEIGHT - 48, y));
    const text = this.add
      .text(cx, cy, label, {
        fontFamily: '"Space Grotesk", system-ui, sans-serif',
        fontSize: '18px',
        fontStyle: 'bold',
        color: hexColor,
        stroke: '#04070f',
        strokeThickness: 4,
      })
      .setOrigin(0.5);
    this.callouts.push({ text, vy: -48, age: 0, ttl: 0.95 });
  }

  update(_time: number, deltaMs: number): void {
    this.cb.perf.recordFrame(deltaMs);
    const dtSec = Math.min(0.1, deltaMs / 1000);
    this.pulseTime += dtSec;

    const engine = this.cb.getEngine();
    const a11y = this.cb.getAccessibility();

    if (engine && this.cb.lifecycle.getState() === 'playing') {
      const steer = this.cb.getInput();
      this.cb.lifecycle.stepFrame(dtSec, () => {
        engine.step(FIXED_DT, steer);
        const events = engine.consumeEvents();
        if (events.length > 0) {
          this.handleVisualEvents(engine, events, a11y);
          this.cb.onEngineEvents(events);
        }
      });

      this.hudSyncCounter++;
      if (this.hudSyncCounter >= 3) {
        this.hudSyncCounter = 0;
        this.cb.onHudTick(engine);
      }
    }

    // Update particles & floating callouts
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i]!;
      p.life += dtSec;
      if (p.life >= p.maxLife) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dtSec;
      p.y += p.vy * dtSec;
      p.vx *= 0.94;
      p.vy *= 0.94;
    }

    for (let i = this.callouts.length - 1; i >= 0; i--) {
      const c = this.callouts[i]!;
      c.age += dtSec;
      if (c.age >= c.ttl) {
        c.text.destroy();
        this.callouts.splice(i, 1);
        continue;
      }
      c.text.y += c.vy * dtSec;
      c.text.setAlpha(Math.max(0, 1 - c.age / c.ttl));
    }

    // Camera micro-shake (disabled in reduceMotion)
    if (this.shakeTimer > 0 && !a11y.reduceMotion) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dtSec);
      const decay = this.shakeTimer * 4;
      this.cameras.main.setScroll(
        (Math.random() - 0.5) * this.shakeAmp * decay,
        (Math.random() - 0.5) * this.shakeAmp * decay,
      );
    } else {
      this.cameras.main.setScroll(0, 0);
    }

    this.renderFrame(engine, a11y);
  }

  private handleVisualEvents(engine: TerritoryRushEngine, events: EngineEvent[], a11y: AccessibilitySettings): void {
    for (const ev of events) {
      if (ev.type === 'capture' || ev.type === 'blast') {
        const vx = ev.x ?? engine.playerX;
        const vy = ev.y !== undefined ? engine.worldToViewY(ev.y) : engine.worldToViewY(engine.playerY);
        const color = ev.isBlast ? 0x28f5a0 : ev.isSquare ? 0xffcf33 : 0x22f3ff;
        this.spawnBurst(vx, vy, color, ev.isBlast ? 30 : ev.isSquare ? 22 : 14, ev.isBlast ? 235 : 165);
        const tags: string[] = [];
        if (ev.isSquare) tags.push('SQUARE ×2.5');
        if (ev.isBlast) tags.push(`BLAST ×${ev.hazardsDestroyed ?? 1}`);
        if ((ev.chain ?? 0) >= 2) tags.push(`CHAIN ×${engine.getChainMultiplier()}`);
        const header = tags.length > 0 ? `${tags.join(' · ')}\n+${ev.points ?? 0}` : `+${ev.points ?? 0}`;
        this.spawnCallout(vx, vy, header, ev.isBlast ? '#5bffba' : ev.isSquare ? '#ffe066' : '#6cf7ff');
        if (!a11y.reduceMotion) {
          this.shakeTimer = ev.isBlast ? 0.24 : 0.12;
          this.shakeAmp = ev.isBlast ? 7 : 3.5;
        }
      } else if (ev.type === 'tier-up' && ev.tier) {
        this.spawnCallout(WORLD_WIDTH * 0.5, 110, `SECTOR ${ev.tier.level} — ${ev.tier.name}`, '#ffcf33');
      } else if (ev.type === 'death') {
        const vx = ev.x ?? engine.playerX;
        const vy = ev.y !== undefined ? engine.worldToViewY(ev.y) : engine.worldToViewY(engine.playerY);
        this.spawnBurst(vx, vy, 0xff2e88, 36, 260);
        if (!a11y.reduceMotion) {
          this.shakeTimer = 0.35;
          this.shakeAmp = 10;
        }
      }
    }
  }

  private renderFrame(engine: TerritoryRushEngine | null, a11y: AccessibilitySettings): void {
    this.bgGfx.clear();
    this.fxGfx.clear();
    this.entityGfx.clear();

    const scrollOffset = engine ? -engine.scrollY : this.pulseTime * 34;
    const accent = engine ? engine.tier.accentHex : 0x22f3ff;
    const gridColor = a11y.highContrast ? 0x294b7a : engine ? engine.tier.gridHex : 0x102847;
    const chainPulse = engine && engine.chainCount > 0 ? 0.12 + 0.06 * Math.sin(this.pulseTime * 8) : 0;

    // 1. Deep cyber corridor backdrop & scrolling circuit grid
    this.bgGfx.fillStyle(a11y.highContrast ? 0x02040a : 0x060914, 1);
    this.bgGfx.fillRect(0, 0, WORLD_WIDTH, VIEW_HEIGHT);

    // Subtle side gutter shading outside corridor rails
    this.bgGfx.fillStyle(0x0b1224, 0.72);
    this.bgGfx.fillRect(0, 0, CORRIDOR_MARGIN_X - 8, VIEW_HEIGHT);
    this.bgGfx.fillRect(WORLD_WIDTH - CORRIDOR_MARGIN_X + 8, 0, CORRIDOR_MARGIN_X - 8, VIEW_HEIGHT);

    // Scrolling grid lines
    const cell = 48;
    const yOff = ((scrollOffset % cell) + cell) % cell;
    this.bgGfx.lineStyle(1, gridColor, 0.55 + chainPulse);
    for (let x = CORRIDOR_MARGIN_X; x <= WORLD_WIDTH - CORRIDOR_MARGIN_X; x += cell) {
      this.bgGfx.lineBetween(x, 0, x, VIEW_HEIGHT);
    }
    for (let y = yOff; y <= VIEW_HEIGHT; y += cell) {
      this.bgGfx.lineBetween(CORRIDOR_MARGIN_X - 8, y, WORLD_WIDTH - CORRIDOR_MARGIN_X + 8, y);
    }

    // Glowing corridor energy rails
    this.bgGfx.lineStyle(4, accent, 0.22);
    this.bgGfx.lineBetween(CORRIDOR_MARGIN_X - 8, 0, CORRIDOR_MARGIN_X - 8, VIEW_HEIGHT);
    this.bgGfx.lineBetween(WORLD_WIDTH - CORRIDOR_MARGIN_X + 8, 0, WORLD_WIDTH - CORRIDOR_MARGIN_X + 8, VIEW_HEIGHT);
    this.bgGfx.lineStyle(1.5, accent, 0.85);
    this.bgGfx.lineBetween(CORRIDOR_MARGIN_X - 8, 0, CORRIDOR_MARGIN_X - 8, VIEW_HEIGHT);
    this.bgGfx.lineBetween(WORLD_WIDTH - CORRIDOR_MARGIN_X + 8, 0, WORLD_WIDTH - CORRIDOR_MARGIN_X + 8, VIEW_HEIGHT);

    if (!engine) return;

    // 2. Captured territory flash polygons
    for (const z of engine.capturedZones) {
      const t = 1 - z.age / z.ttl;
      const fillColor = z.isBlast ? 0x28f5a0 : z.isSquare ? 0xffcf33 : 0x22f3ff;
      const pts = z.polygon.map((p) => new Phaser.Geom.Point(p.x, engine.worldToViewY(p.y)));
      this.fxGfx.fillStyle(fillColor, t * 0.36);
      this.fxGfx.fillPoints(pts, true);
      this.fxGfx.lineStyle(3.5, fillColor, t * 0.95);
      this.fxGfx.strokePoints(pts, true);
    }

    // 3. Active neon energy trail (outer glow + bright inner core)
    if (engine.trail.length >= 2) {
      const trailColor = engine.chainCount >= 3 ? 0xffcf33 : accent;
      this.fxGfx.lineStyle(a11y.highContrast ? 10 : 8, trailColor, 0.24);
      this.fxGfx.beginPath();
      this.fxGfx.moveTo(engine.trail[0]!.x, engine.worldToViewY(engine.trail[0]!.y));
      for (let i = 1; i < engine.trail.length; i++) {
        this.fxGfx.lineTo(engine.trail[i]!.x, engine.worldToViewY(engine.trail[i]!.y));
      }
      this.fxGfx.strokePath();

      this.fxGfx.lineStyle(2.8, 0xe8fdff, 0.95);
      this.fxGfx.beginPath();
      this.fxGfx.moveTo(engine.trail[0]!.x, engine.worldToViewY(engine.trail[0]!.y));
      for (let i = 1; i < engine.trail.length; i++) {
        this.fxGfx.lineTo(engine.trail[i]!.x, engine.worldToViewY(engine.trail[i]!.y));
      }
      this.fxGfx.strokePath();
    }

    // 4. Hazards
    for (const h of engine.hazards) {
      const vy = engine.worldToViewY(h.y);
      if (vy < -50 || vy > VIEW_HEIGHT + 50) continue;

      if (h.kind === 'static') {
        this.drawHexObstacle(h.x, vy, h.radius, h.rot, a11y.highContrast);
      } else if (h.kind === 'laser') {
        this.drawLaserGate(h.x1, h.x2, vy, h.radius, h.phase, h.phaseTimer, a11y.highContrast);
      } else if (h.kind === 'drone') {
        this.drawPatrolDrone(h.x, vy, h.radius, h.pulse, h.hunter, a11y.highContrast);
      }
    }

    // 5. Player Craft + Chain Ring + Blast Shield
    const px = engine.playerX;
    const py = engine.worldToViewY(engine.playerY);
    if (engine.alive) {
      if (engine.chainTimer > 0) {
        const frac = engine.chainTimer / 4.5;
        this.entityGfx.lineStyle(2.5, 0xffcf33, 0.85);
        this.entityGfx.beginPath();
        this.entityGfx.arc(px, py, PLAYER_RADIUS + 11, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac);
        this.entityGfx.strokePath();
      }
      if (engine.shieldTimer > 0) {
        const pulse = 0.55 + 0.35 * Math.sin(this.pulseTime * 18);
        this.entityGfx.lineStyle(3, 0x28f5a0, pulse);
        this.entityGfx.fillStyle(0x28f5a0, 0.14);
        this.drawRegularPolygon(this.entityGfx, px, py, PLAYER_RADIUS + 15, 6, this.pulseTime * 2);
      }
      this.drawPlayerShip(px, py, engine.playerAngle, accent);
    }

    // 6. Particles
    for (const p of this.particles) {
      const alpha = Math.max(0, 1 - p.life / p.maxLife);
      this.fxGfx.fillStyle(p.color, alpha);
      this.fxGfx.fillCircle(p.x, p.y, p.size * (0.4 + 0.6 * alpha));
    }
  }

  private drawRegularPolygon(gfx: Phaser.GameObjects.Graphics, cx: number, cy: number, r: number, sides: number, rot: number): void {
    const pts: Phaser.Geom.Point[] = [];
    for (let i = 0; i < sides; i++) {
      const a = rot + (Math.PI * 2 * i) / sides;
      pts.push(new Phaser.Geom.Point(cx + Math.cos(a) * r, cy + Math.sin(a) * r));
    }
    gfx.fillPoints(pts, true);
    gfx.strokePoints(pts, true);
  }

  private drawHexObstacle(x: number, y: number, r: number, rot: number, hc: boolean): void {
    this.entityGfx.fillStyle(0x1b1124, 0.96);
    this.entityGfx.lineStyle(hc ? 3.5 : 2.5, 0xff4066, 0.95);
    this.drawRegularPolygon(this.entityGfx, x, y, r, 6, rot);
    this.entityGfx.fillStyle(0xff2e55, 0.8);
    this.entityGfx.lineStyle(1.5, 0xffb3c1, 0.9);
    this.drawRegularPolygon(this.entityGfx, x, y, r * 0.42, 6, -rot * 1.4);
  }

  private drawPatrolDrone(x: number, y: number, r: number, pulse: number, hunter: boolean, hc: boolean): void {
    const glow = 0.22 + 0.14 * Math.sin(pulse);
    const mainColor = hunter ? 0xff7b29 : 0xff2e88;
    // Scanner aura
    this.entityGfx.fillStyle(mainColor, glow);
    this.entityGfx.fillCircle(x, y, r + 9);
    // Rotating outer blades
    this.entityGfx.lineStyle(hc ? 3 : 2.2, mainColor, 0.95);
    for (let i = 0; i < 4; i++) {
      const a = pulse * 0.7 + (Math.PI / 2) * i;
      this.entityGfx.lineBetween(
        x + Math.cos(a) * (r * 0.45),
        y + Math.sin(a) * (r * 0.45),
        x + Math.cos(a) * (r + 4),
        y + Math.sin(a) * (r + 4),
      );
    }
    // Armored body & eye
    this.entityGfx.fillStyle(0x160c1f, 1);
    this.entityGfx.lineStyle(2.2, 0xffc6df, 0.95);
    this.entityGfx.fillCircle(x, y, r * 0.72);
    this.entityGfx.strokeCircle(x, y, r * 0.72);
    this.entityGfx.fillStyle(mainColor, 1);
    this.entityGfx.fillCircle(x, y, r * 0.3);
  }

  private drawLaserGate(
    x1: number,
    x2: number,
    y: number,
    r: number,
    phase: 'idle' | 'charge' | 'active',
    phaseTimer: number,
    hc: boolean,
  ): void {
    // Beam state
    if (phase === 'charge') {
      const blink = Math.sin(phaseTimer * 26) > 0 ? 0.9 : 0.35;
      this.entityGfx.lineStyle(2.5, 0xffcf33, blink);
      for (let sx = x1 + r; sx < x2 - r; sx += 16) {
        this.entityGfx.lineBetween(sx, y, Math.min(x2 - r, sx + 9), y);
      }
    } else if (phase === 'active') {
      this.entityGfx.lineStyle(hc ? 14 : 11, 0xff2e88, 0.32);
      this.entityGfx.lineBetween(x1, y, x2, y);
      this.entityGfx.lineStyle(4, 0xffd1e6, 0.98);
      this.entityGfx.lineBetween(x1, y, x2, y);
    } else {
      this.entityGfx.lineStyle(1, 0x4b5c82, 0.35);
      this.entityGfx.lineBetween(x1 + r, y, x2 - r, y);
    }

    // Twin anchor pylons
    const pylonColor = phase === 'active' ? 0xff2e88 : phase === 'charge' ? 0xffcf33 : 0x5c75a6;
    for (const px of [x1, x2]) {
      this.entityGfx.fillStyle(0x111728, 1);
      this.entityGfx.lineStyle(2.5, pylonColor, 0.95);
      this.drawRegularPolygon(this.entityGfx, px, y, r, 4, Math.PI / 4);
      this.entityGfx.fillStyle(pylonColor, 0.9);
      this.entityGfx.fillCircle(px, y, 4.5);
    }
  }

  private drawPlayerShip(x: number, y: number, angle: number, accent: number): void {
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const tx = (lx: number, ly: number) => new Phaser.Geom.Point(x + lx * cos - ly * sin, y + lx * sin + ly * cos);

    // Thruster flame
    const flameLen = 14 + Math.sin(this.pulseTime * 40) * 4;
    this.entityGfx.fillStyle(accent, 0.72);
    this.entityGfx.fillPoints([tx(-8, -5), tx(-8 - flameLen, 0), tx(-8, 5)], true);

    // Twin cyber-dart wings
    this.entityGfx.fillStyle(0x102138, 1);
    this.entityGfx.lineStyle(2.2, accent, 1);
    this.entityGfx.fillPoints([tx(17, 0), tx(-9, -13), tx(-5, 0), tx(-9, 13)], true);
    this.entityGfx.strokePoints([tx(17, 0), tx(-9, -13), tx(-5, 0), tx(-9, 13)], true);

    // Bright cockpit core
    this.entityGfx.fillStyle(0xe8fdff, 1);
    this.entityGfx.fillPoints([tx(9, 0), tx(-1, -4.5), tx(-3, 0), tx(-1, 4.5)], true);
  }
}
