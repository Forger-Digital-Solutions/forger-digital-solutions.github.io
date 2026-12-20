import Phaser from 'phaser';
import type { AccessibilitySettings, GameLifecycle, PerfMonitor } from '@fds/arcade-sdk';
import { ARENA_HEIGHT, ARENA_WIDTH, FIXED_DT } from './constants';
import {
  RagdollBrawlEngine,
  weaponLabel,
  type CombatEvent,
  type CombatInput,
  type RagdollFighter,
} from './brawlEngine';

export interface RagdollSceneDeps {
  getEngine: () => RagdollBrawlEngine | null;
  getInput: () => CombatInput;
  getAccessibility: () => AccessibilitySettings;
  lifecycle: GameLifecycle;
  perf: PerfMonitor;
  onEvents: (events: CombatEvent[]) => void;
  onHudTick: (engine: RagdollBrawlEngine) => void;
}

export class RagdollRampageScene extends Phaser.Scene {
  private readonly deps: RagdollSceneDeps;
  private gfx!: Phaser.GameObjects.Graphics;
  private calloutPool: Phaser.GameObjects.Text[] = [];
  private bannerText!: Phaser.GameObjects.Text;
  private weaponBadgeText!: Phaser.GameObjects.Text;
  private spinPhase = 0;

  constructor(deps: RagdollSceneDeps) {
    super({ key: 'RagdollRampageScene' });
    this.deps = deps;
  }

  create(): void {
    this.gfx = this.add.graphics();
    for (let i = 0; i < 10; i++) {
      const t = this.add
        .text(0, 0, '', {
          fontFamily: "'Black Ops One', Impact, sans-serif",
          fontSize: '21px',
          color: '#ffd166',
          stroke: '#120a07',
          strokeThickness: 5,
        })
        .setOrigin(0.5)
        .setDepth(30)
        .setVisible(false);
      this.calloutPool.push(t);
    }

    this.bannerText = this.add
      .text(ARENA_WIDTH / 2, 118, '', {
        fontFamily: "'Black Ops One', Impact, sans-serif",
        fontSize: '30px',
        color: '#f5b82e',
        stroke: '#120906',
        strokeThickness: 6,
      })
      .setOrigin(0.5)
      .setDepth(35)
      .setVisible(false);

    this.weaponBadgeText = this.add
      .text(ARENA_WIDTH / 2, ARENA_HEIGHT - 22, '', {
        fontFamily: "'Russo One', sans-serif",
        fontSize: '15px',
        color: '#4de892',
        stroke: '#0d0907',
        strokeThickness: 4,
      })
      .setOrigin(0.5)
      .setDepth(35)
      .setVisible(false);
  }

  clearEffects(): void {
    this.calloutPool.forEach((t) => t.setVisible(false));
    this.bannerText?.setVisible(false);
  }

  override update(_time: number, deltaMs: number): void {
    this.deps.perf.recordFrame(deltaMs);
    this.spinPhase += Math.min(0.05, deltaMs / 1000) * 6.5;

    const eng = this.deps.getEngine();
    if (!eng) {
      this.drawIdleBackdrop();
      return;
    }

    const a11y = this.deps.getAccessibility();
    if (this.deps.lifecycle.getState() === 'playing') {
      this.deps.lifecycle.stepFrame(deltaMs / 1000, () => {
        const ci = this.deps.getInput();
        const evs = eng.step(ci, FIXED_DT);
        if (evs.length > 0) this.deps.onEvents(evs);
      });
      this.deps.onHudTick(eng);
    }

    // Punchy camera shake on heavy hits/explosions
    if (!a11y.reduceMotion && eng.shakeIntensity > 0.4) {
      const sx = (Math.random() - 0.5) * eng.shakeIntensity * 1.4;
      const sy = (Math.random() - 0.5) * eng.shakeIntensity * 1.4;
      this.cameras.main.setScroll(sx, sy);
    } else {
      this.cameras.main.setScroll(0, 0);
    }

    this.renderArena(eng, a11y);
  }

  private drawIdleBackdrop(): void {
    const g = this.gfx;
    g.clear();
    g.fillStyle(0x16100d, 1);
    g.fillRect(0, 0, ARENA_WIDTH, ARENA_HEIGHT);
  }

