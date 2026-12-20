import Phaser from 'phaser';
import {
  CAMP_X,
  CAMP_Y,
  FIXED_DT,
  MAP_SIZE,
  THREAT_SPECS,
  VIEW_HEIGHT,
  VIEW_WIDTH,
} from './constants';
import type { HollowEvent, HollowInput, HollowWoodsEngine } from './mystery';
import type { AccessibilitySettings, GameLifecycle, PerfMonitor } from '@fds/arcade-sdk';

export interface HollowSceneCallbacks {
  getEngine: () => HollowWoodsEngine | null;
  getInput: () => HollowInput;
  getAccessibility: () => AccessibilitySettings;
  lifecycle: GameLifecycle;
  perf: PerfMonitor;
  onEvents: (events: HollowEvent[]) => void;
  onHudTick: (engine: HollowWoodsEngine) => void;
}

export class HollowWoodsScene extends Phaser.Scene {
  private readonly cb: HollowSceneCallbacks;
  private groundGfx!: Phaser.GameObjects.Graphics;
  private worldGfx!: Phaser.GameObjects.Graphics;
  private lightGfx!: Phaser.GameObjects.Graphics;
  private fxGfx!: Phaser.GameObjects.Graphics;
  private windTime = 0;
  private hudTicks = 0;
  private rainDrops: Array<{ x: number; y: number; len: number }> = [];

  constructor(cb: HollowSceneCallbacks) {
    super('HollowWoodsScene');
    this.cb = cb;
  }

  create(): void {
    this.cameras.main.setBackgroundColor(0x0b1214);
    this.groundGfx = this.add.graphics();
    this.worldGfx = this.add.graphics();
    this.lightGfx = this.add.graphics();
    this.fxGfx = this.add.graphics();
    for (let i = 0; i < 36; i++) {
      this.rainDrops.push({ x: Math.random() * VIEW_WIDTH, y: Math.random() * VIEW_HEIGHT, len: 10 + Math.random() * 12 });
    }
  }

  update(_time: number, deltaMs: number): void {
    this.cb.perf.recordFrame(deltaMs);
    const dtSec = Math.min(0.1, deltaMs / 1000);
    this.windTime += dtSec;

    const eng = this.cb.getEngine();
    const a11y = this.cb.getAccessibility();

    if (eng && this.cb.lifecycle.getState() === 'playing') {
      const inp = this.cb.getInput();
      this.cb.lifecycle.stepFrame(dtSec, () => {
        eng.step(FIXED_DT, inp);
        const evs = eng.consumeEvents();
        if (evs.length > 0) this.cb.onEvents(evs);
      });
      this.hudTicks++;
      if (this.hudTicks >= 3) {
        this.hudTicks = 0;
        this.cb.onHudTick(eng);
      }
    }

    this.renderWorld(eng, a11y, dtSec);
  }

  private renderWorld(eng: HollowWoodsEngine | null, a11y: AccessibilitySettings, dtSec: number): void {
    this.groundGfx.clear();
    this.worldGfx.clear();
    this.lightGfx.clear();
    this.fxGfx.clear();

    const camX = eng ? Math.max(0, Math.min(MAP_SIZE - VIEW_WIDTH, eng.playerX - VIEW_WIDTH * 0.5)) : CAMP_X - VIEW_WIDTH * 0.5;
    const camY = eng ? Math.max(0, Math.min(MAP_SIZE - VIEW_HEIGHT, eng.playerY - VIEW_HEIGHT * 0.5)) : CAMP_Y - VIEW_HEIGHT * 0.5;
    const sx = (wx: number) => wx - camX;
    const sy = (wy: number) => wy - camY;

    const isNight = eng ? eng.phase === 'night' : true;
    const groundColor = isNight ? 0x0d1517 : 0x1c2b24;

    // 1. Forest floor + mossy clearings + dirt trails
    this.groundGfx.fillStyle(groundColor, 1);
    this.groundGfx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);

    // Central clearing meadow circle & worn footpaths toward structures
    this.groundGfx.fillStyle(isNight ? 0x142022 : 0x26382b, 0.9);
    this.groundGfx.fillCircle(sx(CAMP_X), sy(CAMP_Y), 150);
    if (eng) {
      this.groundGfx.lineStyle(22, isNight ? 0x171d1d : 0x33382c, 0.55);
      for (const st of eng.structures) {
        this.groundGfx.lineBetween(sx(CAMP_X), sy(CAMP_Y), sx(st.doorX), sy(st.doorY));
      }
    }

    if (!eng) return;

    // 2. Abandoned structures (timber roofs, doorways, eaves)
    for (const st of eng.structures) {
      const x = sx(st.x);
      const y = sy(st.y);
      if (x < -140 || x > VIEW_WIDTH + 140 || y < -140 || y > VIEW_HEIGHT + 140) continue;
      this.worldGfx.fillStyle(0x231d19, 1);
      this.worldGfx.lineStyle(2.5, 0x5c4f44, 1);
      this.worldGfx.fillRect(x - st.w * 0.5, y - st.h * 0.5, st.w, st.h);
      this.worldGfx.strokeRect(x - st.w * 0.5, y - st.h * 0.5, st.w, st.h);
      // Timber roof ridge
      this.worldGfx.lineStyle(2, 0x7c6a5a, 0.85);
      this.worldGfx.lineBetween(x - st.w * 0.5, y, x + st.w * 0.5, y);
      // Warm doorway alcove
      this.worldGfx.fillStyle(0x3a2e25, 1);
      this.worldGfx.fillRect(sx(st.doorX) - 14, sy(st.doorY) - 8, 28, 12);
    }

