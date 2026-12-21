import Phaser from 'phaser';
import type { AccessibilitySettings, GameLifecycle, PerfMonitor } from '@fds/arcade-sdk';
import {
  FIXED_DT,
  RING_FLOOR_Y,
  RING_LEFT,
  RING_RIGHT,
  VIEW_HEIGHT,
  VIEW_WIDTH,
} from './constants';
import {
  RagdollFighterEngine,
  type FightEvent,
  type FighterActor,
  type FightInput,
} from './fightingEngine';

export interface RagdollSceneDeps {
  getEngine: () => RagdollFighterEngine | null;
  getInput: () => FightInput;
  onPollShortcuts?: () => void;
  getAccessibility: () => AccessibilitySettings;
  lifecycle: GameLifecycle;
  perf: PerfMonitor;
  onEvents: (events: FightEvent[]) => void;
  onHudTick: (engine: RagdollFighterEngine) => void;
}

export class RagdollRampageScene extends Phaser.Scene {
  private readonly deps: RagdollSceneDeps;
  private stageBg?: Phaser.GameObjects.Image;
  private worldGfx!: Phaser.GameObjects.Graphics;
  private calloutPool: Phaser.GameObjects.Text[] = [];
  private bannerText!: Phaser.GameObjects.Text;
  private pulseT = 0;

  constructor(deps: RagdollSceneDeps) {
    super({ key: 'RagdollRampageScene' });
    this.deps = deps;
  }

  preload(): void {
    this.load.image('foundry-stage-bg', './stage-bg.jpg');
  }