  private renderArena(eng: RagdollBrawlEngine, a11y: AccessibilitySettings): void {
    const g = this.gfx;
    g.clear();

    // Industrial hangar sky bands (renders richly on BOTH WebGL and Canvas2D!)
    g.fillStyle(eng.arena.skyTop, 1);
    g.fillRect(0, 0, ARENA_WIDTH, ARENA_HEIGHT);
    g.fillStyle(eng.arena.skyBottom, 0.35);
    g.fillRect(0, ARENA_HEIGHT * 0.32, ARENA_WIDTH, ARENA_HEIGHT * 0.68);
    g.fillStyle(eng.arena.skyBottom, 0.55);
    g.fillRect(0, ARENA_HEIGHT * 0.58, ARENA_WIDTH, ARENA_HEIGHT * 0.42);
    // Warm foundry furnace danger glow under Ring-Out pits!
    g.fillStyle(0x9a2c12, 0.24);
    g.fillRect(0, ARENA_HEIGHT - 92, ARENA_WIDTH, 92);
    g.fillStyle(0xd94814, 0.36);
    g.fillRect(0, ARENA_HEIGHT - 38, ARENA_WIDTH, 38);

    // Background steel truss columns & cross-braces
    g.lineStyle(3, 0xffffff, 0.055);
    for (let x = 90; x < ARENA_WIDTH; x += 180) {
      g.lineBetween(x, 0, x, ARENA_HEIGHT);
      g.lineBetween(x, 0, x + 180, 180);
      g.lineBetween(x + 180, 0, x, 180);
    }

    // Solid steel floor decks with bright hazard edge chevrons (Ring-Out boundary cues!)
    for (const fl of eng.arena.floors) {
      const left = fl.x - fl.w / 2;
      const top = fl.y - fl.h / 2;
      g.fillStyle(0x2a221f, 1);
      g.fillRect(left, top, fl.w, fl.h + 40);
      g.fillStyle(eng.arena.steelTint, 1);
      g.fillRect(left, top, fl.w, 12);
      // Hazard yellow/black stripes on pit edges
      g.fillStyle(0xf5b82e, 0.95);
      g.fillRect(left, top, 24, 10);
      g.fillRect(left + fl.w - 24, top, 24, 10);
      g.lineStyle(2, 0x0e0a08, 1);
      g.strokeRect(left, top, fl.w, fl.h);
    }

    // Hydraulic Bounce Pads
    for (const bp of eng.bouncePads) {
      const { x, y, w } = bp.spec;
      const lift = bp.springCompression * 14;
      g.lineStyle(4, 0x8b95a5, 1);
      g.lineBetween(x - w * 0.25, y + 6, x - w * 0.12, y - 4 - lift);
      g.lineBetween(x + w * 0.25, y + 6, x + w * 0.12, y - 4 - lift);
      g.fillStyle(0x4de892, 1);
      g.fillRoundedRect(x - w / 2, y - 10 - lift, w, 12, 4);
      g.lineStyle(2, 0x0c1a12, 1);
      g.strokeRoundedRect(x - w / 2, y - 10 - lift, w, 12, 4);
      // Upward chevron indicator
      g.lineStyle(3, 0x4de892, 0.72);
      g.lineBetween(x - 10, y - 20 - lift, x, y - 30 - lift);
      g.lineBetween(x, y - 30 - lift, x + 10, y - 20 - lift);
    }

    // Collapsible Steel Catwalks & Breakable Suspension Chains
    for (const cw of eng.catwalks) {
      // Chains up to ceiling
      for (const ch of cw.chainAnchors) {
        if (!ch.intact) continue;
        g.lineStyle(3, cw.hp < 22 ? 0xf5b82e : 0x7b8794, 0.9);
        for (let cy = 0; cy < ch.y; cy += 14) {
          g.lineBetween(ch.x, cy, ch.x, Math.min(ch.y, cy + 9));
        }
        g.fillStyle(0xf5b82e, 1);
        g.fillCircle(ch.x, ch.y, 4.5);
      }

      this.drawRotatedBox(g, cw.body.position.x, cw.body.position.y, cw.w, cw.h, cw.body.angle, cw.collapsed ? 0x5c3024 : 0x4f4742, 0xf5b82e);
    }

    // Spinning Saws
    for (const saw of eng.arena.sawPositions) {
      g.fillStyle(0xd9dee6, 1);
      const teeth = 10;
      g.beginPath();
      for (let i = 0; i < teeth * 2; i++) {
        const a = this.spinPhase + (i * Math.PI) / teeth;
        const r = i % 2 === 0 ? saw.r : saw.r * 0.7;
        const px = saw.x + Math.cos(a) * r;
        const py = saw.y + Math.sin(a) * r;
        if (i === 0) g.moveTo(px, py);
        else g.lineTo(px, py);
      }
      g.closePath();
      g.fillPath();
      g.fillStyle(0xd93829, 1);
      g.fillCircle(saw.x, saw.y, saw.r * 0.34);
    }

    // Explosive Fuel Barrels & Crates
    for (const prop of eng.props) {
      if (prop.destroyed) continue;
      const fill = prop.explosive ? 0xd93829 : 0x9c6b3d;
      const trim = prop.explosive ? 0xffd166 : 0x4f3218;
      this.drawRotatedBox(g, prop.body.position.x, prop.body.position.y, prop.w, prop.h, prop.body.angle, fill, trim);
      if (prop.explosive) {
        g.fillStyle(0xffd166, 0.95);
        g.fillCircle(prop.body.position.x, prop.body.position.y, 6);
      }
    }

    // Parachuting Weapon Crates
    for (const c of eng.weaponCrates) {
      if (!c.landed) {
        // Parachute canopy + lines
        g.lineStyle(1.5, 0xf6ede0, 0.7);
        g.lineBetween(c.x - 22, c.y - 30, c.x - 10, c.y - 10);
        g.lineBetween(c.x + 22, c.y - 30, c.x + 10, c.y - 10);
        g.fillStyle(0x4de892, 0.92);
        g.fillEllipse(c.x, c.y - 34, 52, 22);
      }
      g.fillStyle(0xf5b82e, 1);
      g.fillRoundedRect(c.x - 16, c.y - 14, 32, 28, 4);
      g.lineStyle(2.5, 0x160c05, 1);
      g.strokeRoundedRect(c.x - 16, c.y - 14, 32, 28, 4);
      g.fillStyle(0x160c05, 1);
      g.fillCircle(c.x, c.y, 5);
    }

    // Iron Hog Suspension Buggy
    this.drawIronHog(g, eng);

    // Enemies & Player Ragdolls
    for (const foe of eng.enemies) {
      this.drawFighter(g, foe, a11y);
    }
    this.drawFighter(g, eng.player, a11y);

    // Aim reticle near player
    if (eng.alive) {
      const rx = eng.player.torso.position.x + Math.cos(eng.player.aimAngle) * 74;
      const ry = eng.player.torso.position.y + Math.sin(eng.player.aimAngle) * 74;
      g.lineStyle(2, 0xffd166, 0.78);
      g.strokeCircle(rx, ry, 8);
      g.lineBetween(rx - 12, ry, rx + 12, ry);
      g.lineBetween(rx, ry - 12, rx, ry + 12);
    }

    // Projectiles & trails
    for (const pr of eng.projectiles) {
      if (pr.trail.length >= 2) {
        g.lineStyle(pr.isPellet ? 3 : 4, pr.color, 0.55);
        g.beginPath();
        g.moveTo(pr.trail[0]!.x, pr.trail[0]!.y);
        for (let i = 1; i < pr.trail.length; i++) g.lineTo(pr.trail[i]!.x, pr.trail[i]!.y);
        g.strokePath();
      }
      g.fillStyle(0xffffff, 1);
      g.fillCircle(pr.body.position.x, pr.body.position.y, pr.isPellet ? 4 : 5.5);
    }

    // Comic Smeared Swing Arcs!
    for (const arc of eng.swingArcs) {
      const alpha = arc.life / arc.maxLife;
      g.lineStyle(arc.heavy ? 18 : 11, arc.color, alpha * 0.85);
      g.beginPath();
      g.arc(arc.x, arc.y, arc.radius, arc.angle - 1.05, arc.angle + 1.05, false);
      g.strokePath();
      g.lineStyle(4, 0xffffff, alpha * 0.9);
      g.beginPath();
      g.arc(arc.x, arc.y, arc.radius + 4, arc.angle - 0.85, arc.angle + 0.85, false);
      g.strokePath();
    }

    // Comic Jagged Impact Stars!
    for (const st of eng.impactStars) {
      const alpha = st.life / st.maxLife;
      const r = st.radius * (1.2 - alpha * 0.3);
      g.fillStyle(st.color, alpha * 0.92);
      g.beginPath();
      const spikes = 8;
      for (let i = 0; i < spikes * 2; i++) {
        const a = (i * Math.PI) / spikes;
        const rad = i % 2 === 0 ? r : r * 0.42;
        const px = st.x + Math.cos(a) * rad;
        const py = st.y + Math.sin(a) * rad;
        if (i === 0) g.moveTo(px, py);
        else g.lineTo(px, py);
      }
      g.closePath();
      g.fillPath();
    }

    // Floating Comic Callouts
    this.calloutPool.forEach((txt, idx) => {
      const c = eng.callouts[idx];
      if (!c) {
        txt.setVisible(false);
        return;
      }
      txt.setVisible(true);
      txt.setText(c.text);
      txt.setColor(c.color);
      txt.setPosition(c.x, c.y);
      txt.setAlpha(Math.min(1, c.life / (c.maxLife * 0.4)));
    });

    // Stage Banner
    if (eng.waveBannerTimer > 0) {
      this.bannerText.setVisible(true);
      this.bannerText.setText(eng.waveBannerText);
      this.bannerText.setAlpha(Math.min(1, eng.waveBannerTimer));
    } else {
      this.bannerText.setVisible(false);
    }

    // Active Weapon Pickup Indicator
    if (eng.player.weapon !== 'none' && eng.player.weaponAmmo > 0) {
      this.weaponBadgeText.setVisible(true);
      this.weaponBadgeText.setText(`EQUIPPED: ${weaponLabel(eng.player.weapon)} (${eng.player.weaponAmmo} LEFT)`);
    } else {
      this.weaponBadgeText.setVisible(false);
    }
  }