    // 3. Campfire stones, logs, flickering embers
    const cx = sx(CAMP_X);
    const cy = sy(CAMP_Y);
    this.worldGfx.fillStyle(0x3a3d40, 1);
    for (let i = 0; i < 8; i++) {
      const a = (Math.PI * 2 * i) / 8;
      this.worldGfx.fillCircle(cx + Math.cos(a) * 18, cy + Math.sin(a) * 18, 5.5);
    }
    if (eng.fireState !== 'extinguished' && eng.fireFuel > 0) {
      const flick = Math.sin(this.windTime * 19) * 3;
      const flameR = (eng.fireState === 'stoked' ? 16 : 9) + flick * 0.4;
      this.worldGfx.fillStyle(0xff7b29, 0.92);
      this.worldGfx.fillCircle(cx, cy, flameR);
      this.worldGfx.fillStyle(0xffdf6b, 0.95);
      this.worldGfx.fillCircle(cx, cy - 2, flameR * 0.55);
    } else {
      this.worldGfx.fillStyle(0x201d1c, 1);
      this.worldGfx.fillCircle(cx, cy, 9);
    }

    // 4. Supply pickups & glowing Physical Clue Nodes
    for (const p of eng.pickups) {
      if (p.collected) continue;
      const px = sx(p.x);
      const py = sy(p.y);
      if (px < -30 || px > VIEW_WIDTH + 30 || py < -30 || py > VIEW_HEIGHT + 30) continue;
      const col = p.kind === 'wood' ? 0xb87b44 : p.kind === 'oil' ? 0xf5b82e : 0x7ef0a8;
      this.worldGfx.fillStyle(col, 0.95);
      this.worldGfx.lineStyle(1.8, 0xf2ece4, 0.85);
      this.worldGfx.fillRect(px - 7, py - 7, 14, 14);
      this.worldGfx.strokeRect(px - 7, py - 7, 14, 14);
    }

    for (const c of eng.clues) {
      if (c.discovered) continue;
      const clx = sx(c.x);
      const cly = sy(c.y);
      if (clx < -40 || clx > VIEW_WIDTH + 40 || cly < -40 || cly > VIEW_HEIGHT + 40) continue;
      const pulse = 10 + Math.sin(this.windTime * 4) * 3.5;
      this.worldGfx.lineStyle(2.2, 0x8ce8ff, 0.85);
      this.worldGfx.strokeCircle(clx, cly, pulse);
      this.worldGfx.fillStyle(0xd9f7ff, 0.95);
      this.worldGfx.fillCircle(clx, cly, 5);
    }

    // 5. Player Explorer (coated figure + directional lantern)
    const plx = sx(eng.playerX);
    const ply = sy(eng.playerY);
    this.worldGfx.fillStyle(eng.crouching ? 0x3b5954 : 0x567d70, 1);
    this.worldGfx.lineStyle(2, 0xe8f0eb, 0.95);
    this.worldGfx.fillCircle(plx, ply, eng.crouching ? 11 : 13);
    this.worldGfx.strokeCircle(plx, ply, eng.crouching ? 11 : 13);
    // Lantern hand point
    const lx = plx + Math.cos(eng.playerAngle) * 14;
    const ly = ply + Math.sin(eng.playerAngle) * 14;
    this.worldGfx.fillStyle(eng.lanternOn ? 0xffe082 : 0x4b555a, 1);
    this.worldGfx.fillCircle(lx, ly, 4.5);

    // 6. Supernatural Stalker Silhouette (distinct visual identity per creature!)
    const ex = sx(eng.entityX);
    const ey = sy(eng.entityY);
    const distE = Math.hypot(eng.entityX - eng.playerX, eng.entityY - eng.playerY);
    if (eng.phase === 'night' && distE < 390 && ex > -60 && ex < VIEW_WIDTH + 60 && ey > -60 && ey < VIEW_HEIGHT + 60) {
      const spec = THREAT_SPECS[eng.threat];
      const visAlpha = Math.max(0.28, Math.min(0.95, 1 - distE / 420));
      this.worldGfx.fillStyle(spec.silhouetteColor, visAlpha);
      this.worldGfx.fillCircle(ex, ey, 19);
      if (eng.threat === 'watcher') {
        // Tall antlered silhouette
        this.worldGfx.lineStyle(3, 0x1a262c, visAlpha);
        this.worldGfx.lineBetween(ex - 7, ey - 14, ex - 18, ey - 32);
        this.worldGfx.lineBetween(ex + 7, ey - 14, ex + 18, ey - 32);
      } else if (eng.threat === 'mimic') {
        // Shifting split ghost outline
        this.worldGfx.lineStyle(2, 0xffb84d, visAlpha * 0.7);
        this.worldGfx.strokeCircle(ex + Math.sin(this.windTime * 12) * 5, ey, 21);
      } else {
        // Moss-draped gaunt blind stalker tendrils
        this.worldGfx.lineStyle(2.5, 0x2f543d, visAlpha);
        this.worldGfx.strokeCircle(ex, ey, 22);
      }
      // Reflecting eerie eyes
      this.worldGfx.fillStyle(spec.eyeColor, visAlpha);
      this.worldGfx.fillCircle(ex - 5, ey - 4, 3);
      this.worldGfx.fillCircle(ex + 5, ey - 4, 3);
    }

