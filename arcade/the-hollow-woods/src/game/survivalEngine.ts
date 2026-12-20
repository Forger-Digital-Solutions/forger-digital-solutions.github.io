import { SeededRng } from '@fds/arcade-sdk';
import {
  ALL_THREAT_IDS,
  BROADCAST_DURATION_SEC,
  CABIN_X,
  CABIN_Y,
  DAY_DURATION_SEC,
  FIXED_DT,
  NIGHT_DURATION_SEC,
  THREAT_SPECS,
  WORLD_HEIGHT,
  WORLD_WIDTH,
  type PhaseId,
  type ThreatId,
  type WeatherId,
} from './constants';
import type { HollowRunSummary } from './achievements';

export interface HollowInput {
  moveX: number;
  moveY: number;
  sprint: boolean;
  aimAngle: number;
  interactPressed: boolean;
  toggleFlashlightPressed: boolean;
  trapOrFlarePressed: boolean;
  throwFlarePressed: boolean;
  dashPressed: boolean;
}

export interface WallRect {
  x: number;
  y: number;
  w: number;
  h: number;
  blocksLight: boolean;
}

export interface WallSegment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface CabinDoor {
  id: string;
  label: string;
  x: number;
  y: number;
  w: number;
  h: number;
  orientation: 'h' | 'v';
  closed: boolean;
  hp: number;
  maxHp: number;
}

export interface CabinWindow {
  id: string;
  label: string;
  x: number;
  y: number;
  w: number;
  h: number;
  boards: number; // 0 = breached, 1..3 = boarded!
  maxBoards: number;
  rattleTimer: number;
}

export interface LootPickup {
  id: string;
  kind: 'wood' | 'oil' | 'flare' | 'medkit' | 'fuse';
  x: number;
  y: number;
  collected: boolean;
  autoPickup: boolean;
  label: string;
}

export interface ClueNote {
  id: string;
  landmark: string;
  x: number;
  y: number;
  text: string;
  discovered: boolean;
}

export interface LandmarkSite {
  id: string;
  name: string;
  x: number;
  y: number;
  radius: number;
  signDirX: number;
  signDirY: number;
}

export interface BearTrap {
  id: string;
  x: number;
  y: number;
  armed: boolean;
}

export interface ActiveFlare {
  x: number;
  y: number;
  life: number;
  maxLife: number;
}

export interface AcousticRipple {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  life: number;
  maxLife: number;
  color: number;
}

export interface WorldToast {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
}

export interface TreeObstacle {
  x: number;
  y: number;
  r: number;
  canopyR: number;
  shade: number;
}

export interface StalkerState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  mode: 'lurking' | 'prowling' | 'clawing' | 'stalking' | 'stunned' | 'recoiling';
  targetDoorId: string | null;
  targetWindowId: string | null;
  clawTimer: number;
  searMeter: number; // 0..1 when hit by direct flashlight!
  stunTimer: number;
  recoilTimer: number;
  attackCooldown: number;
  visibleAlpha: number;
}

export interface HollowEvent {
  type:
    | 'pickup'
    | 'fuse'
    | 'clue'
    | 'door'
    | 'board'
    | 'trap'
    | 'flare'
    | 'dash'
    | 'flashlight'
    | 'cue'
    | 'damage'
    | 'broadcast-start'
    | 'victory'
    | 'defeat';
  message?: string;
  severity?: 'info' | 'warn' | 'danger';
}

export class HollowSurvivalEngine {
  readonly rng: SeededRng;
  readonly threat: ThreatId;

  // Handcrafted Homestead Cabin Bounds: x [680..920], y [510..690]
  readonly cabinRect = { x: 680, y: 510, w: 240, h: 180 };
  readonly stovePos = { x: 730, y: 556 };
  readonly radioPos = { x: 874, y: 560 };

  readonly staticWalls: WallRect[] = [];
  readonly doors: CabinDoor[] = [];
  readonly windows: CabinWindow[] = [];
  readonly landmarks: LandmarkSite[] = [];
  readonly trails: Array<Array<{ x: number; y: number }>> = [];
  readonly trees: TreeObstacle[] = [];
  readonly pickups: LootPickup[] = [];
  readonly clues: ClueNote[] = [];
  readonly bearTraps: BearTrap[] = [];
  readonly flares: ActiveFlare[] = [];
  readonly ripples: AcousticRipple[] = [];
  readonly toasts: WorldToast[] = [];

  // Player state
  playerX = CABIN_X;
  playerY = CABIN_Y + 24;
  aimAngle = Math.PI * 0.5;
  hp = 100;
  maxHp = 100;
  stamina = 100;
  dashTimer = 0;
  dashCooldown = 0;
  dashDirX = 0;
  dashDirY = 0;
  invulnTimer = 0;

  // Supplies & Objectives
  wood = 4;
  oilCans = 2;
  battery = 100; // 0..100 current oil fuel
  flashlightOn = true;
  flaresCount = 1;
  medkits = 1;
  fusesCarried = 0;
  fusesInstalled = 0;
  stoveFuel = 65; // 0..100 warm cabin interior hearth
  itemsCrafted = 0;
  deducedThreat: ThreatId | null = null;

  // World cycle
  phase: PhaseId = 'day';
  dayNumber = 1;
  survivedNights = 0;
  phaseTimer = DAY_DURATION_SEC;
  weather: WeatherId = 'mist';
  elapsedSec = 0;
  score = 0;
  alive = true;
  victory = false;
  endReason = '';

  // Contextual in-world prompt
  contextualPrompt = '';
  contextualPos: { x: number; y: number } | null = null;

  // Stalker threat
  readonly stalker: StalkerState;
  private cueCooldown = 0;
  private footstepRippleTimer = 0;
  private pendingEvents: HollowEvent[] = [];
  private idSeq = 0;