  private drawIronHog(g: Phaser.GameObjects.Graphics, eng: RagdollBrawlEngine): void {
    const v = eng.vehicle;
    const cx = v.chassis.position.x;
    const cy = v.chassis.position.y;
    const active = v.driverId !== null;
    // Suspension struts
    g.lineStyle(4, 0xf5b82e, 0.95);
    g.lineBetween(cx - 32, cy + 8, v.rearWheel.position.x, v.rearWheel.position.y);
    g.lineBetween(cx + 32, cy + 8, v.frontWheel.position.x, v.frontWheel.position.y);
    // Chassis + armored ram bar
    this.drawRotatedBox(g, cx, cy, 112, 28, v.chassis.angle, active ? 0xef6c2f : 0x5c4637, 0xf5b82e);
    // Rollcage arch
    g.lineStyle(4, 0xf5b82e, 1);
    g.strokeCircle(cx - 4, cy - 16, 20);
    // Wheels
    for (const w of [v.rearWheel, v.frontWheel]) {
      g.fillStyle(0x1b1918, 1);
      g.fillCircle(w.position.x, w.position.y, 17);
      g.lineStyle(3, 0xf5b82e, 1);
      g.strokeCircle(w.position.x, w.position.y, 12);
      g.lineBetween(
        w.position.x - Math.cos(w.angle) * 11,
        w.position.y - Math.sin(w.angle) * 11,
        w.position.x + Math.cos(w.angle) * 11,
        w.position.y + Math.sin(w.angle) * 11,
      );
    }
  }

