import Phaser from 'phaser';
import type { BuckId } from './achievements';
import type { SoundEngine } from './audio';
import {
  FEVER_DURATION,
  ROW_H,
  VIEW_H,
  VIEW_W,
  WATER_GRACE,
  BULLET_DODGE_RADIUS,
} from './constants';
import type { Acorn, Bullet, GameEngine, GameEvent, Hunter, Vehicle } from './engine';
import { HUNTER_PROFILES } from './hunters';
import type { WorldRow } from './world';
import { buckAnimKey, generateTextures, registerBuckAnimations, vehicleTextureKey } from './textures';
import type { BuckAnim, BuckDirection } from './art/buck';

export interface GameSceneLaunch {
  engine: GameEngine;
  selectedBuck: BuckId;
  reduceMotion: boolean;
  audio: SoundEngine;
}

interface DecorView {
  img: Phaser.GameObjects.Image;
  baseX: number;
  baseY: number;
  phase: number;
  anim?: 'sway' | 'float' | 'flutter';
}

interface RowView {
  row: WorldRow;
  container: Phaser.GameObjects.Container;
  bg: Phaser.GameObjects.TileSprite;
  decor: DecorView[];
  water: boolean;
}

const FIXED_ANIMATIONS = new Set<string>();

function decorOriginY(type: string): number {
  if (type.startsWith('tree')) return 0.95;
  if (type === 'stand' || type === 'sign_deer' || type === 'sign_curve' || type === 'fence') return 0.95;
  if (type.startsWith('lilypad')) return 0.62;
  if (type.startsWith('butterfly') || type === 'bird') return 0.55;
  return 0.93;
}

export class GameScene extends Phaser.Scene {
  private engine!: GameEngine;
  private selectedBuck: BuckId = 'classic';
  private reduceMotion = false;
  private audio!: SoundEngine;

  private rowViews = new Map<number, RowView>();
  private vehicleSprites = new Map<string, Phaser.GameObjects.Image>();
  private hunterSprites = new Map<string, Phaser.GameObjects.Image>();
  private bulletSprites = new Map<string, Phaser.GameObjects.Image>();
  private acornSprites = new Map<string, Phaser.GameObjects.Image>();
  private trapSprites = new Map<string, Phaser.GameObjects.Image>();
  private supportSprites = new Map<string, Phaser.GameObjects.Image>();
  private hunterFlip = new Map<string, boolean>();
  private hunterTexture = new Map<string, string>();
  private trapTexture = new Map<string, string>();

  private playerSprite!: Phaser.GameObjects.Sprite;
  private playerShadow!: Phaser.GameObjects.Image;
  private fx!: Phaser.GameObjects.Graphics;
  private hitFlash!: Phaser.GameObjects.Rectangle;
  private feverOverlay!: Phaser.GameObjects.Rectangle;

  private dustFx!: Phaser.GameObjects.Particles.ParticleEmitter;
  private sparkFx!: Phaser.GameObjects.Particles.ParticleEmitter;
  private leafFx!: Phaser.GameObjects.Particles.ParticleEmitter;
  private splashFx!: Phaser.GameObjects.Particles.ParticleEmitter;
  private ringFx!: Phaser.GameObjects.Particles.ParticleEmitter;
  private ambientFx!: Phaser.GameObjects.Particles.ParticleEmitter;

  private currentAnimKey = '';
  private gameOverEmitted = false;
  private deathDelay = 0;
  private honkDelay = 2.2;
  private feverClassOn = false;
  private elapsedVisual = 0;
  private wasMoving = false;
  private landSquash = 0;

  /** Text for the DOM danger banner. Read by the HUD each frame. */
  dangerText = '';
  dangerLocked = false;

  constructor() {
    super('GameScene');
  }

  init(data: GameSceneLaunch): void {
    this.engine = data.engine;
    this.selectedBuck = data.selectedBuck;
    this.reduceMotion = data.reduceMotion;
    this.audio = data.audio;

    this.rowViews = new Map();
    this.vehicleSprites = new Map();
    this.hunterSprites = new Map();
    this.bulletSprites = new Map();
    this.acornSprites = new Map();
    this.trapSprites = new Map();
    this.supportSprites = new Map();
    this.hunterFlip = new Map();
    this.hunterTexture = new Map();
    this.trapTexture = new Map();
    this.currentAnimKey = '';
    this.gameOverEmitted = false;
    this.deathDelay = 0;
    this.honkDelay = 2.2;
    this.feverClassOn = false;
    this.elapsedVisual = 0;
    this.wasMoving = false;
    this.landSquash = 0;
    this.dangerText = '';
    this.dangerLocked = false;
  }

  preload(): void {
    // Textures and animations live in the global managers, so they survive scene restarts.
    if (!this.textures.exists('buck_classic_down_idle_0')) generateTextures(this);
    registerBuckAnimations(this);
  }