  constructor(opts: { seed: string; threatOverride?: ThreatId }) {
    this.rng = new SeededRng(opts.seed);
    this.threat = opts.threatOverride ?? this.rng.pick(ALL_THREAT_IDS);
    this.weather = this.rng.pick(['clear', 'mist', 'rain'] as const);

    this.buildHandcraftedValley();
    this.stalker = {
      x: 240,
      y: 220,
      vx: 0,
      vy: 0,
      mode: 'lurking',
      targetDoorId: null,
      targetWindowId: null,
      clawTimer: 0,
      searMeter: 0,
      stunTimer: 0,
      recoilTimer: 0,
      attackCooldown: 0,
      visibleAlpha: 0,
    };
  }

  private nextId(p: string): string {
    this.idSeq += 1;
    return `${p}-${this.idSeq}`;
  }

  private buildHandcraftedValley(): void {
    const cx = this.cabinRect.x;
    const cy = this.cabinRect.y;
    const cw = this.cabinRect.w;
    const ch = this.cabinRect.h;
    const t = 14; // Wall thickness

    // Enterable Homestead Cabin Walls with TWO DOORWAYS (North/South) and TWO WINDOWS (West/East)!
    // North wall (gap 772..828 for North Back Door)
    this.staticWalls.push({ x: cx, y: cy, w: 92, h: t, blocksLight: true });
    this.staticWalls.push({ x: cx + 148, y: cy, w: 92, h: t, blocksLight: true });
    // South wall (gap 772..828 for South Front Door)
    this.staticWalls.push({ x: cx, y: cy + ch - t, w: 92, h: t, blocksLight: true });
    this.staticWalls.push({ x: cx + 148, y: cy + ch - t, w: 92, h: t, blocksLight: true });
    // West wall (gap 572..628 for West Window)
    this.staticWalls.push({ x: cx, y: cy + t, w: t, h: 48, blocksLight: true });
    this.staticWalls.push({ x: cx, y: cy + 118, w: t, h: 48, blocksLight: true });
    // East wall (gap 572..628 for East Window)
    this.staticWalls.push({ x: cx + cw - t, y: cy + t, w: t, h: 48, blocksLight: true });
    this.staticWalls.push({ x: cx + cw - t, y: cy + 118, w: t, h: 48, blocksLight: true });

    // Closeable Timber Doors
    this.doors.push(
      { id: 'door-south', label: 'South Front Door', x: 772, y: cy + ch - t, w: 56, h: t, orientation: 'h', closed: false, hp: 3, maxHp: 3 },
      { id: 'door-north', label: 'North Back Door', x: 772, y: cy, w: 56, h: t, orientation: 'h', closed: true, hp: 3, maxHp: 3 },
    );

    // Boardable Cabin Windows (start with 1 weathered plank each — reinforce to 3!)
    this.windows.push(
      { id: 'win-west', label: 'West Window', x: cx, y: cy + 62, w: t, h: 56, boards: 1, maxBoards: 3, rattleTimer: 0 },
      { id: 'win-east', label: 'East Window', x: cx + cw - t, y: cy + 62, w: t, h: 56, boards: 1, maxBoards: 3, rattleTimer: 0 },
    );

    // Three Handcrafted Forest Landmarks connected by Dirt Footpaths
    this.landmarks.push(
      { id: 'sawmill', name: 'Derelict Sawmill', x: 250, y: 600, radius: 110, signDirX: -1, signDirY: 0 },
      { id: 'watchtower', name: 'Sunken Watchtower', x: 800, y: 195, radius: 105, signDirX: 0, signDirY: -1 },
      { id: 'chapel', name: 'Root Chapel', x: 1350, y: 585, radius: 110, signDirX: 1, signDirY: 0 },
    );

    // Subtle landmark ruined walls (real cover & occlusion!)
    this.staticWalls.push(
      { x: 180, y: 525, w: 140, h: 12, blocksLight: true }, // Sawmill north shed wall
      { x: 180, y: 525, w: 12, h: 145, blocksLight: true }, // Sawmill west wall
      { x: 735, y: 130, w: 130, h: 12, blocksLight: true }, // Watchtower north wall
      { x: 1295, y: 515, w: 120, h: 12, blocksLight: true }, // Chapel stone wall
      { x: 1403, y: 515, w: 12, h: 135, blocksLight: true }, // Chapel east wall
    );

    // Footpaths radiating cleanly from Homestead clearing to all 3 landmarks
    this.trails.push(
      [
        { x: 800, y: 730 },
        { x: 640, y: 715 },
        { x: 460, y: 650 },
        { x: 260, y: 600 },
      ],
      [
        { x: 800, y: 475 },
        { x: 790, y: 340 },
        { x: 800, y: 210 },
      ],
      [
        { x: 965, y: 605 },
        { x: 1140, y: 615 },
        { x: 1335, y: 585 },
      ],
    );

    // Three Signal Fuses (1 per landmark — primary mission goal!)
    this.pickups.push(
      { id: 'fuse-1', kind: 'fuse', x: 235, y: 590, collected: false, autoPickup: false, label: 'Signal Fuse #1' },
      { id: 'fuse-2', kind: 'fuse', x: 800, y: 185, collected: false, autoPickup: false, label: 'Signal Fuse #2' },
      { id: 'fuse-3', kind: 'fuse', x: 1350, y: 575, collected: false, autoPickup: false, label: 'Signal Fuse #3' },
    );

    // Auto-pickup supplies scattered purposefully along trails & landmarks (zero tedious E-spam!)
    const supplyDrops: Array<{ kind: 'wood' | 'oil' | 'flare' | 'medkit'; x: number; y: number }> = [
      // Near Homestead yard
      { kind: 'wood', x: 635, y: 690 },
      { kind: 'wood', x: 965, y: 675 },
      { kind: 'oil', x: 740, y: 460 },
      // Sawmill trail & shed
      { kind: 'wood', x: 470, y: 642 },
      { kind: 'wood', x: 270, y: 645 },
      { kind: 'oil', x: 225, y: 560 },
      // Watchtower trail & ruins
      { kind: 'wood', x: 760, y: 345 },
      { kind: 'oil', x: 845, y: 215 },
      { kind: 'medkit', x: 755, y: 175 },
      // Chapel trail & altar
      { kind: 'wood', x: 1135, y: 625 },
      { kind: 'flare', x: 1310, y: 625 },
      { kind: 'oil', x: 1375, y: 555 },
      { kind: 'wood', x: 1290, y: 545 },
      { kind: 'medkit', x: 315, y: 560 },
    ];
    for (const s of supplyDrops) {
      this.pickups.push({
        id: this.nextId('loot'),
        kind: s.kind,
        x: s.x,
        y: s.y,
        collected: false,
        autoPickup: true,
        label: s.kind === 'wood' ? 'Wood Plank' : s.kind === 'oil' ? 'Lantern Oil' : s.kind === 'flare' ? 'Signal Flare' : 'Medkit',
      });
    }

    // Physical storytelling Clues (1 per landmark!)
    const spec = THREAT_SPECS[this.threat];
    this.clues.push(
      { id: 'clue-1', landmark: 'Derelict Sawmill', x: 295, y: 605, text: spec.clues[0], discovered: false },
      { id: 'clue-2', landmark: 'Sunken Watchtower', x: 842, y: 175, text: spec.clues[1], discovered: false },
      { id: 'clue-3', landmark: 'Root Chapel', x: 1335, y: 625, text: spec.clues[2], discovered: false },
    );

    // Dense atmospheric woodland pines avoiding cabin clearing, landmarks, and footpaths!
    for (let i = 0; i < 155; i++) {
      const tx = this.rng.range(60, WORLD_WIDTH - 60);
      const ty = this.rng.range(60, WORLD_HEIGHT - 60);
      if (this.isPointInClearingOrPath(tx, ty)) continue;
      if (this.trees.some((tr) => Math.hypot(tr.x - tx, tr.y - ty) < 52)) continue;
      this.trees.push({
        x: tx,
        y: ty,
        r: this.rng.range(13, 19),
        canopyR: this.rng.range(28, 44),
        shade: this.rng.pick([0x101d17, 0x13241c, 0x0d1813]),
      });
    }
  }

