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

export interface RagdollSceneCallbacks {
  getEngine: () => RagdollCombatEngine | null;
  getInput: () => CombatInput;
  getAccessibility: () => AccessibilitySettings;
  lifecycle: GameLifecycle;
  perf: PerfMonitor;
  onEvents: (events: CombatEvent[]) => void;
  onHudTick: (engine: RagdollCombatEngine) => void;
}

export class RagdollRampageScene extends Phaser.Scene {
  private readonly cb: RagdollSceneCallbacks;
  private bgGfx!: Phaser.GameObjects.Graphics;
  private worldGfx!: Phaser.GameObjects.Graphics;
  private fxGfx!: Phaser.GameObjects.Graphics;
  private callouts: Callout[] = [];
  private sawAngle = 0;
  private shakeTimer = 0;
  private shakeAmp = 0;
  private hudTicks = 0;

  constructor(cb: RagdollSceneCallbacks) {
    super('RagdollRampageScene');
    this.cb = cb;
  }

  create(): void {
    this.cameras.main.setBackgroundColor(0x181210);
    this.bgGfx = this.add.graphics();
    this.worldGfx = this.add.graphics();
    this.fxGfx = this.add.graphics();
  }

  clearEffects(): void {
    for (const c of this.callouts) c.text.destroy();
    this.callouts.length = 0;
    this.shakeTimer = 0;
  }

  private spawnCallout(x: number, y: number, label: string, color: string): void {
    const cx = Math.max(90, Math.min(ARENA_WIDTH - 90, x));
    const cy = Math.max(52, Math.min(ARENA_HEIGHT - 52, y));
    const text = this.add
      .text(cx, cy, label, {
        fontFamily: '"Space Grotesk", system-ui, sans-serif',
        fontSize: '19px',
        fontStyle: 'bold',
        color,
        stroke: '#120b09',
        strokeThickness: 4,
      })
      .setOrigin(0.5);
    this.callouts.push({ text, age: 0, ttl: 0.9 });
  }

  update(_time: number, deltaMs: number): void {
    this.cb.perf.recordFrame(deltaMs);
    const dtSec = Math.min(0.1, deltaMs / 1000);
    this.sawAngle += dtSec * 8.5;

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
      this.hudTicks++;
      if (this.hudTicks >= 3) {
        this.hudTicks = 0;
        this.cb.onHudTick(eng);
      }
    }

    for (let i = this.callouts.length - 1; i >= 0; i--) {
      const c = this.callouts[i]!;
      c.age += dtSec;
      if (c.age >= c.ttl) {
        c.text.destroy();
        this.callouts.splice(i, 1);
        continue;
      }
      c.text.y -= 44 * dtSec;
      c.text.setAlpha(Math.max(0, 1 - c.age / c.ttl));
    }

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