  create(): void {
    this.cameras.main.setBackgroundColor('#1f3b2b');

    this.ambientFx = this.add
      .particles(0, 0, 'p_leaf', {
        x: { min: VIEW_W * 0.1, max: VIEW_W + 40 },
        y: -20,
        lifespan: { min: 5000, max: 8000 },
        speedX: { min: -62, max: -16 },
        speedY: { min: 26, max: 52 },
        rotate: { min: 0, max: 360 },
        scale: { min: 0.2, max: 0.4 },
        alpha: { start: 0.82, end: 0.35 },
        frequency: 420,
        quantity: 1,
        tint: [0xd9862f, 0xf1b74a, 0xa8522a, 0x6fa64c],
      })
      .setDepth(9400);
    if (this.reduceMotion) this.ambientFx.stop();

    this.dustFx = this.add
      .particles(0, 0, 'p_dot', {
        emitting: false,
        lifespan: { min: 240, max: 460 },
        speed: { min: 18, max: 82 },
        angle: { min: 190, max: 350 },
        scale: { start: 0.44, end: 0 },
        alpha: { start: 0.8, end: 0 },
        gravityY: 40,
        tint: [0xf4e5c3, 0xd8c7a4, 0xffffff],
      })
      .setDepth(9600);

    this.sparkFx = this.add
      .particles(0, 0, 'p_star', {
        emitting: false,
        lifespan: { min: 380, max: 660 },
        speed: { min: 70, max: 220 },
        angle: { min: 0, max: 360 },
        rotate: { min: 0, max: 360 },
        scale: { start: 0.42, end: 0 },
        alpha: { start: 1, end: 0 },
        gravityY: 90,
        tint: [0xffd54a, 0xfff1a8, 0xffffff],
      })
      .setDepth(9600);

    this.leafFx = this.add
      .particles(0, 0, 'p_leaf', {
        emitting: false,
        lifespan: { min: 600, max: 1050 },
        speed: { min: 55, max: 190 },
        angle: { min: 180, max: 360 },
        rotate: { min: 0, max: 360 },
        scale: { start: 0.5, end: 0.1 },
        alpha: { start: 0.95, end: 0 },
        gravityY: 110,
        tint: [0x7fbf5a, 0xf1b74a, 0xd5773a, 0xffe6a8],
      })
      .setDepth(9600);

    this.splashFx = this.add
      .particles(0, 0, 'p_splash', {
        emitting: false,
        lifespan: { min: 450, max: 760 },
        speed: { min: 90, max: 240 },
        angle: { min: 205, max: 335 },
        scale: { start: 0.5, end: 0.05 },
        alpha: { start: 0.95, end: 0 },
        gravityY: 520,
        rotate: { min: 0, max: 40 },
        tint: [0x8bd8ee, 0xd3f6ff, 0x4aa6c4],
      })
      .setDepth(9600);

    this.ringFx = this.add
      .particles(0, 0, 'p_ring', {
        emitting: false,
        lifespan: 430,
        speed: 0,
        scale: { start: 0.35, end: 1.5 },
        alpha: { start: 0.85, end: 0 },
        tint: [0xcff4ff, 0xffffff],
      })
      .setDepth(9590);

    const start = this.engine.player;
    this.playerShadow = this.add
      .image(start.x, this.toScreenY(start.y) + 13, 'shadow')
      .setOrigin(0.5, 0.5)
      .setScale(0.74)
      .setAlpha(0.68);
    this.playerSprite = this.add
      .sprite(start.x, this.toScreenY(start.y), `buck_${this.selectedBuck}_down_idle_0`)
      .setOrigin(0.5, 0.52)
      .setScale(0.5);

    this.fx = this.add.graphics().setDepth(9800);
    this.feverOverlay = this.add
      .rectangle(0, 0, VIEW_W, VIEW_H, 0xffa53a)
      .setOrigin(0, 0)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setAlpha(0)
      .setDepth(9820);
    this.hitFlash = this.add
      .rectangle(0, 0, VIEW_W, VIEW_H, 0xff3a2f)
      .setOrigin(0, 0)
      .setAlpha(0)
      .setDepth(9850);

    this.scale.on(Phaser.Scale.Events.RESIZE, this.onResize, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.onShutdown, this);

    this.syncAll(0);
    this.game.events.emit('buck:scene-ready');
  }

  // ---------------------------------------------------------------- coordinate helpers

  private toScreenY(worldY: number): number {
    return VIEW_H - (worldY - this.engine.cameraY);
  }

  private onResize(): void {
    // Logical viewport is fixed; the Scale Manager handles responsive fitting in CSS.
  }

  private setFeverClass(active: boolean): void {
    if (this.feverClassOn === active) return;
    this.feverClassOn = active;
    const screen = typeof document !== 'undefined' ? document.getElementById('game-screen') : null;
    screen?.classList.toggle('fever', active);
  }

  private onShutdown(): void {
    this.scale.off(Phaser.Scale.Events.RESIZE, this.onResize, this);
    this.setFeverClass(false);
    this.audio?.setDucked(false);
    this.rowViews.clear();
    this.vehicleSprites.clear();
    this.hunterSprites.clear();
    this.bulletSprites.clear();
    this.acornSprites.clear();
    this.trapSprites.clear();
    this.supportSprites.clear();
    this.hunterFlip.clear();
    this.hunterTexture.clear();
    this.trapTexture.clear();
  }

  // ---------------------------------------------------------------- frame loop

