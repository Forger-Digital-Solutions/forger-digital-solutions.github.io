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
import { generateHollowTextures } from './textures';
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

const LM_SCALE = 4;
const LM_W = Math.ceil(VIEW_WIDTH / LM_SCALE);
const LM_H = Math.ceil(VIEW_HEIGHT / LM_SCALE);

export class HollowWoodsScene extends Phaser.Scene {
  private readonly cb: HollowSceneCallbacks;

  private floorTile!: Phaser.GameObjects.TileSprite;
  private clearingImg!: Phaser.GameObjects.Image;
  private groundGfx!: Phaser.GameObjects.Graphics;
  private entityGfx!: Phaser.GameObjects.Graphics;
  private fxGfx!: Phaser.GameObjects.Graphics;
  private lightFrameSkip = 0;
  private lightAccum = 1;
  private lastLightPlx = -999;
  private lastLightPly = -999;
  private lastLightAng = -999;
  private lastLightKey = '';

  private cabinSprites: Phaser.GameObjects.Image[] = [];
  private treeSprites: Array<{ img: Phaser.GameObjects.Image; idx: number }> = [];
  private pickupSprites: Phaser.GameObjects.Image[] = [];
  private clueSprites: Phaser.GameObjects.Image[] = [];
  private playerSprite!: Phaser.GameObjects.Image;
  private mistWisps: Array<{ img: Phaser.GameObjects.Image; vx: number; vy: number; baseA: number }> = [];

  private lightCanvasTex!: Phaser.Textures.CanvasTexture;
  private lightImage!: Phaser.GameObjects.Image;

  private boundEngineRef: HollowWoodsEngine | null = null;
  private lastNightVisual: boolean | null = null;
  private windTime = 0;
  private hudTicks = 0;
  private lightningAlpha = 0;
  private nextLightning = 11;
  private rainDrops: Array<{ x: number; y: number; len: number }> = [];

  constructor(cb: HollowSceneCallbacks) {
    super('HollowWoodsScene');
    this.cb = cb;
  }

  create(): void {
    generateHollowTextures(this);
    this.cameras.main.setBackgroundColor(0x060a09);

    this.floorTile = this.add.tileSprite(0, 0, VIEW_WIDTH, VIEW_HEIGHT, 'hw_floor_night').setOrigin(0, 0).setDepth(0);
    this.clearingImg = this.add.image(VIEW_WIDTH * 0.5, VIEW_HEIGHT * 0.5, 'hw_clearing').setDepth(4);
    this.groundGfx = this.add.graphics().setDepth(5);
    this.playerSprite = this.add.image(VIEW_WIDTH * 0.5, VIEW_HEIGHT * 0.5, 'hw_explorer_stand').setDepth(24);
    this.entityGfx = this.add.graphics().setDepth(28);

    // Drifting mist wisps (lean count & tighter scale for smooth mobile/Canvas2D fill-rate)
    for (let i = 0; i < 5; i++) {
      const img = this.add
        .image(Math.random() * VIEW_WIDTH, Math.random() * VIEW_HEIGHT, 'hw_mist')
        .setScale(0.95 + Math.random() * 0.55)
        .setAlpha(0.16)
        .setDepth(42);
      this.mistWisps.push({
        img,
        vx: 7 + Math.random() * 10,
        vy: -3 + Math.random() * 6,
        baseA: 0.13 + Math.random() * 0.12,
      });
    }

    // Offscreen Chiaroscuro Darkness + Volumetric Lightmap (1/3 scale, smooth GPU upscale)
    if (this.textures.exists('hw_lightmap')) this.textures.remove('hw_lightmap');
    this.lightCanvasTex = this.textures.createCanvas('hw_lightmap', LM_W, LM_H)!;
    this.lightImage = this.add
      .image(0, 0, 'hw_lightmap')
      .setOrigin(0, 0)
      .setDisplaySize(VIEW_WIDTH, VIEW_HEIGHT)
      .setDepth(60);

    // Ripples, weather rain, threat eye-glints & subtle vignette above darkness
    this.fxGfx = this.add.graphics().setDepth(75);

    for (let i = 0; i < 42; i++) {
      this.rainDrops.push({ x: Math.random() * VIEW_WIDTH, y: Math.random() * VIEW_HEIGHT, len: 12 + Math.random() * 14 });
    }
  }