  private isPointInClearingOrPath(x: number, y: number): boolean {
    // Homestead yard clearing
    if (x > 610 && x < 990 && y > 440 && y < 765) return true;
    // Landmarks
    for (const lm of this.landmarks) {
      if (Math.hypot(lm.x - x, lm.y - y) < lm.radius + 32) return true;
    }
    // Trail corridors
    for (const path of this.trails) {
      for (let i = 0; i < path.length - 1; i++) {
        if (pointToSegmentDist(x, y, path[i]!.x, path[i]!.y, path[i + 1]!.x, path[i + 1]!.y) < 58) return true;
      }
    }
    return false;
  }

  isInsideCabin(x: number, y: number): boolean {
    const c = this.cabinRect;
    return x > c.x + 12 && x < c.x + c.w - 12 && y > c.y + 12 && y < c.y + c.h - 12;
  }

  /** Collect all wall segments that block flashlight rays (cabin walls + closed doors + landmark walls!). */
  getLightBlockingSegments(): WallSegment[] {
    const segs: WallSegment[] = [];
    const pushRect = (r: { x: number; y: number; w: number; h: number }) => {
      segs.push(
        { x1: r.x, y1: r.y, x2: r.x + r.w, y2: r.y },
        { x1: r.x + r.w, y1: r.y, x2: r.x + r.w, y2: r.y + r.h },
        { x1: r.x + r.w, y1: r.y + r.h, x2: r.x, y2: r.y + r.h },
        { x1: r.x, y1: r.y + r.h, x2: r.x, y2: r.y },
      );
    };
    for (const w of this.staticWalls) {
      if (w.blocksLight) pushRect(w);
    }
    for (const d of this.doors) {
      if (d.closed) pushRect(d);
    }
    return segs;
  }

  /** True 2D Raycast visibility fan from origin against solid walls & closed doors! */
  computeFlashlightPolygon(originX: number, originY: number, aimAngle: number, halfFov: number, maxRange: number, rayCount = 42): Array<{ x: number; y: number }> {
    const segs = this.getLightBlockingSegments();
    const pts: Array<{ x: number; y: number }> = [{ x: originX, y: originY }];
    for (let i = 0; i <= rayCount; i++) {
      const a = aimAngle - halfFov + (i / rayCount) * (halfFov * 2);
      const dx = Math.cos(a);
      const dy = Math.sin(a);
      let bestDist = maxRange;
      for (const s of segs) {
        const hit = raySegmentIntersect(originX, originY, dx, dy, s.x1, s.y1, s.x2, s.y2);
        if (hit !== null && hit < bestDist) bestDist = hit;
      }
      pts.push({ x: originX + dx * bestDist, y: originY + dy * bestDist });
    }
    return pts;
  }