  update(_time: number, deltaMs: number): void {
    if (!this.engine) return;
    const dt = Math.max(0, Math.min(0.05, deltaMs / 1000));
    this.elapsedVisual += dt;

    if (this.engine.status === 'playing' && !this.engine.paused) {
      this.engine.update(dt);
      if (this.ambientFx && !this.reduceMotion) this.ambientFx.resume();

      // Occasional vehicle horn when traffic passes close to the buck.
      this.honkDelay -= dt;
      if (this.honkDelay <= 0) {
        const player = this.engine.player;
        const nearby = this.engine.vehicles.find(
          (vehicle) => !vehicle.nearMissed && Math.abs(vehicle.x - player.x) < 140 && Math.abs(vehicle.y - player.y) < 86,
        );
        if (nearby) {
          this.audio.play('vehicle_horn');
          this.honkDelay = 2.5;
        }
      }
    } else if (this.ambientFx && !this.reduceMotion) {
      this.ambientFx.pause();
    }

    this.consumeEvents();
    this.syncAll(dt);

    if (this.deathDelay > 0 && this.engine.status === 'gameover') {
      this.deathDelay -= dt;
      if (this.deathDelay <= 0 && !this.gameOverEmitted) {
        this.gameOverEmitted = true;
        this.game.events.emit('buck:gameover', this.engine);
      }
    }
  }

  private syncAll(dt: number): void {
    this.syncRows(dt);
    this.syncPlayer(dt);
    this.syncVehicles();
    this.syncHunters();
    this.syncBullets();
    this.syncAcorns(dt);
    this.syncTraps();
    this.syncSupports();
    this.syncAimOverlay();
    this.syncFever(dt);
    this.sortDepths();
  }

  // ---------------------------------------------------------------- rows & backgrounds

  private createRowView(row: WorldRow): RowView {
    const container = this.add.container(0, 0);
    container.setDepth(-row.yEnd - 0.5);

    const bg = this.add.tileSprite(0, 0, VIEW_W, ROW_H, `tile_${row.type}`).setOrigin(0, 0);
    bg.setTileScale(0.5, 0.5);
    bg.tilePositionX = (row.index * 37) % 96;
    bg.tilePositionY = (row.index * 23) % 96;
    container.add(bg);

    if (row.type === 'road') {
      const markings = this.add.graphics();
      const dashed = (y: number) => {
        markings.fillStyle(0xf6efdb, 0.92);
        const offset = (row.index % 2) * 24;
        for (let x = -offset; x < VIEW_W + 48; x += 48) markings.fillRect(x, y - 1.6, 26, 3.2);
      };
      if (row.topLane) {
        markings.fillStyle(0xf4e6b8, 0.9);
        markings.fillRect(0, 3, VIEW_W, 3);
      } else {
        dashed(1.6);
      }
      if (row.bottomLane) {
        markings.fillStyle(0xf4e6b8, 0.9);
        markings.fillRect(0, ROW_H - 6, VIEW_W, 3);
      }
      markings.fillStyle(0x000000, 0.12);
      markings.fillRect(0, 0, VIEW_W, 2);
      markings.fillRect(0, ROW_H - 2, VIEW_W, 2);
      container.add(markings);
    } else if (row.type === 'water') {
      const edges = this.add.graphics();
      edges.fillStyle(0x123e4a, 0.34);
      edges.fillRect(0, 0, VIEW_W, 3);
      edges.fillRect(0, ROW_H - 3, VIEW_W, 3);
      container.add(edges);
    }

    const decor: DecorView[] = [];
    for (const item of row.decor) {
      if (!this.textures.exists(item.type)) continue;
      const localY = row.yEnd - item.y;
      const img = this.add.image(item.x, localY, item.type);
      img.setOrigin(0.5, decorOriginY(item.type));
      img.setScale(item.scale * 0.5);
      img.flipX = item.flip;
      container.add(img);
      decor.push({ img, baseX: item.x, baseY: localY, phase: item.phase ?? 0, anim: item.anim });
    }

    return { row, container, bg, decor, water: row.type === 'water' };
  }

  private syncRows(dt: number): void {
    const cameraY = this.engine.cameraY;
    const visible = new Set<number>();
    for (const row of this.engine.rows.values()) {
      if (row.yEnd < cameraY - 4 || row.yStart > cameraY + VIEW_H + 4) continue;
      visible.add(row.index);
      let view = this.rowViews.get(row.index);
      if (!view) {
        view = this.createRowView(row);
        this.rowViews.set(row.index, view);
      }
      view.container.y = VIEW_H - (row.yEnd - cameraY);
      if (view.water) view.bg.tilePositionY += dt * 11;
      if (!this.reduceMotion) {
        for (const item of view.decor) {
          if (item.anim === 'flutter') {
            item.img.x = item.baseX + Math.sin(this.elapsedVisual * 1.8 + item.phase) * 10;
            item.img.y = item.baseY + Math.sin(this.elapsedVisual * 3.4 + item.phase) * 3;
            item.img.rotation = Math.sin(this.elapsedVisual * 5 + item.phase) * 0.1;
          } else if (item.anim === 'float') {
            item.img.y = item.baseY + Math.sin(this.elapsedVisual * 1.9 + item.phase) * 1.4;
          } else if (item.anim === 'sway') {
            item.img.rotation = Math.sin(this.elapsedVisual * 0.85 + item.phase) * 0.012;
          }
        }
      }
    }

    for (const [index, view] of this.rowViews) {
      if (!visible.has(index) || !this.engine.rows.has(index)) {
        view.container.removeAll(true);
        view.container.destroy();
        this.rowViews.delete(index);
      }
    }
  }

