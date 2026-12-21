import Phaser from 'phaser';
import type { AccessibilitySettings, GameLifecycle, PerfMonitor } from '@fds/arcade-sdk';
import { COURSE_FINISH_X, FIXED_DT, VIEW_HEIGHT, VIEW_WIDTH } from './constants';
import {
  JungleSwingEngine,
  type JungleEvent,
  type JungleHazard,
  type JungleInput,
  type MonkeyState,
} from './swingEngine';

export interface JungleSceneDeps {
  getEngine: () => JungleSwingEngine | null;
  getInput: () => JungleInput;
  onPollShortcuts?: () => void;
  getAccessibility: () => AccessibilitySettings;
  lifecycle: GameLifecycle;
  perf: PerfMonitor;
  onEvents: (events: JungleEvent[]) => void;
  onHudTick: (engine: JungleSwingEngine) => void;
}

export class JungleSwingScene extends Phaser.Scene {
  private readonly deps: JungleSceneDeps;
  private bgTileA?: Phaser.GameObjects.Image;
  private bgTileB?: Phaser.GameObjects.Image;
  private parallaxGfx!: Phaser.GameObjects.Graphics;
  private worldGfx!: Phaser.GameObjects.Graphics;
  private calloutPool: Phaser.GameObjects.Text[] = [];
  private timeSec = 0;

  constructor(deps: JungleSceneDeps) {
    super({ key: 'JungleSwingScene' });
    this.deps = deps;
  }

  preload(): void {
    this.load.image('jungle-backdrop', './backdrop.jpg');
  }

  create(): void {
    // Seamless mirrored dual-scrolling painted tropical jungle canyon backdrop (ZERO vertical seam!)
    if (this.textures.exists('jungle-backdrop')) {
      this.bgTileA = this.add.image(0, 0, 'jungle-backdrop').setOrigin(0, 0).setDisplaySize(VIEW_WIDTH + 60, VIEW_HEIGHT).setDepth(0);
      this.bgTileB = this.add
        .image(VIEW_WIDTH + 60, 0, 'jungle-backdrop')
        .setOrigin(0, 0)
        .setDisplaySize(VIEW_WIDTH + 60, VIEW_HEIGHT)
        .setFlipX(true)
        .setDepth(0);
    }
    this.parallaxGfx = this.add.graphics().setDepth(4);
    this.worldGfx = this.add.graphics().setDepth(10);

    for (let i = 0; i < 8; i++) {
      this.calloutPool.push(
        this.add
          .text(0, 0, '', {
            fontFamily: "'Russo One', sans-serif",
            fontSize: '21px',
            color: '#ffd93d',
            stroke: '#162c18',
            strokeThickness: 5,
          })
          .setOrigin(0.5)
          .setDepth(30)
          .setVisible(false),
      );
    }
  }

  clearEffects(): void {
    this.calloutPool.forEach((t) => t.setVisible(false));
  }