  step(input: HollowInput, dt = FIXED_DT): HollowEvent[] {
    this.pendingEvents = [];
    if (!this.alive || this.victory) return this.pendingEvents;

    this.elapsedSec += dt;
    this.aimAngle = input.aimAngle;
    this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    this.dashCooldown = Math.max(0, this.dashCooldown - dt);
    this.cueCooldown = Math.max(0, this.cueCooldown - dt);

    // Update flares, ripples, toasts, window rattle timers
    this.updateFx(dt);

    // Phase & Timer progression
    this.updateDayNightBroadcast(dt);
    if (this.victory || !this.alive) return this.pendingEvents;

    // Stove fuel slowly burns down
    this.stoveFuel = Math.max(0, this.stoveFuel - dt * 0.72);

    // Flashlight toggle & battery / oil auto-refill
    if (input.toggleFlashlightPressed) {
      this.flashlightOn = !this.flashlightOn;
      this.pendingEvents.push({ type: 'flashlight' });
    }
    if (this.flashlightOn) {
      const drain = this.phase === 'day' ? 0.45 : 1.95;
      this.battery = Math.max(0, this.battery - dt * drain);
      if (this.battery <= 0 && this.oilCans > 0) {
        this.oilCans -= 1;
        this.battery = 100;
        this.addToast(this.playerX, this.playerY - 26, 'REFILLED OIL', '#f0c97e');
      }
    }

    // Emergency Dodge-Dash [Space]
    if (input.dashPressed && this.dashCooldown <= 0 && this.stamina >= 18) {
      const mag = Math.hypot(input.moveX, input.moveY);
      this.dashDirX = mag > 0.1 ? input.moveX / mag : Math.cos(this.aimAngle);
      this.dashDirY = mag > 0.1 ? input.moveY / mag : Math.sin(this.aimAngle);
      this.dashTimer = 0.22;
      this.dashCooldown = 1.35;
      this.stamina = Math.max(0, this.stamina - 20);
      this.pendingEvents.push({ type: 'dash' });
    }

    // Movement + Wall & Tree Collision
    this.updatePlayerMovement(input, dt);

    // Auto-pickup small wood/oil/flare/medkit items cleanly on walk-over!
    this.collectAutoPickups();

    // Quick Action [Q]: Place Bear Trap (2 Wood) OR Throw Flare
    if (input.throwFlarePressed) {
      this.throwFlare();
    } else if (input.trapOrFlarePressed) {
      if (this.wood >= 2) this.placeBearTrap();
      else if (this.flaresCount > 0) this.throwFlare();
      else this.addToast(this.playerX, this.playerY - 26, 'NEED 2 WOOD FOR TRAP', '#efb3a8');
    }

    // Contextual in-world prompt & [E] action
    this.computeContextualTarget();
    if (input.interactPressed) {
      this.executeContextualInteract();
    }

    // Update The Pale Stalker AI (active night siege + broadcast climax!)
    this.updateStalker(dt);

    return this.pendingEvents;
  }

  private updateDayNightBroadcast(dt: number): void {
    this.phaseTimer -= dt;
    if (this.phase === 'broadcast') {
      if (this.phaseTimer <= 0) {
        this.victory = true;
        this.score += 1500 + Math.round(this.hp * 6) + this.survivedNights * 250;
        this.endReason = 'Emergency broadcast completed! Extraction flare sighted over the ridge.';
        this.pendingEvents.push({ type: 'victory', message: 'RESCUE FLARE LAUNCHED — YOU SURVIVED!', severity: 'info' });
      }
      return;
    }

    if (this.phaseTimer <= 0) {
      if (this.phase === 'day') {
        this.phase = 'night';
        this.phaseTimer = NIGHT_DURATION_SEC;
        this.spawnStalkerAtEdge();
        this.pendingEvents.push({
          type: 'cue',
          message: `Night ${this.dayNumber} falls — get inside the cabin and guard the windows!`,
          severity: 'warn',
        });
      } else {
        this.survivedNights += 1;
        this.dayNumber += 1;
        this.score += 450;
        this.phase = 'day';
        this.phaseTimer = DAY_DURATION_SEC;
        this.stalker.mode = 'lurking';
        this.stalker.visibleAlpha = 0;
        this.pendingEvents.push({
          type: 'cue',
          message: `Dawn of Day ${this.dayNumber}. ${3 - this.fusesInstalled} Signal Fuses left to install.`,
          severity: 'info',
        });
      }
    }
  }

  private updatePlayerMovement(input: HollowInput, dt: number): void {
    let vx = 0;
    let vy = 0;
    const moving = Math.hypot(input.moveX, input.moveY) > 0.1;

    if (this.dashTimer > 0) {
      this.dashTimer -= dt;
      vx = this.dashDirX * 420;
      vy = this.dashDirY * 420;
    } else if (moving) {
      const len = Math.hypot(input.moveX, input.moveY);
      const nx = input.moveX / len;
      const ny = input.moveY / len;
      const sprinting = input.sprint && this.stamina > 6;
      const spd = sprinting ? 235 : 162;
      vx = nx * spd;
      vy = ny * spd;
      if (sprinting) {
        this.stamina = Math.max(0, this.stamina - dt * 26);
        this.footstepRippleTimer -= dt;
        if (this.footstepRippleTimer <= 0) {
          this.footstepRippleTimer = 0.38;
          this.addRipple(this.playerX, this.playerY, 64, 0x98a49e);
        }
      } else {
        this.stamina = Math.min(100, this.stamina + dt * (this.isInsideCabin(this.playerX, this.playerY) && this.stoveFuel > 5 ? 24 : 14));
      }
    } else {
      this.stamina = Math.min(100, this.stamina + dt * (this.isInsideCabin(this.playerX, this.playerY) && this.stoveFuel > 5 ? 32 : 20));
    }

    const nextX = Math.max(24, Math.min(WORLD_WIDTH - 24, this.playerX + vx * dt));
    if (!this.collidesWorld(nextX, this.playerY, 14, true)) this.playerX = nextX;
    const nextY = Math.max(24, Math.min(WORLD_HEIGHT - 24, this.playerY + vy * dt));
    if (!this.collidesWorld(this.playerX, nextY, 14, true)) this.playerY = nextY;
  }

  private collidesWorld(x: number, y: number, r: number, blockByWindows: boolean): boolean {
    for (const w of this.staticWalls) {
      if (circleIntersectsRect(x, y, r, w)) return true;
    }
    for (const d of this.doors) {
      if (d.closed && circleIntersectsRect(x, y, r, d)) return true;
    }
    if (blockByWindows) {
      for (const win of this.windows) {
        if (circleIntersectsRect(x, y, r, win)) return true;
      }
    }
    for (const tr of this.trees) {
      if (Math.hypot(tr.x - x, tr.y - y) < tr.r + r) return true;
    }
    return false;
  }