  private bindWorldSprites(eng: HollowWoodsEngine): void {
    this.boundEngineRef = eng;
    this.lastNightVisual = null;

    // Pool and reuse existing sprites on instant restart (zero destroy/create stutter!)
    while (this.cabinSprites.length < eng.structures.length) {
      this.cabinSprites.push(this.add.image(0, 0, 'hw_cabin').setDepth(16));
    }
    for (let i = 0; i < this.cabinSprites.length; i++) {
      const img = this.cabinSprites[i]!;
      const st = eng.structures[i];
      if (st) img.setDisplaySize(st.w + 18, st.h + 18).setVisible(true);
      else img.setVisible(false);
    }

    while (this.pickupSprites.length < eng.pickups.length) {
      this.pickupSprites.push(this.add.image(0, 0, 'hw_pickup_wood').setDepth(18));
    }
    for (let i = 0; i < this.pickupSprites.length; i++) {
      const img = this.pickupSprites[i]!;
      const p = eng.pickups[i];
      if (p) {
        const key = p.kind === 'wood' ? 'hw_pickup_wood' : p.kind === 'oil' ? 'hw_pickup_oil' : 'hw_pickup_rations';
        img.setTexture(key).setVisible(!p.collected);
      } else {
        img.setVisible(false);
      }
    }

    while (this.clueSprites.length < eng.clues.length) {
      this.clueSprites.push(this.add.image(0, 0, 'hw_clue').setDepth(19));
    }
    for (let i = 0; i < this.clueSprites.length; i++) {
      this.clueSprites[i]!.setVisible(i < eng.clues.length);
    }

    while (this.treeSprites.length < eng.trees.length) {
      const idx = this.treeSprites.length;
      this.treeSprites.push({ img: this.add.image(0, 0, 'hw_pine_day_0').setDepth(35), idx });
    }
    for (let i = 0; i < this.treeSprites.length; i++) {
      const item = this.treeSprites[i]!;
      const t = eng.trees[i];
      if (t) {
        const key = t.kind === 'birch' ? 'hw_birch_day' : i % 2 === 0 ? 'hw_pine_day_0' : 'hw_pine_day_1';
        item.img.setTexture(key).setScale((t.canopyR * 2.35) / 148).setVisible(true);
      } else {
        item.img.setVisible(false);
      }
    }
  }