    this.renderArena(eng, a11y);
  }

  private handleVisualEvents(events: CombatEvent[], a11y: AccessibilitySettings): void {
    for (const ev of events) {
      if (ev.label) {
        const col = ev.type === 'explosion' ? '#ff9633' : ev.type === 'ko' ? '#52ffa8' : ev.type === 'collapse' ? '#f5b82e' : '#ffe58a';
        this.spawnCallout(ev.x, ev.y, ev.label, col);
      }
      if (!a11y.reduceMotion && (ev.type === 'explosion' || ev.type === 'collapse' || (ev.intensity ?? 0) >= 0.65)) {
        this.shakeTimer = ev.type === 'explosion' ? 0.28 : 0.14;
        this.shakeAmp = ev.type === 'explosion' ? 11 : 6;
      }
    }
  }

  private renderArena(eng: RagdollCombatEngine | null, a11y: AccessibilitySettings): void {
    this.bgGfx.clear();
    this.worldGfx.clear();
    this.fxGfx.clear();

    const skyTop = eng ? eng.arena.skyTop : 0x1a1311;
    const skyBot = eng ? eng.arena.skyBottom : 0x35221a;
    const steel = eng ? eng.arena.steelTint : 0x5c534c;

    // 1. Industrial scrapyard sky backdrop + gantry silhouettes
    this.bgGfx.fillGradientStyle(skyTop, skyTop, skyBot, skyBot, 1);
    this.bgGfx.fillRect(0, 0, ARENA_WIDTH, ARENA_HEIGHT);

    // Background steel crane silhouettes for depth
    this.bgGfx.fillStyle(0x110c0b, 0.52);
    this.bgGfx.fillRect(90, 120, 34, 480);
    this.bgGfx.fillRect(90, 120, 290, 20);
    this.bgGfx.fillRect(790, 95, 42, 505);
    this.bgGfx.fillRect(620, 95, 340, 22);
    this.bgGfx.lineStyle(2, 0x3d2a22, 0.45);
    for (let x = 0; x < ARENA_WIDTH; x += 80) {
      this.bgGfx.lineBetween(x, 0, x, ARENA_HEIGHT);
    }

    // Riveted steel floor deck with hazard stripes
    this.bgGfx.fillStyle(0x2b2421, 1);
    this.bgGfx.fillRect(0, ARENA_HEIGHT - 34, ARENA_WIDTH, 34);
    this.bgGfx.lineStyle(3, 0xf5b82e, 0.85);
    this.bgGfx.lineBetween(0, ARENA_HEIGHT - 34, ARENA_WIDTH, ARENA_HEIGHT - 34);
    for (let sx = 0; sx < ARENA_WIDTH; sx += 44) {
      this.bgGfx.fillStyle(0xf5b82e, 0.28);
      this.bgGfx.fillPoints(
        [
          new Phaser.Geom.Point(sx, ARENA_HEIGHT - 34),
          new Phaser.Geom.Point(sx + 18, ARENA_HEIGHT - 34),
          new Phaser.Geom.Point(sx + 6, ARENA_HEIGHT - 22),
          new Phaser.Geom.Point(sx - 12, ARENA_HEIGHT - 22),
        ],
        true,
      );
    }

    if (!eng) return;

    // 2. Spinning scrap-saws
    for (const saw of eng.arena.sawPositions) {
      this.drawSaw(saw.x, saw.y, saw.r);
    }

    // 3. Catwalks (solid & collapsible steel girders)
    for (const cw of eng.catwalks) {
      this.drawBodyRect(this.worldGfx, cw.body, cw.w, cw.h, cw.collapsible ? 0x6b5637 : steel, cw.collapsible ? 0xf5b82e : 0xa39890, 2.5);
    }

    // 4. Destructible crates & explosive fuel barrels
    for (const pr of eng.props) {
      if (pr.destroyed) continue;
      if (pr.explosive) {
        this.drawBodyRect(this.worldGfx, pr.body, pr.w, pr.h, 0xb82925, 0xffd166, 2.5);
      } else {
        this.drawBodyRect(this.worldGfx, pr.body, pr.w, pr.h, 0x7c5332, 0xd4a373, 2.2);
      }
    }

    // 5. Iron Hog Armored Suspension Buggy
    this.drawBuggy(eng);

    // 6. Articulated Armored Fighters (Player + AI Opponents)
    for (const e of eng.enemies) {
      this.drawFighter(e, a11y.highContrast);
    }
    this.drawFighter(eng.player, a11y.highContrast);

    // 7. Parabolic Arrows & Marksman Aim Guide
    if (eng.player.alive && !eng.player.inVehicle && eng.player.style === 'marksman') {
      const ox = eng.player.torso.position.x;
      const oy = eng.player.torso.position.y - 6;
      const dx = Math.cos(eng.player.aimAngle);
      const dy = Math.sin(eng.player.aimAngle);
      this.fxGfx.fillStyle(0x7ef9ff, 0.72);
      for (let step = 1; step <= 6; step++) {
        const t = step * 0.08;
        const px = ox + dx * 20.5 * 60 * t * 0.17;
        const py = oy + dy * 20.5 * 60 * t * 0.17 + 0.5 * 450 * t * t;
        this.fxGfx.fillCircle(px, py, 3.2 - step * 0.3);
      }
    }

    for (const a of eng.arrows) {
      const p = a.body.position;
      const cos = Math.cos(a.body.angle);
      const sin = Math.sin(a.body.angle);
      this.fxGfx.lineStyle(3, a.fromPlayer ? 0x7ef9ff : 0xff708a, 1);
      this.fxGfx.lineBetween(p.x - cos * 14, p.y - sin * 14, p.x + cos * 14, p.y + sin * 14);
      this.fxGfx.fillStyle(0xffffff, 1);
      this.fxGfx.fillCircle(p.x + cos * 14, p.y + sin * 14, 3);
    }

    // 8. Flying physics debris sparks
    for (const d of eng.debris) {
      const alpha = Math.max(0, 1 - d.life / d.maxLife);
      this.fxGfx.fillStyle(d.color, alpha);
      this.fxGfx.fillRect(d.x - d.size * 0.5, d.y - d.size * 0.5, d.size, d.size);
    }
  }

  private drawSaw(x: number, y: number, r: number): void {
    const teeth = 12;
    const pts: Phaser.Geom.Point[] = [];
    for (let i = 0; i < teeth * 2; i++) {
      const a = this.sawAngle + (Math.PI * i) / teeth;
      const rad = i % 2 === 0 ? r : r * 0.72;
      pts.push(new Phaser.Geom.Point(x + Math.cos(a) * rad, y + Math.sin(a) * rad));
    }
    this.worldGfx.fillStyle(0x9ca6b2, 1);
    this.worldGfx.lineStyle(2, 0xff4d4d, 0.95);
    this.worldGfx.fillPoints(pts, true);
    this.worldGfx.strokePoints(pts, true);
    this.worldGfx.fillStyle(0x282120, 1);
    this.worldGfx.fillCircle(x, y, r * 0.28);
  }

  private drawBodyRect(
    gfx: Phaser.GameObjects.Graphics,
    body: Matter.Body,
    w: number,
    h: number,
    fill: number,
    stroke: number,
    lineW: number,
  ): void {
    const { x, y } = body.position;
    const cos = Math.cos(body.angle);
    const sin = Math.sin(body.angle);
    const hw = w * 0.5;
    const hh = h * 0.5;
    const corners = [
      [-hw, -hh],
      [hw, -hh],
      [hw, hh],
      [-hw, hh],
    ].map(([lx, ly]) => new Phaser.Geom.Point(x + lx! * cos - ly! * sin, y + lx! * sin + ly! * cos));
    gfx.fillStyle(fill, 1);
    gfx.lineStyle(lineW, stroke, 1);
    gfx.fillPoints(corners, true);
    gfx.strokePoints(corners, true);
  }

  private drawBuggy(eng: RagdollCombatEngine): void {
    const b = eng.buggy;
    const ch = b.chassis;
    // Suspension spring struts
    this.worldGfx.lineStyle(4, 0xf5b82e, 0.9);
    this.worldGfx.lineBetween(ch.position.x - 32, ch.position.y + 8, b.wheelL.position.x, b.wheelL.position.y);
    this.worldGfx.lineBetween(ch.position.x + 32, ch.position.y + 8, b.wheelR.position.x, b.wheelR.position.y);

    // Roll cage arch
    const cos = Math.cos(ch.angle);
    const sin = Math.sin(ch.angle);
    const pt = (lx: number, ly: number) => new Phaser.Geom.Point(ch.position.x + lx * cos - ly * sin, ch.position.y + lx * sin + ly * cos);
    this.worldGfx.lineStyle(4, 0xd8dee9, 0.9);
    const cage = [pt(-34, -10), pt(-16, -34), pt(18, -34), pt(36, -10)];
    this.worldGfx.beginPath();
    this.worldGfx.moveTo(cage[0]!.x, cage[0]!.y);
    for (let i = 1; i < cage.length; i++) this.worldGfx.lineTo(cage[i]!.x, cage[i]!.y);
    this.worldGfx.strokePath();

    // Armored chassis body
    this.drawBodyRect(this.worldGfx, ch, 114, 30, 0x3b424d, 0xf5b82e, 3);

    // Knobby tires with rotating spokes
    for (const w of [b.wheelL, b.wheelR]) {
      this.worldGfx.fillStyle(0x14171c, 1);
      this.worldGfx.lineStyle(3, 0x8b95a5, 1);
      this.worldGfx.fillCircle(w.position.x, w.position.y, 18);
      this.worldGfx.strokeCircle(w.position.x, w.position.y, 18);
      this.worldGfx.lineStyle(2.5, 0xf5b82e, 0.95);
      for (let k = 0; k < 3; k++) {
        const a = w.angle + (k * Math.PI) / 3;
        this.worldGfx.lineBetween(
          w.position.x - Math.cos(a) * 12,
          w.position.y - Math.sin(a) * 12,
          w.position.x + Math.cos(a) * 12,
          w.position.y + Math.sin(a) * 12,
        );
      }
    }
  }

  private drawFighter(f: ArticulatedFighter, hc: boolean): void {
    const outline = hc ? 0xffffff : 0x120d0c;
    // Articulated limbs (armored boots, greaves, gauntlets, torso armor, helmet + visor)
    this.drawBodyRect(this.worldGfx, f.legL, 11, 26, 0x2c323d, outline, 2);
    this.drawBodyRect(this.worldGfx, f.legR, 11, 26, 0x353d4a, outline, 2);
    this.drawBodyRect(this.worldGfx, f.armL, 11, 24, f.primaryColor, outline, 2);
    this.drawBodyRect(this.worldGfx, f.torso, 24, 34, f.primaryColor, 0xf3ece4, 2.2);
    this.drawBodyRect(this.worldGfx, f.armR, 12, 24, f.primaryColor, f.style === 'brawler' ? 0xffd166 : outline, 2.2);

    // Armored helmet + glowing directional visor
    const hx = f.head.position.x;
    const hy = f.head.position.y;
    this.worldGfx.fillStyle(f.primaryColor, 1);
    this.worldGfx.lineStyle(2.2, 0xf3ece4, 1);
    this.worldGfx.fillCircle(hx, hy, 12);
    this.worldGfx.strokeCircle(hx, hy, 12);
    this.worldGfx.fillStyle(f.alive ? f.visorColor : 0x444444, 1);
    this.worldGfx.fillRect(hx + (f.facing > 0 ? 1 : -10), hy - 4, 9, 5);

    // Style weapon silhouette
    if (f.alive && !f.inVehicle) {
      if (f.style === 'marksman') {
        const bx = f.torso.position.x + Math.cos(f.aimAngle) * 18;
        const by = f.torso.position.y - 4 + Math.sin(f.aimAngle) * 18;
        this.worldGfx.lineStyle(3, 0x7ef9ff, 1);
        this.worldGfx.beginPath();
        this.worldGfx.arc(bx, by, 14, f.aimAngle - 1.05, f.aimAngle + 1.05);
        this.worldGfx.strokePath();
      }
      // Enemy attack windup telegraph exclamation flash!
      if (!f.isPlayer && f.windupTimer > 0) {
        this.fxGfx.fillStyle(0xffcf33, 0.95);
        this.fxGfx.fillCircle(hx, hy - 22, 6);
      }
      // Compact health bar above fighter
      const bw = 38;
      const frac = Math.max(0, f.hp / f.maxHp);
      this.fxGfx.fillStyle(0x0b0909, 0.8);
      this.fxGfx.fillRect(hx - bw * 0.5, hy - 28, bw, 5);
      this.fxGfx.fillStyle(f.isPlayer ? 0x52ffa8 : 0xff4d6d, 1);
      this.fxGfx.fillRect(hx - bw * 0.5, hy - 28, bw * frac, 5);
    }
  }
}
