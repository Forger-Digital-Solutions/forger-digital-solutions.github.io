import Phaser from 'phaser';
import type Matter from 'matter-js';
import { ARENA_HEIGHT, ARENA_WIDTH, FIXED_DT } from './constants';
import type { ArticulatedFighter, CombatEvent, CombatInput, RagdollCombatEngine } from './physics';
import type { AccessibilitySettings, GameLifecycle, PerfMonitor } from '@fds/arcade-sdk';

interface Callout {
  text: Phaser.GameObjects.Text;
  age: number;
  ttl: number;
}

interface ComicBlast {
  x: number;
  y: number;
  r: number;
  maxR: number;
  age: number;
  ttl: number;
  kind: 'fireball' | 'impact';
}

interface ExhaustPuff {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  age: number;
  ttl: number;
}

export interface RagdollSceneCallbacks {
  getEngine: () => RagdollCombatEngine | null;
  getInput: () => CombatInput;
  getAccessibility: () => AccessibilitySettings;
  lifecycle: GameLifecycle;
  perf: PerfMonitor;
  onEvents: (events: CombatEvent[]) => void;
  onHudTick: (engine: RagdollCombatEngine) => void;
}

function buildScrapyardBackdrop(scene: Phaser.Scene): void {
  if (scene.textures.exists('rr_scrap_bg')) return;
  const canvas = document.createElement('canvas');
  canvas.width = ARENA_WIDTH;
  canvas.height = ARENA_HEIGHT;
  const ctx = canvas.getContext('2d')!;

  // Warm dusty foundry atmosphere gradient
  const sky = ctx.createLinearGradient(0, 0, 0, ARENA_HEIGHT);
  sky.addColorStop(0, '#19110e');
  sky.addColorStop(0.52, '#2d1c15');
  sky.addColorStop(1, '#3d2418');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, ARENA_WIDTH, ARENA_HEIGHT);

  // Corrugated steel wall ribs in background
  for (let x = 0; x < ARENA_WIDTH; x += 28) {
    ctx.fillStyle = x % 56 === 0 ? 'rgba(0,0,0,0.16)' : 'rgba(255,180,100,0.025)';
    ctx.fillRect(x, 0, 14, ARENA_HEIGHT - 34);
  }

  // Three glowing furnace bays casting molten orange industrial glow
  for (const fx of [180, 480, 790]) {
    const g = ctx.createRadialGradient(fx, 340, 12, fx, 340, 180);
    g.addColorStop(0, 'rgba(255, 138, 42, 0.28)');
    g.addColorStop(0.5, 'rgba(210, 72, 24, 0.1)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(fx - 180, 160, 360, 360);

    // Furnace grate arch
    ctx.fillStyle = '#180e0b';
    ctx.fillRect(fx - 26, 280, 52, 84);
    ctx.fillStyle = 'rgba(255, 152, 54, 0.42)';
    ctx.fillRect(fx - 18, 290, 36, 62);
    ctx.fillStyle = '#180e0b';
    for (let bar = -10; bar <= 10; bar += 10) ctx.fillRect(fx + bar - 2, 288, 4, 66);
  }

  // Heavy steel I-beam trusses & crane silhouette
  ctx.fillStyle = '#120c0a';
  ctx.fillRect(68, 70, 30, ARENA_HEIGHT - 104);
  ctx.fillRect(855, 58, 36, ARENA_HEIGHT - 92);
  ctx.fillRect(0, 70, ARENA_WIDTH, 20);
  // Diagonal cross-bracing on trusses
  ctx.strokeStyle = '#1f1512';
  ctx.lineWidth = 4;
  for (let y = 90; y < ARENA_HEIGHT - 60; y += 54) {
    ctx.beginPath();
    ctx.moveTo(68, y); ctx.lineTo(98, y + 40);
    ctx.moveTo(855, y); ctx.lineTo(891, y + 40);
    ctx.stroke();
  }
  // Hanging crane hook
  ctx.strokeStyle = '#3d2f28';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(310, 90); ctx.lineTo(310, 190);
  ctx.stroke();
  ctx.fillStyle = '#d49a24';
  ctx.fillRect(298, 186, 24, 18);
  ctx.strokeStyle = '#0c0806';
  ctx.lineWidth = 2;
  ctx.strokeRect(298, 186, 24, 18);

  // Gritty reinforced concrete deck + yellow-black hazard curb
  ctx.fillStyle = '#251e1b';
  ctx.fillRect(0, ARENA_HEIGHT - 36, ARENA_WIDTH, 36);
  ctx.fillStyle = '#130e0c';
  ctx.fillRect(0, ARENA_HEIGHT - 36, ARENA_WIDTH, 13);
  for (let sx = -16; sx < ARENA_WIDTH + 32; sx += 34) {
    ctx.fillStyle = '#e8aa24';
    ctx.beginPath();
    ctx.moveTo(sx, ARENA_HEIGHT - 36);
    ctx.lineTo(sx + 16, ARENA_HEIGHT - 36);
    ctx.lineTo(sx + 6, ARENA_HEIGHT - 23);
    ctx.lineTo(sx - 10, ARENA_HEIGHT - 23);
    ctx.closePath();
    ctx.fill();
  }
  ctx.strokeStyle = '#0b0706';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(0, ARENA_HEIGHT - 36); ctx.lineTo(ARENA_WIDTH, ARENA_HEIGHT - 36);
  ctx.moveTo(0, ARENA_HEIGHT - 23); ctx.lineTo(ARENA_WIDTH, ARENA_HEIGHT - 23);
  ctx.stroke();

  scene.textures.addCanvas('rr_scrap_bg', canvas);
}