  // ---------------------------------------------------------------- player

  private syncPlayer(dt: number): void {
    const player = this.engine.player;
    const screenX = player.x;
    const screenY = this.toScreenY(player.y);
    const lift = player.moving ? Math.sin(Math.PI * player.hopT) * (player.hopKind === 'dodge' ? 6 : 10) : 0;

    let anim: BuckAnim = 'idle';
    let dir: BuckDirection = player.facing;
    if (this.engine.status === 'gameover') {
      anim = 'death';
    } else if (player.celebrate > 0 && !player.moving) {
      anim = 'victory';
      dir = 'down';
    } else if (player.hitAnim > 0) {
      anim = 'hit';
    } else if (player.moving) {
      dir = player.hopDir ?? player.facing;
      if (player.hopKind === 'dodge') anim = 'dodge';
      else anim = player.hopCount % 2 === 0 ? 'jump' : 'run';
    }

    const key = buckAnimKey(this.selectedBuck, dir, anim);
    if (key !== this.currentAnimKey) {
      this.currentAnimKey = key;
      this.playerSprite.play(key, true);
    }

    this.playerSprite.x = screenX;
    this.playerSprite.y = screenY - lift;
    this.playerSprite.setFlipX(false);

    // Expressive cartoon squash-and-stretch, hop dust puffs, and directional lean (RC2 polish)
    if (player.moving && !this.wasMoving && !this.reduceMotion && !player.dead) {
      this.dustFx.emitParticleAt(screenX, screenY + 12, 4);
    } else if (!player.moving && this.wasMoving && !player.dead) {
      this.landSquash = 1;
      if (!this.reduceMotion) this.dustFx.emitParticleAt(screenX, screenY + 12, 5);
    }
    this.wasMoving = player.moving;
    this.landSquash = Math.max(0, this.landSquash - dt * 6.8);

    if (this.reduceMotion || anim === 'death') {
      this.playerSprite.setScale(0.5, 0.5);
      this.playerSprite.rotation = 0;
    } else if (player.moving) {
      const arc = Math.sin(Math.PI * player.hopT);
      const sx = 0.5 * (1 - arc * 0.13);
      const sy = 0.5 * (1 + arc * 0.16);
      this.playerSprite.setScale(sx, sy);
      const tiltDir = dir === 'right' ? 1 : dir === 'left' ? -1 : (player.hopCount % 2 === 0 ? 0.45 : -0.45);
      this.playerSprite.rotation = tiltDir * (anim === 'dodge' ? 0.15 : 0.08) * arc;
    } else if (this.landSquash > 0.02) {
      const s = this.landSquash * this.landSquash;
      this.playerSprite.setScale(0.5 * (1 + s * 0.18), 0.5 * (1 - s * 0.16));
      this.playerSprite.rotation = 0;
    } else {
      const breath = Math.sin(this.elapsedVisual * 4.4);
      this.playerSprite.setScale(0.5 * (1 + breath * 0.022), 0.5 * (1 - breath * 0.026));
      this.playerSprite.rotation = 0;
    }

    if (anim === 'death') {
      this.playerSprite.clearTint();
      this.playerSprite.setAlpha(1);
    } else if (player.hitAnim > 0) {
      this.playerSprite.setTint(0xff8f80);
      this.playerSprite.setAlpha(1);
    } else {
      this.playerSprite.clearTint();
      this.playerSprite.setAlpha(player.invuln > 0 ? (Math.sin(this.elapsedVisual * 26) > 0 ? 0.55 : 1) : 1);
    }

    this.playerShadow.x = screenX;
    this.playerShadow.y = screenY + 14;
    this.playerShadow.setScale(0.74 - (lift / 10) * 0.14);
    this.playerShadow.setAlpha(player.dead ? 0.5 : 0.68 - (lift / 10) * 0.2);
    const playerDepth = -player.y + 2;
    this.playerSprite.setDepth(playerDepth + 0.2);
    this.playerShadow.setDepth(playerDepth);
    void dt;
  }

  // ---------------------------------------------------------------- entities

  private syncVehicles(): void {
    const seen = new Set<string>();
    const cam = this.engine.cameraY;
    for (const vehicle of this.engine.vehicles) {
      const sy = this.toScreenY(vehicle.y);
      if (sy < -90 || sy > VIEW_H + 90 || vehicle.x < -190 || vehicle.x > VIEW_W + 190) continue;
      seen.add(vehicle.id);
      let sprite = this.vehicleSprites.get(vehicle.id);
      if (!sprite) {
        sprite = this.add.image(vehicle.x, sy, vehicleTextureKey(vehicle.type, vehicle.id)).setScale(0.5).setOrigin(0.5, 0.5);
        this.vehicleSprites.set(vehicle.id, sprite);
      }
      sprite.x = vehicle.x;
      sprite.y = this.reduceMotion ? sy : sy + Math.sin(this.elapsedVisual * 26 + vehicle.x * 0.05) * 0.8;
      sprite.setFlipX(vehicle.dir === -1);
      sprite.setDepth(-vehicle.y + 0.8);
    }
    for (const [id, sprite] of this.vehicleSprites) {
      if (!seen.has(id)) {
        sprite.destroy();
        this.vehicleSprites.delete(id);
      }
    }
    void cam;
  }