  private collectAutoPickups(): void {
    for (const p of this.pickups) {
      if (p.collected || !p.autoPickup) continue;
      if (Math.hypot(p.x - this.playerX, p.y - this.playerY) <= 34) {
        p.collected = true;
        if (p.kind === 'wood') {
          this.wood += 1;
          this.addToast(p.x, p.y - 16, '+1 WOOD', '#e7dbc2');
        } else if (p.kind === 'oil') {
          this.oilCans += 1;
          this.addToast(p.x, p.y - 16, '+1 OIL CAN', '#f0c97e');
        } else if (p.kind === 'flare') {
          this.flaresCount += 1;
          this.addToast(p.x, p.y - 16, '+1 FLARE', '#ff6b6b');
        } else if (p.kind === 'medkit') {
          this.medkits += 1;
          this.addToast(p.x, p.y - 16, '+1 MEDKIT', '#7ef0a8');
        }
        this.score += 40;
        this.pendingEvents.push({ type: 'pickup' });
      }
    }
  }

  placeBearTrap(): boolean {
    if (this.wood < 2) return false;
    this.wood -= 2;
    this.itemsCrafted += 1;
    const tx = this.playerX + Math.cos(this.aimAngle) * 28;
    const ty = this.playerY + Math.sin(this.aimAngle) * 28;
    this.bearTraps.push({ id: this.nextId('trap'), x: tx, y: ty, armed: true });
    this.addToast(tx, ty - 20, 'BEAR TRAP ARMED', '#f0c97e');
    this.pendingEvents.push({ type: 'board', message: 'Bear Trap armed — lures & stuns the Stalker for 4.5s.', severity: 'info' });
    return true;
  }

  throwFlare(): boolean {
    if (this.flaresCount <= 0) return false;
    this.flaresCount -= 1;
    const fx = Math.max(40, Math.min(WORLD_WIDTH - 40, this.playerX + Math.cos(this.aimAngle) * 105));
    const fy = Math.max(40, Math.min(WORLD_HEIGHT - 40, this.playerY + Math.sin(this.aimAngle) * 105));
    this.flares.push({ x: fx, y: fy, life: 9.5, maxLife: 9.5 });
    this.addToast(fx, fy - 20, 'FLARE LIT!', '#ff6b6b');
    this.pendingEvents.push({ type: 'flare', message: 'Crimson Flare burns — repels the Stalker!', severity: 'info' });
    return true;
  }

  useMedkit(): boolean {
    if (this.medkits <= 0 || this.hp >= this.maxHp) return false;
    this.medkits -= 1;
    this.hp = Math.min(this.maxHp, this.hp + 45);
    this.addToast(this.playerX, this.playerY - 24, '+45 HEALTH', '#7ef0a8');
    this.pendingEvents.push({ type: 'pickup' });
    return true;
  }

  craftItem(kind: 'trap' | 'flare' | 'heal'): boolean {
    if (kind === 'trap') return this.placeBearTrap();
    if (kind === 'flare' && this.wood >= 1 && this.oilCans >= 1) {
      this.wood -= 1;
      this.oilCans -= 1;
      this.flaresCount += 1;
      this.itemsCrafted += 1;
      return true;
    }
    if (kind === 'heal') return this.useMedkit();
    return false;
  }

  setDeduction(id: ThreatId): void {
    this.deducedThreat = id;
  }

  private computeContextualTarget(): void {
    const px = this.playerX;
    const py = this.playerY;

    // 1. Signal Fuse pickup (highest priority!)
    for (const p of this.pickups) {
      if (!p.collected && p.kind === 'fuse' && Math.hypot(p.x - px, p.y - py) < 58) {
        this.contextualPrompt = `[E] TAKE ${p.label.toUpperCase()}`;
        this.contextualPos = { x: p.x, y: p.y - 26 };
        return;
      }
    }

    // 2. Cabin Radio Console
    if (Math.hypot(this.radioPos.x - px, this.radioPos.y - py) < 62) {
      if (this.fusesCarried > 0) {
        this.contextualPrompt = `[E] INSTALL FUSE (${this.fusesInstalled}/3)`;
      } else if (this.fusesInstalled >= 3 && this.phase !== 'broadcast') {
        this.contextualPrompt = '[E] START RADIO BROADCAST!';
      } else if (this.phase === 'broadcast') {
        this.contextualPrompt = `TRANSMITTING... ${Math.ceil(this.phaseTimer)}s`;
      } else {
        this.contextualPrompt = `RADIO NEEDS ${3 - this.fusesInstalled} MORE FUSES`;
      }
      this.contextualPos = { x: this.radioPos.x, y: this.radioPos.y - 26 };
      return;
    }

    // 3. Cabin Doors (Open / Close!)
    for (const d of this.doors) {
      const cx = d.x + d.w / 2;
      const cy = d.y + d.h / 2;
      if (Math.hypot(cx - px, cy - py) < 58) {
        this.contextualPrompt = d.closed ? `[E] OPEN ${d.label.toUpperCase()}` : `[E] CLOSE ${d.label.toUpperCase()}`;
        this.contextualPos = { x: cx, y: cy - 22 };
        return;
      }
    }

    // 4. Cabin Windows (Board up — only prompt when repairable!)
    for (const w of this.windows) {
      const cx = w.x + w.w / 2;
      const cy = w.y + w.h / 2;
      if (Math.hypot(cx - px, cy - py) < 64 && w.boards < w.maxBoards) {
        this.contextualPrompt = this.wood > 0 ? `[E] BOARD WINDOW (${w.boards}/3 · 1 WOOD)` : `NEED WOOD (${w.boards}/3)`;
        this.contextualPos = { x: cx, y: cy - 24 };
        return;
      }
    }

    // 5. Cabin Stove
    if (Math.hypot(this.stovePos.x - px, this.stovePos.y - py) < 58) {
      this.contextualPrompt = this.wood > 0 ? '[E] STOKE STOVE (1 WOOD)' : `STOVE ${Math.round(this.stoveFuel)}%`;
      this.contextualPos = { x: this.stovePos.x, y: this.stovePos.y - 24 };
      return;
    }

    // 6. Clues
    for (const c of this.clues) {
      if (!c.discovered && Math.hypot(c.x - px, c.y - py) < 62) {
        this.contextualPrompt = `[E] INSPECT CLUE (${c.landmark.toUpperCase()})`;
        this.contextualPos = { x: c.x, y: c.y - 24 };
        return;
      }
    }

    this.contextualPrompt = '';
    this.contextualPos = null;
  }