export class RagdollRampageScene extends Phaser.Scene {
  private readonly cb: RagdollSceneCallbacks;
  private bgImage!: Phaser.GameObjects.Image;
  private bgWashGfx!: Phaser.GameObjects.Graphics;
  private worldGfx!: Phaser.GameObjects.Graphics;
  private fxGfx!: Phaser.GameObjects.Graphics;
  private callouts: Callout[] = [];
  private blasts: ComicBlast[] = [];
  private puffs: ExhaustPuff[] = [];
  private sawAngle = 0;
  private shakeTimer = 0;
  private shakeAmp = 0;
  private hudTicks = 0;
  private hitFlashAlpha = 0;
  private exhaustTimer = 0;

  constructor(cb: RagdollSceneCallbacks) {
    super('RagdollRampageScene');
    this.cb = cb;
  }

  create(): void {
    buildScrapyardBackdrop(this);
    this.cameras.main.setBackgroundColor(0x140f0d);
    this.bgImage = this.add.image(0, 0, 'rr_scrap_bg').setOrigin(0, 0).setDepth(0);
    this.bgWashGfx = this.add.graphics().setDepth(1);
    this.worldGfx = this.add.graphics().setDepth(10);
    this.fxGfx = this.add.graphics().setDepth(20);
  }

  clearEffects(): void {
    for (const c of this.callouts) c.text.destroy();
    this.callouts.length = 0;
    this.blasts.length = 0;
    this.puffs.length = 0;
    this.shakeTimer = 0;
    this.hitFlashAlpha = 0;
  }

  private spawnCallout(x: number, y: number, label: string, color: string): void {
    const cx = Math.max(96, Math.min(ARENA_WIDTH - 96, x));
    const cy = Math.max(56, Math.min(ARENA_HEIGHT - 56, y));
    const text = this.add
      .text(cx, cy, label, {
        fontFamily: '"Black Ops One", Impact, sans-serif',
        fontSize: '23px',
        color,
        stroke: '#0d0705',
        strokeThickness: 6,
      })
      .setOrigin(0.5)
      .setRotation((Math.random() - 0.5) * 0.24)
      .setDepth(30);
    this.callouts.push({ text, age: 0, ttl: 0.92 });
  }

