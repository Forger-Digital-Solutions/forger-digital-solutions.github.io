import Phaser from 'phaser';
import {
  CELL_SIZE,
  FIXED_DT,
  GRID_COLS,
  GRID_ROWS,
  VIEW_HEIGHT,
  WORLD_WIDTH,
} from './constants';
import {
  CELL_CLAIMED,
  CELL_TRAIL,
  type GridEvent,
  type GridSteerInput,
  type TerritoryGridEngine,
} from './gridEngine';
import type { AccessibilitySettings, GameLifecycle, PerfMonitor } from '@fds/arcade-sdk';

interface Shard {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: number;
  rot: number;
  vrot: number;
}

interface PulseRing {
  x: number;
  y: number;
  r: number;
  maxR: number;
  age: number;
  ttl: number;
  color: number;
}

interface Callout {
  text: Phaser.GameObjects.Text;
  vy: number;
  age: number;
  ttl: number;
}

export interface TerritorySceneCallbacks {
  getEngine: () => TerritoryGridEngine | null;
  getInput: () => GridSteerInput;
  onPollShortcuts?: () => void;
  getAccessibility: () => AccessibilitySettings;
  lifecycle: GameLifecycle;
  perf: PerfMonitor;
  onEngineEvents: (events: GridEvent[]) => void;
  onHudTick: (engine: TerritoryGridEngine) => void;
}

export class TerritoryRushScene extends Phaser.Scene {
  private readonly cb: TerritorySceneCallbacks;
  private gridCanvasTex!: Phaser.Textures.CanvasTexture;
  private gridImage!: Phaser.GameObjects.Image;
  private fxGfx!: Phaser.GameObjects.Graphics;
  private entityGfx!: Phaser.GameObjects.Graphics;

  private lastGridRevision = -1;
  private lastHighContrast: boolean | null = null;
  private shards: Shard[] = [];
  private rings: PulseRing[] = [];
  private callouts: Callout[] = [];
  private shakeTimer = 0;
  private shakeAmp = 0;
  private pulseTime = 0;
  private hudTicks = 0;

  constructor(cb: TerritorySceneCallbacks) {
    super('TerritoryRushScene');
    this.cb = cb;
  }

  create(): void {
    this.cameras.main.setBackgroundColor(0x040710);
    if (this.textures.exists('tr_grid_board')) this.textures.remove('tr_grid_board');
    this.gridCanvasTex = this.textures.createCanvas('tr_grid_board', WORLD_WIDTH, VIEW_HEIGHT)!;
    this.gridImage = this.add.image(0, 0, 'tr_grid_board').setOrigin(0, 0).setDepth(0);
    this.fxGfx = this.add.graphics().setDepth(10);
    this.entityGfx = this.add.graphics().setDepth(20);
  }

  clearEffects(): void {
    this.shards.length = 0;
    this.rings.length = 0;
    for (const c of this.callouts) c.text.destroy();
    this.callouts.length = 0;
    this.shakeTimer = 0;
    this.lastGridRevision = -1;
  }