  private drawFighter(g: Phaser.GameObjects.Graphics, f: RagdollFighter, a11y: AccessibilitySettings): void {
    const alpha = f.alive ? 1 : 0.42;
    const sc = f.scale;
    const outline = a11y.highContrast ? 0xffffff : 0x110b09;

    // Sniper Crimson Aiming Laser Telegraph!
    if (f.alive && f.windupType === 'sniper' && f.windupTimer > 0) {
      const tx = f.torso.position.x;
      const ty = f.torso.position.y - 6;
      g.lineStyle(2.5, 0xff2a55, 0.75 + Math.sin(this.spinPhase * 4) * 0.2);
      g.lineBetween(tx, ty, tx + Math.cos(f.windupAim) * 720, ty + Math.sin(f.windupAim) * 720);
    }

    // Juggernaut Boss Slam Danger Zone!
    if (f.alive && f.windupType === 'boss-slam' && f.windupTimer > 0) {
      g.fillStyle(0xff3b30, 0.25);
      g.fillCircle(f.torso.position.x, f.torso.position.y + 38, 125);
      g.lineStyle(3, 0xff3b30, 0.9);
      g.strokeCircle(f.torso.position.x, f.torso.position.y + 38, 125);
    }

    // Limbs (back leg & arm, torso, head, front leg & arm)
    const drawLimb = (b: Matter.Body, w: number, h: number, fill: number) => {
      this.drawRotatedBox(g, b.position.x, b.position.y, w * sc, h * sc, b.angle, fill, outline, alpha);
    };

    drawLimb(f.leftLeg, 10, 28, 0x2a2422);
    drawLimb(f.rightLeg, 10, 28, 0x3b3330);
    drawLimb(f.leftArm, 10, 25, f.color);
    drawLimb(f.torso, 23, 37, f.color);
    drawLimb(f.rightArm, 10, 25, f.color);

    // Head + Glowing Visor
    g.fillStyle(f.color, alpha);
    g.fillCircle(f.head.position.x, f.head.position.y, 12.5 * sc);
    g.lineStyle(2.5, outline, alpha);
    g.strokeCircle(f.head.position.x, f.head.position.y, 12.5 * sc);
    g.fillStyle(f.visorColor, alpha);
    g.fillRoundedRect(f.head.position.x + f.facing * 2 * sc - 5 * sc, f.head.position.y - 4 * sc, 10 * sc, 5 * sc, 2);

    // Held weapon silhouette on active right arm
    if (f.alive && !f.inVehicle) {
      const hx = f.rightArm.position.x + Math.cos(f.aimAngle) * 14 * sc;
      const hy = f.rightArm.position.y + Math.sin(f.aimAngle) * 14 * sc;
      if (f.weapon === 'mega-hammer') {
        g.lineStyle(5, 0x8b6b4a, 1);
        g.lineBetween(f.rightArm.position.x, f.rightArm.position.y, hx + Math.cos(f.aimAngle) * 26, hy + Math.sin(f.aimAngle) * 26);
        this.drawRotatedBox(g, hx + Math.cos(f.aimAngle) * 30, hy + Math.sin(f.aimAngle) * 30, 24, 34, f.aimAngle, 0xffd166, 0x160c05);
      } else if (f.weapon === 'blunderbuss') {
        this.drawRotatedBox(g, hx + Math.cos(f.aimAngle) * 12, hy + Math.sin(f.aimAngle) * 12, 32, 11, f.aimAngle, 0x3b424c, 0xffb703);
      } else if (f.weapon === 'kinetic-bow' || (f.isPlayer && f.style === 'marksman')) {
        g.lineStyle(3.5, 0x7ef9ff, 1);
        g.beginPath();
        g.arc(hx, hy, 18, f.aimAngle - 1.1, f.aimAngle + 1.1, false);
        g.strokePath();
      }
    }

    // Boomer carrying LIVE ticking red fuel barrel overhead!
    if (f.alive && f.carryingLiveBarrel) {
      const pulse = Math.sin(this.spinPhase * 3) > 0 ? 0xffd166 : 0xd93829;
      this.drawRotatedBox(g, f.head.position.x, f.head.position.y - 26, 26, 32, f.torso.angle * 0.5, 0xd93829, pulse);
      g.fillStyle(pulse, 1);
      g.fillCircle(f.head.position.x, f.head.position.y - 26, 6);
    }

    // Unmistakable Enemy `!` Windup Flash
    if (!f.isPlayer && f.alive && f.windupTimer > 0) {
      const ix = f.head.position.x;
      const iy = f.head.position.y - 32 * sc;
      g.fillStyle(0xffd166, 1);
      g.fillCircle(ix, iy, 12);
      g.fillStyle(0x160c05, 1);
      g.fillRect(ix - 2, iy - 7, 4, 8);
      g.fillCircle(ix, iy + 5, 2.2);
    }

    // Crisp enemy HP bar (when damaged or boss)
    if (!f.isPlayer && f.alive && (f.hp < f.maxHp || f.kind === 'juggernaut')) {
      const bw = f.kind === 'juggernaut' ? 68 : 38;
      const bx = f.head.position.x - bw / 2;
      const by = f.head.position.y - 24 * sc;
      g.fillStyle(0x120a07, 0.9);
      g.fillRect(bx - 1, by - 1, bw + 2, 7);
      g.fillStyle(f.kind === 'juggernaut' ? 0xff3b30 : 0xf5b82e, 1);
      g.fillRect(bx, by, Math.max(0, (f.hp / f.maxHp) * bw), 5);
    }
  }

  private drawRotatedBox(
    g: Phaser.GameObjects.Graphics,
    cx: number,
    cy: number,
    w: number,
    h: number,
    angle: number,
    fill: number,
    stroke: number,
    alpha = 1,
  ): void {
    const hw = w / 2;
    const hh = h / 2;
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    const pts = [
      { x: cx + (-hw * c - -hh * s), y: cy + (-hw * s + -hh * c) },
      { x: cx + (hw * c - -hh * s), y: cy + (hw * s + -hh * c) },
      { x: cx + (hw * c - hh * s), y: cy + (hw * s + hh * c) },
      { x: cx + (-hw * c - hh * s), y: cy + (-hw * s + hh * c) },
    ];
    g.fillStyle(fill, alpha);
    g.beginPath();
    g.moveTo(pts[0]!.x, pts[0]!.y);
    g.lineTo(pts[1]!.x, pts[1]!.y);
    g.lineTo(pts[2]!.x, pts[2]!.y);
    g.lineTo(pts[3]!.x, pts[3]!.y);
    g.closePath();
    g.fillPath();
    g.lineStyle(2, stroke, alpha);
    g.strokePath();
  }
}