  update(_time: number, deltaMs: number): void {
    this.cb.perf.recordFrame(deltaMs);
    const dtSec = Math.min(0.1, deltaMs / 1000);
    this.sawAngle += dtSec * 9.5;
    this.hitFlashAlpha = Math.max(0, this.hitFlashAlpha - dtSec * 3.8);

    const eng = this.cb.getEngine();
    const a11y = this.cb.getAccessibility();

    if (eng && this.cb.lifecycle.getState() === 'playing') {
      const inp = this.cb.getInput();
      this.cb.lifecycle.stepFrame(dtSec, () => {
        eng.step(FIXED_DT, inp);
        const evs = eng.consumeEvents();
        if (evs.length > 0) {
          this.handleVisualEvents(evs, a11y);
          this.cb.onEvents(evs);
        }
      });

      // Iron Hog exhaust puffs when accelerating
      this.exhaustTimer += dtSec;
      if (!a11y.reduceMotion && this.exhaustTimer > 0.09 && Math.abs(eng.buggy.chassis.velocity.x) > 1.2) {
        this.exhaustTimer = 0;
        const ch = eng.buggy.chassis;
        const dir = ch.velocity.x >= 0 ? -1 : 1;
        this.puffs.push({
          x: ch.position.x + dir * 56,
          y: ch.position.y - 6,
          vx: dir * (28 + Math.random() * 24),
          vy: -24 - Math.random() * 18,
          r: 6 + Math.random() * 5,
          age: 0,
          ttl: 0.45,
        });
      }

      this.hudTicks++;
      if (this.hudTicks >= 3) {
        this.hudTicks = 0;
        this.cb.onHudTick(eng);
      }
    }

    for (let i = this.callouts.length - 1; i >= 0; i--) {
      const c = this.callouts[i]!;
      c.age += dtSec;
      if (c.age >= c.ttl) { c.text.destroy(); this.callouts.splice(i, 1); continue; }
      c.text.y -= 52 * dtSec;
      c.text.setAlpha(Math.max(0, 1 - c.age / c.ttl));
    }

    for (let i = this.blasts.length - 1; i >= 0; i--) {
      const b = this.blasts[i]!;
      b.age += dtSec;
      if (b.age >= b.ttl) { this.blasts.splice(i, 1); continue; }
      b.r = b.maxR * (1 - Math.pow(1 - b.age / b.ttl, 2.5));
    }

    for (let i = this.puffs.length - 1; i >= 0; i--) {
      const p = this.puffs[i]!;
      p.age += dtSec;
      if (p.age >= p.ttl) { this.puffs.splice(i, 1); continue; }
      p.x += p.vx * dtSec;
      p.y += p.vy * dtSec;
      p.r += 16 * dtSec;
    }

    if (this.shakeTimer > 0 && !a11y.reduceMotion) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dtSec);
      const decay = this.shakeTimer * 4.5;
      this.cameras.main.setScroll(
        (Math.random() - 0.5) * this.shakeAmp * decay,
        (Math.random() - 0.5) * this.shakeAmp * decay,
      );
    } else {
      this.cameras.main.setScroll(0, 0);
    }

    this.renderArena(eng, a11y);
  }

  private handleVisualEvents(events: CombatEvent[], a11y: AccessibilitySettings): void {
    for (const ev of events) {
      if (ev.type === 'explosion') {
        this.blasts.push({ x: ev.x, y: ev.y, r: 16, maxR: 122, age: 0, ttl: 0.42, kind: 'fireball' });
        this.hitFlashAlpha = 0.22;
      } else if (ev.type === 'hit' || ev.type === 'ko') {
        this.blasts.push({ x: ev.x, y: ev.y, r: 6, maxR: ev.type === 'ko' ? 54 : 30, age: 0, ttl: 0.22, kind: 'impact' });
      }
      if (ev.label) {
        const col = ev.type === 'explosion' ? '#ff9f2e' : ev.type === 'ko' ? '#52ffa8' : ev.type === 'collapse' ? '#f5b82e' : '#fff099';
        this.spawnCallout(ev.x, ev.y, ev.label, col);
      }
      if (!a11y.reduceMotion && (ev.type === 'explosion' || ev.type === 'collapse' || (ev.intensity ?? 0) >= 0.6)) {
        this.shakeTimer = ev.type === 'explosion' ? 0.3 : 0.15;
        this.shakeAmp = ev.type === 'explosion' ? 13 : 6.5;
      }
    }
  }

  private renderArena(eng: RagdollCombatEngine | null, a11y: AccessibilitySettings): void {
    this.bgWashGfx.clear();
    this.worldGfx.clear();
    this.fxGfx.clear();

    // Renderer-agnostic arena atmospheric wash (100% WebGL + Canvas2D parity, replacing WebGL-only setTint)
    if (eng?.arena.id === 'foundry-bridge') {
      this.bgWashGfx.fillStyle(0x13263d, 0.34);
      this.bgWashGfx.fillRect(0, 0, ARENA_WIDTH, ARENA_HEIGHT - 36);
    } else if (eng?.arena.id === 'pit-crucible') {
      this.bgWashGfx.fillStyle(0x4a160c, 0.28);
      this.bgWashGfx.fillRect(0, 0, ARENA_WIDTH, ARENA_HEIGHT - 36);
    }

    if (!eng) return;

    // 1. Spinning toothed scrap-saws with bloodless red hazard hubs
    for (const saw of eng.arena.sawPositions) {
      this.drawSaw(saw.x, saw.y, saw.r);
    }

    // 2. Riveted steel catwalks (solid girders vs. hazard-striped collapsible spans)
    for (const cw of eng.catwalks) {
      this.drawGirder(cw.body, cw.w, cw.h, cw.collapsible);
    }

    // 3. Hand-inked wooden crates (X-braced slats) & ribbed explosive fuel barrels
    for (const pr of eng.props) {
      if (pr.destroyed) continue;
      if (pr.explosive) this.drawBarrel(pr.body, pr.w, pr.h);
      else this.drawCrate(pr.body, pr.w, pr.h);
    }

    // 4. Exhaust smoke puffs
    for (const p of this.puffs) {
      const a = (1 - p.age / p.ttl) * 0.45;
      this.worldGfx.fillStyle(0x9a8c82, a);
      this.worldGfx.fillCircle(p.x, p.y, p.r);
    }

    // 5. Iron Hog Armored Suspension Buggy (draw seated driver inside roll cage before chassis panel!)
    this.drawBuggyBack(eng);
    if (eng.player.inVehicle) this.drawFighter(eng.player, a11y.highContrast);
    this.drawBuggyFront(eng);

    // 6. Expressive Articulated Scrapyard Fighters
    for (const e of eng.enemies) this.drawFighter(e, a11y.highContrast);
    if (!eng.player.inVehicle) this.drawFighter(eng.player, a11y.highContrast);

    // 7. Marksman parabolic arc & feathered arrows
    if (eng.player.alive && !eng.player.inVehicle && eng.player.style === 'marksman') {
      const ox = eng.player.torso.position.x;
      const oy = eng.player.torso.position.y - 6;
      const dx = Math.cos(eng.player.aimAngle);
      const dy = Math.sin(eng.player.aimAngle);
      this.fxGfx.fillStyle(0xf5b82e, 0.8);
      for (let step = 1; step <= 6; step++) {
        const t = step * 0.08;
        const px = ox + dx * 20.5 * 60 * t * 0.17;
        const py = oy + dy * 20.5 * 60 * t * 0.17 + 0.5 * 450 * t * t;
        this.fxGfx.fillCircle(px, py, 3.4 - step * 0.35);
      }
    }

    for (const a of eng.arrows) {
      const p = a.body.position;
      const cos = Math.cos(a.body.angle);
      const sin = Math.sin(a.body.angle);
      this.fxGfx.lineStyle(3.2, a.fromPlayer ? 0xffe28a : 0xff6b6b, 1);
      this.fxGfx.lineBetween(p.x - cos * 15, p.y - sin * 15, p.x + cos * 15, p.y + sin * 15);
      // Steel arrowhead + fletching
      this.fxGfx.fillStyle(0xffffff, 1);
      this.fxGfx.fillCircle(p.x + cos * 15, p.y + sin * 15, 3);
    }

    // 8. Flying timber splinters & metallic sparks
    for (const d of eng.debris) {
      const alpha = Math.max(0, 1 - d.life / d.maxLife);
      this.fxGfx.fillStyle(d.color, alpha);
      this.fxGfx.lineStyle(1, 0x0c0705, alpha * 0.8);
      this.fxGfx.fillRect(d.x - d.size * 0.6, d.y - d.size * 0.35, d.size * 1.2, d.size * 0.7);
      this.fxGfx.strokeRect(d.x - d.size * 0.6, d.y - d.size * 0.35, d.size * 1.2, d.size * 0.7);
    }

    // 9. Stylized comic multi-ring fireballs & impact stars
    for (const b of this.blasts) {
      const t = 1 - b.age / b.ttl;
      if (b.kind === 'fireball') {
        this.fxGfx.fillStyle(0xd93829, t * 0.78);
        this.fxGfx.fillCircle(b.x, b.y, b.r);
        this.fxGfx.fillStyle(0xf59e24, t * 0.88);
        this.fxGfx.fillCircle(b.x, b.y - 4, b.r * 0.72);
        this.fxGfx.fillStyle(0xfff3b0, t * 0.92);
        this.fxGfx.fillCircle(b.x, b.y - 6, b.r * 0.42);
        this.fxGfx.lineStyle(3, 0x120906, t * 0.85);
        this.fxGfx.strokeCircle(b.x, b.y, b.r);
      } else {
        this.fxGfx.lineStyle(3, 0xffe478, t);
        for (let k = 0; k < 6; k++) {
          const ang = (Math.PI * 2 * k) / 6 + b.age * 4;
          this.fxGfx.lineBetween(b.x + Math.cos(ang) * (b.r * 0.35), b.y + Math.sin(ang) * (b.r * 0.35), b.x + Math.cos(ang) * b.r, b.y + Math.sin(ang) * b.r);
        }
      }
    }

    if (this.hitFlashAlpha > 0.01 && !a11y.reduceMotion) {
      this.fxGfx.fillStyle(0xffc966, this.hitFlashAlpha);
      this.fxGfx.fillRect(0, 0, ARENA_WIDTH, ARENA_HEIGHT);
    }
  }

  private drawSaw(x: number, y: number, r: number): void {
    const teeth = 14;
    const pts: Phaser.Geom.Point[] = [];
    for (let i = 0; i < teeth * 2; i++) {
      const a = this.sawAngle + (Math.PI * i) / teeth;
      const rad = i % 2 === 0 ? r : r * 0.72;
      pts.push(new Phaser.Geom.Point(x + Math.cos(a) * rad, y + Math.sin(a) * rad));
    }
    this.worldGfx.fillStyle(0xa8b2bd, 1);
    this.worldGfx.lineStyle(2.5, 0x120b09, 1);
    this.worldGfx.fillPoints(pts, true);
    this.worldGfx.strokePoints(pts, true);
    this.worldGfx.fillStyle(0xd93829, 1);
    this.worldGfx.fillCircle(x, y, r * 0.44);
    this.worldGfx.fillStyle(0x1f1917, 1);
    this.worldGfx.fillCircle(x, y, r * 0.22);
  }

  private drawGirder(body: Matter.Body, w: number, h: number, collapsible: boolean): void {
    this.drawBodyRect(this.worldGfx, body, w, h, collapsible ? 0x5c472c : 0x453e3a, 0x0d0907, 3);
    const { x, y } = body.position;
    const cos = Math.cos(body.angle);
    const sin = Math.sin(body.angle);
    const pt = (lx: number, ly: number) => ({ x: x + lx * cos - ly * sin, y: y + lx * sin + ly * cos });
    // Top trim highlight & steel bolts
    const a = pt(-w * 0.48, -h * 0.32);
    const b = pt(w * 0.48, -h * 0.32);
    this.worldGfx.lineStyle(2.5, collapsible ? 0xf5b82e : 0x8f857d, 0.95);
    this.worldGfx.lineBetween(a.x, a.y, b.x, b.y);
  }

  private drawCrate(body: Matter.Body, w: number, h: number): void {
    this.drawBodyRect(this.worldGfx, body, w, h, 0x8a5b34, 0x120b07, 2.8);
    const { x, y } = body.position;
    const cos = Math.cos(body.angle);
    const sin = Math.sin(body.angle);
    const pt = (lx: number, ly: number) => ({ x: x + lx * cos - ly * sin, y: y + lx * sin + ly * cos });
    const hw = w * 0.42;
    const hh = h * 0.42;
    const c1 = pt(-hw, -hh), c2 = pt(hw, -hh), c3 = pt(hw, hh), c4 = pt(-hw, hh);
    this.worldGfx.lineStyle(2.2, 0x59371b, 1);
    this.worldGfx.lineBetween(c1.x, c1.y, c3.x, c3.y);
    this.worldGfx.lineBetween(c2.x, c2.y, c4.x, c4.y);
    this.worldGfx.lineStyle(1.4, 0xc7925e, 0.75);
    this.worldGfx.lineBetween(c1.x, c1.y, c2.x, c2.y);
  }

  private drawBarrel(body: Matter.Body, w: number, h: number): void {
    this.drawBodyRect(this.worldGfx, body, w, h, 0xc22b23, 0x120907, 2.8);
    const { x, y } = body.position;
    const cos = Math.cos(body.angle);
    const sin = Math.sin(body.angle);
    const pt = (lx: number, ly: number) => ({ x: x + lx * cos - ly * sin, y: y + lx * sin + ly * cos });
    // Yellow flammable hazard band + steel ribs
    const b1 = pt(-w * 0.46, 0), b2 = pt(w * 0.46, 0);
    this.worldGfx.lineStyle(6, 0xf5b82e, 0.95);
    this.worldGfx.lineBetween(b1.x, b1.y, b2.x, b2.y);
    for (const ry of [-h * 0.28, h * 0.28]) {
      const r1 = pt(-w * 0.48, ry), r2 = pt(w * 0.48, ry);
      this.worldGfx.lineStyle(2, 0x3b110d, 0.9);
      this.worldGfx.lineBetween(r1.x, r1.y, r2.x, r2.y);
    }
  }

  private drawBodyRect(gfx: Phaser.GameObjects.Graphics, body: Matter.Body, w: number, h: number, fill: number, stroke: number, lineW: number): void {
    const { x, y } = body.position;
    const cos = Math.cos(body.angle);
    const sin = Math.sin(body.angle);
    const hw = w * 0.5;
    const hh = h * 0.5;
    const corners = [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]].map(
      ([lx, ly]) => new Phaser.Geom.Point(x + lx! * cos - ly! * sin, y + lx! * sin + ly! * cos),
    );
    gfx.fillStyle(fill, 1);
    gfx.lineStyle(lineW, stroke, 1);
    gfx.fillPoints(corners, true);
    gfx.strokePoints(corners, true);
  }

  private drawCoilSpring(ax: number, ay: number, bx: number, by: number): void {
    const coils = 5;
    const dx = bx - ax;
    const dy = by - ay;
    const len = Math.max(1, Math.hypot(dx, dy));
    const nx = (-dy / len) * 5;
    const ny = (dx / len) * 5;
    this.worldGfx.lineStyle(3, 0xf5b82e, 1);
    this.worldGfx.beginPath();
    this.worldGfx.moveTo(ax, ay);
    for (let i = 1; i < coils; i++) {
      const f = i / coils;
      const side = i % 2 === 0 ? 1 : -1;
      this.worldGfx.lineTo(ax + dx * f + nx * side, ay + dy * f + ny * side);
    }
    this.worldGfx.lineTo(bx, by);
    this.worldGfx.strokePath();
  }

  private drawBuggyBack(eng: RagdollCombatEngine): void {
    const b = eng.buggy;
    const ch = b.chassis;
    const cos = Math.cos(ch.angle);
    const sin = Math.sin(ch.angle);
    const pt = (lx: number, ly: number) => new Phaser.Geom.Point(ch.position.x + lx * cos - ly * sin, ch.position.y + lx * sin + ly * cos);

    // Flexing coil suspension springs
    const mL = pt(-34, 8);
    const mR = pt(34, 8);
    this.drawCoilSpring(mL.x, mL.y, b.wheelL.position.x, b.wheelL.position.y);
    this.drawCoilSpring(mR.x, mR.y, b.wheelR.position.x, b.wheelR.position.y);

    // Subtle seat backing inside roll cage
    const seatA = pt(-12, -10);
    const seatB = pt(-16, -28);
    this.worldGfx.lineStyle(5, 0x261d18, 1);
    this.worldGfx.lineBetween(seatA.x, seatA.y, seatB.x, seatB.y);
  }

  private drawBuggyFront(eng: RagdollCombatEngine): void {
    const b = eng.buggy;
    const ch = b.chassis;
    const cos = Math.cos(ch.angle);
    const sin = Math.sin(ch.angle);
    const pt = (lx: number, ly: number) => new Phaser.Geom.Point(ch.position.x + lx * cos - ly * sin, ch.position.y + lx * sin + ly * cos);

    // Welded tubular steel roll cage framed over seated driver
    this.worldGfx.lineStyle(5, 0x0e0a08, 1);
    const cage = [pt(-38, -10), pt(-18, -38), pt(20, -38), pt(40, -10)];
    this.worldGfx.beginPath();
    this.worldGfx.moveTo(cage[0]!.x, cage[0]!.y);
    for (let i = 1; i < cage.length; i++) this.worldGfx.lineTo(cage[i]!.x, cage[i]!.y);
    this.worldGfx.strokePath();
    this.worldGfx.lineStyle(2.5, 0xcfd6de, 1);
    this.worldGfx.beginPath();
    this.worldGfx.moveTo(cage[0]!.x, cage[0]!.y);
    for (let i = 1; i < cage.length; i++) this.worldGfx.lineTo(cage[i]!.x, cage[i]!.y);
    this.worldGfx.strokePath();

    // Rust-armored scrap buggy chassis + yellow bull-bar
    this.drawBodyRect(this.worldGfx, ch, 118, 30, 0x6e432c, 0x0d0907, 3);
    const hoodA = pt(-48, -6), hoodB = pt(48, -6);
    this.worldGfx.lineStyle(4, 0xf5b82e, 0.95);
    this.worldGfx.lineBetween(hoodA.x, hoodA.y, hoodB.x, hoodB.y);

    // Directional headlight beam + red rear taillight matching buggy.facing
    const dir = b.facing >= 0 ? 1 : -1;
    const lamp = pt(56 * dir, -4);
    const beamFarA = pt(125 * dir, -24);
    const beamFarB = pt(125 * dir, 14);
    this.worldGfx.fillStyle(0xffe994, 0.14);
    this.worldGfx.fillPoints([lamp, beamFarA, beamFarB], true);
    this.worldGfx.fillStyle(0xfff1a8, 1);
    this.worldGfx.fillCircle(lamp.x, lamp.y, 4.5);

    const tail = pt(-56 * dir, -4);
    this.worldGfx.fillStyle(0xff3b30, 0.95);
    this.worldGfx.fillCircle(tail.x, tail.y, 3.6);

    // Heavy knobby desert tires with rotating steel spokes
    for (const w of [b.wheelL, b.wheelR]) {
      this.worldGfx.fillStyle(0x161414, 1);
      this.worldGfx.lineStyle(4, 0x080606, 1);
      this.worldGfx.fillCircle(w.position.x, w.position.y, 19);
      this.worldGfx.strokeCircle(w.position.x, w.position.y, 19);
      this.worldGfx.fillStyle(0x6e6660, 1);
      this.worldGfx.fillCircle(w.position.x, w.position.y, 10);
      this.worldGfx.lineStyle(2.5, 0xf5b82e, 1);
      for (let k = 0; k < 3; k++) {
        const a = w.angle + (k * Math.PI) / 3;
        this.worldGfx.lineBetween(w.position.x - Math.cos(a) * 10, w.position.y - Math.sin(a) * 10, w.position.x + Math.cos(a) * 10, w.position.y + Math.sin(a) * 10);
      }
    }
  }

  private drawRotatedPoly(cx: number, cy: number, ang: number, localPts: Array<[number, number]>, fill: number, stroke?: number, lineW = 2.5): void {
    const cos = Math.cos(ang);
    const sin = Math.sin(ang);
    const pts = localPts.map(([lx, ly]) => new Phaser.Geom.Point(cx + lx * cos - ly * sin, cy + lx * sin + ly * cos));
    this.worldGfx.fillStyle(fill, 1);
    this.worldGfx.fillPoints(pts, true);
    if (stroke !== undefined) {
      this.worldGfx.lineStyle(lineW, stroke, 1);
      this.worldGfx.strokePoints(pts, true);
    }
  }

  private drawFighter(f: ArticulatedFighter, hc: boolean): void {
    const ink = hc ? 0xffffff : 0x0b0706;
    // Omit legs when seated inside the Iron Hog cockpit so boots don't clip through the chassis
    if (!f.inVehicle) {
      this.drawBodyRect(this.worldGfx, f.legL, 12, 26, 0x2a2625, ink, 2.5);
      this.drawBodyRect(this.worldGfx, f.legR, 12, 26, 0x36302d, ink, 2.5);
    }
    this.drawBodyRect(this.worldGfx, f.armL, 11, 24, f.primaryColor, ink, 2.4);
    this.drawBodyRect(this.worldGfx, f.torso, 25, 35, f.primaryColor, ink, 2.8);
    this.drawBodyRect(this.worldGfx, f.armR, 12, 24, f.primaryColor, ink, 2.6);

    // Rotated chest armor strap following torso physics angle
    const tx = f.torso.position.x;
    const ty = f.torso.position.y;
    const tCos = Math.cos(f.torso.angle);
    const tSin = Math.sin(f.torso.angle);
    const tPt = (lx: number, ly: number) => ({ x: tx + lx * tCos - ly * tSin, y: ty + lx * tSin + ly * tCos });
    const strapA = tPt(-9, -12);
    const strapB = tPt(9, 12);
    this.worldGfx.lineStyle(3, 0x171210, 0.85);
    this.worldGfx.lineBetween(strapA.x, strapA.y, strapB.x, strapB.y);

    // Distinct Style Headgear + Visor rotated smoothly with head physics body
    const hx = f.head.position.x;
    const hy = f.head.position.y;
    const hAng = f.head.angle;
    const vx1 = f.facing > 0 ? 1 : -10;
    const vx2 = vx1 + 9;
    if (f.style === 'brawler') {
      // Heavy flat-top steel welding helmet
      this.drawRotatedPoly(hx, hy, hAng, [[-12, -13], [12, -13], [12, 11], [-12, 11]], 0x6b635e, ink, 2.8);
      this.drawRotatedPoly(hx, hy, hAng, [[vx1, -5], [vx2, -5], [vx2, 0], [vx1, 0]], f.alive ? 0xffd166 : 0x444444);
    } else if (f.style === 'marksman') {
      // Hooded scout visor
      this.worldGfx.fillStyle(0x28453a, 1);
      this.worldGfx.lineStyle(2.6, ink, 1);
      this.worldGfx.fillCircle(hx, hy, 12);
      this.worldGfx.strokeCircle(hx, hy, 12);
      const mv1 = f.facing > 0 ? 2 : -10;
      this.drawRotatedPoly(hx, hy, hAng, [[mv1, -4], [mv1 + 8, -4], [mv1 + 8, 1], [mv1, 1]], f.alive ? 0x6cf7ff : 0x444444);
    } else {
      // Road Warrior spiked scrap helmet
      this.worldGfx.fillStyle(f.primaryColor, 1);
      this.worldGfx.lineStyle(2.6, ink, 1);
      this.worldGfx.fillCircle(hx, hy, 12);
      this.worldGfx.strokeCircle(hx, hy, 12);
      this.drawRotatedPoly(hx, hy, hAng, [[-4, -11], [0, -21], [4, -11]], 0xf5b82e, ink, 1.8);
      this.drawRotatedPoly(hx, hy, hAng, [[vx1, -4], [vx2, -4], [vx2, 1], [vx1, 1]], f.alive ? 0xffa630 : 0x444444);
    }

    // Distinct Signature Weapons held on right hand
    if (!f.inVehicle && f.alive) {
      const rx = f.armR.position.x + Math.cos(f.aimAngle) * 14;
      const ry = f.armR.position.y + Math.sin(f.aimAngle) * 14;
      const c = Math.cos(f.aimAngle);
      const s = Math.sin(f.aimAngle);
      if (f.style === 'brawler') {
        // Oversized scrapyard sledgehammer
        this.worldGfx.lineStyle(4, 0x5c3c24, 1);
        this.worldGfx.lineBetween(f.armR.position.x, f.armR.position.y, rx + c * 16, ry + s * 16);
        this.worldGfx.fillStyle(0x8e959c, 1);
        this.worldGfx.lineStyle(2.5, ink, 1);
        this.worldGfx.fillCircle(rx + c * 18, ry + s * 18, 9);
        this.worldGfx.strokeCircle(rx + c * 18, ry + s * 18, 9);
      } else if (f.style === 'marksman') {
        // Curved recurve steel bow
        this.worldGfx.lineStyle(3.2, 0xf5b82e, 1);
        this.worldGfx.beginPath();
        this.worldGfx.arc(rx, ry, 16, f.aimAngle - 1.1, f.aimAngle + 1.1);
        this.worldGfx.strokePath();
      } else {
        // Heavy scrapyard crowbar/wrench
        this.worldGfx.lineStyle(4.5, 0xf5b82e, 1);
        this.worldGfx.lineBetween(f.armR.position.x, f.armR.position.y, rx + c * 14, ry + s * 14);
      }
    }

    // Compact overhead health strip
    if (f.alive) {
      const pct = Math.max(0, Math.min(1, f.hp / f.maxHp));
      const bw = 34;
      this.worldGfx.fillStyle(0x0c0806, 0.9);
      this.worldGfx.fillRect(hx - bw * 0.5 - 1, hy - 25, bw + 2, 6);
      this.worldGfx.fillStyle(f.isPlayer ? 0x4de892 : 0xe8483c, 1);
      this.worldGfx.fillRect(hx - bw * 0.5, hy - 24, bw * pct, 4);
    }
  }
}