  override update(_time: number, deltaMs: number): void {
    this.deps.perf.recordFrame(deltaMs);
    this.timeSec += Math.min(0.05, deltaMs / 1000);

    this.deps.onPollShortcuts?.();

    const eng = this.deps.getEngine();
    if (!eng) {
      this.parallaxGfx.clear();
      this.worldGfx.clear();
      return;
    }

    const a11y = this.deps.getAccessibility();
    if (this.deps.lifecycle.getState() === 'playing') {
      this.deps.lifecycle.stepFrame(deltaMs / 1000, () => {
        const inp = this.deps.getInput();
        const evs = eng.step(inp, FIXED_DT);
        if (evs.length > 0) this.deps.onEvents(evs);
      });
      this.deps.onHudTick(eng);
    }

    // Seamless mirrored parallax scrolling (2*bgW period -> A | mirrored B | A | mirrored B)
    const bgW = VIEW_WIDTH + 60;
    const cycle = bgW * 2;
    const raw = ((eng.cameraX * 0.16) % cycle + cycle) % cycle;
    if (this.bgTileA && this.bgTileB) {
      let ax = -raw;
      if (ax <= -bgW) ax += cycle;
      let bx = bgW - raw;
      if (bx <= -bgW) bx += cycle;
      this.bgTileA.setX(ax);
      this.bgTileB.setX(bx);
    }

    // Subtle impact shake
    if (!a11y.reduceMotion && eng.shakeTimer > 0) {
      this.cameras.main.setScroll((Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14);
    } else {
      this.cameras.main.setScroll(0, 0);
    }

    this.renderParallaxFloraAndWildlife(eng);
    this.renderWorld(eng);
  }

  private sx(wx: number, camX: number): number {
    return wx - camX;
  }

  private renderParallaxFloraAndWildlife(eng: JungleSwingEngine): void {
    const g = this.parallaxGfx;
    g.clear();

    // Warm golden diagonal canopy sunbeams (cleanly blended, zero flat dark columns!)
    for (let i = 0; i < 4; i++) {
      const rx = ((i * 300 - eng.cameraX * 0.2) % (VIEW_WIDTH + 340) + VIEW_WIDTH + 340) % (VIEW_WIDTH + 340) - 120;
      g.fillStyle(0xfff4b8, 0.09);
      g.beginPath();
      g.moveTo(rx, 0);
      g.lineTo(rx + 85, 0);
      g.lineTo(rx + 235, VIEW_HEIGHT);
      g.lineTo(rx + 125, VIEW_HEIGHT);
      g.closePath();
      g.fillPath();
    }

    // Crisp swaying upper canopy bough trim along the very top frame edge (leaves painted vista 100% open!)
    const span = 190;
    const shift = eng.cameraX * 0.48;
    const first = Math.floor(shift / span) - 1;
    for (let idx = first; idx <= first + 7; idx++) {
      const tx = idx * span - shift;
      const sway = Math.sin(this.timeSec * 1.6 + idx) * 4;
      g.fillStyle(0x134224, 0.92);
      g.fillEllipse(tx + 55 + sway, 4, 130, 34);
      g.fillStyle(0x25783a, 0.88);
      g.fillEllipse(tx + 125 + sway * 0.7, 6, 110, 26);
    }

    // Animated Scarlet Macaws gliding across the sunlit canyon!
    for (let b = 0; b < 2; b++) {
      const bx = VIEW_WIDTH + 80 - (((this.timeSec * (85 + b * 24) + b * 480) % (VIEW_WIDTH + 220)));
      const by = 82 + b * 54 + Math.sin(this.timeSec * 3.5 + b * 2) * 14;
      const wing = Math.sin(this.timeSec * 14 + b * 3) * 11;
      g.fillStyle(0xe63946, 0.92);
      g.fillEllipse(bx, by, 18, 8);
      g.lineStyle(3, 0xffd166, 0.95);
      g.lineBetween(bx - 2, by, bx + 10, by - wing);
      g.lineStyle(2.5, 0x2a9d8f, 0.92);
      g.lineBetween(bx - 6, by + 1, bx + 14, by + 3);
    }
  }

  private renderWorld(eng: JungleSwingEngine): void {
    const g = this.worldGfx;
    g.clear();
    const camX = eng.cameraX;

    // 1. Shimmering Waterfall River Rapids & Rising Spray Mist along gap bottoms (lets painted backdrop waterfalls shine!)
    for (const wf of eng.waterfalls) {
      const x = this.sx(wf.x, camX);
      if (x + wf.w < -80 || x > VIEW_WIDTH + 80) continue;
      // Sparkling turquoise rapids strip at canyon bottom
      g.fillStyle(0x0ea5e9, 0.55);
      g.fillRect(x, VIEW_HEIGHT - 28, wf.w, 32);
      // Rising white mist puffs & foam caps
      g.fillStyle(0xe0f7fa, 0.65);
      for (let m = 0; m < wf.w; m += 38) {
        const bob = Math.sin(this.timeSec * 4.5 + m * 0.2) * 5;
        g.fillCircle(x + m + 18, VIEW_HEIGHT - 12 + bob, 20);
      }
      g.fillStyle(0xffffff, 0.45);
      for (let m = 14; m < wf.w - 14; m += 56) {
        const lift = ((this.timeSec * 55 + m * 7) % 34);
        g.fillCircle(x + m, VIEW_HEIGHT - 16 - lift, 7 * (1 - lift / 36));
      }
    }

    // 2. Climbable Mossy Trunks
    for (const tr of eng.trunks) {
      const tx = this.sx(tr.x, camX);
      if (tx < -60 || tx > VIEW_WIDTH + 60) continue;
      g.fillStyle(0x5c3a21, 1);
      g.fillRoundedRect(tx - 16, tr.topY, 32, tr.bottomY - tr.topY + 20, 8);
      g.lineStyle(2.5, 0x2e1a0c, 1);
      g.strokeRoundedRect(tx - 16, tr.topY, 32, tr.bottomY - tr.topY + 20, 8);
      // Spiraling climbable vines around trunk
      g.lineStyle(4, 0x52d65c, 0.95);
      for (let cy = tr.topY + 14; cy < tr.bottomY; cy += 28) {
        g.lineBetween(tx - 15, cy, tx + 15, cy + 14);
      }
    }

    // 3. Textured Platforms (Mossy Earth Cliffs, Canopy Branches, Stone Ruins, Collapsing Limbs, Sun Temple!)
    for (const p of eng.platforms) {
      const px = this.sx(p.x, camX);
      if (px + p.w < -60 || px > VIEW_WIDTH + 60) continue;
      const rattleX = p.kind === 'collapsing' && p.collapseTimer > 0 && !p.collapsed ? Math.sin(this.timeSec * 55) * 4 : 0;
      const rx = px + rattleX;

      if (p.kind === 'earth') {
        // Rich dark loam earth cliff + carved rock strata + lush overhanging grass!
        g.fillStyle(0x4a2f1d, 1);
        g.fillRoundedRect(rx, p.y, p.w, p.h + 40, 12);
        g.fillStyle(0x3a2314, 0.7);
        for (let bx = 18; bx < p.w - 24; bx += 68) {
          g.fillRoundedRect(rx + bx, p.y + 34, 42, 22, 6);
        }
        // Thick vibrant moss & emerald grass lip
        g.fillStyle(0x2ea043, 1);
        g.fillRoundedRect(rx - 4, p.y - 4, p.w + 8, 22, 10);
        g.fillStyle(0x7ee76b, 0.9);
        g.fillRoundedRect(rx + 2, p.y - 4, p.w - 4, 8, 6);
        // Hanging grass tufts
        for (let gx = 12; gx < p.w - 12; gx += 32) {
          g.fillStyle(0x2ea043, 1);
          g.fillCircle(rx + gx, p.y + 18, 8);
        }
      } else if (p.kind === 'ruin-bridge' || p.kind === 'temple') {
        // Carved weathered Maya sandstone blocks + gold temple trim + hanging moss!
        const stoneBase = p.kind === 'temple' ? 0xc29b61 : 0x7c8276;
        const stoneTrim = p.kind === 'temple' ? 0xffd93d : 0xa3ab9c;
        g.fillStyle(stoneBase, 1);
        g.fillRoundedRect(rx, p.y, p.w, p.h + 30, 6);
        g.lineStyle(2, 0x3b3d37, 0.85);
        for (let sx = 0; sx < p.w; sx += 56) {
          g.strokeRect(rx + sx, p.y, Math.min(56, p.w - sx), 26);
        }
        g.fillStyle(stoneTrim, 1);
        g.fillRect(rx, p.y, p.w, 8);
        // Hanging vine moss patches
        g.fillStyle(0x3ab54a, 0.92);
        for (let mx = 22; mx < p.w - 22; mx += 78) {
          g.fillRoundedRect(rx + mx, p.y + 4, 24, 14, 5);
        }
      } else {
        // Canopy Branch OR Cracked Collapsing Branch!
        const bark = p.kind === 'collapsing' ? 0x8a5228 : 0x6b3e1e;
        g.fillStyle(bark, 1);
        g.fillRoundedRect(rx, p.y, p.w, p.h, 10);
        g.lineStyle(2.5, p.kind === 'collapsing' ? 0xffb703 : 0x2e1a0c, 1);
        g.strokeRoundedRect(rx, p.y, p.w, p.h, 10);
        // Leaf clusters on ends
        g.fillStyle(p.kind === 'collapsing' ? 0xf59e0b : 0x4ade80, 0.95);
        g.fillCircle(rx + 6, p.y + 6, 13);
        g.fillCircle(rx + p.w - 6, p.y + 6, 13);
      }
    }

    // Sun Temple Finish Arch at COURSE_FINISH_X!
    const fx = this.sx(COURSE_FINISH_X, camX);
    if (fx > -160 && fx < VIEW_WIDTH + 160) {
      g.fillStyle(0xd4a353, 1);
      g.fillRect(fx - 46, 220, 26, 195);
      g.fillRect(fx + 20, 220, 26, 195);
      g.fillRoundedRect(fx - 64, 196, 128, 34, 8);
      g.fillStyle(0xffd93d, 0.95);
      g.fillCircle(fx, 212, 16);
      g.lineStyle(3, 0x4a2f0f, 1);
      g.strokeRoundedRect(fx - 64, 196, 128, 34, 8);
    }

    // 4. Springy Bouncy Palm Fronds!
    for (const fr of eng.fronds) {
      const fx2 = this.sx(fr.x, camX);
      if (fx2 < -70 || fx2 > VIEW_WIDTH + 70) continue;
      const bounceLift = fr.springAnim * 16;
      g.lineStyle(6, 0x3b2314, 1);
      g.lineBetween(fx2, fr.y + 4, fx2, fr.y - 10 - bounceLift);
      g.fillStyle(0x84f542, 1);
      g.fillEllipse(fx2, fr.y - 14 - bounceLift, fr.w + fr.springAnim * 10, 18 - fr.springAnim * 4);
      g.lineStyle(2.5, 0x1b4d1f, 1);
      g.strokeEllipse(fx2, fr.y - 14 - bounceLift, fr.w + fr.springAnim * 10, 18 - fr.springAnim * 4);
      // Upward launch chevrons
      g.lineStyle(3, 0xffd93d, 0.85);
      g.lineBetween(fx2 - 9, fr.y - 28 - bounceLift, fx2, fr.y - 37 - bounceLift);
      g.lineBetween(fx2, fr.y - 37 - bounceLift, fx2 + 9, fr.y - 28 - bounceLift);
    }

    // 5. SWINGING LEAFY JUNGLE VINES (Multi-segment organic curve + glowing grab handle!)
    for (const v of eng.vines) {
      const ax = this.sx(v.ax, camX);
      if (ax < -280 || ax > VIEW_WIDTH + 280) continue;
      const tipX = ax + Math.sin(v.angle) * v.length;
      const tipY = v.ay + Math.cos(v.angle) * v.length;
      const isActive = eng.monkey.attachedVineId === v.id;

      // Canopy branch anchor knob
      g.fillStyle(0x4a2f1d, 1);
      g.fillCircle(ax, v.ay, 10);
      g.fillStyle(0x2ea043, 1);
      g.fillCircle(ax - 12, v.ay + 2, 14);
      g.fillCircle(ax + 12, v.ay + 2, 14);

      // Thick shaded vine rope + curled leaf accents along its length
      g.lineStyle(8, 0x195e2c, 1);
      g.lineBetween(ax, v.ay, tipX, tipY);
      g.lineStyle(4, isActive ? 0x9cf56e : 0x5cd65c, 1);
      g.lineBetween(ax, v.ay, tipX, tipY);

      for (let s = 0.25; s <= 0.88; s += 0.2) {
        const lx = ax + Math.sin(v.angle) * (v.length * s);
        const ly = v.ay + Math.cos(v.angle) * (v.length * s);
        const side = Math.round(s * 10) % 2 === 0 ? 1 : -1;
        g.fillStyle(0x6ee755, 0.95);
        g.fillEllipse(lx + side * 9, ly, 12, 6);
      }

      // Bright golden-leaf grab ring near lower handle so vines read instantaneously!
      const gx = ax + Math.sin(v.angle) * (v.length * 0.84);
      const gy = v.ay + Math.cos(v.angle) * (v.length * 0.84);
      g.lineStyle(2.5, isActive ? 0xffd93d : 0xfff07c, isActive ? 0.95 : 0.65);
      g.strokeCircle(gx, gy, isActive ? 14 : 11 + Math.sin(this.timeSec * 6) * 2);
    }

    // 6. Live Release Trajectory Guide Dots while Swinging!
    if (eng.monkey.state === 'swing') {
      const arc = eng.computeReleaseArc();
      arc.forEach((pt, i) => {
        const alpha = 0.85 - i * 0.11;
        g.fillStyle(0xffd93d, alpha);
        g.fillCircle(this.sx(pt.x, camX), pt.y, 6 - i * 0.5);
      });
    }

    // 7. Glowing Curved Golden Bananas!
    for (const b of eng.bananas) {
      if (b.collected) continue;
      const bx = this.sx(b.x, camX);
      if (bx < -40 || bx > VIEW_WIDTH + 40) continue;
      const by = b.y + Math.sin(this.timeSec * 5 + b.bobPhase) * 5;
      if (b.goldenBunch) {
        g.fillStyle(0xfff07c, 0.28);
        g.fillCircle(bx, by, 22 + Math.sin(this.timeSec * 8) * 3);
      }
      this.drawBanana(g, bx, by, b.goldenBunch ? 1.3 : 1.0);
    }

    // 8. Jungle Hazards (Overhead Mossy Logs, Charging Boars, River Crocs, Swooping Hornbills!)
    for (const hz of eng.hazards) {
      const hx = this.sx(hz.x, camX);
      if (hx < -90 || hx > VIEW_WIDTH + 90) continue;
      this.drawHazard(g, hz, hx);
    }

    // 9. Expressive Animated Bandana Monkey!
    this.drawMonkey(g, eng.monkey, this.sx(eng.monkey.x, camX));

    // 10. Leaf & Sparkle Particles
    for (const pt of eng.particles) {
      const a = pt.life / pt.maxLife;
      g.fillStyle(pt.color, a);
      g.fillEllipse(this.sx(pt.x, camX), pt.y, pt.size * 1.4, pt.size);
    }

    // 11. Floating Callouts
    this.calloutPool.forEach((txt, idx) => {
      const c = eng.callouts[idx];
      if (!c) {
        txt.setVisible(false);
        return;
      }
      txt.setVisible(true);
      txt.setText(c.text);
      txt.setColor(c.color);
      txt.setPosition(Math.max(90, Math.min(VIEW_WIDTH - 90, this.sx(c.x, camX))), Math.max(80, c.y));
      txt.setAlpha(Math.min(1, c.life / (c.maxLife * 0.45)));
    });
  }

  private drawBanana(g: Phaser.GameObjects.Graphics, x: number, y: number, sc: number): void {
    g.fillStyle(0xffd93d, 1);
    g.beginPath();
    g.arc(x - 2 * sc, y - 2 * sc, 11 * sc, 0.2, 2.35, false);
    g.arc(x - 5 * sc, y - 5 * sc, 9 * sc, 2.25, 0.25, true);
    g.closePath();
    g.fillPath();
    g.lineStyle(2, 0x6b3b09, 1);
    g.strokePath();
    // Stem tip
    g.fillStyle(0x4a2f0f, 1);
    g.fillCircle(x + 6 * sc, y - 4 * sc, 2.5 * sc);
  }

  private drawHazard(g: Phaser.GameObjects.Graphics, hz: JungleHazard, hx: number): void {
    const hy = hz.y;
    if (hz.kind === 'log-overhead') {
      // Low hanging mossy log suspended by braided jungle vines (accurate hitbox silhouette + clear slide-under cue!)
      g.lineStyle(4, 0x3b6e22, 0.95);
      g.lineBetween(hx - hz.w * 0.3, 0, hx - hz.w * 0.28, hy - hz.h / 2 + 2);
      g.lineBetween(hx + hz.w * 0.3, 0, hx + hz.w * 0.28, hy - hz.h / 2 + 2);
      g.fillStyle(0x61381c, 1);
      g.fillRoundedRect(hx - hz.w / 2, hy - hz.h / 2, hz.w, hz.h, 10);
      g.lineStyle(2.5, 0x241307, 1);
      g.strokeRoundedRect(hx - hz.w / 2, hy - hz.h / 2, hz.w, hz.h, 10);
      // Warning thorns & bright red/gold downward slide-under cue underneath
      g.fillStyle(0xef4444, 1);
      g.fillCircle(hx - 16, hy + hz.h / 2 - 4, 5);
      g.fillCircle(hx + 16, hy + hz.h / 2 - 4, 5);
      g.lineStyle(2.5, 0xffd93d, 0.85);
      g.lineBetween(hx - 8, hy + hz.h / 2 + 8, hx, hy + hz.h / 2 + 15);
      g.lineBetween(hx + 8, hy + hz.h / 2 + 8, hx, hy + hz.h / 2 + 15);
    } else if (hz.kind === 'boar') {
      // Spiky Jungle Boar with gleaming white tusks!
      const dir = Math.cos(hz.phase) >= 0 ? 1 : -1;
      g.fillStyle(0x52362a, 1);
      g.fillEllipse(hx, hy, hz.w, hz.h);
      g.lineStyle(2.5, 0x1f120d, 1);
      g.strokeEllipse(hx, hy, hz.w, hz.h);
      // Bristle ridge
      g.fillStyle(0xd94829, 1);
      g.fillTriangle(hx - 12, hy - 14, hx, hy - 25, hx + 12, hy - 14);
      // White tusk + angry yellow eye
      g.fillStyle(0xfff9e6, 1);
      g.fillTriangle(hx + dir * 18, hy + 4, hx + dir * 28, hy - 5, hx + dir * 21, hy + 10);
      g.fillStyle(0xffd93d, 1);
      g.fillCircle(hx + dir * 12, hy - 4, 3.5);
    } else if (hz.kind === 'croc') {
      // Snapping Emerald River Crocodile!
      g.fillStyle(0x1f6e38, 1);
      g.fillRoundedRect(hx - 40, hy - 14, 80, 26, 10);
      g.fillStyle(0x4ade80, 1);
      for (let s = -24; s <= 18; s += 14) g.fillTriangle(hx + s, hy - 14, hx + s + 6, hy - 22, hx + s + 12, hy - 14);
      // Teeth + yellow croc eyes
      g.fillStyle(0xffffff, 1);
      g.fillTriangle(hx - 30, hy - 2, hx - 25, hy + 7, hx - 20, hy - 2);
      g.fillStyle(0xffd93d, 1);
      g.fillCircle(hx - 14, hy - 12, 4);
    } else {
      // Swooping Jungle Hornbill!
      const wing = Math.sin(this.timeSec * 16) * 14;
      g.fillStyle(0x1e293b, 1);
      g.fillEllipse(hx, hy, 34, 18);
      g.fillStyle(0xff8c24, 1);
      g.fillTriangle(hx - 16, hy - 4, hx - 34, hy + 2, hx - 16, hy + 7);
      g.lineStyle(5, 0xfef08a, 1);
      g.lineBetween(hx - 4, hy, hx + 12, hy - 10 - wing);
      g.fillStyle(0xffffff, 1);
      g.fillCircle(hx - 10, hy - 3, 3);
    }
  }

  private drawMonkey(g: Phaser.GameObjects.Graphics, m: MonkeyState, mx: number): void {
    const my = m.y;
    const isSlide = m.state === 'slide';
    const isSwing = m.state === 'swing';
    const furDark = 0x5c3014;
    const furMain = 0x8b4c22;
    const bellyTan = 0xe8b982;
    const outline = 0x241106;

    const bodyY = isSlide ? my - 13 : my - 26;
    const headX = isSlide ? mx + 14 : mx + 4;
    const headY = isSlide ? my - 16 : my - 46;

    // 1. Curling Prehensile Tail (animated wave!)
    const tw = Math.sin(m.tailPhase) * 9;
    g.lineStyle(5.5, furDark, 1);
    g.lineBetween(mx - 10, bodyY + 4, mx - 24, bodyY - 2 + tw);
    g.lineBetween(mx - 24, bodyY - 2 + tw, mx - 30, bodyY - 14 + tw * 0.6);

    // 2. Back & Front Articulated Striding / Kicking Legs!
    const legStride = m.state === 'run' || m.state === 'climb' ? Math.sin(m.runCycle) * 12 : isSwing ? Math.sin(m.tailPhase) * 8 + 8 : 6;
    g.lineStyle(7, furDark, 1);
    g.lineBetween(mx - 4, bodyY + 8, mx - 6 - legStride, isSlide ? my - 5 : my - 2);
    g.lineStyle(7, furMain, 1);
    g.lineBetween(mx + 4, bodyY + 8, mx + 6 + legStride, isSlide ? my - 5 : my - 2);

    // 3. Torso + Tan Belly (squash & stretch!)
    const bw = (isSlide ? 32 : 24) * m.squashX;
    const bh = (isSlide ? 18 : 28) * m.squashY;
    g.fillStyle(furMain, 1);
    g.fillEllipse(mx, bodyY, bw, bh);
    g.lineStyle(2.5, outline, 1);
    g.strokeEllipse(mx, bodyY, bw, bh);
    g.fillStyle(bellyTan, 1);
    g.fillEllipse(mx + 3, bodyY + 1, bw * 0.56, bh * 0.62);

    // 4. Outstretched Swinging Arms OR Pumping Running Arms!
    if (isSwing) {
      g.lineStyle(6.5, furMain, 1);
      g.lineBetween(mx - 5, bodyY - 8, mx - 4, my - 26 - 24);
      g.lineBetween(mx + 6, bodyY - 8, mx + 4, my - 26 - 24);
    } else {
      const armSwing = m.state === 'run' ? Math.cos(m.runCycle) * 11 : -10;
      g.lineStyle(6, furMain, 1);
      g.lineBetween(mx + 4, bodyY - 6, mx + 12 + armSwing, bodyY + 2 - Math.abs(armSwing) * 0.4);
    }

    // 5. Expressive Monkey Head, Ears, Snout & Eyes!
    // Ears
    g.fillStyle(furMain, 1);
    g.fillCircle(headX - 13, headY - 2, 6);
    g.fillCircle(headX + 12, headY - 2, 6);
    g.fillStyle(bellyTan, 1);
    g.fillCircle(headX - 13, headY - 2, 3.2);
    g.fillCircle(headX + 12, headY - 2, 3.2);

    // Cranium + Face mask
    g.fillStyle(furMain, 1);
    g.fillCircle(headX, headY, 14.5);
    g.lineStyle(2.5, outline, 1);
    g.strokeCircle(headX, headY, 14.5);
    g.fillStyle(bellyTan, 1);
    g.fillEllipse(headX + 4, headY + 4, 18, 12);

    // Bright Crimson-and-Gold Explorer Bandana + Fluttering Cloth Tails!
    const wave = Math.sin(m.bandanaWave) * 5;
    g.lineStyle(4.5, 0xe63946, 1);
    g.lineBetween(headX - 12, headY - 7, headX - 28, headY - 9 + wave);
    g.lineStyle(3.5, 0xffd93d, 1);
    g.lineBetween(headX - 12, headY - 5, headX - 24, headY - 2 - wave * 0.7);
    g.fillStyle(0xe63946, 1);
    g.fillRoundedRect(headX - 14, headY - 12, 27, 7, 3);
    g.fillStyle(0xffd93d, 1);
    g.fillRect(headX - 12, headY - 10, 23, 2);

    // Joyful Bright Eyes + Grin!
    g.fillStyle(0xffffff, 1);
    g.fillCircle(headX + 2, headY - 2, 4);
    g.fillCircle(headX + 9, headY - 2, 4);
    g.fillStyle(0x160c05, 1);
    g.fillCircle(headX + 3.5, headY - 2, 2.1);
    g.fillCircle(headX + 10.5, headY - 2, 2.1);
    // Smile
    g.lineStyle(2, 0x3b1b0a, 1);
    g.beginPath();
    g.arc(headX + 6, headY + 3, 5, 0.2, Math.PI - 0.3, false);
    g.strokePath();
  }
}