  private hunterMuzzleScreen(hunter: Hunter): { x: number; y: number } {
    const player = this.engine.player;
    const facingRight = player.x >= hunter.x;
    return { x: hunter.x + (facingRight ? 15 : -15), y: this.toScreenY(hunter.y) - 23 };
  }

  private syncHunters(): void {
    const seen = new Set<string>();
    const player = this.engine.player;
    for (const hunter of this.engine.hunters) {
      const sy = this.toScreenY(hunter.y);
      if (sy < -130 || sy > VIEW_H + 130) continue;
      seen.add(hunter.id);
      const facingRight = player.x >= hunter.x;
      const aiming = hunter.state === 'aiming';
      const texture = `hunter_${hunter.type}_${aiming ? 'aim' : 'idle'}`;
      let sprite = this.hunterSprites.get(hunter.id);
      if (!sprite) {
        sprite = this.add.image(hunter.x, sy, texture).setOrigin(0.5, 0.74).setScale(0.5);
        this.hunterSprites.set(hunter.id, sprite);
        this.hunterTexture.set(hunter.id, texture);
        this.hunterFlip.set(hunter.id, facingRight);
      }
      if (this.hunterTexture.get(hunter.id) !== texture) {
        sprite.setTexture(texture);
        this.hunterTexture.set(hunter.id, texture);
      }
      if (this.hunterFlip.get(hunter.id) !== facingRight) {
        sprite.setFlipX(!facingRight);
        this.hunterFlip.set(hunter.id, facingRight);
      }
      sprite.x = hunter.x;
      sprite.y = sy + (aiming && !this.reduceMotion ? Math.sin(this.elapsedVisual * 22) * 0.7 : 0);
      sprite.setDepth(-hunter.y + 1);
    }
    for (const [id, sprite] of this.hunterSprites) {
      if (!seen.has(id)) {
        sprite.destroy();
        this.hunterSprites.delete(id);
        this.hunterTexture.delete(id);
        this.hunterFlip.delete(id);
      }
    }
  }

  private syncBullets(): void {
    const seen = new Set<string>();
    for (const bullet of this.engine.bullets) {
      seen.add(bullet.id);
      const sx = bullet.x;
      const sy = this.toScreenY(bullet.y);
      if (sy < -80 || sy > VIEW_H + 80) continue;
      let sprite = this.bulletSprites.get(bullet.id);
      if (!sprite) {
        sprite = this.add.image(sx, sy, 'bullet').setScale(0.58).setOrigin(0.5, 0.5).setDepth(9500);
        this.bulletSprites.set(bullet.id, sprite);
      }
      sprite.x = sx;
      sprite.y = sy;
      sprite.rotation = Math.atan2(-bullet.vy, bullet.vx);
    }
    for (const [id, sprite] of this.bulletSprites) {
      if (!seen.has(id)) {
        sprite.destroy();
        this.bulletSprites.delete(id);
      }
    }
  }

  private syncAcorns(dt: number): void {
    const seen = new Set<string>();
    for (const acorn of this.engine.acorns) {
      if (acorn.collected) continue;
      const sy = this.toScreenY(acorn.y);
      if (sy < -50 || sy > VIEW_H + 50) continue;
      seen.add(acorn.id);
      let sprite = this.acornSprites.get(acorn.id);
      if (!sprite) {
        sprite = this.add.image(acorn.x, sy, 'acorn').setOrigin(0.5, 0.62).setDepth(9000);
        this.acornSprites.set(acorn.id, sprite);
      }
      const bob = this.reduceMotion ? 0 : Math.sin(this.elapsedVisual * 3.2 + acorn.x * 0.05) * 2.4;
      sprite.x = acorn.x;
      sprite.y = sy + bob;
      const pulse = 0.56 + (this.reduceMotion ? 0 : Math.sin(this.elapsedVisual * 4.2 + acorn.x * 0.03) * 0.035);
      sprite.setScale(pulse);
      sprite.setDepth(-acorn.y + 0.6);
    }
    for (const [id, sprite] of this.acornSprites) {
      if (!seen.has(id)) {
        sprite.destroy();
        this.acornSprites.delete(id);
      }
    }
    void dt;
  }

