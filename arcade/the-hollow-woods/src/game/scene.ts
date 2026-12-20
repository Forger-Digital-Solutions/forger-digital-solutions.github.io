import Phaser from 'phaser';
import type { AccessibilitySettings, GameLifecycle, PerfMonitor } from '@fds/arcade-sdk';
import {
  CABIN_X,
  CABIN_Y,
  FIXED_DT,
  THREAT_SPECS,
  VIEW_HEIGHT,
  VIEW_WIDTH,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from './constants';
import { HollowSurvivalEngine, type HollowEvent, type HollowInput } from './survivalEngine';

export interface HollowSceneDeps {
  getEngine: () => HollowSurvivalEngine | null;
  getInput: () => HollowInput;
  getAccessibility: () => AccessibilitySettings;
  lifecycle: GameLifecycle;
  perf: PerfMonitor;
  onEvents: (events: HollowEvent[]) => void;
  onHudTick: (engine: HollowSurvivalEngine) => void;
}

const LIGHT_W = 480;
const LIGHT_H = 300;
const LIGHT_SCALE_X = LIGHT_W / VIEW_WIDTH;
const LIGHT_SCALE_Y = LIGHT_H / VIEW_HEIGHT;

export class HollowWoodsScene extends Phaser.Scene {
  private readonly deps: HollowSceneDeps;
  private worldGfx!: Phaser.GameObjects.Graphics;
  private overlayGfx!: Phaser.GameObjects.Graphics;
  private lightCanvasTex!: Phaser.Textures.CanvasTexture;
  private lightImage!: Phaser.GameObjects.Image;
  private promptText!: Phaser.GameObjects.Text;
  private toastPool: Phaser.GameObjects.Text[] = [];
  private signTexts: Phaser.GameObjects.Text[] = [];
  private camX = CABIN_X - VIEW_WIDTH * 0.5;
  private camY = CABIN_Y - VIEW_HEIGHT * 0.5;
  private pulseT = 0;

  constructor(deps: HollowSceneDeps) {
    super({ key: 'HollowWoodsScene' });
    this.deps = deps;
  }

  create(): void {
    this.worldGfx = this.add.graphics().setDepth(10);

    // Offscreen half-res wall-occluded lightmap (60 FPS WebGL & Canvas2D!)
    if (this.textures.exists('hw-lightmap')) this.textures.remove('hw-lightmap');
    this.lightCanvasTex = this.textures.createCanvas('hw-lightmap', LIGHT_W, LIGHT_H)!;
    this.lightImage = this.add
      .image(VIEW_WIDTH / 2, VIEW_HEIGHT / 2, 'hw-lightmap')
      .setDisplaySize(VIEW_WIDTH, VIEW_HEIGHT)
      .setDepth(25);

    this.overlayGfx = this.add.graphics().setDepth(30);

    this.promptText = this.add
      .text(0, 0, '', {
        fontFamily: "'Special Elite', monospace",
        fontSize: '14px',
        color: '#f6e7c8',
        backgroundColor: 'rgba(10, 14, 12, 0.88)',
        padding: { left: 8, right: 8, top: 4, bottom: 4 },
      })
      .setOrigin(0.5)
      .setDepth(40)
      .setVisible(false);

    for (let i = 0; i < 8; i++) {
      this.toastPool.push(
        this.add
          .text(0, 0, '', {
            fontFamily: "'Special Elite', monospace",
            fontSize: '15px',
            color: '#f0c97e',
            stroke: '#060908',
            strokeThickness: 4,
          })
          .setOrigin(0.5)
          .setDepth(42)
          .setVisible(false),
      );
    }

    // Landmark sign labels positioned in screen-space each frame (cleanly spaced clear of pickups & HUD!)
    const labels = ['← SAWMILL', '↑ WATCHTOWER', '→ ROOT CHAPEL'];
    for (const lbl of labels) {
      this.signTexts.push(
        this.add
          .text(0, 0, lbl, {
            fontFamily: "'Special Elite', monospace",
            fontSize: '12px',
            color: '#d4c3a2',
            stroke: '#060908',
            strokeThickness: 3,
          })
          .setOrigin(0.5)
          .setDepth(20)
          .setVisible(false),
      );
    }
  }

  override update(_time: number, deltaMs: number): void {
    this.deps.perf.recordFrame(deltaMs);
    this.pulseT += Math.min(0.05, deltaMs / 1000);

    const eng = this.deps.getEngine();
    if (!eng) {
      this.worldGfx.clear();
      this.worldGfx.fillStyle(0x060908, 1).fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
      this.lightImage.setVisible(false);
      this.promptText.setVisible(false);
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

    // Smooth camera follow clamped cleanly to valley bounds
    const targetCamX = Math.max(0, Math.min(WORLD_WIDTH - VIEW_WIDTH, eng.playerX - VIEW_WIDTH * 0.5));
    const targetCamY = Math.max(0, Math.min(WORLD_HEIGHT - VIEW_HEIGHT, eng.playerY - VIEW_HEIGHT * 0.5));
    this.camX += (targetCamX - this.camX) * 0.22;
    this.camY += (targetCamY - this.camY) * 0.22;

    this.renderWorld(eng, a11y);
    this.renderRaycastLightmap(eng, a11y);
    this.renderOverlayAndPrompts(eng);
  }

  private sx(wx: number): number {
    return wx - this.camX;
  }

  private sy(wy: number): number {
    return wy - this.camY;
  }

  private renderWorld(eng: HollowSurvivalEngine, a11y: AccessibilitySettings): void {
    const g = this.worldGfx;
    g.clear();

    // Forest floor moss base
    g.fillStyle(eng.phase === 'day' ? 0x16221b : 0x0c1410, 1);
    g.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);

    // Subtle mossy grass grid flecks
    g.fillStyle(0x1f3026, 0.45);
    const gx0 = Math.floor(this.camX / 80) * 80;
    const gy0 = Math.floor(this.camY / 80) * 80;
    for (let x = gx0; x <= this.camX + VIEW_WIDTH + 80; x += 80) {
      for (let y = gy0; y <= this.camY + VIEW_HEIGHT + 80; y += 80) {
        g.fillCircle(this.sx(x + ((y * 13) % 35)), this.sy(y + ((x * 7) % 35)), 3);
      }
    }

    // Winding Dirt Footpaths connecting Homestead to all 3 Landmarks!
    g.lineStyle(32, 0x2b251c, 0.92);
    for (const path of eng.trails) {
      g.beginPath();
      g.moveTo(this.sx(path[0]!.x), this.sy(path[0]!.y));
      for (let i = 1; i < path.length; i++) g.lineTo(this.sx(path[i]!.x), this.sy(path[i]!.y));
      g.strokePath();
    }
    g.lineStyle(18, 0x3b3225, 0.65);
    for (const path of eng.trails) {
      g.beginPath();
      g.moveTo(this.sx(path[0]!.x), this.sy(path[0]!.y));
      for (let i = 1; i < path.length; i++) g.lineTo(this.sx(path[i]!.x), this.sy(path[i]!.y));
      g.strokePath();
    }

    // Landmark Clearings (stone / sawdust / ruin floors)
    for (const lm of eng.landmarks) {
      const lx = this.sx(lm.x);
      const ly = this.sy(lm.y);
      g.fillStyle(lm.id === 'sawmill' ? 0x362b1f : lm.id === 'watchtower' ? 0x2a2f2b : 0x2b2b31, 0.85);
      g.fillCircle(lx, ly, lm.radius * 0.72);
      g.lineStyle(2, 0x5c5346, 0.4);
      g.strokeCircle(lx, ly, lm.radius * 0.72);
    }

    // ENTERABLE WATCHMAN'S HOMESTEAD CABIN FLOOR (Planked Timber Interior!)
    const cab = eng.cabinRect;
    g.fillStyle(0x3a2a1e, 1);
    g.fillRect(this.sx(cab.x), this.sy(cab.y), cab.w, cab.h);
    g.lineStyle(1, 0x261a12, 0.65);
    for (let py = cab.y + 18; py < cab.y + cab.h; py += 16) {
      g.lineBetween(this.sx(cab.x), this.sy(py), this.sx(cab.x + cab.w), this.sy(py));
    }

    // Cabin Interior Wood Stove (flickering amber ember!)
    const stx = this.sx(eng.stovePos.x);
    const sty = this.sy(eng.stovePos.y);
    g.fillStyle(0x222021, 1);
    g.fillRoundedRect(stx - 18, sty - 16, 36, 32, 4);
    g.lineStyle(2, 0x5a5049, 1);
    g.strokeRoundedRect(stx - 18, sty - 16, 36, 32, 4);
    if (eng.stoveFuel > 2) {
      const flick = 0.75 + Math.sin(this.pulseT * 11) * 0.2;
      g.fillStyle(0xe87b2e, flick);
      g.fillCircle(stx, sty, 8 + (eng.stoveFuel / 100) * 4);
    }

    // Cabin Interior Radio Console (3 Fuse LEDs!)
    const rx = this.sx(eng.radioPos.x);
    const ry = this.sy(eng.radioPos.y);
    g.fillStyle(0x24302c, 1);
    g.fillRoundedRect(rx - 22, ry - 15, 44, 30, 3);
    g.lineStyle(2, eng.phase === 'broadcast' ? 0x7ef0a8 : 0x5f736b, 1);
    g.strokeRoundedRect(rx - 22, ry - 15, 44, 30, 3);
    for (let i = 0; i < 3; i++) {
      const lit = i < eng.fusesInstalled;
      g.fillStyle(lit ? 0x7ef0a8 : 0x3b2525, 1);
      g.fillCircle(rx - 10 + i * 10, ry, 3.5);
    }

    // Solid Cabin & Ruin Walls
    for (const w of eng.staticWalls) {
      g.fillStyle(0x1f1712, 1);
      g.fillRect(this.sx(w.x), this.sy(w.y), w.w, w.h);
      g.lineStyle(2, a11y.highContrast ? 0xe7dbc2 : 0x5c4738, 0.9);
      g.strokeRect(this.sx(w.x), this.sy(w.y), w.w, w.h);
    }

    // Closeable Timber Doors
    for (const d of eng.doors) {
      const dx = this.sx(d.x);
      const dy = this.sy(d.y);
      if (d.closed) {
        g.fillStyle(0x6e472b, 1);
        g.fillRect(dx, dy, d.w, d.h);
        g.lineStyle(2, 0xd4a373, 1);
        g.strokeRect(dx, dy, d.w, d.h);
      } else {
        // Swung-open door leaf!
        g.fillStyle(0x5c3b22, 0.9);
        g.fillRect(dx, dy - 38, 10, 42);
      }
    }

    // Boardable Cabin Windows (visibly shows 0..3 nailed planks + rattles when clawed!)
    for (const w of eng.windows) {
      const shake = w.rattleTimer > 0 ? Math.sin(this.pulseT * 50) * 3 : 0;
      const wx = this.sx(w.x) + shake;
      const wy = this.sy(w.y);
      g.fillStyle(w.boards > 0 ? 0x1b2628 : 0x090d0e, 0.9);
      g.fillRect(wx, wy, w.w, w.h);
      for (let b = 0; b < w.boards; b++) {
        g.fillStyle(0xb58454, 1);
        g.fillRect(wx - 2, wy + 8 + b * 17, w.w + 4, 8);
        g.lineStyle(1, 0x2b1d12, 1);
        g.strokeRect(wx - 2, wy + 8 + b * 17, w.w + 4, 8);
      }
      if (w.boards === 0) {
        g.lineStyle(2, 0xbf3b3b, 0.85);
        g.strokeRect(wx, wy, w.w, w.h);
      }
    }

    // Placed Bear Traps
    for (const tr of eng.bearTraps) {
      const tx = this.sx(tr.x);
      const ty = this.sy(tr.y);
      g.lineStyle(3, tr.armed ? 0xcbd5e1 : 0x6b7280, 1);
      g.strokeCircle(tx, ty, tr.armed ? 13 : 8);
      if (tr.armed) {
        g.fillStyle(0xf0c97e, 0.9);
        g.fillCircle(tx, ty, 3.5);
      }
    }

    // Pickups (Auto-pickup Wood/Oil/Flare/Medkit + Glowing Emerald Signal Fuses!)
    for (const p of eng.pickups) {
      if (p.collected) continue;
      const px = this.sx(p.x);
      const py = this.sy(p.y);
      if (p.kind === 'fuse') {
        const pulse = 13 + Math.sin(this.pulseT * 6) * 3;
        g.fillStyle(0x7ef0a8, 0.25);
        g.fillCircle(px, py, pulse);
        g.fillStyle(0x7ef0a8, 1);
        g.fillRoundedRect(px - 6, py - 10, 12, 20, 3);
        g.lineStyle(2, 0x060908, 1);
        g.strokeRoundedRect(px - 6, py - 10, 12, 20, 3);
      } else if (p.kind === 'wood') {
        g.fillStyle(0xb58454, 1);
        g.fillRect(px - 10, py - 4, 20, 8);
        g.lineStyle(1.5, 0x3b2615, 1);
        g.strokeRect(px - 10, py - 4, 20, 8);
      } else if (p.kind === 'oil') {
        g.fillStyle(0xf0c97e, 1);
        g.fillRoundedRect(px - 7, py - 9, 14, 18, 2);
      } else if (p.kind === 'flare') {
        g.fillStyle(0xff595e, 1);
        g.fillRect(px - 4, py - 10, 8, 20);
      } else if (p.kind === 'medkit') {
        g.fillStyle(0xf8fafc, 1);
        g.fillRoundedRect(px - 9, py - 8, 18, 16, 2);
        g.fillStyle(0xd93829, 1);
        g.fillRect(px - 2, py - 5, 4, 10);
        g.fillRect(px - 5, py - 2, 10, 4);
      }
    }

    // Physical Clues (aged parchment papers with soft glow)
    for (const c of eng.clues) {
      const cx = this.sx(c.x);
      const cy = this.sy(c.y);
      g.fillStyle(c.discovered ? 0x6c685e : 0xe7dbc2, 0.95);
      g.fillRect(cx - 8, cy - 10, 16, 20);
      if (!c.discovered) {
        g.lineStyle(2, 0xf0c97e, 0.65 + Math.sin(this.pulseT * 5) * 0.25);
        g.strokeCircle(cx, cy, 16);
      }
    }

    // Active Burning Flares
    for (const fl of eng.flares) {
      const fx = this.sx(fl.x);
      const fy = this.sy(fl.y);
      g.fillStyle(0xff4d4d, 0.32);
      g.fillCircle(fx, fy, 42 + Math.sin(this.pulseT * 18) * 6);
      g.fillStyle(0xffc2b4, 1);
      g.fillCircle(fx, fy, 6);
    }

    // The Pale Stalker (rendered beneath lightmap so shadows conceal it cleanly!)
    const st = eng.stalker;
    if (eng.phase !== 'day' && st.visibleAlpha > 0.04) {
      const ex = this.sx(st.x);
      const ey = this.sy(st.y);
      const spec = THREAT_SPECS[eng.threat];
      g.fillStyle(spec.silhouetteColor, st.visibleAlpha * 0.95);
      g.fillEllipse(ex, ey, 32, 46);
      // Long spidery arms
      g.lineStyle(4, spec.silhouetteColor, st.visibleAlpha);
      g.lineBetween(ex - 12, ey - 4, ex - 26, ey + 14);
      g.lineBetween(ex + 12, ey - 4, ex + 26, ey + 14);
      // Glowing eyes
      g.fillStyle(st.stunTimer > 0 ? 0xffd166 : spec.eyeColor, st.visibleAlpha);
      g.fillCircle(ex - 5, ey - 8, 3);
      g.fillCircle(ex + 5, ey - 8, 3);
      // Sear meter arc when hit by player's flashlight!
      if (st.searMeter > 0.05) {
        g.lineStyle(3, 0xd8f8ff, 0.9);
        g.beginPath();
        g.arc(ex, ey, 26, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * st.searMeter, false);
        g.strokePath();
      }
    }

    // Player Watchman Character
    const px = this.sx(eng.playerX);
    const py = this.sy(eng.playerY);
    g.fillStyle(0x2a3b34, 1);
    g.fillCircle(px, py, 14);
    g.lineStyle(2.5, eng.dashTimer > 0 ? 0x7ef0a8 : 0xe7dbc2, 1);
    g.strokeCircle(px, py, 14);
    // Flashlight barrel pointing along aimAngle
    g.lineStyle(4, 0xf0c97e, 1);
    g.lineBetween(px, py, px + Math.cos(eng.aimAngle) * 18, py + Math.sin(eng.aimAngle) * 18);

    // Dense Atmospheric Pine Trees (trunks + dark layered canopies)
    for (const tr of eng.trees) {
      const tx = this.sx(tr.x);
      const ty = this.sy(tr.y);
      if (tx < -60 || tx > VIEW_WIDTH + 60 || ty < -60 || ty > VIEW_HEIGHT + 60) continue;
      g.fillStyle(0x241912, 1);
      g.fillCircle(tx, ty, tr.r * 0.62);
      g.fillStyle(tr.shade, 0.94);
      g.fillCircle(tx, ty - 6, tr.canopyR);
      g.lineStyle(1.5, 0x1d3328, 0.45);
      g.strokeCircle(tx, ty - 6, tr.canopyR * 0.72);
    }

    // Subtle wooden directional signposts outside the Homestead (spaced cleanly off trails & oil cans)
    const signCoords = [
      { x: 618, y: 634 },
      { x: 846, y: 472 },
      { x: 985, y: 582 },
    ];
    signCoords.forEach((sc, idx) => {
      const t = this.signTexts[idx]!;
      const sx = this.sx(sc.x);
      const sy = this.sy(sc.y);
      const inView = sx > -60 && sx < VIEW_WIDTH + 60 && sy > -40 && sy < VIEW_HEIGHT + 40;
      t.setVisible(inView);
      if (inView) t.setPosition(sx, sy);
    });
  }

  /** TRUE 2D RAYCAST WALL-OCCLUDED DARKNESS LIGHTMAP! */
  private renderRaycastLightmap(eng: HollowSurvivalEngine, a11y: AccessibilitySettings): void {
    this.lightImage.setVisible(true);
    const ctx = this.lightCanvasTex.getContext();
    ctx.clearRect(0, 0, LIGHT_W, LIGHT_H);

    // Ambient darkness: atmospheric overcast twilight by day, pitch dread by night / broadcast!
    let darkness = eng.phase === 'day' ? 0.24 : eng.phase === 'broadcast' ? 0.93 : 0.91;
    if (a11y.highContrast) darkness *= 0.78;
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = `rgba(3, 6, 6, ${darkness.toFixed(2)})`;
    ctx.fillRect(0, 0, LIGHT_W, LIGHT_H);

    // Punch light holes cleanly using destination-out!
    ctx.globalCompositeOperation = 'destination-out';

    const px = this.sx(eng.playerX) * LIGHT_SCALE_X;
    const py = this.sy(eng.playerY) * LIGHT_SCALE_Y;

    // 1. Subtle close personal awareness aura
    const auraR = (eng.flashlightOn && eng.battery > 0 ? 78 : 54) * LIGHT_SCALE_X;
    const auraGrad = ctx.createRadialGradient(px, py, 4, px, py, auraR);
    auraGrad.addColorStop(0, 'rgba(0,0,0,0.88)');
    auraGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = auraGrad;
    ctx.beginPath();
    ctx.arc(px, py, auraR, 0, Math.PI * 2);
    ctx.fill();

    // 2. TRUE WALL-OCCLUDED RAYCAST FLASHLIGHT BEAM!
    if (eng.flashlightOn && eng.battery > 0) {
      const range = eng.battery > 15 ? 360 : 210;
      const poly = eng.computeFlashlightPolygon(eng.playerX, eng.playerY, eng.aimAngle, 0.56, range, 44);
      ctx.save();
      ctx.beginPath();
      for (let i = 0; i < poly.length; i++) {
        const lx = this.sx(poly[i]!.x) * LIGHT_SCALE_X;
        const ly = this.sy(poly[i]!.y) * LIGHT_SCALE_Y;
        if (i === 0) ctx.moveTo(lx, ly);
        else ctx.lineTo(lx, ly);
      }
      ctx.closePath();
      ctx.clip();

      const beamGrad = ctx.createRadialGradient(px, py, 8, px, py, range * LIGHT_SCALE_X);
      beamGrad.addColorStop(0, 'rgba(0,0,0,0.98)');
      beamGrad.addColorStop(0.65, 'rgba(0,0,0,0.84)');
      beamGrad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = beamGrad;
      ctx.fillRect(0, 0, LIGHT_W, LIGHT_H);
      ctx.restore();
    }

    // 3. Warm Interior Cabin Stove Glow (clipped cleanly to cabin walls!)
    if (eng.stoveFuel > 2) {
      const stx = this.sx(eng.stovePos.x) * LIGHT_SCALE_X;
      const sty = this.sy(eng.stovePos.y) * LIGHT_SCALE_Y;
      const cab = eng.cabinRect;
      ctx.save();
      ctx.beginPath();
      ctx.rect(this.sx(cab.x) * LIGHT_SCALE_X, this.sy(cab.y) * LIGHT_SCALE_Y, cab.w * LIGHT_SCALE_X, cab.h * LIGHT_SCALE_Y);
      ctx.clip();
      const rad = (95 + (eng.stoveFuel / 100) * 90 + Math.sin(this.pulseT * 10) * 6) * LIGHT_SCALE_X;
      const stoveGrad = ctx.createRadialGradient(stx, sty, 5, stx, sty, rad);
      stoveGrad.addColorStop(0, 'rgba(0,0,0,0.92)');
      stoveGrad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = stoveGrad;
      ctx.beginPath();
      ctx.arc(stx, sty, rad, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 4. Burning Crimson Flares
    for (const fl of eng.flares) {
      const fx = this.sx(fl.x) * LIGHT_SCALE_X;
      const fy = this.sy(fl.y) * LIGHT_SCALE_Y;
      const fr = 195 * LIGHT_SCALE_X;
      const fg = ctx.createRadialGradient(fx, fy, 6, fx, fy, fr);
      fg.addColorStop(0, 'rgba(0,0,0,0.98)');
      fg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.arc(fx, fy, fr, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.globalCompositeOperation = 'source-over';
    this.lightCanvasTex.refresh();
  }

  private renderOverlayAndPrompts(eng: HollowSurvivalEngine): void {
    const g = this.overlayGfx;
    g.clear();

    // Eerie Acoustic Ripples visible ABOVE darkness (muted-play accessible!)
    for (const r of eng.ripples) {
      const alpha = (r.life / r.maxLife) * 0.72;
      g.lineStyle(2, r.color, alpha);
      g.strokeCircle(this.sx(r.x), this.sy(r.y), r.radius);
    }

    // Subtle directional edge compass ticks toward remaining Signal Fuses (by day) OR Homestead Cabin (at night!)
    const showCabinArrow = (eng.phase !== 'day' || eng.fusesCarried > 0) && !eng.isInsideCabin(eng.playerX, eng.playerY);
    if (showCabinArrow) {
      this.drawCompassPip(g, eng.playerX, eng.playerY, CABIN_X, CABIN_Y, 0xf0c97e);
    } else {
      for (const p of eng.pickups) {
        if (!p.collected && p.kind === 'fuse') {
          this.drawCompassPip(g, eng.playerX, eng.playerY, p.x, p.y, 0x7ef0a8);
        }
      }
    }

    // In-World Floating [E] Interaction Prompt!
    if (eng.contextualPrompt && eng.contextualPos) {
      this.promptText.setVisible(true);
      this.promptText.setText(eng.contextualPrompt);
      this.promptText.setPosition(
        Math.max(100, Math.min(VIEW_WIDTH - 100, this.sx(eng.contextualPos.x))),
        Math.max(85, Math.min(VIEW_HEIGHT - 85, this.sy(eng.contextualPos.y))),
      );
    } else {
      this.promptText.setVisible(false);
    }

    // World Toasts
    this.toastPool.forEach((t, idx) => {
      const item = eng.toasts[idx];
      if (!item) {
        t.setVisible(false);
        return;
      }
      t.setVisible(true);
      t.setText(item.text);
      t.setColor(item.color);
      t.setPosition(this.sx(item.x), this.sy(item.y));
      t.setAlpha(Math.min(1, item.life));
    });
  }

  private drawCompassPip(g: Phaser.GameObjects.Graphics, px: number, py: number, tx: number, ty: number, color: number): void {
    const dx = tx - px;
    const dy = ty - py;
    const dist = Math.hypot(dx, dy);
    if (dist < 220) return;
    const ang = Math.atan2(dy, dx);
    const ox = this.sx(px) + Math.cos(ang) * 74;
    const oy = this.sy(py) + Math.sin(ang) * 74;
    g.fillStyle(color, 0.78);
    g.beginPath();
    g.moveTo(ox + Math.cos(ang) * 9, oy + Math.sin(ang) * 9);
    g.lineTo(ox + Math.cos(ang + 2.3) * 7, oy + Math.sin(ang + 2.3) * 7);
    g.lineTo(ox + Math.cos(ang - 2.3) * 7, oy + Math.sin(ang - 2.3) * 7);
    g.closePath();
    g.fillPath();
  }
}
