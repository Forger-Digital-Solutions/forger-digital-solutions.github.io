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
  shard: boolean;
  rot: number;
  vrot: number;
}

interface ShockRing {
  x: number;
  y: number;
  r: number;
  maxR: number;
  age: number;
  ttl: number;
  color: number;
}

interface SquareFlash {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  age: number;
  ttl: number;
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

const MAX_PARTICLES = 160;

export class TerritoryRushScene extends Phaser.Scene {
  private readonly cb: TerritorySceneCallbacks;
  private bgGfx!: Phaser.GameObjects.Graphics;
  private fxGfx!: Phaser.GameObjects.Graphics;
  private entityGfx!: Phaser.GameObjects.Graphics;
  private particles: Particle[] = [];
  private rings: ShockRing[] = [];
  private squareFlashes: SquareFlash[] = [];
  private callouts: FloatingCallout[] = [];
  private speedLines: Array<{ x: number; y: number; len: number; speed: number }> = [];
  private shakeTimer = 0;
  private shakeAmp = 0;
  private camLeadX = 0;
  private pulseTime = 0;
  private hudSyncCounter = 0;

  constructor(cb: TerritorySceneCallbacks) {
    super('TerritoryRushScene');
    this.cb = cb;
  }

  create(): void {
    this.cameras.main.setBackgroundColor(0x040710);
    this.bgGfx = this.add.graphics();
    this.fxGfx = this.add.graphics();
    this.entityGfx = this.add.graphics();

    // Parallax speed streaks inside corridor gutters & deep layer
    for (let i = 0; i < 24; i++) {
      const side = i % 2 === 0 ? Math.random() * (CORRIDOR_MARGIN_X - 18) : WORLD_WIDTH - CORRIDOR_MARGIN_X + 14 + Math.random() * (CORRIDOR_MARGIN_X - 24);
      this.speedLines.push({
        x: side,
        y: Math.random() * VIEW_HEIGHT,
        len: 26 + Math.random() * 58,
        speed: 220 + Math.random() * 260,
      });
    }
  }

  clearEffects(): void {
    this.particles.length = 0;
    this.rings.length = 0;
    this.squareFlashes.length = 0;
    for (const c of this.callouts) c.text.destroy();
    this.callouts.length = 0;
    this.shakeTimer = 0;
    this.shakeAmp = 0;
    this.camLeadX = 0;
  }

  private spawnBurst(vx: number, vy: number, color: number, count: number, speed = 190, shard = false): void {
    const scaled = Math.max(5, Math.round(count * this.cb.perf.getParticleScale()));
    for (let i = 0; i < scaled; i++) {
      if (this.particles.length >= MAX_PARTICLES) this.particles.shift();
      const angle = (Math.PI * 2 * i) / scaled + Math.random() * 0.4;
      const spd = speed * (0.45 + Math.random() * 0.85);
      this.particles.push({
        x: vx,
        y: vy,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd,
        life: 0,
        maxLife: 0.34 + Math.random() * 0.36,
        size: shard ? 4.5 + Math.random() * 4.5 : 2.2 + Math.random() * 2.8,
        color,
        shard,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 14,
      });
    }
  }

  private spawnCallout(x: number, y: number, label: string, hexColor: string): void {
    const cx = Math.max(108, Math.min(WORLD_WIDTH - 108, x));
    const cy = Math.max(54, Math.min(VIEW_HEIGHT - 54, y));
    const text = this.add
      .text(cx, cy, label, {
        fontFamily: '"Chakra Petch", sans-serif',
        fontSize: '20px',
        fontStyle: 'bold italic',
        color: hexColor,
        stroke: '#03060f',
        strokeThickness: 5,
        align: 'center',
      })
      .setOrigin(0.5);
    this.callouts.push({ text, vy: -56, age: 0, ttl: 1.0 });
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

      // Subtle engine-wake spark motes
      if (!a11y.reduceMotion && Math.random() < 0.45 && this.particles.length < MAX_PARTICLES) {
        const px = engine.playerX - Math.cos(engine.playerAngle) * 12;
        const py = engine.worldToViewY(engine.playerY) - Math.sin(engine.playerAngle) * 12;
        this.particles.push({
          x: px + (Math.random() - 0.5) * 4,
          y: py + (Math.random() - 0.5) * 4,
          vx: -Math.cos(engine.playerAngle) * 45 + (Math.random() - 0.5) * 28,
          vy: 50 - Math.sin(engine.playerAngle) * 45,
          life: 0,
          maxLife: 0.22,
          size: 2.2,
          color: engine.chainCount >= 3 ? 0xffb830 : engine.tier.accentHex,
          shard: false,
          rot: 0,
          vrot: 0,
        });
      }

      this.hudSyncCounter++;
      if (this.hudSyncCounter >= 2) {
        this.hudSyncCounter = 0;
        this.cb.onHudTick(engine);
      }
    }