  private syncTraps(): void {
    const seen = new Set<string>();
    for (const trap of this.engine.traps) {
      const sy = this.toScreenY(trap.y);
      if (sy < -70 || sy > VIEW_H + 70) continue;
      seen.add(trap.id);
      let sprite = this.trapSprites.get(trap.id);
      if (!sprite) {
        sprite = this.add.image(trap.x, sy, 'trap').setOrigin(0.5, 0.62).setScale(0.62);
        this.trapSprites.set(trap.id, sprite);
        this.trapTexture.set(trap.id, 'trap');
      }
      const texture = trap.armed ? 'trap' : 'trap_sprung';
      if (this.trapTexture.get(trap.id) !== texture) {
        sprite.setTexture(texture);
        this.trapTexture.set(trap.id, texture);
      }
      sprite.x = trap.x;
      sprite.y = sy;
      sprite.setDepth(-trap.y + 0.4);
    }
    for (const [id, sprite] of this.trapSprites) {
      if (!seen.has(id)) {
        sprite.destroy();
        this.trapSprites.delete(id);
        this.trapTexture.delete(id);
      }
    }
  }

  private syncSupports(): void {
    const seen = new Set<string>();
    for (const support of this.engine.supports) {
      const sy = this.toScreenY(support.y);
      if (sy < -90 || sy > VIEW_H + 90) continue;
      seen.add(support.id);
      let sprite = this.supportSprites.get(support.id);
      if (!sprite) {
        sprite = this.add.image(support.x, sy, support.sprite).setOrigin(0.5, 0.58).setDepth(-support.y + 0.2);
        this.supportSprites.set(support.id, sprite);
      }
      sprite.x = support.x;
      sprite.y = sy;
      sprite.setScale(support.scale * 0.5);
      sprite.setDepth(-support.y + 0.2);
    }
    for (const [id, sprite] of this.supportSprites) {
      if (!seen.has(id)) {
        sprite.destroy();
        this.supportSprites.delete(id);
      }
    }
  }

  private sortDepths(): void {
    // Depths are assigned analytically from world Y for consistent painter ordering.
  }

  // ---------------------------------------------------------------- overlay effects

  private syncAimOverlay(): void {
    this.fx.clear();
    const time = this.elapsedVisual;
    let bestText = '';
    let bestLocked = false;
    let bestPriority = -1;

    // Bullet trails sit underneath reticles.
    for (const bullet of this.engine.bullets) {
      const sx = bullet.x;
      const sy = this.toScreenY(bullet.y);
      const len = Math.hypot(bullet.vx, bullet.vy) || 1;
      const tx = sx - (bullet.vx / len) * 30;
      const ty = sy + (bullet.vy / len) * 30;
      this.fx.lineStyle(5, 0xffd66a, 0.34);
      this.fx.lineBetween(tx, ty, sx, sy);
      this.fx.lineStyle(2.2, 0xfff5c6, 0.72);
      this.fx.lineBetween(tx + (sx - tx) * 0.35, ty + (sy - ty) * 0.35, sx, sy);
    }

    for (const hunter of this.engine.hunters) {
      if (hunter.state !== 'aiming') continue;
      const profile = HUNTER_PROFILES[hunter.type];
      const color = profile.color;
      const hunterY = this.toScreenY(hunter.y);
      const muzzle = this.hunterMuzzleScreen(hunter);
      const tx = hunter.targetX;
      const ty = this.toScreenY(hunter.targetY);
      const progress = 1 - Math.max(0, Math.min(1, hunter.aimRemaining / Math.max(0.001, hunter.aimDuration)));
      const alpha = hunter.locked ? 0.95 : 0.48 + 0.2 * Math.sin(time * 17);
      const dx = tx - muzzle.x;
      const dy = ty - muzzle.y;
      const dist = Math.hypot(dx, dy);

      if (dist > 1) {
        const ux = dx / dist;
        const uy = dy / dist;
        const startX = muzzle.x + ux * 12;
        const startY = muzzle.y + uy * 12;
        if (hunter.locked) {
          this.fx.lineStyle(3, color, alpha);
          this.fx.lineBetween(startX, startY, tx, ty);
          this.fx.lineStyle(1.4, 0xffffff, 0.4);
          this.fx.lineBetween(startX, startY, tx, ty);
        } else {
          const dash = 14;
          const gap = 10;
          this.fx.lineStyle(2.2, color, alpha);
          for (let distance = 0; distance < dist - 30; distance += dash + gap) {
            const a = distance;
            const b = Math.min(distance + dash, dist - 28);
            this.fx.lineBetween(startX + ux * a, startY + uy * a, startX + ux * b, startY + uy * b);
          }
        }
      }

      // Warning marker above the hunter.
      const warnY = hunterY - 82;
      const pulseY = warnY + Math.sin(time * 9) * 2;
      this.fx.fillStyle(0x24170f, 0.85);
      this.fx.fillTriangle(hunter.x - 12, pulseY + 2, hunter.x + 12, pulseY + 2, hunter.x, pulseY - 18);
      this.fx.fillStyle(color, 1);
      this.fx.fillTriangle(hunter.x - 9.5, pulseY, hunter.x + 9.5, pulseY, hunter.x, pulseY - 14.5);
      this.fx.fillStyle(0x24170f, 1);
      this.fx.fillRect(hunter.x - 1.4, pulseY - 10.5, 2.8, 6.5);
      this.fx.fillCircle(hunter.x, pulseY - 1.6, 1.5);

      // Reticle at the locked/current target.
      const pulse = hunter.locked ? 1 + 0.12 * Math.sin(time * 22) : 1;
      const radius = 19 * pulse;
      this.fx.lineStyle(3.2, color, hunter.locked ? 1 : 0.82);
      this.fx.strokeCircle(tx, ty, radius);
      this.fx.lineBetween(tx - radius - 7, ty, tx - radius + 3, ty);
      this.fx.lineBetween(tx + radius - 3, ty, tx + radius + 7, ty);
      this.fx.lineBetween(tx, ty - radius - 7, tx, ty - radius + 3);
      this.fx.lineBetween(tx, ty + radius - 3, tx, ty + radius + 7);
      // Aim progress ring.
      this.fx.lineStyle(4, color, 0.92);
      this.fx.beginPath();
      this.fx.arc(tx, ty, radius + 7, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * progress, false);
      this.fx.strokePath();
      if (hunter.locked) {
        this.fx.lineStyle(3, 0xffffff, 0.92);
        this.fx.lineBetween(tx - 6, ty - 6, tx + 6, ty + 6);
        this.fx.lineBetween(tx + 6, ty - 6, tx - 6, ty + 6);
      }

      const priority = (hunter.locked ? 2 : 0) + (hunter.type === 'sniper' ? 1 : 0);
      if (priority > bestPriority) {
        bestPriority = priority;
        bestLocked = hunter.locked;
        bestText = `${profile.label.toUpperCase()} ${hunter.locked ? 'LOCKED — MOVE!' : 'IS AIMING — GET READY'}`;
      }
    }
    this.dangerText = bestText;
    this.dangerLocked = bestLocked;

    // Sink warning bar.
    const player = this.engine.player;
    const row = this.engine.rowAtY(player.y);
    if (this.engine.status === 'playing' && row?.type === 'water' && !player.standingSupportId && player.sinkTimer > 0.02) {
      const px = player.x;
      const py = this.toScreenY(player.y) - 46;
      const width = 46;
      const ratio = Math.max(0, Math.min(1, player.sinkTimer / WATER_GRACE));
      this.fx.fillStyle(0x24170f, 0.82);
      this.fx.fillRoundedRect(px - width / 2 - 2, py - 2, width + 4, 10, 4);
      this.fx.fillStyle(0x79d7ee, 1);
      this.fx.fillRoundedRect(px - width / 2, py, width * (1 - ratio), 6, 3);
    }
  }