  create(): void {
    if (this.textures.exists('foundry-stage-bg')) {
      this.stageBg = this.add
        .image(VIEW_WIDTH / 2, VIEW_HEIGHT / 2 - 20, 'foundry-stage-bg')
        .setDisplaySize(VIEW_WIDTH + 200, VIEW_HEIGHT + 120)
        .setDepth(0);
    }
    this.worldGfx = this.add.graphics().setDepth(10);

    for (let i = 0; i < 8; i++) {
      this.calloutPool.push(
        this.add
          .text(0, 0, '', {
            fontFamily: "'Black Ops One', Impact, sans-serif",
            fontSize: '24px',
            color: '#ffd166',
            stroke: '#120a07',
            strokeThickness: 6,
          })
          .setOrigin(0.5)
          .setDepth(30)
          .setVisible(false),
      );
    }

    this.bannerText = this.add
      .text(VIEW_WIDTH / 2, 165, '', {
        fontFamily: "'Black Ops One', Impact, sans-serif",
        fontSize: '42px',
        color: '#f5b82e',
        stroke: '#120906',
        strokeThickness: 8,
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(40)
      .setVisible(false);
  }

  clearEffects(): void {
    this.calloutPool.forEach((t) => t.setVisible(false));
    this.bannerText?.setVisible(false);
  }

  override update(_time: number, deltaMs: number): void {
    this.deps.perf.recordFrame(deltaMs);
    this.pulseT += Math.min(0.05, deltaMs / 1000);

    this.deps.onPollShortcuts?.();

    const eng = this.deps.getEngine();
    if (!eng) {
      this.worldGfx.clear();
      this.cameras.main.setZoom(1).centerOn(VIEW_WIDTH / 2, VIEW_HEIGHT / 2);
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

    // DYNAMIC FIGHTING-GAME CAMERA (Zooms in tight on the duel!)
    const cam = this.cameras.main;
    const shakeX = !a11y.reduceMotion && eng.shakeIntensity > 0.4 ? (Math.random() - 0.5) * eng.shakeIntensity * 1.4 : 0;
    const shakeY = !a11y.reduceMotion && eng.shakeIntensity > 0.4 ? (Math.random() - 0.5) * eng.shakeIntensity * 1.4 : 0;
    cam.setZoom(eng.camZoom);
    cam.centerOn(eng.camFocusX + shakeX, eng.camFocusY + shakeY);

    if (this.stageBg) {
      this.stageBg.setPosition(VIEW_WIDTH / 2 + (eng.camFocusX - VIEW_WIDTH / 2) * 0.28, VIEW_HEIGHT / 2 - 20);
    }

    this.renderArenaAndFighters(eng, a11y);
  }

  private renderArenaAndFighters(eng: RagdollFighterEngine, a11y: AccessibilitySettings): void {
    const g = this.worldGfx;
    g.clear();

    // Soft atmospheric vignette over far background so foreground fighters pop 100%
    g.fillStyle(0x140d09, 0.24);
    g.fillRect(-160, -100, VIEW_WIDTH + 320, VIEW_HEIGHT + 240);

    // Recessed dark foundry drop pits flanking the raised steel fighting ring (clean 3D depth!)
    g.fillStyle(0x0c0705, 0.88);
    g.fillRect(-200, RING_FLOOR_Y + 4, RING_LEFT + 200, 290);
    g.fillRect(RING_RIGHT, RING_FLOOR_Y + 4, 380, 290);
    // Warm molten furnace glow rising strictly from the pit abyss floor
    g.fillStyle(0xd94814, 0.42);
    g.fillRect(-200, RING_FLOOR_Y + 115, RING_LEFT + 200, 140);
    g.fillRect(RING_RIGHT, RING_FLOOR_Y + 115, 380, 140);

    // Focused Raised Steel Fighting Ring Deck!
    const deckW = RING_RIGHT - RING_LEFT;
    // Steel support underside
    g.fillStyle(0x1e1714, 1);
    g.fillRect(RING_LEFT, RING_FLOOR_Y, deckW, 200);
    // Welded deck plates & rim
    g.fillStyle(0x3a302b, 1);
    g.fillRect(RING_LEFT, RING_FLOOR_Y, deckW, 24);
    g.fillStyle(0x6b5b50, 1);
    g.fillRect(RING_LEFT, RING_FLOOR_Y, deckW, 6);
    // Center ring fight-zone emblem line
    g.fillStyle(0xf5b82e, 0.42);
    g.fillRect(VIEW_WIDTH / 2 - 2, RING_FLOOR_Y + 2, 4, 20);
    // Bold yellow/black Ring-Out hazard strips at BOTH cliff edges!
    for (const edgeX of [RING_LEFT, RING_RIGHT - 36]) {
      g.fillStyle(0xf5b82e, 1);
      g.fillRect(edgeX, RING_FLOOR_Y, 36, 12);
      g.fillStyle(0x140d09, 1);
      g.fillRect(edgeX + 9, RING_FLOOR_Y, 8, 12);
      g.fillRect(edgeX + 25, RING_FLOOR_Y, 8, 12);
    }
    g.lineStyle(3, 0x0d0806, 1);
    g.strokeRect(RING_LEFT, RING_FLOOR_Y, deckW, 24);

    // Interactive Corner Crates / Explosive Barrels
    for (const cr of eng.crates) {
      if (cr.destroyed) continue;
      const fill = cr.explosive ? 0xd93829 : 0x8f5b2e;
      const trim = cr.explosive ? 0xffd166 : 0x452811;
      if (cr.x >= RING_LEFT - 10 && cr.x <= RING_RIGHT + 10 && cr.y <= RING_FLOOR_Y) {
        g.fillStyle(0x090604, 0.45);
        g.fillEllipse(cr.x, RING_FLOOR_Y + 3, cr.w * 0.9, 12);
      }
      g.fillStyle(fill, 1);
      g.fillRoundedRect(cr.x - cr.w / 2, cr.y - cr.h / 2, cr.w, cr.h, 5);
      g.lineStyle(3, trim, 1);
      g.strokeRoundedRect(cr.x - cr.w / 2, cr.y - cr.h / 2, cr.w, cr.h, 5);
      if (cr.explosive) {
        g.fillStyle(0xffd166, 1);
        g.fillCircle(cr.x, cr.y, 8);
      } else {
        g.lineBetween(cr.x - cr.w / 2 + 5, cr.y - cr.h / 2 + 5, cr.x + cr.w / 2 - 5, cr.y + cr.h / 2 - 5);
      }
    }

    // HUGE, EXPRESSIVE, ARTICULATED FIGHTERS!
    this.drawFighter(g, eng.opponent, a11y);
    this.drawFighter(g, eng.player, a11y);

    // Bold Fighting Strike Motion Arcs!
    for (const arc of eng.strikeArcs) {
      const a = arc.life / arc.maxLife;
      const startA = arc.facing === 1 ? -1.1 : Math.PI - 1.1;
      const endA = arc.facing === 1 ? 0.95 : Math.PI + 0.95;
      g.lineStyle(arc.isKick ? 18 : 13, arc.color, a * 0.85);
      g.beginPath();
      g.arc(arc.x, arc.y, arc.radius, startA, endA, false);
      g.strokePath();
      g.lineStyle(4, 0xffffff, a);
      g.beginPath();
      g.arc(arc.x, arc.y, arc.radius + 5, startA + 0.15, endA - 0.15, false);
      g.strokePath();
    }

    // Impact Hitsparks, Block Shields & Parry Flashes!
    for (const fx of eng.hitFx) {
      const a = fx.life / fx.maxLife;
      const r = fx.radius * (1.25 - a * 0.3);
      if (fx.kind === 'block' || fx.kind === 'parry') {
        g.lineStyle(fx.kind === 'parry' ? 6 : 4, fx.color, a);
        g.strokeCircle(fx.x, fx.y, r);
        g.fillStyle(fx.color, a * 0.25);
        g.fillCircle(fx.x, fx.y, r * 0.85);
      } else if (fx.kind === 'dust') {
        g.fillStyle(fx.color, a * 0.55);
        g.fillEllipse(fx.x, fx.y, r * 1.6, r * 0.55);
      } else {
        // Classic Fighting-Game Jagged Hit Star!
        g.fillStyle(fx.color, a * 0.95);
        g.beginPath();
        const spikes = fx.kind === 'heavy' ? 10 : 7;
        for (let i = 0; i < spikes * 2; i++) {
          const ang = (i * Math.PI) / spikes;
          const rad = i % 2 === 0 ? r : r * 0.38;
          const px = fx.x + Math.cos(ang) * rad;
          const py = fx.y + Math.sin(ang) * rad;
          if (i === 0) g.moveTo(px, py);
          else g.lineTo(px, py);
        }
        g.closePath();
        g.fillPath();
      }
    }

    // Callouts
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
      txt.setAlpha(Math.min(1, c.life / (c.maxLife * 0.45)));
    });

    // Center Round Banner (`ROUND 1 — VS RUSTY`, `FIGHT!`, `K.O.!`, `RING OUT!`)
    const showBanner = eng.roundPhase === 'intro' || eng.roundPhase === 'round-over' || eng.phaseCountdown > 0;
    if (showBanner && eng.phaseBannerText) {
      this.bannerText.setVisible(true);
      this.bannerText.setText(eng.phaseBannerText);
    } else {
      this.bannerText.setVisible(false);
    }
  }

  /** Large (~145px tall!), articulated, high-contrast fighting-game character rig! */
  private drawFighter(g: Phaser.GameObjects.Graphics, f: FighterActor, a11y: AccessibilitySettings): void {
    const s = f.scale;
    const outline = a11y.highContrast ? 0xffffff : 0x110a07;
    const flash = f.hurtFlash > 0;
    const vest = flash ? 0xffffff : f.vestColor;
    const skin = flash ? 0xffffff : f.skinColor;
    const pants = 0x1f242d;

    // Grounded Contact Shadow
    if (f.x >= RING_LEFT - 12 && f.x <= RING_RIGHT + 12 && f.y <= RING_FLOOR_Y + 6) {
      const heightRatio = Math.max(0.25, 1 - Math.max(0, RING_FLOOR_Y - f.y) / 260);
      g.fillStyle(0x000000, 0.42 * heightRatio);
      g.fillEllipse(f.x, RING_FLOOR_Y + 4, 62 * s * heightRatio, 14 * heightRatio);
    }

    // Helper: transform local fighter coords (origin = hip center!) by ragdollAngle & facing!
    const pivotX = f.x;
    const pivotY = f.y - 62 * s;
    const cos = Math.cos(f.ragdollAngle);
    const sin = Math.sin(f.ragdollAngle);
    const pt = (lx: number, ly: number) => ({
      x: pivotX + (lx * f.facing * f.squashX * cos - ly * f.squashY * sin) * s,
      y: pivotY + (lx * f.facing * f.squashX * sin + ly * f.squashY * cos) * s,
    });

    // Compute expressive fighting poses for limbs!
    const isRag = f.move === 'ragdoll' || f.move === 'ko';
    const isBlock = f.move === 'block';
    const isPunch = f.move === 'punch-1' || f.move === 'punch-2' || f.move === 'punch-3';
    const isKick = f.move === 'kick';
    const isGrab = f.move === 'grab' || f.move === 'throw-hold';
    const isStun = f.move === 'hitstun';

    const stride = f.move === 'walk' ? Math.sin(f.walkCycle) * 20 : isRag ? Math.sin(f.limbFlail) * 24 : 0;
    const breathe = f.move === 'idle' ? Math.sin(this.pulseT * 5) * 2.5 : 0;

    // 1. Back Leg & Boot
    const hipB = pt(-9, 6);
    const kneeB = pt(-14 - stride * 0.5, 32);
    const footB = pt(-18 - stride, 60);
    this.drawLimbSeg(g, hipB, kneeB, 14 * s, pants, outline);
    this.drawLimbSeg(g, kneeB, footB, 13 * s, 0x332722, outline);

    // 2. Front Leg (Lunging Side Kick when kicking!)
    const hipF = pt(10, 6);
    const kneeF = isKick ? pt(42, -4) : pt(14 + stride * 0.5, 32);
    const footF = isKick ? pt(82, -10) : pt(18 + stride, 60);
    this.drawLimbSeg(g, hipF, kneeF, 14 * s, pants, outline);
    this.drawLimbSeg(g, kneeF, footF, 13 * s, isKick ? f.trimColor : 0x45352e, outline);

    // 3. Back Arm & Padded Fighting Glove
    const shB = pt(-12, -32 + breathe);
    const elB = isBlock ? pt(16, -24) : isPunch && f.move === 'punch-2' ? pt(32, -34) : pt(-20, -10);
    const handB = isBlock ? pt(22, -46) : f.move === 'punch-2' ? pt(74, -36) : isGrab ? pt(48, -32) : pt(4, -22);
    this.drawLimbSeg(g, shB, elB, 12 * s, skin, outline);
    this.drawLimbSeg(g, elB, handB, 11 * s, skin, outline);
    this.drawGlove(g, handB, 10 * s, f.gloveColor, outline);

    // 4. Muscular Painted Combat Torso & Shoulder Harness!
    const waist = pt(0, 6 + breathe);
    const chest = pt(isPunch ? 7 : isStun ? -8 : 2, -34 + breathe);
    this.drawLimbSeg(g, waist, chest, 34 * s, vest, outline);
    // Bold vertical chest trim stripe (makes Player Cobalt-Blue vs Opponent colors pop instantly!)
    g.lineStyle(5 * s, f.trimColor, 0.95);
    g.lineBetween(waist.x, waist.y, chest.x, chest.y);

    // 5. Expressive Head, Headband/Visor & Eyes!
    const head = pt(isPunch ? 9 : isStun ? -10 : 3, -60 + breathe);
    g.fillStyle(skin, 1);
    g.fillCircle(head.x, head.y, 19 * s);
    g.lineStyle(3, outline, 1);
    g.strokeCircle(head.x, head.y, 19 * s);
    // Signature Headband / Combat Helmet Trim
    g.fillStyle(f.trimColor, 1);
    g.fillRoundedRect(head.x - 19 * s, head.y - 13 * s, 38 * s, 9 * s, 3);
    // Eyes (facing opponent!)
    const eyeX = head.x + f.facing * 7 * s;
    g.fillStyle(0xffffff, 1);
    g.fillCircle(eyeX, head.y - 1 * s, 4.2 * s);
    g.fillStyle(0x120a07, 1);
    g.fillCircle(eyeX + f.facing * 1.5 * s, head.y - 1 * s, 2.2 * s);

    // 6. Front Arm & Padded Glove (Jab / Uppercut / Block / Grab!)
    const shF = pt(12, -32 + breathe);
    let elF = pt(20, -12 + breathe);
    let handF = pt(34, -26 + breathe);
    if (isBlock) {
      elF = pt(20, -18);
      handF = pt(28, -48);
    } else if (f.move === 'punch-1') {
      elF = pt(42, -34);
      handF = pt(78, -36);
    } else if (f.move === 'punch-3') {
      elF = pt(32, -46);
      handF = pt(46, -86); // Skyward Uppercut!
    } else if (isGrab) {
      elF = pt(36, -34);
      handF = pt(62, -36);
    } else if (isRag) {
      elF = pt(28, -22 + Math.cos(f.limbFlail) * 18);
      handF = pt(46, -12 + Math.sin(f.limbFlail) * 22);
    }
    this.drawLimbSeg(g, shF, elF, 12.5 * s, skin, outline);
    this.drawLimbSeg(g, elF, handF, 11.5 * s, skin, outline);
    this.drawGlove(g, handF, 11.5 * s, f.gloveColor, outline);

    // Golden Guard Shield Arc while Blocking!
    if (isBlock) {
      const shieldX = f.x + f.facing * 36 * s;
      const shieldY = f.y - 92 * s;
      const isParryWindow = f.blockHoldTime <= 0.19;
      g.lineStyle(5, isParryWindow ? 0x7ef9ff : 0xf5b82e, 0.92);
      g.beginPath();
      g.arc(shieldX, shieldY, 34 * s, f.facing === 1 ? -1.0 : Math.PI - 1.0, f.facing === 1 ? 1.0 : Math.PI + 1.0, false);
      g.strokePath();
    }

    // Stunned Stars spinning above head when hitstunned/guard-broken!
    if (isStun) {
      for (let i = 0; i < 3; i++) {
        const a = this.pulseT * 8 + (i * Math.PI * 2) / 3;
        g.fillStyle(0xffd166, 1);
        g.fillCircle(head.x + Math.cos(a) * 24 * s, head.y - 26 * s + Math.sin(a) * 6, 4);
      }
    }

    // Player "P1" subtle cyan indicator triangle overhead so player identity is 100% instant!
    if (f.isPlayer && f.move !== 'ko') {
      const py = head.y - 34 * s;
      g.fillStyle(0x38bdf8, 0.95);
      g.fillTriangle(head.x - 8, py - 9, head.x + 8, py - 9, head.x, py + 2);
    }
  }

  private drawLimbSeg(
    g: Phaser.GameObjects.Graphics,
    a: { x: number; y: number },
    b: { x: number; y: number },
    width: number,
    color: number,
    outline: number,
  ): void {
    g.lineStyle(width + 5, outline, 1);
    g.lineBetween(a.x, a.y, b.x, b.y);
    g.lineStyle(width, color, 1);
    g.lineBetween(a.x, a.y, b.x, b.y);
  }

  private drawGlove(
    g: Phaser.GameObjects.Graphics,
    pos: { x: number; y: number },
    radius: number,
    color: number,
    outline: number,
  ): void {
    g.fillStyle(color, 1);
    g.fillCircle(pos.x, pos.y, radius);
    g.lineStyle(2.5, outline, 1);
    g.strokeCircle(pos.x, pos.y, radius);
  }
}