  update(_time: number, deltaMs: number): void {
    this.cb.perf.recordFrame(deltaMs);
    const dtSec = Math.min(0.1, deltaMs / 1000);
    this.windTime += dtSec;

    const eng = this.cb.getEngine();
    const a11y = this.cb.getAccessibility();

    if (eng && eng !== this.boundEngineRef) {
      this.bindWorldSprites(eng);
    }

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
    this.entityGfx.clear();
    this.fxGfx.clear();

    const isNight = eng ? eng.phase === 'night' : true;
    const camX = eng ? Math.max(0, Math.min(MAP_SIZE - VIEW_WIDTH, eng.playerX - VIEW_WIDTH * 0.5)) : CAMP_X - VIEW_WIDTH * 0.5;
    const camY = eng ? Math.max(0, Math.min(MAP_SIZE - VIEW_HEIGHT, eng.playerY - VIEW_HEIGHT * 0.5)) : CAMP_Y - VIEW_HEIGHT * 0.5;
    const sx = (wx: number) => wx - camX;
    const sy = (wy: number) => wy - camY;

    // Swap day/night foliage textures only when phase changes (zero per-frame texture thrash)
    if (this.lastNightVisual !== isNight) {
      this.lastNightVisual = isNight;
      this.floorTile.setTexture(isNight ? 'hw_floor_night' : 'hw_floor_day');
      if (eng) {
        for (const item of this.treeSprites) {
          const t = eng.trees[item.idx];
          if (!t) continue;
          const key = t.kind === 'birch'
            ? (isNight ? 'hw_birch_night' : 'hw_birch_day')
            : item.idx % 2 === 0
              ? (isNight ? 'hw_pine_night_0' : 'hw_pine_day_0')
              : (isNight ? 'hw_pine_night_1' : 'hw_pine_day_1');
          item.img.setTexture(key);
        }
      }
    }

    this.floorTile.tilePositionX = camX;
    this.floorTile.tilePositionY = camY;

    // 1. Soft organic dirt clearing & worn trails to abandoned structures
    const cx = sx(CAMP_X);
    const cy = sy(CAMP_Y);
    this.clearingImg.setPosition(cx, cy).setAlpha(isNight ? 0.72 : 0.92);

    if (eng) {
      this.groundGfx.lineStyle(22, isNight ? 0x181916 : 0x2e2a20, 0.44);
      for (const st of eng.structures) {
        this.groundGfx.lineBetween(cx, cy, sx(st.doorX), sy(st.doorY));
      }
    }

    if (!eng) {
      this.playerSprite.setVisible(false);
      this.updateLightmap(null, a11y, cx, cy, VIEW_WIDTH * 0.5, VIEW_HEIGHT * 0.5, true);
      return;
    }

    // 2. Campfire fieldstones, charred timber & flickering volumetric fire core
    this.groundGfx.fillStyle(0x2d302f, 1);
    for (let i = 0; i < 9; i++) {
      const a = (Math.PI * 2 * i) / 9;
      this.groundGfx.fillCircle(cx + Math.cos(a) * 20, cy + Math.sin(a) * 20, 6);
    }
    // Crossed charred logs
    this.groundGfx.lineStyle(5, 0x241913, 1);
    this.groundGfx.lineBetween(cx - 12, cy - 8, cx + 12, cy + 8);
    this.groundGfx.lineBetween(cx + 12, cy - 8, cx - 12, cy + 8);

    if (eng.fireState !== 'extinguished' && eng.fireFuel > 0) {
      const flick = Math.sin(this.windTime * 21) * 2.5 + Math.cos(this.windTime * 13) * 1.4;
      const flameR = (eng.fireState === 'stoked' ? 16 : 9) + flick * 0.4;
      this.groundGfx.fillStyle(0xd9581a, 0.9);
      this.groundGfx.fillCircle(cx, cy, flameR);
      this.groundGfx.fillStyle(0xf5a83b, 0.95);
      this.groundGfx.fillCircle(cx + flick * 0.25, cy - 2, flameR * 0.62);
      this.groundGfx.fillStyle(0xfff1c4, 0.95);
      this.groundGfx.fillCircle(cx, cy - 3, flameR * 0.28);
    } else {
      // Cold ash bed
      this.groundGfx.fillStyle(0x1a1919, 0.95);
      this.groundGfx.fillCircle(cx, cy, 11);
    }

    // 3. Position cabins, pickups, clues, trees
    for (let i = 0; i < eng.structures.length; i++) {
      const st = eng.structures[i]!;
      const img = this.cabinSprites[i];
      if (!img) continue;
      const x = sx(st.x);
      const y = sy(st.y);
      const vis = x > -160 && x < VIEW_WIDTH + 160 && y > -160 && y < VIEW_HEIGHT + 160;
      img.setVisible(vis);
      if (vis) img.setPosition(x, y);
    }

    for (let i = 0; i < eng.pickups.length; i++) {
      const p = eng.pickups[i]!;
      const img = this.pickupSprites[i];
      if (!img) continue;
      const px = sx(p.x);
      const py = sy(p.y);
      const vis = !p.collected && px > -40 && px < VIEW_WIDTH + 40 && py > -40 && py < VIEW_HEIGHT + 40;
      img.setVisible(vis);
      if (vis) img.setPosition(px, py);
    }

    for (let i = 0; i < eng.clues.length; i++) {
      const c = eng.clues[i]!;
      const img = this.clueSprites[i];
      if (!img) continue;
      const clx = sx(c.x);
      const cly = sy(c.y);
      const vis = !c.discovered && clx > -50 && clx < VIEW_WIDTH + 50 && cly > -50 && cly < VIEW_HEIGHT + 50;
      img.setVisible(vis);
      if (vis) {
        img.setPosition(clx, cly);
        const pulse = 13 + Math.sin(this.windTime * 3.4 + i) * 3;
        this.groundGfx.lineStyle(1.4, 0xd9cbb0, 0.55);
        this.groundGfx.strokeCircle(clx, cly, pulse);
      }
    }

    // 4. Player sprite (coated explorer with felt hat & lantern hand)
    const plx = sx(eng.playerX);
    const ply = sy(eng.playerY);
    this.playerSprite.setVisible(true);
    this.playerSprite.setTexture(eng.crouching ? 'hw_explorer_crouch' : 'hw_explorer_stand');
    this.playerSprite.setPosition(plx, ply);
    this.playerSprite.setRotation(eng.playerAngle);

    // 5. Swaying woodland canopy sprites
    const swayScale = a11y.reduceMotion ? 0 : eng.weather === 'rain' ? 0.036 : 0.015;
    for (const item of this.treeSprites) {
      const t = eng.trees[item.idx];
      if (!t) { item.img.setVisible(false); continue; }
      const tx = sx(t.x);
      const ty = sy(t.y);
      const vis = tx > -90 && tx < VIEW_WIDTH + 90 && ty > -90 && ty < VIEW_HEIGHT + 90;
      item.img.setVisible(vis);
      if (vis) {
        item.img.setPosition(tx, ty);
        item.img.setRotation(Math.sin(this.windTime * 1.45 + t.swayPhase) * swayScale);
      }
    }

    // 6. Drifting mist wisps (heavier during mist & night)
    const mistMul = eng.weather === 'mist' ? 1.55 : isNight ? 1.0 : 0.42;
    for (const m of this.mistWisps) {
      if (!a11y.reduceMotion) {
        m.img.x += m.vx * dtSec;
        m.img.y += m.vy * dtSec;
        if (m.img.x > VIEW_WIDTH + 120) m.img.x = -120;
        if (m.img.y > VIEW_HEIGHT + 120) m.img.y = -120;
        if (m.img.y < -120) m.img.y = VIEW_HEIGHT + 120;
      }
      m.img.setAlpha(Math.min(0.45, m.baseA * mistMul));
    }

    // 7. Supernatural Threat Visual Presence (Restrained, Unsettling, Distinct per Creature)
    const ex = sx(eng.entityX);
    const ey = sy(eng.entityY);
    const distE = Math.hypot(eng.entityX - eng.playerX, eng.entityY - eng.playerY);
    if (eng.phase === 'night' && distE < 430 && ex > -70 && ex < VIEW_WIDTH + 70 && ey > -70 && ey < VIEW_HEIGHT + 70) {
      const spec = THREAT_SPECS[eng.threat];
      const dreadAlpha = Math.max(0.18, Math.min(0.88, 1 - distE / 440));
      if (eng.threat === 'watcher') {
        // Tall gaunt antlered silhouette looming in the pines — eyes glint THROUGH the darkness on fxGfx
        this.entityGfx.fillStyle(0x050809, dreadAlpha * 0.92);
        this.entityGfx.fillEllipse(ex, ey, 26, 38);
        this.entityGfx.lineStyle(2.6, 0x0a1012, dreadAlpha);
        this.entityGfx.lineBetween(ex - 6, ey - 14, ex - 22, ey - 38);
        this.entityGfx.lineBetween(ex - 14, ey - 26, ex - 10, ey - 37);
        this.entityGfx.lineBetween(ex + 6, ey - 14, ex + 22, ey - 38);
        this.entityGfx.lineBetween(ex + 14, ey - 26, ex + 10, ey - 37);
        // Pale reflected moonlight pinpricks visible at the perimeter of shadow
        this.fxGfx.fillStyle(spec.eyeColor, dreadAlpha * 0.95);
        this.fxGfx.fillCircle(ex - 5, ey - 5, 2.3);
        this.fxGfx.fillCircle(ex + 5, ey - 5, 2.3);
      } else if (eng.threat === 'mimic') {
        // Uncanny split silhouette & deceptive flickering amber mirage glow
        const jitter = Math.sin(this.windTime * 15) * 4;
        this.entityGfx.fillStyle(0x110d12, dreadAlpha * 0.78);
        this.entityGfx.fillCircle(ex, ey, 17);
        this.entityGfx.lineStyle(1.6, 0xd9943b, dreadAlpha * 0.45);
        this.entityGfx.strokeCircle(ex + jitter, ey, 22);
        this.fxGfx.fillStyle(0xf2b55a, dreadAlpha * 0.55);
        this.fxGfx.fillCircle(ex + jitter * 0.6, ey, 3.2);
      } else {
        // The Hollow One: creeping mossy shadow almost invisible until close; pulses shuddering distortion rings
        this.entityGfx.fillStyle(0x09110d, dreadAlpha * 0.62);
        this.entityGfx.fillCircle(ex, ey, 20);
        const pulseR = 20 + ((this.windTime * 34) % 28);
        this.fxGfx.lineStyle(1.4, 0x7aa38a, Math.max(0, 1 - (pulseR - 20) / 28) * dreadAlpha * 0.65);
        this.fxGfx.strokeCircle(ex, ey, pulseR);
      }
    }

    // 8. Storm lightning subtle flicker
    if (eng.weather === 'rain' && isNight && !a11y.reduceMotion) {
      this.nextLightning -= dtSec;
      if (this.nextLightning <= 0) {
        this.lightningAlpha = 0.28;
        this.nextLightning = 9 + Math.random() * 14;
      }
    }
    this.lightningAlpha = Math.max(0, this.lightningAlpha - dtSec * 1.4);

    // 9. Update chiaroscuro lightmap immediately whenever player moves/aims/toggles light (zero lantern lag!)
    //    while throttling idle campfire flicker updates to ~18 Hz for fast Canvas2D fallback.
    this.lightAccum += dtSec;
    this.lightFrameSkip++;
    const stateKey = `${isNight ? 1 : 0}:${eng.lanternOn && eng.lanternOil > 0 ? 1 : 0}:${eng.fireState}:${eng.weather}:${a11y.highContrast ? 1 : 0}`;
    const movedOrTurned =
      Math.abs(plx - this.lastLightPlx) > 0.5 ||
      Math.abs(ply - this.lastLightPly) > 0.5 ||
      Math.abs(eng.playerAngle - this.lastLightAng) > 0.02 ||
      stateKey !== this.lastLightKey ||
      this.lightningAlpha > 0.01;
    if (movedOrTurned || this.lightAccum >= 0.055 || this.lightFrameSkip <= 2) {
      this.lightAccum = 0;
      this.lastLightPlx = plx;
      this.lastLightPly = ply;
      this.lastLightAng = eng.playerAngle;
      this.lastLightKey = stateKey;
      this.updateLightmap(eng, a11y, cx, cy, plx, ply, isNight);
    }

    // 10. Diegetic visual acoustic ripples (100% muted-play guarantee)
    for (const r of eng.ripples) {
      const alpha = Math.max(0, 1 - r.age / r.ttl);
      const col = r.isDecoy ? 0xe5b265 : 0xc9d9d2;
      this.fxGfx.lineStyle(r.isDecoy ? 2 : 2.2, col, alpha * 0.8);
      this.fxGfx.strokeCircle(sx(r.x), sy(r.y), r.radius);
      // Directional compass tick at screen edge if off-screen
      const rx = sx(r.x);
      const ry = sy(r.y);
      if (rx < 18 || rx > VIEW_WIDTH - 18 || ry < 18 || ry > VIEW_HEIGHT - 18) {
        const ang = Math.atan2(ry - VIEW_HEIGHT * 0.5, rx - VIEW_WIDTH * 0.5);
        const exEdge = VIEW_WIDTH * 0.5 + Math.cos(ang) * (VIEW_WIDTH * 0.45);
        const eyEdge = VIEW_HEIGHT * 0.5 + Math.sin(ang) * (VIEW_HEIGHT * 0.43);
        this.fxGfx.fillStyle(col, alpha * 0.85);
        this.fxGfx.fillCircle(exEdge, eyEdge, 4.5);
      }
    }

    // 11. Slanted atmospheric rain streaks
    if (eng.weather === 'rain' && !a11y.reduceMotion) {
      this.fxGfx.lineStyle(1.1, 0xa8bcc4, 0.28);
      for (const drop of this.rainDrops) {
        drop.x -= 105 * dtSec;
        drop.y += 440 * dtSec;
        if (drop.y > VIEW_HEIGHT) {
          drop.y = -14;
          drop.x = Math.random() * (VIEW_WIDTH + 90);
        }
        this.fxGfx.lineBetween(drop.x, drop.y, drop.x - 4.5, drop.y + drop.len);
      }
    }

    // 12. Subtle dread / low-health crimson edge pulse
    if (eng.hp < 55 || (isNight && distE < 190)) {
      const pulse = 0.08 + Math.sin(this.windTime * 6) * 0.04;
      this.fxGfx.lineStyle(18, 0x6e1818, pulse);
      this.fxGfx.strokeRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
    }
  }