  private syncFever(dt: number): void {
    const active = this.engine.feverActive;
    this.setFeverClass(active);
    const target = active
      ? (this.reduceMotion ? 0.045 : 0.07 + Math.sin(this.elapsedVisual * 8) * 0.025) * (0.55 + 0.45 * (this.engine.feverRemaining / FEVER_DURATION))
      : 0;
    const current = this.feverOverlay.alpha;
    this.feverOverlay.setAlpha(current + (target - current) * Math.min(1, dt * 10));
  }

  // ---------------------------------------------------------------- events & FX

  private consumeEvents(): void {
    const events = this.engine.drainEvents();
    for (const event of events) this.handleEvent(event);
  }

  private handleEvent(event: GameEvent): void {
    const cam = this.engine.cameraY;
    const sy = (worldY: number): number => VIEW_H - (worldY - cam);
    const shake = (duration: number, intensity: number): void => {
      if (this.reduceMotion) this.cameras.main.shake(Math.min(90, duration), intensity * 0.25);
      else this.cameras.main.shake(duration, intensity);
    };
    const burst = (
      emitter: Phaser.GameObjects.Particles.ParticleEmitter,
      count: number,
      worldX: number,
      worldY: number,
    ): void => {
      emitter.explode(count, worldX, sy(worldY));
    };

    switch (event.type) {
      case 'move':
        break;
      case 'land': {
        const x = event.x;
        const y = sy(event.y) + 14;
        if (event.rowType === 'water') {
          this.ringFx.explode(1, x, y + 6);
          this.splashFx.explode(4, x, y);
          this.audio.play('step');
        } else {
          this.audio.play('step');
          if (!this.reduceMotion) this.dustFx.explode(3, x, y);
        }
        break;
      }
      case 'dodge':
        this.audio.play('dodge');
        burst(this.dustFx, 8, event.x, event.y);
        break;
      case 'blocked':
        burst(this.dustFx, 2, event.x, event.y + 0.01);
        break;
      case 'near_miss':
        this.audio.play('near_miss');
        this.floatText(event.x, event.y + 16, `+${event.points} NEAR MISS!`, '#ffe27a', 21);
        burst(this.sparkFx, 9, event.x, event.y);
        shake(85, 0.0035);
        break;
      case 'acorn':
        this.audio.play('acorn');
        this.floatText(event.x, event.y + 14, `+${event.points}`, '#ffe27a', 20);
        burst(this.sparkFx, 7, event.x, event.y);
        break;
      case 'chunk_crossed':
        if (event.points > 0) {
          this.audio.play('chunk');
          const label = event.kind === 'stream' && event.clean ? `${event.title.toUpperCase()} — CLEAN!` : event.title.toUpperCase();
          this.floatText(event.x, event.y + 38, `${label}  +${event.points}`, '#fff3c4', 23, 950);
          burst(this.leafFx, 10, event.x, event.y + 8);
        }
        break;
      case 'milestone':
        this.audio.play('milestone');
        this.floatText(event.x, event.y + 42, `${event.meters} m!  +${event.points}`, '#ffe27a', 26, 1000);
        burst(this.sparkFx, 16, event.x, event.y + 10);
        break;
      case 'hit': {
        this.audio.play('hit');
        this.hitFlash.setAlpha(this.reduceMotion ? 0.14 : 0.3);
        this.tweens.killTweensOf(this.hitFlash);
        this.tweens.add({ targets: this.hitFlash, alpha: 0, duration: this.reduceMotion ? 130 : 300, ease: 'Cubic.easeOut' });
        this.floatText(event.x, event.y + 26, '-1 HEART', '#ff9588', 22);
        burst(this.leafFx, 8, event.x, event.y);
        burst(this.sparkFx, 5, event.x, event.y);
        if (event.source !== 'water') shake(240, 0.008);
        break;
      }
      case 'death':
        this.audio.play('death');
        this.deathDelay = this.reduceMotion ? 0.5 : 1.0;
        burst(this.leafFx, 18, event.x, event.y);
        burst(this.sparkFx, 10, event.x, event.y);
        shake(300, 0.007);
        break;
      case 'hunter_aim':
        this.audio.play('hunter_aim');
        break;
      case 'hunter_lock':
        this.audio.play('hunter_lock');
        break;
      case 'bullet_fire': {
        this.audio.play(`bullet_fire_${event.hunterType}`);
        const bx = event.x;
        const by = sy(event.y);
        const flash = this.add.image(bx, by, 'muzzle').setScale(0.62).setDepth(9520).setBlendMode(Phaser.BlendModes.ADD);
        flash.rotation = Math.atan2(-event.vy, event.vx);
        this.tweens.add({
          targets: flash,
          alpha: 0,
          scale: 0.95,
          duration: this.reduceMotion ? 90 : 150,
          ease: 'Cubic.easeOut',
          onComplete: () => flash.destroy(),
        });
        burst(this.sparkFx, 4, bx, event.y + (event.vy > 0 ? -8 : 8));
        if (event.hunterType === 'sniper') shake(70, 0.0028);
        break;
      }
      case 'bullet_dodge':
        this.audio.play('bullet_dodge');
        this.floatText(event.x, event.y + 28, `+${event.points} BULLET DODGE!`, '#9cecff', 21);
        burst(this.sparkFx, 8, event.x, event.y);
        break;
      case 'fever_start':
        this.audio.play('fever_start');
        this.floatText(event.x, event.y + 44, 'BUCK FEVER!', '#ffd34d', 31, 1000);
        burst(this.sparkFx, 20, event.x, event.y + 10);
        break;
      case 'fever_end':
        this.audio.play('fever_end');
        break;
      case 'trap':
        this.audio.play('trap');
        burst(this.sparkFx, event.hit ? 8 : 4, event.x, event.y);
        if (event.hit) this.floatText(event.x, event.y + 20, 'SNAP!', '#ffd0a8', 21);
        break;
      case 'trap_rearm':
        break;
      case 'sink':
        this.audio.play('splash');
        this.ringFx.explode(1, event.x, sy(event.y));
        burst(this.splashFx, 18, event.x, event.y);
        this.floatText(event.x, event.y + 22, 'SPLASH!', '#b8eeff', 22);
        shake(160, 0.004);
        break;
      case 'respawn':
        this.audio.play('respawn');
        burst(this.sparkFx, 7, event.x, event.y + 6);
        break;
      case 'celebrate':
        burst(this.sparkFx, 10, event.x, event.y + 14);
        break;
      case 'hunter_cancel':
        break;
    }
  }