  private spawnBurst(x: number, y: number, color: number, count: number, speed = 220): void {
    const n = Math.max(6, Math.round(count * this.cb.perf.getParticleScale()));
    for (let i = 0; i < n; i++) {
      if (this.shards.length > 180) this.shards.shift();
      const ang = (Math.PI * 2 * i) / n + Math.random() * 0.4;
      const spd = speed * (0.45 + Math.random() * 0.85);
      this.shards.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        life: 0,
        maxLife: 0.35 + Math.random() * 0.35,
        size: 3.5 + Math.random() * 4.5,
        color,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 14,
      });
    }
  }

  private spawnCallout(x: number, y: number, label: string, color: string, size = '21px'): void {
    const cx = Math.max(120, Math.min(WORLD_WIDTH - 120, x));
    const cy = Math.max(58, Math.min(VIEW_HEIGHT - 44, y));
    const text = this.add
      .text(cx, cy, label, {
        fontFamily: '"Chakra Petch", sans-serif',
        fontSize: size,
        fontStyle: 'bold italic',
        color,
        stroke: '#03060f',
        strokeThickness: 6,
        align: 'center',
      })
      .setOrigin(0.5)
      .setDepth(35);
    this.callouts.push({ text, vy: -48, age: 0, ttl: 1.05 });
  }

  update(_time: number, deltaMs: number): void {
    this.cb.perf.recordFrame(deltaMs);
    const dt = Math.min(0.1, deltaMs / 1000);
    this.pulseTime += dt;

    this.cb.onPollShortcuts?.();

    const eng = this.cb.getEngine();
    const a11y = this.cb.getAccessibility();

    if (eng && this.cb.lifecycle.getState() === 'playing') {
      this.cb.lifecycle.stepFrame(dt, () => {
        const inp = this.cb.getInput();
        eng.step(FIXED_DT, inp);
        const evs = eng.consumeEvents();
        if (evs.length > 0) {
          this.handleVisualEvents(eng, evs, a11y);
          this.cb.onEngineEvents(evs);
        }
      });
      this.hudTicks++;
      if (this.hudTicks >= 2) {
        this.hudTicks = 0;
        this.cb.onHudTick(eng);
      }
    }

    for (let i = this.shards.length - 1; i >= 0; i--) {
      const s = this.shards[i]!;
      s.life += dt;
      if (s.life >= s.maxLife) { this.shards.splice(i, 1); continue; }
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vx *= 0.92;
      s.vy *= 0.92;
      s.rot += s.vrot * dt;
    }

    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i]!;
      r.age += dt;
      if (r.age >= r.ttl) { this.rings.splice(i, 1); continue; }
      const p = r.age / r.ttl;
      r.r = r.maxR * (1 - Math.pow(1 - p, 3));
    }

    for (let i = this.callouts.length - 1; i >= 0; i--) {
      const c = this.callouts[i]!;
      c.age += dt;
      if (c.age >= c.ttl) { c.text.destroy(); this.callouts.splice(i, 1); continue; }
      c.text.y += c.vy * dt;
      c.text.setAlpha(Math.max(0, 1 - c.age / c.ttl));
    }

    if (this.shakeTimer > 0 && !a11y.reduceMotion) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
      const decay = this.shakeTimer * 4.5;
      this.cameras.main.setScroll(
        (Math.random() - 0.5) * this.shakeAmp * decay,
        (Math.random() - 0.5) * this.shakeAmp * decay,
      );
    } else {
      this.cameras.main.setScroll(0, 0);
    }

    if (eng && (eng.gridRevision !== this.lastGridRevision || this.lastHighContrast !== a11y.highContrast)) {
      this.redrawTerritoryBoard(eng, a11y.highContrast);
      this.lastGridRevision = eng.gridRevision;
      this.lastHighContrast = a11y.highContrast;
    }

    this.renderEntities(eng, a11y);
  }

  private handleVisualEvents(eng: TerritoryGridEngine, events: GridEvent[], a11y: AccessibilitySettings): void {
    for (const ev of events) {
      if (ev.type === 'claim') {
        const col = ev.trappedCount ? 0x28f5a0 : ev.isMega ? 0xffb830 : eng.sector.accentHex;
        this.spawnBurst(ev.x, ev.y, col, ev.isMega ? 28 : 16, ev.isMega ? 260 : 180);
        this.rings.push({ x: ev.x, y: ev.y, r: 10, maxR: ev.isMega ? 150 : 88, age: 0, ttl: 0.42, color: col });
        const tags: string[] = [];
        if (ev.isMega) tags.push('MEGA SLICE!');
        else if (ev.isSquare) tags.push('PRECISION BOX ×1.5');
        if ((ev.chain ?? 0) >= 2) tags.push(`CHAIN ×${eng.getChainMultiplier()}`);
        const pct = `+${(ev.deltaPercent ?? 0).toFixed(1)}%`;
        const txt = tags.length > 0 ? `${tags.join(' // ')}\n${pct}  +${ev.points ?? 0}` : `${pct}  +${ev.points ?? 0}`;
        this.spawnCallout(ev.x, ev.y, txt, ev.isMega ? '#ffd452' : '#7ef9ff', ev.isMega ? '23px' : '19px');
        if (!a11y.reduceMotion && (ev.isMega || ev.trappedCount)) {
          this.shakeTimer = 0.22;
          this.shakeAmp = ev.trappedCount ? 9 : 6;
        }
      } else if (ev.type === 'trap-kill') {
        this.spawnBurst(ev.x, ev.y, 0x28f5a0, 38, 300);
        this.rings.push({ x: ev.x, y: ev.y, r: 12, maxR: 160, age: 0, ttl: 0.5, color: 0x28f5a0 });
        this.rings.push({ x: ev.x, y: ev.y, r: 8, maxR: 98, age: 0, ttl: 0.36, color: 0xffffff });
        this.spawnCallout(ev.x, ev.y - 18, 'TRAP SHATTER!\n+500', '#5bffba', '24px');
      } else if (ev.type === 'freeze') {
        this.spawnBurst(ev.x, ev.y, 0x7ef9ff, 34, 240);
        this.rings.push({ x: ev.x, y: ev.y, r: 14, maxR: 240, age: 0, ttl: 0.55, color: 0x7ef9ff });
        this.spawnCallout(ev.x, ev.y, 'FREEZE OVERDRIVE!\n4.5s', '#8cf6ff', '24px');
      } else if (ev.type === 'sector-clear' && ev.sector) {
        this.spawnBurst(WORLD_WIDTH * 0.5, VIEW_HEIGHT * 0.5, 0xffd452, 54, 340);
        this.rings.push({ x: WORLD_WIDTH * 0.5, y: VIEW_HEIGHT * 0.5, r: 20, maxR: 460, age: 0, ttl: 0.8, color: 0xffd452 });
        this.spawnCallout(
          WORLD_WIDTH * 0.5,
          VIEW_HEIGHT * 0.45,
          `SECTOR ${ev.sector.level} CLEARED!\n+${ev.points ?? 0}`,
          '#ffe066',
          '30px',
        );
      } else if (ev.type === 'hit' || ev.type === 'death') {
        this.spawnBurst(ev.x, ev.y, 0xff2e63, 36, 280);
        this.rings.push({ x: ev.x, y: ev.y, r: 8, maxR: 150, age: 0, ttl: 0.45, color: 0xff2e63 });
        this.spawnCallout(ev.x, ev.y, ev.type === 'death' ? 'SHIELD DEPLETED' : `SHIELD HIT! (${eng.shields} LEFT)`, '#ff6b8b', '22px');
        if (!a11y.reduceMotion) {
          this.shakeTimer = 0.3;
          this.shakeAmp = 10;
        }
      }
    }
  }

  /** Redraws cached territory floor ONLY when tiles change — super fast 60 FPS on WebGL and Canvas2D! */
  private redrawTerritoryBoard(eng: TerritoryGridEngine, hc: boolean): void {
    const ctx = this.gridCanvasTex.getContext();
    ctx.fillStyle = hc ? '#000000' : '#050914';
    ctx.fillRect(0, 0, WORLD_WIDTH, VIEW_HEIGHT);

    // Subtle crisp dark grid inside unclaimed territory
    ctx.strokeStyle = hc ? 'rgba(90, 145, 220, 0.32)' : 'rgba(24, 58, 98, 0.42)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 0; x <= GRID_COLS; x += 2) {
      ctx.moveTo(x * CELL_SIZE + 0.5, 0);
      ctx.lineTo(x * CELL_SIZE + 0.5, VIEW_HEIGHT);
    }
    for (let y = 0; y <= GRID_ROWS; y += 2) {
      ctx.moveTo(0, y * CELL_SIZE + 0.5);
      ctx.lineTo(WORLD_WIDTH, y * CELL_SIZE + 0.5);
    }
    ctx.stroke();

    // Paint permanently CLAIMED safe territory with luminous circuit hatch + crisp neon inner frontier!
    const fillCol = hc ? '#125575' : '#0f4157';
    const borderCol = hc ? '#ffffff' : eng.sector.claimBorderHex;

    ctx.fillStyle = fillCol;
    for (let y = 0; y < GRID_ROWS; y++) {
      for (let x = 0; x < GRID_COLS; x++) {
        if (eng.grid[y * GRID_COLS + x] === CELL_CLAIMED) {
          ctx.fillRect(x * CELL_SIZE, y * CELL_SIZE, CELL_SIZE, CELL_SIZE);
        }
      }
    }

    // Crisp luminous circuit sheen on claimed floor + bright frontier edge facing unclaimed space
    ctx.fillStyle = 'rgba(72, 244, 255, 0.14)';
    for (let y = 0; y < GRID_ROWS; y++) {
      for (let x = 0; x < GRID_COLS; x++) {
        if ((x + y) % 2 === 0 && eng.grid[y * GRID_COLS + x] === CELL_CLAIMED) {
          ctx.fillRect(x * CELL_SIZE + 1, y * CELL_SIZE + 1, CELL_SIZE - 2, CELL_SIZE - 2);
        }
      }
    }

    ctx.fillStyle = borderCol;
    for (let y = 0; y < GRID_ROWS; y++) {
      for (let x = 0; x < GRID_COLS; x++) {
        const i = y * GRID_COLS + x;
        if (eng.grid[i] !== CELL_CLAIMED) continue;
        const leftOpen = x > 0 && eng.grid[i - 1] !== CELL_CLAIMED;
        const rightOpen = x < GRID_COLS - 1 && eng.grid[i + 1] !== CELL_CLAIMED;
        const upOpen = y > 0 && eng.grid[i - GRID_COLS] !== CELL_CLAIMED;
        const downOpen = y < GRID_ROWS - 1 && eng.grid[i + GRID_COLS] !== CELL_CLAIMED;
        const px = x * CELL_SIZE;
        const py = y * CELL_SIZE;
        if (leftOpen) ctx.fillRect(px, py, 2.5, CELL_SIZE);
        if (rightOpen) ctx.fillRect(px + CELL_SIZE - 2.5, py, 2.5, CELL_SIZE);
        if (upOpen) ctx.fillRect(px, py, CELL_SIZE, 2.5);
        if (downOpen) ctx.fillRect(px, py + CELL_SIZE - 2.5, CELL_SIZE, 2.5);
      }
    }

    this.gridCanvasTex.refresh();
  }

  private renderEntities(eng: TerritoryGridEngine | null, a11y: AccessibilitySettings): void {
    this.fxGfx.clear();
    this.entityGfx.clear();
    if (!eng) return;

    // 1. Cascading tile capture flash wave
    for (const cf of eng.claimFlashes) {
      const t = 1 - cf.age / cf.ttl;
      const col = cf.isTrap ? 0x28f5a0 : cf.isMega ? 0xffd452 : 0x7ef9ff;
      this.fxGfx.fillStyle(col, t * 0.55);
      for (const idx of cf.cells) {
        const cx = idx % GRID_COLS;
        const cy = (idx - cx) / GRID_COLS;
        this.fxGfx.fillRect(cx * CELL_SIZE, cy * CELL_SIZE, CELL_SIZE, CELL_SIZE);
      }
    }

    // 2. Freeze overdrive frost vignette
    if (eng.freezeTimer > 0) {
      const a = 0.08 + Math.sin(this.pulseTime * 8) * 0.03;
      this.fxGfx.lineStyle(10, 0x7ef9ff, Math.min(0.6, a * 4));
      this.fxGfx.strokeRect(5, 5, WORLD_WIDTH - 10, VIEW_HEIGHT - 10);
    }

    // 3. Active exposed gold energy trail!
    if (eng.carving && eng.trailCells.length > 0) {
      const trailCol = eng.boosting ? 0x28f5a0 : 0xffb830;
      const pts: Array<{ x: number; y: number }> = [
        { x: (eng.anchorGx + 0.5) * CELL_SIZE, y: (eng.anchorGy + 0.5) * CELL_SIZE },
      ];
      for (const idx of eng.trailCells) {
        const cx = idx % GRID_COLS;
        const cy = (idx - cx) / GRID_COLS;
        pts.push({ x: (cx + 0.5) * CELL_SIZE, y: (cy + 0.5) * CELL_SIZE });
      }
      pts.push({ x: (eng.px + 0.5) * CELL_SIZE, y: (eng.py + 0.5) * CELL_SIZE });

      // Wide outer glow + razor white core
      this.fxGfx.lineStyle(a11y.highContrast ? 12 : 9, trailCol, 0.32);
      this.strokePointsList(pts);
      this.fxGfx.lineStyle(4.5, trailCol, 0.95);
      this.strokePointsList(pts);
      this.fxGfx.lineStyle(2, 0xffffff, 0.98);
      this.strokePointsList(pts);

      // Safe departure anchor beacon
      this.fxGfx.lineStyle(2, 0x24f0ff, 0.85);
      this.fxGfx.strokeCircle(pts[0]!.x, pts[0]!.y, 7 + Math.sin(this.pulseTime * 9) * 2);
    }

    // 4. Golden Freeze Cores (high-value enclosure targets inside unclaimed space!)
    for (const core of eng.freezeCores) {
      if (core.collected) continue;
      const cx = (core.gx + 0.5) * CELL_SIZE;
      const cy = (core.gy + 0.5) * CELL_SIZE;
      const r = 10 + Math.sin(core.pulse) * 2;
      this.entityGfx.lineStyle(1.8, 0x7ef9ff, 0.55);
      this.entityGfx.strokeCircle(cx, cy, r + 6);
      this.entityGfx.fillStyle(0xffd452, 0.95);
      this.entityGfx.lineStyle(2, 0xffffff, 0.95);
      this.drawPoly(cx, cy, r, 4, core.pulse * 0.45);
      this.entityGfx.fillStyle(0x7ef9ff, 1);
      this.entityGfx.fillCircle(cx, cy, 3.5);
    }

    // 5. Enemies (distinct silhouettes + crystal-clear threat telegraphing!)
    const frozen = eng.freezeTimer > 0;
    for (const e of eng.enemies) {
      const ex = e.x * CELL_SIZE;
      const ey = e.y * CELL_SIZE;
      const r = e.radiusCells * CELL_SIZE;

      // Seeker dashed crimson lock laser when actively hunting your exposed trail!
      if (e.kind === 'seeker' && e.lockTarget && !frozen) {
        this.fxGfx.lineStyle(2, 0xff2e63, 0.65);
        this.fxGfx.lineBetween(ex, ey, e.lockTarget.x * CELL_SIZE, e.lockTarget.y * CELL_SIZE);
        this.fxGfx.strokeCircle(e.lockTarget.x * CELL_SIZE, e.lockTarget.y * CELL_SIZE, 8);
      }

      // Pulser telegraph charge halo before lunge!
      if (e.kind === 'pulser' && !frozen && e.chargeTimer > 0 && e.chargeTimer < 0.85) {
        const frac = 1 - e.chargeTimer / 0.85;
        this.fxGfx.lineStyle(3, 0xd875ff, 0.85);
        this.fxGfx.strokeCircle(ex, ey, r + 4 + (1 - frac) * 28);
      }

      const mainCol = frozen
        ? 0x7ef9ff
        : e.kind === 'sentinel'
          ? 0xffb830
          : e.kind === 'seeker'
            ? 0xff2e63
            : e.kind === 'pulser'
              ? 0xc864ff
              : 0xff3b78;

      if (e.kind === 'spark') {
        this.entityGfx.lineStyle(2.4, mainCol, 0.95);
        for (let k = 0; k < 4; k++) {
          const a = e.phase + (k * Math.PI) / 2;
          this.entityGfx.lineBetween(ex + Math.cos(a) * (r * 0.35), ey + Math.sin(a) * (r * 0.35), ex + Math.cos(a) * (r + 5), ey + Math.sin(a) * (r + 5));
        }
        this.entityGfx.fillStyle(0x160a1e, 1);
        this.entityGfx.lineStyle(2.2, 0xffffff, 0.9);
        this.drawPoly(ex, ey, r * 0.78, 4, -e.phase * 0.6);
        this.entityGfx.fillStyle(mainCol, 1);
        this.entityGfx.fillCircle(ex, ey, 4);
      } else if (e.kind === 'sentinel') {
        this.entityGfx.fillStyle(0x211408, 1);
        this.entityGfx.lineStyle(2.8, mainCol, 1);
        this.drawPoly(ex, ey, r + 2, 6, e.phase * 0.5);
        this.entityGfx.fillStyle(mainCol, 1);
        this.entityGfx.fillCircle(ex, ey, 4.5);
      } else if (e.kind === 'seeker') {
        this.entityGfx.fillStyle(0x240812, 1);
        this.entityGfx.lineStyle(2.6, mainCol, 1);
        this.drawPoly(ex, ey, r + 2, 3, Math.atan2(e.vy, e.vx));
        this.entityGfx.fillStyle(0xffffff, 0.95);
        this.entityGfx.fillCircle(ex, ey, 3.5);
      } else {
        this.entityGfx.fillStyle(0x1e0b2e, 1);
        this.entityGfx.lineStyle(3, mainCol, 1);
        this.drawPoly(ex, ey, r + 2, 8, e.phase * 0.4);
        this.entityGfx.fillStyle(0xffffff, 0.9);
        this.entityGfx.fillCircle(ex, ey, 5);
      }
    }

    // 6. Player Craft (high-contrast crisp directional dart with safe/exposed status halo!)
    if (eng.alive) {
      const px = (eng.px + 0.5) * CELL_SIZE;
      const py = (eng.py + 0.5) * CELL_SIZE;
      const ang =
        eng.moveDir === 'right' ? 0 : eng.moveDir === 'down' ? Math.PI / 2 : eng.moveDir === 'left' ? Math.PI : -Math.PI / 2;
      const blink = eng.invulnTimer > 0 && Math.floor(this.pulseTime * 18) % 2 === 0;
      if (!blink) {
        if (eng.invulnTimer > 0) {
          this.entityGfx.lineStyle(2.5, 0x28f5a0, 0.85);
          this.entityGfx.strokeCircle(px, py, 16);
        }
        const shipCol = eng.carving ? (eng.boosting ? 0x28f5a0 : 0xffd452) : 0x24f0ff;
        const cos = Math.cos(ang);
        const sin = Math.sin(ang);
        const pt = (lx: number, ly: number) => new Phaser.Geom.Point(px + lx * cos - ly * sin, py + lx * sin + ly * cos);
        this.entityGfx.fillStyle(0xf0fcff, 1);
        this.entityGfx.lineStyle(2.4, shipCol, 1);
        this.entityGfx.fillPoints([pt(13, 0), pt(-8, -9), pt(-4, 0), pt(-8, 9)], true);
        this.entityGfx.strokePoints([pt(13, 0), pt(-8, -9), pt(-4, 0), pt(-8, 9)], true);
      }
    }

    // 7. Shockwave rings & shards
    for (const r of this.rings) {
      const t = 1 - r.age / r.ttl;
      this.fxGfx.lineStyle(3.2 * t + 0.8, r.color, t * 0.9);
      this.fxGfx.strokeCircle(r.x, r.y, r.r);
    }
    for (const s of this.shards) {
      const a = Math.max(0, 1 - s.life / s.maxLife);
      this.fxGfx.fillStyle(s.color, a);
      const sz = s.size * (0.4 + 0.6 * a);
      this.fxGfx.fillRect(s.x - sz * 0.5, s.y - sz * 0.5, sz, sz);
    }
  }

  private strokePointsList(pts: Array<{ x: number; y: number }>): void {
    if (pts.length < 2) return;
    this.fxGfx.beginPath();
    this.fxGfx.moveTo(pts[0]!.x, pts[0]!.y);
    for (let i = 1; i < pts.length; i++) this.fxGfx.lineTo(pts[i]!.x, pts[i]!.y);
    this.fxGfx.strokePath();
  }

  private drawPoly(cx: number, cy: number, r: number, sides: number, rot: number): void {
    const pts: Phaser.Geom.Point[] = [];
    for (let i = 0; i < sides; i++) {
      const a = rot + (Math.PI * 2 * i) / sides;
      pts.push(new Phaser.Geom.Point(cx + Math.cos(a) * r, cy + Math.sin(a) * r));
    }
    this.entityGfx.fillPoints(pts, true);
    this.entityGfx.strokePoints(pts, true);
  }
}