  private updateLightmap(
    eng: HollowWoodsEngine | null,
    a11y: AccessibilitySettings,
    cx: number,
    cy: number,
    plx: number,
    ply: number,
    isNight: boolean,
  ): void {
    const ctx = this.lightCanvasTex.getContext();
    ctx.clearRect(0, 0, LM_W, LM_H);

    // Base darkness veil (heavier oppressive chiaroscuro at night; lighter in high-contrast mode)
    let darkAlpha = isNight
      ? (a11y.highContrast ? 0.58 : eng?.weather === 'mist' ? 0.92 : 0.88)
      : (eng?.weather === 'mist' ? 0.32 : 0.16);
    darkAlpha = Math.max(0.08, darkAlpha - this.lightningAlpha);

    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = isNight ? `rgba(3, 6, 8, ${darkAlpha.toFixed(3)})` : `rgba(10, 18, 16, ${darkAlpha.toFixed(3)})`;
    ctx.fillRect(0, 0, LM_W, LM_H);

    // Carve real volumetric light pools out of darkness
    ctx.globalCompositeOperation = 'destination-out';

    // Subtle personal moonlight vision radius around the player
    const px = plx / LM_SCALE;
    const py = ply / LM_SCALE;
    const selfR = (isNight ? 78 : 140) / LM_SCALE;
    const gSelf = ctx.createRadialGradient(px, py, 2, px, py, selfR);
    gSelf.addColorStop(0, 'rgba(0,0,0,0.92)');
    gSelf.addColorStop(0.6, 'rgba(0,0,0,0.45)');
    gSelf.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = gSelf;
    ctx.beginPath();
    ctx.arc(px, py, selfR, 0, Math.PI * 2);
    ctx.fill();

    if (eng) {
      // Flickering campfire light clearing
      const campR = eng.getCampfireLightRadius();
      if (campR > 0) {
        const flick = Math.sin(this.windTime * 15) * 7 + Math.cos(this.windTime * 9) * 4;
        const r = (campR + 28 + flick) / LM_SCALE;
        const fx = cx / LM_SCALE;
        const fy = cy / LM_SCALE;
        const gCamp = ctx.createRadialGradient(fx, fy, 4, fx, fy, r);
        gCamp.addColorStop(0, 'rgba(0,0,0,1)');
        gCamp.addColorStop(0.55, 'rgba(0,0,0,0.82)');
        gCamp.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = gCamp;
        ctx.beginPath();
        ctx.arc(fx, fy, r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Directional brass lantern beam carving through pitch shadow
      if (eng.lanternOn && eng.lanternOil > 0) {
        const coneR = (isNight ? 285 : 170) / LM_SCALE;
        const spread = 0.42;
        const ang = eng.playerAngle;
        const gBeam = ctx.createRadialGradient(px, py, 2, px, py, coneR);
        gBeam.addColorStop(0, 'rgba(0,0,0,0.98)');
        gBeam.addColorStop(0.68, 'rgba(0,0,0,0.72)');
        gBeam.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = gBeam;
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.arc(px, py, coneR, ang - spread, ang + spread);
        ctx.closePath();
        ctx.fill();
      }

      // Warm burnt-amber color wash inside campfire & lantern pools
      ctx.globalCompositeOperation = 'source-over';
      if (campR > 0) {
        const r = (campR * 0.95) / LM_SCALE;
        const fx = cx / LM_SCALE;
        const fy = cy / LM_SCALE;
        const gWarm = ctx.createRadialGradient(fx, fy, 2, fx, fy, r);
        gWarm.addColorStop(0, 'rgba(235, 132, 46, 0.22)');
        gWarm.addColorStop(0.6, 'rgba(186, 86, 26, 0.09)');
        gWarm.addColorStop(1, 'rgba(186, 86, 26, 0)');
        ctx.fillStyle = gWarm;
        ctx.beginPath();
        ctx.arc(fx, fy, r, 0, Math.PI * 2);
        ctx.fill();
      }
      if (eng.lanternOn && eng.lanternOil > 0 && isNight) {
        const coneR = 230 / LM_SCALE;
        const ang = eng.playerAngle;
        const gLantern = ctx.createRadialGradient(px, py, 2, px, py, coneR);
        gLantern.addColorStop(0, 'rgba(246, 208, 128, 0.16)');
        gLantern.addColorStop(1, 'rgba(246, 208, 128, 0)');
        ctx.fillStyle = gLantern;
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.arc(px, py, coneR, ang - 0.36, ang + 0.36);
        ctx.closePath();
        ctx.fill();
      }
    }

    this.lightCanvasTex.refresh();
  }
}