  private executeContextualInteract(): void {
    const px = this.playerX;
    const py = this.playerY;

    // 1. Fuse
    for (const p of this.pickups) {
      if (!p.collected && p.kind === 'fuse' && Math.hypot(p.x - px, p.y - py) < 62) {
        p.collected = true;
        this.fusesCarried += 1;
        this.score += 250;
        this.addToast(p.x, p.y - 24, `${p.label.toUpperCase()} FOUND!`, '#7ef0a8');
        this.pendingEvents.push({
          type: 'fuse',
          message: `Recovered ${p.label}! Return to the Homestead Radio Console.`,
          severity: 'info',
        });
        return;
      }
    }

    // 2. Radio Console
    if (Math.hypot(this.radioPos.x - px, this.radioPos.y - py) < 66) {
      if (this.fusesCarried > 0) {
        this.fusesInstalled += this.fusesCarried;
        this.fusesCarried = 0;
        this.score += 200;
        this.addToast(this.radioPos.x, this.radioPos.y - 24, `FUSES: ${this.fusesInstalled}/3`, '#7ef0a8');
        if (this.fusesInstalled >= 3) {
          this.startBroadcastFinale();
        } else {
          this.pendingEvents.push({
            type: 'fuse',
            message: `Fuse installed (${this.fusesInstalled}/3). Find the remaining fuses along the trails.`,
            severity: 'info',
          });
        }
        return;
      }
      if (this.fusesInstalled >= 3 && this.phase !== 'broadcast') {
        this.startBroadcastFinale();
        return;
      }
    }

    // 3. Doors
    for (const d of this.doors) {
      const cx = d.x + d.w / 2;
      const cy = d.y + d.h / 2;
      if (Math.hypot(cx - px, cy - py) < 62) {
        // Don't trap player inside door rectangle
        if (!d.closed && circleIntersectsRect(px, py, 12, d)) {
          this.addToast(cx, cy - 20, 'STEP CLEAR OF DOOR', '#f0c97e');
          return;
        }
        d.closed = !d.closed;
        if (d.closed) d.hp = d.maxHp;
        this.pendingEvents.push({ type: 'door' });
        return;
      }
    }

    // 4. Windows
    for (const w of this.windows) {
      const cx = w.x + w.w / 2;
      const cy = w.y + w.h / 2;
      if (Math.hypot(cx - px, cy - py) < 68 && w.boards < w.maxBoards && this.wood > 0) {
        this.wood -= 1;
        w.boards += 1;
        this.itemsCrafted += 1;
        this.addToast(cx, cy - 48, `BOARDED (${w.boards}/3)`, '#e7dbc2');
        this.pendingEvents.push({ type: 'board' });
        return;
      }
    }

    // 5. Stove
    if (Math.hypot(this.stovePos.x - px, this.stovePos.y - py) < 62 && this.wood > 0) {
      this.wood -= 1;
      this.stoveFuel = Math.min(100, this.stoveFuel + 45);
      this.addToast(this.stovePos.x, this.stovePos.y - 22, 'STOVE STOKED!', '#f0c97e');
      this.pendingEvents.push({ type: 'board' });
      return;
    }

    // 6. Clues
    for (const c of this.clues) {
      if (!c.discovered && Math.hypot(c.x - px, c.y - py) < 66) {
        c.discovered = true;
        this.score += 180;
        this.addToast(c.x, c.y - 24, 'CLUE LOGGED!', '#f0c97e');
        this.pendingEvents.push({ type: 'clue', message: c.text, severity: 'info' });
        return;
      }
    }
  }

  private startBroadcastFinale(): void {
    this.phase = 'broadcast';
    this.phaseTimer = BROADCAST_DURATION_SEC;
    this.spawnStalkerAtEdge();
    this.addRipple(this.radioPos.x, this.radioPos.y, 280, 0x7ef0a8);
    this.pendingEvents.push({
      type: 'broadcast-start',
      message: 'EMERGENCY BROADCAST ACTIVE! HOLD THE CABIN FOR 35 SECONDS!',
      severity: 'danger',
    });
  }

  private spawnStalkerAtEdge(): void {
    const angle = this.rng.range(0, Math.PI * 2);
    this.stalker.x = Math.max(90, Math.min(WORLD_WIDTH - 90, CABIN_X + Math.cos(angle) * 380));
    this.stalker.y = Math.max(90, Math.min(WORLD_HEIGHT - 90, CABIN_Y + Math.sin(angle) * 340));
    this.stalker.mode = 'prowling';
    this.stalker.searMeter = 0;
    this.stalker.stunTimer = 0;
    this.stalker.recoilTimer = 0;
  }