    // 7. Layered Swaying Woodland Trees (depth over ground/trunks; adaptive detail)
    const swayScale = a11y.reduceMotion ? 0 : eng.weather === 'rain' ? 3.2 : 1.5;
    const lowDetail = this.cb.perf.getQualityTier() !== 'high';
    for (const t of eng.trees) {
      const tx = sx(t.x);
      const ty = sy(t.y);
      if (tx < -55 || tx > VIEW_WIDTH + 55 || ty < -55 || ty > VIEW_HEIGHT + 55) continue;
      const swayX = Math.sin(this.windTime * 1.8 + t.swayPhase) * swayScale;
      // Ground shadow
      if (!lowDetail) {
        this.worldGfx.fillStyle(0x05090a, 0.42);
        this.worldGfx.fillCircle(tx + 5, ty + 6, t.canopyR * 0.92);
      }
      // Two-tier layered pine/birch canopy
      this.worldGfx.fillStyle(isNight ? (t.kind === 'pine' ? 0x0f211c : 0x1a2a24) : t.kind === 'pine' ? 0x1d3b2b : 0x34523b, 0.94);
      this.worldGfx.fillCircle(tx + swayX, ty, t.canopyR);
      this.worldGfx.fillStyle(isNight ? 0x172e28 : 0x2c523c, 0.78);
      this.worldGfx.fillCircle(tx + swayX * 1.4 - 4, ty - 5, t.canopyR * 0.62);
    }

    // 8. Atmospheric Night Darkness + Flickering Campfire & Lantern Illumination Cones
    const darkAlpha = isNight ? (a11y.highContrast ? 0.45 : eng.weather === 'mist' ? 0.7 : 0.62) : eng.weather === 'mist' ? 0.16 : 0.04;
    if (darkAlpha > 0.02) {
      this.lightGfx.fillStyle(0x030608, darkAlpha);
      this.lightGfx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
    }

    // Warm flickering campfire radial light rings
    const campR = eng.getCampfireLightRadius();
    if (campR > 0) {
      const flick = Math.sin(this.windTime * 14) * 6;
      this.lightGfx.fillStyle(0xff9c3b, 0.11);
      this.lightGfx.fillCircle(cx, cy, campR + flick);
      this.lightGfx.fillStyle(0xffc966, 0.14);
      this.lightGfx.fillCircle(cx, cy, campR * 0.52);
    }

    // Directional Lantern Light Cone
    if (eng.lanternOn && eng.lanternOil > 0) {
      const coneR = isNight ? 240 : 140;
      const spread = 0.4;
      const pts = [
        new Phaser.Geom.Point(plx, ply),
        new Phaser.Geom.Point(plx + Math.cos(eng.playerAngle - spread) * coneR, ply + Math.sin(eng.playerAngle - spread) * coneR),
        new Phaser.Geom.Point(plx + Math.cos(eng.playerAngle) * (coneR * 1.08), ply + Math.sin(eng.playerAngle) * (coneR * 1.08)),
        new Phaser.Geom.Point(plx + Math.cos(eng.playerAngle + spread) * coneR, ply + Math.sin(eng.playerAngle + spread) * coneR),
      ];
      this.lightGfx.fillStyle(0xfff1c1, isNight ? 0.22 : 0.08);
      this.lightGfx.fillPoints(pts, true);
    }

    // 9. Acoustic Ripples & Weather (Muted-Play Visual Counterparts!)
    for (const r of eng.ripples) {
      const alpha = Math.max(0, 1 - r.age / r.ttl);
      this.fxGfx.lineStyle(r.isDecoy ? 2.5 : 3, r.color, alpha * 0.85);
      this.fxGfx.strokeCircle(sx(r.x), sy(r.y), r.radius);
    }

    if (eng.weather === 'rain' && !a11y.reduceMotion) {
      this.fxGfx.lineStyle(1.2, 0x99b8cc, 0.34);
      for (const drop of this.rainDrops) {
        drop.x -= 95 * dtSec;
        drop.y += 420 * dtSec;
        if (drop.y > VIEW_HEIGHT) {
          drop.y = -12;
          drop.x = Math.random() * (VIEW_WIDTH + 80);
        }
        this.fxGfx.lineBetween(drop.x, drop.y, drop.x - 4, drop.y + drop.len);
      }
    }
  }
}