  private floatText(worldX: number, worldY: number, text: string, color: string, size = 22, rise = 800): void {
    const label = this.add
      .text(worldX, this.toScreenY(worldY) - 18, text, {
        fontFamily: '"Lilita One", "Arial Black", Impact, sans-serif',
        fontSize: `${size}px`,
        color,
        stroke: '#24170f',
        strokeThickness: Math.max(4, Math.round(size * 0.22)),
        align: 'center',
      })
      .setOrigin(0.5, 0.5)
      .setDepth(9700);
    label.setShadow(0, 3, 'rgba(0,0,0,0.35)', 0, true, true);
    const targetX = Phaser.Math.Clamp(worldX, 110, VIEW_W - 110);
    label.x = targetX;
    const fromY = this.toScreenY(worldY) - 18;
    this.tweens.add({
      targets: label,
      y: fromY - (this.reduceMotion ? 24 : 46),
      alpha: { from: 1, to: 0 },
      duration: this.reduceMotion ? Math.min(650, rise) : rise,
      ease: 'Cubic.easeOut',
      onComplete: () => label.destroy(),
    });
  }
}

/** Boots Phaser once, registers the game scene inactive, then gets out of the way. */
export class BootScene extends Phaser.Scene {
  constructor() {
    super('BootScene');
  }

  create(): void {
    if (!this.scene.get('GameScene')) this.scene.add('GameScene', GameScene, false);
    this.game.events.emit('buck:phaser-ready');
  }
}

// Keep TypeScript aware of imported entity types used only for documentation.
export type SceneEntity = Vehicle | Bullet | Acorn;
export { FIXED_ANIMATIONS };