  private updateStalker(dt: number): void {
    const st = this.stalker;
    st.attackCooldown = Math.max(0, st.attackCooldown - dt);

    // Daytime = lurking far out in pines (occasional eerie distant rustle only)
    if (this.phase === 'day') {
      st.visibleAlpha = Math.max(0, st.visibleAlpha - dt * 1.5);
      return;
    }

    // Check Bear Traps!
    if (st.stunTimer <= 0) {
      for (const trap of this.bearTraps) {
        if (trap.armed && Math.hypot(trap.x - st.x, trap.y - st.y) < 30) {
          trap.armed = false;
          st.stunTimer = 4.5;
          st.mode = 'stunned';
          this.score += 220;
          this.addToast(st.x, st.y - 26, 'CLANG! STALKER TRAPPED!', '#f0c97e');
          this.addRipple(st.x, st.y, 140, 0xff9b54);
          this.pendingEvents.push({ type: 'trap', message: 'CLANG! Bear Trap clamped the Stalker for 4.5s!', severity: 'warn' });
          break;
        }
      }
    }

    // Stunned in Bear Trap
    if (st.stunTimer > 0) {
      st.stunTimer -= dt;
      st.visibleAlpha = 0.95;
      return;
    }

    // Check active Crimson Flares (instant repulsion!)
    for (const fl of this.flares) {
      if (Math.hypot(fl.x - st.x, fl.y - st.y) < 210) {
        st.recoilTimer = Math.max(st.recoilTimer, 2.4);
        st.mode = 'recoiling';
      }
    }

    // Check Direct Flashlight Sear! (Must have clear line of sight — cabin walls block flashlight!)
    if (this.flashlightOn && this.battery > 0 && st.recoilTimer <= 0) {
      const dx = st.x - this.playerX;
      const dy = st.y - this.playerY;
      const dist = Math.hypot(dx, dy);
      if (dist < 320) {
        const angToStalker = Math.atan2(dy, dx);
        const angDiff = Math.abs(Math.atan2(Math.sin(angToStalker - this.aimAngle), Math.cos(angToStalker - this.aimAngle)));
        if (angDiff < 0.42 && this.hasLineOfSight(this.playerX, this.playerY, st.x, st.y)) {
          st.searMeter += dt * 1.05;
          st.visibleAlpha = 1;
          if (st.searMeter >= 1) {
            st.searMeter = 0;
            st.recoilTimer = 3.6;
            st.mode = 'recoiling';
            this.score += 120;
            this.addToast(st.x, st.y - 28, 'SEARED BACK!', '#d8f8ff');
            this.pendingEvents.push({ type: 'cue', message: 'Direct glare seared the Stalker back into the pines!', severity: 'info' });
          }
        } else {
          st.searMeter = Math.max(0, st.searMeter - dt * 0.6);
        }
      }
    }

    // Recoiling away from light / flare
    if (st.recoilTimer > 0) {
      st.recoilTimer -= dt;
      const awayX = st.x - this.playerX;
      const awayY = st.y - this.playerY;
      const len = Math.max(1, Math.hypot(awayX, awayY));
      st.x = Math.max(40, Math.min(WORLD_WIDTH - 40, st.x + (awayX / len) * 210 * dt));
      st.y = Math.max(40, Math.min(WORLD_HEIGHT - 40, st.y + (awayY / len) * 210 * dt));
      st.visibleAlpha = Math.max(0.2, st.visibleAlpha - dt * 0.5);
      return;
    }

    // Stalker Navigation: If player is inside cabin and no open path, attack nearest window or closed door!
    const playerInCabin = this.isInsideCabin(this.playerX, this.playerY);
    const stalkerInCabin = this.isInsideCabin(st.x, st.y);
    const baseSpeed = this.phase === 'broadcast' ? 148 : 118;
    // Wincing slowdown while directly seared by player's halogen beam!
    const aggroSpeed = st.searMeter > 0.08 ? baseSpeed * 0.35 : baseSpeed;

    let goalX = this.playerX;
    let goalY = this.playerY;

    if (playerInCabin && !stalkerInCabin) {
      // Find easiest entry: any open door or breached (0-board) window first, otherwise claw nearest window!
      const openDoor = this.doors.find((d) => !d.closed);
      const breachedWin = this.windows.find((w) => w.boards <= 0);
      if (openDoor) {
        goalX = openDoor.x + openDoor.w / 2;
        goalY = openDoor.y + openDoor.h / 2;
        st.mode = 'stalking';
      } else if (breachedWin) {
        goalX = breachedWin.x + breachedWin.w / 2;
        goalY = breachedWin.y + breachedWin.h / 2;
        st.mode = 'stalking';
      } else {
        // Pick closest boarded window to claw down!
        const win = this.windows[0] && this.windows[1]
          ? Math.hypot(this.windows[0].x - st.x, this.windows[0].y - st.y) <= Math.hypot(this.windows[1].x - st.x, this.windows[1].y - st.y)
            ? this.windows[0]
            : this.windows[1]
          : this.windows[0]!;
        const wx = win.x + win.w / 2 + (win.id === 'win-west' ? -22 : 22);
        const wy = win.y + win.h / 2;
        goalX = wx;
        goalY = wy;
        if (Math.hypot(wx - st.x, wy - st.y) < 34) {
          st.mode = 'clawing';
          st.clawTimer += dt;
          win.rattleTimer = 0.35;
          if (st.clawTimer >= (this.phase === 'broadcast' ? 2.1 : 2.8)) {
            st.clawTimer = 0;
            win.boards = Math.max(0, win.boards - 1);
            this.addRipple(win.x + win.w / 2, win.y + win.h / 2, 130, 0xefb3a8);
            this.pendingEvents.push({
              type: 'cue',
              message:
                win.boards > 0
                  ? `CRACK! Clawing at the ${win.label} (${win.boards}/3 boards left)!`
                  : `${win.label.toUpperCase()} BREACHED! IT'S CLIMBING INSIDE!`,
              severity: 'danger',
            });
            if (win.boards === 0) {
              // Step through breached window!
              st.x = win.x + (win.id === 'win-west' ? 32 : -20);
              st.y = win.y + win.h / 2;
            }
          }
          return;
        }
      }
    } else {
      st.mode = 'stalking';
    }

    const dx = goalX - st.x;
    const dy = goalY - st.y;
    const dist = Math.max(1, Math.hypot(dx, dy));
    const nx = st.x + (dx / dist) * aggroSpeed * dt;
    const ny = st.y + (dy / dist) * aggroSpeed * dt;
    // Stalker respects solid cabin walls & closed doors (must enter through open door or breached window!)
    if (!this.collidesStalker(nx, st.y)) st.x = nx;
    if (!this.collidesStalker(st.x, ny)) st.y = ny;

    // Periodic eerie directional sound ripples so muted & unmuted players sense it prowling outside walls!
    if (this.cueCooldown <= 0 && Math.hypot(st.x - this.playerX, st.y - this.playerY) < 420) {
      this.cueCooldown = 2.1;
      this.addRipple(st.x, st.y, 110, 0xefb3a8);
    }

    // Visible alpha rises when in direct line of sight
    const visible = this.hasLineOfSight(this.playerX, this.playerY, st.x, st.y) && Math.hypot(st.x - this.playerX, st.y - this.playerY) < 340;
    st.visibleAlpha = visible ? Math.min(1, st.visibleAlpha + dt * 4) : Math.max(0.08, st.visibleAlpha - dt * 1.4);

    // Claw slash damage on contact!
    if (Math.hypot(st.x - this.playerX, st.y - this.playerY) < 32 && st.attackCooldown <= 0 && this.invulnTimer <= 0) {
      st.attackCooldown = 1.65;
      this.invulnTimer = 0.85;
      this.hp = Math.max(0, this.hp - 34);
      this.addToast(this.playerX, this.playerY - 26, '-34 SLASHED!', '#ff6b6b');
      this.pendingEvents.push({ type: 'damage', message: 'Clawed in the dark! Dash clear or blind it with your beam!', severity: 'danger' });
      if (this.hp <= 0) {
        this.alive = false;
        this.endReason = `${THREAT_SPECS[this.threat].name} overwhelmed you in the timberline.`;
        this.pendingEvents.push({ type: 'defeat' });
      }
    }
  }