    // Update speed streaks
    if (!a11y.reduceMotion) {
      const mul = engine ? 1 + (engine.tier.level - 1) * 0.32 : 0.75;
      for (const s of this.speedLines) {
        s.y += s.speed * mul * dtSec;
        if (s.y - s.len > VIEW_HEIGHT) s.y = -s.len;
      }
    }

    // Update particles, shock rings, square calipers & callouts
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i]!;
      p.life += dtSec;
      if (p.life >= p.maxLife) { this.particles.splice(i, 1); continue; }
      p.x += p.vx * dtSec;
      p.y += p.vy * dtSec;
      p.vx *= 0.93;
      p.vy *= 0.93;
      p.rot += p.vrot * dtSec;
    }

    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i]!;
      r.age += dtSec;
      if (r.age >= r.ttl) { this.rings.splice(i, 1); continue; }
      const p = r.age / r.ttl;
      r.r = r.maxR * (1 - Math.pow(1 - p, 3));
    }

    for (let i = this.squareFlashes.length - 1; i >= 0; i--) {
      const sf = this.squareFlashes[i]!;
      sf.age += dtSec;
      if (sf.age >= sf.ttl) this.squareFlashes.splice(i, 1);
    }

    for (let i = this.callouts.length - 1; i >= 0; i--) {
      const c = this.callouts[i]!;
      c.age += dtSec;
      if (c.age >= c.ttl) { c.text.destroy(); this.callouts.splice(i, 1); continue; }
      c.text.y += c.vy * dtSec;
      c.text.setAlpha(Math.max(0, 1 - c.age / c.ttl));
    }

    // Smooth camera micro-lead & impact recoil
    const targetLead = engine && !a11y.reduceMotion ? ((engine.playerX - WORLD_WIDTH * 0.5) / WORLD_WIDTH) * 10 : 0;
    this.camLeadX += (targetLead - this.camLeadX) * Math.min(1, dtSec * 6);

    if (this.shakeTimer > 0 && !a11y.reduceMotion) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dtSec);
      const decay = this.shakeTimer * 4;
      this.cameras.main.setScroll(
        this.camLeadX + (Math.random() - 0.5) * this.shakeAmp * decay,
        (Math.random() - 0.5) * this.shakeAmp * decay,
      );
    } else {
      this.cameras.main.setScroll(this.camLeadX, 0);
    }

    this.renderFrame(engine, a11y);
  }

  private handleVisualEvents(engine: TerritoryRushEngine, events: EngineEvent[], a11y: AccessibilitySettings): void {
    for (const ev of events) {
      if (ev.type === 'capture' || ev.type === 'blast') {
        const vx = ev.x ?? engine.playerX;
        const vy = ev.y !== undefined ? engine.worldToViewY(ev.y) : engine.worldToViewY(engine.playerY);
        const color = ev.isBlast ? 0x28f5a0 : ev.isSquare ? 0xffb830 : 0x24f0ff;
        this.spawnBurst(vx, vy, color, ev.isBlast ? 36 : ev.isSquare ? 24 : 16, ev.isBlast ? 270 : 185, Boolean(ev.isBlast));

        // Signature Shockwave Rings for Blast Capture
        if (ev.isBlast) {
          this.rings.push({ x: vx, y: vy, r: 10, maxR: 155, age: 0, ttl: 0.48, color: 0x28f5a0 });
          this.rings.push({ x: vx, y: vy, r: 6, maxR: 96, age: 0, ttl: 0.36, color: 0xffffff });
        } else {
          this.rings.push({ x: vx, y: vy, r: 8, maxR: ev.isSquare ? 115 : 74, age: 0, ttl: 0.34, color });
        }

        // Signature Gold Caliper Lock-In for Square Capture
        if (ev.isSquare && engine.capturedZones.length > 0) {
          const z = engine.capturedZones[engine.capturedZones.length - 1]!;
          let minX = Infinity;
          let maxX = -Infinity;
          let minY = Infinity;
          let maxY = -Infinity;
          for (const pt of z.polygon) {
            const py = engine.worldToViewY(pt.y);
            if (pt.x < minX) minX = pt.x;
            if (pt.x > maxX) maxX = pt.x;
            if (py < minY) minY = py;
            if (py > maxY) maxY = py;
          }
          this.squareFlashes.push({ minX: minX - 8, minY: minY - 8, maxX: maxX + 8, maxY: maxY + 8, age: 0, ttl: 0.65 });
        }

        const tags: string[] = [];
        if (ev.isSquare) tags.push('SQUARE ×2.5');
        if (ev.isBlast) tags.push(`BLAST ×${ev.hazardsDestroyed ?? 1}`);
        if ((ev.chain ?? 0) >= 2) tags.push(`CHAIN ×${engine.getChainMultiplier()}`);
        const header = tags.length > 0 ? `${tags.join(' // ')}\n+${ev.points ?? 0}` : `+${ev.points ?? 0}`;
        this.spawnCallout(vx, vy, header, ev.isBlast ? '#5bffba' : ev.isSquare ? '#ffd452' : '#7ef9ff');

        if (!a11y.reduceMotion) {
          this.shakeTimer = ev.isBlast ? 0.26 : ev.isSquare ? 0.16 : 0.1;
          this.shakeAmp = ev.isBlast ? 8.5 : ev.isSquare ? 4.5 : 2.8;
        }
      } else if (ev.type === 'tier-up' && ev.tier) {
        this.rings.push({ x: WORLD_WIDTH * 0.5, y: VIEW_HEIGHT * 0.5, r: 20, maxR: 380, age: 0, ttl: 0.6, color: ev.tier.accentHex });
        this.spawnCallout(WORLD_WIDTH * 0.5, 118, `SECTOR ${ev.tier.level} // ${ev.tier.name}`, '#ffb830');
      } else if (ev.type === 'death') {
        const vx = ev.x ?? engine.playerX;
        const vy = ev.y !== undefined ? engine.worldToViewY(ev.y) : engine.worldToViewY(engine.playerY);
        this.spawnBurst(vx, vy, 0xff2e63, 44, 290, true);
        this.rings.push({ x: vx, y: vy, r: 8, maxR: 170, age: 0, ttl: 0.52, color: 0xff2e63 });
        if (!a11y.reduceMotion) {
          this.shakeTimer = 0.36;
          this.shakeAmp = 11;
        }
      }
    }
  }

  private renderFrame(engine: TerritoryRushEngine | null, a11y: AccessibilitySettings): void {
    this.bgGfx.clear();
    this.fxGfx.clear();
    this.entityGfx.clear();

    const scrollOffset = engine ? -engine.scrollY : this.pulseTime * 52;
    const accent = engine ? engine.tier.accentHex : 0x24f0ff;
    const gridColor = a11y.highContrast ? 0x2d588f : engine ? engine.tier.gridHex : 0x10294a;
    const chainPulse = engine && engine.chainCount > 0 ? 0.14 + 0.06 * Math.sin(this.pulseTime * 10) : 0;

    // 1. Deep obsidian space + dual-depth parallax corridor grid
    this.bgGfx.fillStyle(a11y.highContrast ? 0x010308 : 0x040710, 1);
    this.bgGfx.fillRect(0, 0, WORLD_WIDTH, VIEW_HEIGHT);

    // Outer technical margins with parallax speed lines
    this.bgGfx.fillStyle(0x070d1d, 0.86);
    this.bgGfx.fillRect(0, 0, CORRIDOR_MARGIN_X - 8, VIEW_HEIGHT);
    this.bgGfx.fillRect(WORLD_WIDTH - CORRIDOR_MARGIN_X + 8, 0, CORRIDOR_MARGIN_X - 8, VIEW_HEIGHT);

    this.bgGfx.lineStyle(1.4, accent, 0.24);
    for (const s of this.speedLines) {
      this.bgGfx.lineBetween(s.x, s.y, s.x, s.y + s.len);
    }

    // Far subtle parallax sub-grid (0.45x speed)
    const farCell = 96;
    const farY = (((scrollOffset * 0.45) % farCell) + farCell) % farCell;
    this.bgGfx.lineStyle(1, gridColor, 0.24);
    for (let y = farY; y <= VIEW_HEIGHT; y += farCell) {
      this.bgGfx.lineBetween(CORRIDOR_MARGIN_X - 8, y, WORLD_WIDTH - CORRIDOR_MARGIN_X + 8, y);
    }

    // Primary sharp sector grid (1.0x speed) with node crosses
    const cell = 48;
    const yOff = ((scrollOffset % cell) + cell) % cell;
    this.bgGfx.lineStyle(1, gridColor, 0.56 + chainPulse);
    for (let x = CORRIDOR_MARGIN_X; x <= WORLD_WIDTH - CORRIDOR_MARGIN_X; x += cell) {
      this.bgGfx.lineBetween(x, 0, x, VIEW_HEIGHT);
    }
    for (let y = yOff; y <= VIEW_HEIGHT; y += cell) {
      this.bgGfx.lineBetween(CORRIDOR_MARGIN_X - 8, y, WORLD_WIDTH - CORRIDOR_MARGIN_X + 8, y);
    }

    // Illuminated corridor rails + scrolling velocity chevrons
    const leftRail = CORRIDOR_MARGIN_X - 8;
    const rightRail = WORLD_WIDTH - CORRIDOR_MARGIN_X + 8;
    this.bgGfx.lineStyle(6, accent, 0.16);
    this.bgGfx.lineBetween(leftRail, 0, leftRail, VIEW_HEIGHT);
    this.bgGfx.lineBetween(rightRail, 0, rightRail, VIEW_HEIGHT);
    this.bgGfx.lineStyle(2, accent, 0.92);
    this.bgGfx.lineBetween(leftRail, 0, leftRail, VIEW_HEIGHT);
    this.bgGfx.lineBetween(rightRail, 0, rightRail, VIEW_HEIGHT);

    // Rail mileage tick pips
    this.bgGfx.fillStyle(accent, 0.65);
    for (let y = yOff; y <= VIEW_HEIGHT; y += cell) {
      this.bgGfx.fillRect(leftRail - 6, y - 1, 5, 2);
      this.bgGfx.fillRect(rightRail + 1, y - 1, 5, 2);
    }

    if (!engine) return;

    // 2. Captured territory flash polygons + geometric hatch lines
    for (const z of engine.capturedZones) {
      const t = 1 - z.age / z.ttl;
      const fillColor = z.isBlast ? 0x28f5a0 : z.isSquare ? 0xffb830 : 0x24f0ff;
      const pts = z.polygon.map((p) => new Phaser.Geom.Point(p.x, engine.worldToViewY(p.y)));
      this.fxGfx.fillStyle(fillColor, t * 0.42);
      this.fxGfx.fillPoints(pts, true);
      this.fxGfx.lineStyle(4, 0xffffff, t * 0.55);
      this.fxGfx.strokePoints(pts, true);
      this.fxGfx.lineStyle(2.4, fillColor, t * 0.98);
      this.fxGfx.strokePoints(pts, true);
    }

    // Gold architectural caliper brackets for Square Captures
    for (const sf of this.squareFlashes) {
      const t = 1 - sf.age / sf.ttl;
      const expand = (1 - t) * 14;
      const x1 = sf.minX - expand;
      const y1 = sf.minY - expand;
      const x2 = sf.maxX + expand;
      const y2 = sf.maxY + expand;
      const leg = 18;
      this.fxGfx.lineStyle(3.2, 0xffd24d, t);
      this.fxGfx.lineBetween(x1, y1 + leg, x1, y1); this.fxGfx.lineBetween(x1, y1, x1 + leg, y1);
      this.fxGfx.lineBetween(x2 - leg, y1, x2, y1); this.fxGfx.lineBetween(x2, y1, x2, y1 + leg);
      this.fxGfx.lineBetween(x1, y2 - leg, x1, y2); this.fxGfx.lineBetween(x1, y2, x1 + leg, y2);
      this.fxGfx.lineBetween(x2 - leg, y2, x2, y2); this.fxGfx.lineBetween(x2, y2, x2, y2 - leg);
    }

    // Expanding shockwave rings
    for (const r of this.rings) {
      const t = 1 - r.age / r.ttl;
      this.fxGfx.lineStyle(3.5 * t + 0.8, r.color, t * 0.9);
      this.fxGfx.strokeCircle(r.x, r.y, r.r);
    }

    // 3. Multi-pass luminous energy trail ribbon
    if (engine.trail.length >= 2) {
      const trailColor = engine.chainCount >= 3 ? 0xffb830 : engine.shieldTimer > 0 ? 0x28f5a0 : accent;
      this.fxGfx.lineStyle(a11y.highContrast ? 12 : 10, trailColor, 0.22);
      this.strokeTrail(engine);
      this.fxGfx.lineStyle(5, trailColor, 0.58);
      this.strokeTrail(engine);
      this.fxGfx.lineStyle(2.4, 0xf5feff, 0.98);
      this.strokeTrail(engine);

      // Subtle closure-anchor beacon on oldest trail node once loop is closeable (improves first-run clarity)
      if (engine.trail.length >= 8) {
        const anchor = engine.trail[0]!;
        const ay = engine.worldToViewY(anchor.y);
        if (ay > 16 && ay < VIEW_HEIGHT - 16) {
          const pulseR = 6 + Math.sin(this.pulseTime * 8) * 2.5;
          this.fxGfx.lineStyle(1.8, trailColor, 0.72);
          this.fxGfx.strokeCircle(anchor.x, ay, pulseR);
        }
      }
    }

    // 4. Hazards
    for (const h of engine.hazards) {
      const vy = engine.worldToViewY(h.y);
      if (vy < -55 || vy > VIEW_HEIGHT + 55) continue;
      if (h.kind === 'static') this.drawHexObstacle(h.x, vy, h.radius, h.rot, a11y.highContrast);
      else if (h.kind === 'laser') this.drawLaserGate(h.x1, h.x2, vy, h.radius, h.phase, h.phaseTimer, a11y.highContrast);
      else if (h.kind === 'drone') this.drawPatrolDrone(h.x, vy, h.radius, h.pulse, h.hunter, a11y.highContrast);
    }

    // 5. Player Craft + Chain Arc + Hex Blast Shield
    const px = engine.playerX;
    const py = engine.worldToViewY(engine.playerY);
    if (engine.alive) {
      if (engine.chainTimer > 0) {
        const frac = engine.chainTimer / 4.5;
        this.entityGfx.lineStyle(2.8, 0xffb830, 0.9);
        this.entityGfx.beginPath();
        this.entityGfx.arc(px, py, PLAYER_RADIUS + 13, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac);
        this.entityGfx.strokePath();
      }
      if (engine.shieldTimer > 0) {
        const pulse = 0.6 + 0.35 * Math.sin(this.pulseTime * 20);
        this.entityGfx.lineStyle(3, 0x28f5a0, pulse);
        this.entityGfx.fillStyle(0x28f5a0, 0.14);
        this.drawRegularPolygon(this.entityGfx, px, py, PLAYER_RADIUS + 18, 6, this.pulseTime * 2.4);
      }
      this.drawPlayerShip(px, py, engine.playerAngle, accent);
    }

    // 6. Crisp geometric shard & spark particles
    for (const p of this.particles) {
      const alpha = Math.max(0, 1 - p.life / p.maxLife);
      this.fxGfx.fillStyle(p.color, alpha);
      if (p.shard) {
        const sz = p.size * (0.45 + 0.55 * alpha);
        const c = Math.cos(p.rot);
        const s = Math.sin(p.rot);
        this.fxGfx.fillPoints([
          new Phaser.Geom.Point(p.x + sz * c, p.y + sz * s),
          new Phaser.Geom.Point(p.x - sz * 0.7 * c - sz * 0.6 * s, p.y - sz * 0.7 * s + sz * 0.6 * c),
          new Phaser.Geom.Point(p.x - sz * 0.7 * c + sz * 0.6 * s, p.y - sz * 0.7 * s - sz * 0.6 * c),
        ], true);
      } else {
        this.fxGfx.fillRect(p.x - p.size * 0.5, p.y - p.size * 0.5, p.size, p.size);
      }
    }
  }

  private strokeTrail(engine: TerritoryRushEngine): void {
    this.fxGfx.beginPath();
    this.fxGfx.moveTo(engine.trail[0]!.x, engine.worldToViewY(engine.trail[0]!.y));
    for (let i = 1; i < engine.trail.length; i++) {
      this.fxGfx.lineTo(engine.trail[i]!.x, engine.worldToViewY(engine.trail[i]!.y));
    }
    this.fxGfx.strokePath();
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
    this.entityGfx.fillStyle(0x140d20, 0.96);
    this.entityGfx.lineStyle(hc ? 3.5 : 2.6, 0xff2e63, 0.95);
    this.drawRegularPolygon(this.entityGfx, x, y, r, 6, rot);
    this.entityGfx.fillStyle(0xff2e63, 0.72);
    this.entityGfx.lineStyle(1.4, 0xffc4d4, 0.95);
    this.drawRegularPolygon(this.entityGfx, x, y, r * 0.44, 3, -rot * 1.6);
  }

  private drawPatrolDrone(x: number, y: number, r: number, pulse: number, hunter: boolean, hc: boolean): void {
    const mainColor = hunter ? 0xff7b29 : 0xff2e63;
    // Outer rotating target caliper ring
    this.entityGfx.lineStyle(1.4, mainColor, 0.45);
    this.entityGfx.strokeCircle(x, y, r + 8);
    // Four swept razor blades
    this.entityGfx.lineStyle(hc ? 3.2 : 2.5, mainColor, 0.98);
    for (let i = 0; i < 4; i++) {
      const a = pulse * 0.9 + (Math.PI / 2) * i;
      this.entityGfx.lineBetween(x + Math.cos(a) * (r * 0.4), y + Math.sin(a) * (r * 0.4), x + Math.cos(a) * (r + 5), y + Math.sin(a) * (r + 5));
    }
    // Faceted diamond hull
    this.entityGfx.fillStyle(0x130b1c, 1);
    this.entityGfx.lineStyle(2.2, 0xffd1e0, 0.95);
    this.drawRegularPolygon(this.entityGfx, x, y, r * 0.76, 4, -pulse * 0.5);
    this.entityGfx.fillStyle(mainColor, 1);
    this.entityGfx.fillCircle(x, y, r * 0.28);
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
    if (phase === 'charge') {
      const blink = Math.sin(phaseTimer * 28) > 0 ? 0.95 : 0.3;
      this.entityGfx.lineStyle(2.8, 0xffb830, blink);
      for (let sx = x1 + r; sx < x2 - r; sx += 16) {
        this.entityGfx.lineBetween(sx, y, Math.min(x2 - r, sx + 9), y);
      }
    } else if (phase === 'active') {
      this.entityGfx.lineStyle(hc ? 16 : 13, 0xff2e63, 0.32);
      this.entityGfx.lineBetween(x1, y, x2, y);
      this.entityGfx.lineStyle(4.5, 0xffe0ec, 0.98);
      this.entityGfx.lineBetween(x1, y, x2, y);
    } else {
      this.entityGfx.lineStyle(1, 0x3b527a, 0.35);
      this.entityGfx.lineBetween(x1 + r, y, x2 - r, y);
    }

    const pylonColor = phase === 'active' ? 0xff2e63 : phase === 'charge' ? 0xffb830 : 0x5c7aa8;
    for (const px of [x1, x2]) {
      if (phase === 'charge') {
        const ringR = r + 5 + Math.abs(Math.sin(phaseTimer * 18)) * 7;
        this.entityGfx.lineStyle(2, 0xffb830, 0.85);
        this.entityGfx.strokeCircle(px, y, ringR);
      }
      this.entityGfx.fillStyle(0x0d1424, 1);
      this.entityGfx.lineStyle(2.6, pylonColor, 0.95);
      this.drawRegularPolygon(this.entityGfx, px, y, r, 4, Math.PI / 4);
      this.entityGfx.fillStyle(pylonColor, 0.95);
      this.entityGfx.fillCircle(px, y, 4.5);
    }
  }

  private drawPlayerShip(x: number, y: number, angle: number, accent: number): void {
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const tx = (lx: number, ly: number) => new Phaser.Geom.Point(x + lx * cos - ly * sin, y + lx * sin + ly * cos);

    // Twin afterburner plumes
    const flame = 15 + Math.sin(this.pulseTime * 44) * 4.5;
    this.entityGfx.fillStyle(accent, 0.85);
    this.entityGfx.fillPoints([tx(-9, -6), tx(-9 - flame, -2), tx(-9, -1)], true);
    this.entityGfx.fillPoints([tx(-9, 1), tx(-9 - flame, 2), tx(-9, 6)], true);

    // Swept architectural dart silhouette
    this.entityGfx.fillStyle(0xd9f7ff, 1);
    this.entityGfx.lineStyle(2.2, accent, 1);
    this.entityGfx.fillPoints([tx(19, 0), tx(-10, -14), tx(-5, -4), tx(-11, 0), tx(-5, 4), tx(-10, 14)], true);
    this.entityGfx.strokePoints([tx(19, 0), tx(-10, -14), tx(-5, -4), tx(-11, 0), tx(-5, 4), tx(-10, 14)], true);

    // Dark recessed cockpit canopy
    this.entityGfx.fillStyle(0x0b1a30, 1);
    this.entityGfx.fillPoints([tx(10, 0), tx(-1, -4.5), tx(-4, 0), tx(-1, 4.5)], true);
  }
}