  private collidesStalker(x: number, y: number): boolean {
    for (const w of this.staticWalls) {
      if (circleIntersectsRect(x, y, 14, w)) return true;
    }
    for (const d of this.doors) {
      if (d.closed && circleIntersectsRect(x, y, 14, d)) return true;
    }
    for (const win of this.windows) {
      if (win.boards > 0 && circleIntersectsRect(x, y, 14, win)) return true;
    }
    return false;
  }

  hasLineOfSight(x1: number, y1: number, x2: number, y2: number): boolean {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const dist = Math.hypot(dx, dy);
    if (dist < 1) return true;
    const ux = dx / dist;
    const uy = dy / dist;
    for (const s of this.getLightBlockingSegments()) {
      const hit = raySegmentIntersect(x1, y1, ux, uy, s.x1, s.y1, s.x2, s.y2);
      if (hit !== null && hit < dist - 4) return false;
    }
    return true;
  }

  private addRipple(x: number, y: number, maxRadius: number, color: number): void {
    this.ripples.push({ x, y, radius: 10, maxRadius, life: 0.95, maxLife: 0.95, color });
    if (this.ripples.length > 14) this.ripples.shift();
  }

  private addToast(x: number, y: number, text: string, color: string): void {
    this.toasts.push({ x, y, text, color, life: 1.35 });
    if (this.toasts.length > 8) this.toasts.shift();
  }

  private updateFx(dt: number): void {
    for (const w of this.windows) w.rattleTimer = Math.max(0, w.rattleTimer - dt);
    for (let i = this.flares.length - 1; i >= 0; i--) {
      this.flares[i]!.life -= dt;
      if (this.flares[i]!.life <= 0) this.flares.splice(i, 1);
    }
    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const r = this.ripples[i]!;
      r.life -= dt;
      r.radius = r.maxRadius * (1 - r.life / r.maxLife);
      if (r.life <= 0) this.ripples.splice(i, 1);
    }
    for (let i = this.toasts.length - 1; i >= 0; i--) {
      const t = this.toasts[i]!;
      t.life -= dt;
      t.y -= 22 * dt;
      if (t.life <= 0) this.toasts.splice(i, 1);
    }
  }

  getSummary(mutedPlay: boolean): HollowRunSummary {
    const cluesFound = this.clues.filter((c) => c.discovered).length;
    return {
      score: Math.round(this.score),
      survivedNights: this.survivedNights + (this.victory ? 1 : 0),
      cluesFound,
      correctDeduction: this.deducedThreat === this.threat || this.victory,
      victory: this.victory,
      threat: this.threat,
      itemsCrafted: this.itemsCrafted,
      mutedPlay,
      durationSec: Math.round(this.elapsedSec),
    };
  }
}

function circleIntersectsRect(cx: number, cy: number, r: number, rect: { x: number; y: number; w: number; h: number }): boolean {
  const nearestX = Math.max(rect.x, Math.min(cx, rect.x + rect.w));
  const nearestY = Math.max(rect.y, Math.min(cy, rect.y + rect.h));
  const dx = cx - nearestX;
  const dy = cy - nearestY;
  return dx * dx + dy * dy < r * r;
}

function pointToSegmentDist(px: number, py: number, x1: number, y1: number, x2: number, y2: number): number {
  const vx = x2 - x1;
  const vy = y2 - y1;
  const lenSq = vx * vx + vy * vy;
  if (lenSq <= 0.0001) return Math.hypot(px - x1, py - y1);
  const t = Math.max(0, Math.min(1, ((px - x1) * vx + (py - y1) * vy) / lenSq));
  return Math.hypot(px - (x1 + t * vx), py - (y1 + t * vy));
}

function raySegmentIntersect(
  ox: number,
  oy: number,
  dx: number,
  dy: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): number | null {
  const sx = x2 - x1;
  const sy = y2 - y1;
  const denom = dx * sy - dy * sx;
  if (Math.abs(denom) < 1e-6) return null;
  const qpx = x1 - ox;
  const qpy = y1 - oy;
  const t = (qpx * sy - qpy * sx) / denom;
  const u = (qpx * dy - qpy * dx) / denom;
  if (t >= 0 && u >= 0 && u <= 1) return t;
  return null;
}
