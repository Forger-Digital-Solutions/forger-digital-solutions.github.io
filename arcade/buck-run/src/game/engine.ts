import {
  VIEW_W,
  VIEW_H,
  ROW_H,
  START_X,
  START_Y,
  PLAYER_HALF_W,
  PLAYER_HALF_H,
  PLAYER_MIN_X,
  PLAYER_MAX_X,
  MAX_HEARTS,
  HIT_INVULN,
  HIT_ANIM,
  CELEBRATE_TIME,
  HOP_DURATION,
  DODGE_DURATION,
  DODGE_STEPS,
  DODGE_COOLDOWN,
  WATER_GRACE,
  FEVER_MAX,
  FEVER_DURATION,
  FEVER_TIME_SCALE,
  FEVER_DODGE_COOLDOWN,
  PIXELS_PER_METER,
  NEAR_MISS_MARGIN,
  BULLET_HALF,
  BULLET_DODGE_RADIUS,
  DIRECTIONS,
  DIRECTION_VECTORS,
  type Direction,
  type GameMode,
} from './constants';
import { dailySeed, utcDateString } from './daily';
import { tierAt } from './difficulty';
import { addFever, canActivateFever, FEVER_ENERGY } from './fever';
import {
  HUNTER_PROFILES,
  aimDuration,
  reloadDuration,
  detectionRange,
  maxActiveAimers,
  rollAimError,
  type HunterArchetype,
} from './hunters';
import { Rng, forkSeed } from './rng';
import {
  SCORE_VALUES,
  CHUNK_BASE_POINTS,
  chunkPoints,
  distanceMetersFor,
  milestoneCountFor,
} from './scoring';
import { createRunStats, type RunStats } from './stats';
import {
  VEHICLE_SPECS,
  VEHICLE_TRACK,
  laneXAt,
  type VehicleType,
} from './traffic';
import {
  WorldGenerator,
  createStartRows,
  buildEngineSeed,
  type ChunkBundle,
  type ChunkDef,
  type ObstacleDef,
  type TrapDef,
  type WorldRow,
  type WaterSupportDef,
  type AcornSeed,
} from './world';

export type DamageSource = 'vehicle' | 'bullet' | 'trap' | 'water';
export type HunterState = 'idle' | 'aiming' | 'reloading';

export interface PlayerState {
  x: number;
  y: number;
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
  moving: boolean;
  hopT: number;
  hopDuration: number;
  hopDir: Direction | null;
  hopKind: 'step' | 'dodge' | null;
  hopCount: number;
  facing: Direction;
  dodgeCooldown: number;
  invuln: number;
  hitAnim: number;
  celebrate: number;
  standingSupportId: string | null;
  sinkTimer: number;
  dead: boolean;
}

export interface Vehicle {
  id: string;
  rowIndex: number;
  type: VehicleType;
  pos: number;
  width: number;
  height: number;
  halfW: number;
  halfH: number;
  speed: number;
  dir: 1 | -1;
  x: number;
  y: number;
  prevX: number;
  nearMissed: boolean;
}

export interface Hunter {
  id: string;
  rowIndex: number;
  chunkId: number;
  type: HunterArchetype;
  x: number;
  y: number;
  state: HunterState;
  timer: number;
  aimDuration: number;
  aimRemaining: number;
  targetX: number;
  targetY: number;
  locked: boolean;
  range: number;
}

export interface Bullet {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  life: number;
  maxLife: number;
  resolved: boolean;
  scored: boolean;
  dead: boolean;
  minDist: number;
  hunterType: HunterArchetype;
}

export interface Acorn extends AcornSeed {
  collected: boolean;
}

export type GameEvent =
  | { type: 'move'; dir: Direction }
  | { type: 'land'; x: number; y: number; rowType: string; moving: boolean }
  | { type: 'dodge'; x: number; y: number; dir: Direction }
  | { type: 'blocked'; x: number; y: number }
  | { type: 'near_miss'; x: number; y: number; points: number; vehicleType: VehicleType }
  | { type: 'acorn'; x: number; y: number; points: number }
  | { type: 'chunk_crossed'; x: number; y: number; kind: string; title: string; points: number; clean: boolean }
  | { type: 'milestone'; meters: number; points: number; x: number; y: number }
  | { type: 'hit'; x: number; y: number; source: DamageSource; hearts: number }
  | { type: 'death'; x: number; y: number; score: number; distanceM: number }
  | { type: 'hunter_aim'; hunterId: string; hunterType: HunterArchetype; x: number; y: number }
  | { type: 'hunter_lock'; hunterId: string; hunterType: HunterArchetype; targetX: number; targetY: number }
  | { type: 'bullet_fire'; hunterId: string; hunterType: HunterArchetype; x: number; y: number; vx: number; vy: number }
  | { type: 'bullet_dodge'; x: number; y: number; points: number }
  | { type: 'fever_start'; x: number; y: number; points: number }
  | { type: 'fever_end' }
  | { type: 'trap'; x: number; y: number; hit: boolean }
  | { type: 'trap_rearm'; x: number; y: number }
  | { type: 'sink'; x: number; y: number; hit: boolean }
  | { type: 'respawn'; x: number; y: number }
  | { type: 'celebrate'; x: number; y: number; title: string }
  | { type: 'hunter_cancel'; hunterId: string; x: number; y: number };

export interface GameEngineOptions {
  seed?: string;
  mode?: GameMode;
  dailyDate?: string;
}

const TAU = Math.PI * 2;

function sweptBulletHit(x: number, y: number, dx: number, dy: number): boolean {
  const halfW = PLAYER_HALF_W + BULLET_HALF + 1;
  const halfH = PLAYER_HALF_H + BULLET_HALF + 1;
  if ((!dx && Math.abs(x) >= halfW) || (!dy && Math.abs(y) >= halfH)) return false;
  const x1 = dx ? (-halfW - x) / dx : -Infinity;
  const x2 = dx ? (halfW - x) / dx : Infinity;
  const y1 = dy ? (-halfH - y) / dy : -Infinity;
  const y2 = dy ? (halfH - y) / dy : Infinity;
  return Math.max(0, Math.min(x1, x2), Math.min(y1, y2)) < Math.min(1, Math.max(x1, x2), Math.max(y1, y2));
}

export class GameEngine {
  readonly seed: string;
  readonly mode: GameMode;
  readonly dailyDate: string | undefined;

  status: 'playing' | 'gameover' = 'playing';
  paused = false;
  /** Fatal hit source for the results presentation; does not affect simulation. */
  deathCause: DamageSource | null = null;

  /** Real seconds since the run began (excluding pause). */
  time = 0;
  /** Hazard clock. Slows down during Buck Fever. */
  hazardTime = 0;
  elapsed = 0;

  rows = new Map<number, WorldRow>();
  chunks: ChunkDef[] = [];
  obstacles: ObstacleDef[] = [];
  vehicles: Vehicle[] = [];
  hunters: Hunter[] = [];
  bullets: Bullet[] = [];
  acorns: Acorn[] = [];
  traps: TrapDef[] = [];
  supports: WaterSupportDef[] = [];

  player: PlayerState;
  cameraY = 0;
  score = 0;
  distanceM = 0;
  maxY = START_Y;
  hearts = MAX_HEARTS;
  feverMeter = 0;
  feverRemaining = 0;
  dodgeCooldown = 0;
  difficulty = 0;
  stats: RunStats;
  lastSafe = { x: START_X, y: START_Y };
  events: GameEvent[] = [];

  private readonly aiRng: Rng;
  private readonly generator: WorldGenerator;
  private generatedUntilY = 0;
  private scoredDistanceAt = START_Y;
  private milestoneIndex = 0;
  private shotLockout = 0;
  private nextId = 0;
  private lastPruneY = -Infinity;

  private pendingMove: Direction | null = null;
  private dodgeRequested = false;
  private pendingDodgeDir: Direction | null = null;
  private feverRequested = false;

  constructor(options: GameEngineOptions = {}) {
    this.mode = options.mode ?? 'classic';
    const today = options.dailyDate ?? utcDateString();
    if (this.mode === 'daily') {
      this.dailyDate = today;
      this.seed = options.seed ?? dailySeed(today);
    } else {
      this.dailyDate = undefined;
      this.seed = options.seed ?? buildEngineSeed('classic');
    }

    this.aiRng = new Rng(forkSeed(this.seed, 'hunter-ai'));
    this.stats = createRunStats(this.mode);

    for (const row of createStartRows()) {
      this.rows.set(row.index, row);
    }
    this.generatedUntilY = 2 * ROW_H;
    this.generator = new WorldGenerator(this.seed, 2);

    this.player = {
      x: START_X,
      y: START_Y,
      startX: START_X,
      startY: START_Y,
      targetX: START_X,
      targetY: START_Y,
      moving: false,
      hopT: 0,
      hopDuration: HOP_DURATION,
      hopDir: null,
      hopKind: null,
      hopCount: 0,
      facing: 'up',
      dodgeCooldown: 0,
      invuln: 0,
      hitAnim: 0,
      celebrate: 0,
      standingSupportId: null,
      sinkTimer: 0,
      dead: false,
    };

    this.ensureGenerated();
  }

  get feverActive(): boolean {
    return this.feverRemaining > 0;
  }

  get activeAimers(): number {
    let count = 0;
    for (const hunter of this.hunters) {
      if (hunter.state === 'aiming') count++;
    }
    return count;
  }

  // ---------------------------------------------------------------- input API

  queueMove(dir: Direction): void {
    if (this.status !== 'playing' || this.paused) return;
    if (!DIRECTIONS.includes(dir)) return;
    this.pendingMove = dir;
  }

  /** Request a two-cell dodge. Without a direction, the buck dodges where it faces. */
  queueDodge(dir?: Direction): void {
    if (this.status !== 'playing' || this.paused) return;
    this.dodgeRequested = true;
    this.pendingDodgeDir = dir ?? null;
  }

  queueFever(): void {
    if (this.status !== 'playing' || this.paused) return;
    this.feverRequested = true;
  }

  pause(): void {
    if (this.status === 'playing') this.paused = true;
  }

  resume(): void {
    if (this.status === 'playing') this.paused = false;
  }

  drainEvents(): GameEvent[] {
    const out = this.events;
    this.events = [];
    return out;
  }

  rowAtY(y: number): WorldRow | undefined {
    return this.rows.get(Math.floor(y / ROW_H));
  }

  // ---------------------------------------------------------------- main update

  update(dtRaw: number): void {
    if (this.status !== 'playing' || this.paused) return;
    const dt = Math.max(0, Math.min(0.05, dtRaw));
    if (dt === 0) return;

    this.time += dt;
    this.elapsed += dt;

    // Real-time timers. Player actions are responsive at any frame rate.
    if (this.player.invuln > 0) this.player.invuln = Math.max(0, this.player.invuln - dt);
    if (this.player.hitAnim > 0) this.player.hitAnim = Math.max(0, this.player.hitAnim - dt);
    if (this.player.celebrate > 0) this.player.celebrate = Math.max(0, this.player.celebrate - dt);
    if (this.dodgeCooldown > 0) this.dodgeCooldown = Math.max(0, this.dodgeCooldown - dt);

    if (this.feverRemaining > 0) {
      this.feverRemaining = Math.max(0, this.feverRemaining - dt);
      if (this.feverRemaining === 0) this.events.push({ type: 'fever_end' });
    }
    const feverNow = this.feverRemaining > 0;
    const hzDt = dt * (feverNow ? FEVER_TIME_SCALE : 1);
    this.hazardTime += hzDt;
    if (this.shotLockout > 0) this.shotLockout = Math.max(0, this.shotLockout - hzDt);
    const playerPrevX = this.player.x;
    const playerPrevY = this.player.y;

    // Hazard movement: logs, then vehicles.
    this.updateSupports(hzDt);
    this.updateVehicles();

    // Fever activation request.
    if (this.feverRequested) {
      this.feverRequested = false;
      this.tryActivateFever();
    }

    // Queued player actions are handled when the buck is ready to move.
    if (!this.player.moving && this.status === 'playing') {
      if (this.dodgeRequested) {
        this.dodgeRequested = false;
        const dir = this.pendingDodgeDir ?? this.player.facing;
        this.pendingDodgeDir = null;
        if (this.dodgeCooldown <= 0) {
          const started = this.tryStartHop(dir, DODGE_STEPS, 'dodge');
          if (started) this.pendingMove = null;
        }
      }
      if (!this.player.moving && this.pendingMove) {
        const dir = this.pendingMove;
        this.pendingMove = null;
        this.tryStartHop(dir, 1, 'step');
      }
    }

    this.advanceHop(dt);

    // Camera only moves forward. The buck can never leave the bottom of the view.
    const desiredCamera = Math.max(0, this.player.y - VIEW_H * 0.58);
    if (desiredCamera > this.cameraY) this.cameraY = desiredCamera;
    this.difficulty = Math.max(0, this.cameraY / ROW_H / 20);

    this.ensureGenerated();
    this.refreshDistanceProgress();

    // Safe rest rows update the respawn point.
    const currentRow = this.rowAtY(this.player.y);
    if (currentRow && currentRow.type === 'rest' && !this.player.moving) {
      this.lastSafe.x = this.player.x;
      this.lastSafe.y = this.player.y;
    }

    // Water support and sink handling.
    const respawned = this.updateWaterState(dt);
    if (this.status !== 'playing') {
      this.finishTick();
      return;
    }

    // Traps.
    this.updateTraps(hzDt);
    if (this.status !== 'playing') {
      this.finishTick();
      return;
    }

    // Vehicles: collision and near-miss scoring.
    this.updateVehicleHazards();
    if (this.status !== 'playing') {
      this.finishTick();
      return;
    }

    // Existing bullets move and resolve before hunters can fire new ones.
    this.updateBullets(hzDt, respawned ? this.player.x : playerPrevX, respawned ? this.player.y : playerPrevY);
    if (this.status !== 'playing') {
      this.finishTick();
      return;
    }

    // Acorn pickups.
    this.updateAcorns();

    // Hunters aim, lock, and fire.
    this.updateHunters(hzDt);

    // Chunk completion and milestones.
    this.updateChunkCrossings();

    this.finishTick();
  }

  private finishTick(): void {
    this.stats.score = this.score;
    this.stats.durationSec = this.elapsed;
    this.stats.distanceM = this.distanceM;
    if (this.cameraY - this.lastPruneY > ROW_H * 1.5) this.pruneBehind();
  }

  // ---------------------------------------------------------------- player

  private advanceHop(dt: number): void {
    const player = this.player;
    if (!player.moving) return;
    player.hopT = Math.min(1, player.hopT + dt / player.hopDuration);
    player.x = player.startX + (player.targetX - player.startX) * player.hopT;
    player.y = player.startY + (player.targetY - player.startY) * player.hopT;
    if (player.hopT >= 1) {
      player.x = player.targetX;
      player.y = player.targetY;
      player.moving = false;
      // A two-row dodge can cross the only safe bank before a stream.
      if (player.hopKind === 'dodge' && player.targetY - player.startY > ROW_H) {
        const bank = this.rowAtY(player.startY + ROW_H);
        if (bank?.type === 'rest') this.lastSafe = { x: player.x, y: bank.y };
      }
      player.hopKind = null;
      player.hopDir = null;
      const row = this.rowAtY(player.y);
      this.events.push({
        type: 'land',
        x: player.x,
        y: player.y,
        rowType: row?.type ?? 'rest',
        moving: player.invuln > 0,
      });
    }
  }

  private minYAllowed(): number {
    return this.cameraY > 0.5 ? this.cameraY + 28 : START_Y;
  }

  private findBlockingObstacle(x: number, y: number): ObstacleDef | null {
    const allowedX = PLAYER_HALF_W - 4;
    const allowedY = PLAYER_HALF_H - 3;
    for (const obstacle of this.obstacles) {
      if (Math.abs(obstacle.y - y) < obstacle.halfH + allowedY && Math.abs(obstacle.x - x) < obstacle.halfW + allowedX) {
        return obstacle;
      }
    }
    return null;
  }

  private canOccupy(x: number, y: number): boolean {
    if (x < PLAYER_MIN_X - 0.01 || x > PLAYER_MAX_X + 0.01) {
      // Allow the buck to stay on a support/edge if it is already slightly clamped.
      if (x < PLAYER_MIN_X || x > PLAYER_MAX_X) return false;
    }
    if (y < this.minYAllowed() - 0.01) return false;
    return !this.findBlockingObstacle(x, y);
  }

  private tryStartHop(dir: Direction, steps: number, kind: 'step' | 'dodge'): boolean {
    const player = this.player;
    const vec = DIRECTION_VECTORS[dir];
    let usedSteps = steps;
    let tx = player.x + vec.x * ROW_H * usedSteps;
    let ty = player.y + vec.y * ROW_H * usedSteps;

    if (!this.canOccupy(tx, ty)) {
      if (usedSteps > 1) {
        // A dodge blocked two cells away still tries one cell.
        usedSteps = 1;
        tx = player.x + vec.x * ROW_H;
        ty = player.y + vec.y * ROW_H;
        if (!this.canOccupy(tx, ty)) {
          this.events.push({ type: 'blocked', x: player.x, y: player.y });
          return false;
        }
      } else {
        this.events.push({ type: 'blocked', x: player.x, y: player.y });
        return false;
      }
    }

    // A two-cell dodge cannot pass through a blocker on its first cell.
    if (usedSteps === 2) {
      const midX = player.x + vec.x * ROW_H;
      const midY = player.y + vec.y * ROW_H;
      if (this.findBlockingObstacle(midX, midY)) {
        this.events.push({ type: 'blocked', x: player.x, y: player.y });
        return false;
      }
    }

    player.facing = dir;
    player.startX = player.x;
    player.startY = player.y;
    player.targetX = tx;
    player.targetY = ty;
    player.moving = true;
    player.hopT = 0;
    player.hopDir = dir;
    player.hopKind = kind;
    player.hopDuration = kind === 'dodge' ? DODGE_DURATION : HOP_DURATION;
    player.standingSupportId = null;
    player.sinkTimer = 0;

    if (kind === 'dodge') {
      player.dodgeCooldown = this.feverActive ? FEVER_DODGE_COOLDOWN : DODGE_COOLDOWN;
      this.dodgeCooldown = player.dodgeCooldown;
      this.stats.dodges++;
      this.events.push({ type: 'dodge', x: player.x, y: player.y, dir });
    } else {
      player.hopCount++;
      this.events.push({ type: 'move', dir });
    }
    return true;
  }

  // ---------------------------------------------------------------- score & fever

  private addScoreRaw(points: number): void {
    if (points <= 0) return;
    this.score += points;
    this.stats.score = this.score;
  }

  /** Award skill points, doubling them during Buck Fever. Returns the points added. */
  private addScore(points: number, applyFever = true): number {
    if (points <= 0) return 0;
    const amount = applyFever && this.feverActive ? points * 2 : points;
    this.addScoreRaw(amount);
    return amount;
  }

  private gainFever(amount: number): void {
    this.feverMeter = addFever(this.feverMeter, amount, this.feverActive);
  }

  private tryActivateFever(): boolean {
    if (!canActivateFever(this.feverMeter, this.feverActive, this.feverRemaining)) return false;
    const points = SCORE_VALUES.feverActivate;
    this.feverMeter = 0;
    this.feverRemaining = FEVER_DURATION;
    this.addScoreRaw(points);
    this.stats.feverActivations++;
    this.events.push({ type: 'fever_start', x: this.player.x, y: this.player.y, points });
    return true;
  }

  private refreshDistanceProgress(): void {
    this.maxY = Math.max(this.maxY, this.player.y);
    const multiplier = this.feverActive ? 2 : 1;
    while (this.maxY - this.scoredDistanceAt >= 10) {
      this.scoredDistanceAt += 10;
      this.addScoreRaw(SCORE_VALUES.perTenPixels * multiplier);
    }

    this.distanceM = distanceMetersFor(this.maxY, START_Y, PIXELS_PER_METER);
    this.stats.distanceM = this.distanceM;
    this.stats.score = this.score;

    const reached = milestoneCountFor(this.distanceM);
    while (reached > this.milestoneIndex) {
      this.milestoneIndex++;
      this.gainFever(FEVER_ENERGY.milestone);
      const points = this.addScore(SCORE_VALUES.milestone);
      this.events.push({
        type: 'milestone',
        meters: this.milestoneIndex * 100,
        points,
        x: this.player.x,
        y: this.player.y,
      });
    }
  }

  // ---------------------------------------------------------------- hazards

  private updateSupports(hzDt: number): void {
    for (const support of this.supports) {
      if (support.kind !== 'log' || support.amp === 0) continue;
      const nextX = support.baseX + support.amp * Math.sin(support.phase + this.hazardTime * support.speed);
      const delta = nextX - support.x;
      support.x = nextX;
      if (this.player.standingSupportId === support.id && !this.player.moving) {
        this.player.x = Math.max(PLAYER_MIN_X, Math.min(PLAYER_MAX_X, this.player.x + delta));
      }
    }
    // Keep hazard time delta referenced for readability; logs are driven by hazardTime.
    void hzDt;
  }

  private updateVehicles(): void {
    for (const vehicle of this.vehicles) {
      const nextX = laneXAt(vehicle.pos, vehicle.dir, vehicle.speed, this.hazardTime);
      // Detect a wrap around the circular track and re-arm near-miss scoring.
      if (vehicle.dir === 1 && nextX < vehicle.prevX - VEHICLE_TRACK * 0.5) vehicle.nearMissed = false;
      if (vehicle.dir === -1 && nextX > vehicle.prevX + VEHICLE_TRACK * 0.5) vehicle.nearMissed = false;
      vehicle.prevX = nextX;
      vehicle.x = nextX;
    }
  }

  private updateVehicleHazards(): void {
    const player = this.player;
    for (const vehicle of this.vehicles) {
      const dx = Math.abs(vehicle.x - player.x);
      const dy = Math.abs(vehicle.y - player.y);
      const closeY = dy < vehicle.halfH + PLAYER_HALF_H;

      if (closeY && dx < vehicle.halfW + PLAYER_HALF_W - 2) {
        // Overlap. If the buck is invulnerable the car still cannot be farmed for near misses.
        vehicle.nearMissed = true;
        if (player.invuln <= 0) {
          this.applyDamage('vehicle', player.x, player.y);
          if (this.status !== 'playing') return;
        }
      } else if (closeY && dx < vehicle.halfW + PLAYER_HALF_W + NEAR_MISS_MARGIN && !vehicle.nearMissed) {
        vehicle.nearMissed = true;
        this.stats.nearMisses++;
        this.gainFever(FEVER_ENERGY.nearMiss);
        const points = this.addScore(SCORE_VALUES.nearMiss);
        this.events.push({
          type: 'near_miss',
          x: player.x,
          y: player.y,
          points,
          vehicleType: vehicle.type,
        });
      }
    }
  }

  private updateTraps(hzDt: number): void {
    const player = this.player;
    for (const trap of this.traps) {
      if (!trap.armed) {
        trap.respawn -= hzDt;
        if (trap.respawn <= 0) {
          trap.armed = true;
          trap.respawn = 0;
          this.events.push({ type: 'trap_rearm', x: trap.x, y: trap.y });
        }
        continue;
      }
      if (Math.abs(trap.x - player.x) < 19 + PLAYER_HALF_W - 4 && Math.abs(trap.y - player.y) < 13 + PLAYER_HALF_H - 2) {
        trap.armed = false;
        trap.respawn = 2.6;
        this.stats.trapsTriggered++;
        const hit = player.invuln <= 0;
        this.events.push({ type: 'trap', x: trap.x, y: trap.y, hit });
        if (hit) {
          this.applyDamage('trap', player.x, player.y);
          if (this.status !== 'playing') return;
        }
      }
    }
  }

  private updateAcorns(): void {
    const player = this.player;
    for (const acorn of this.acorns) {
      if (acorn.collected) continue;
      if (Math.abs(acorn.x - player.x) <= 26 && Math.abs(acorn.y - player.y) <= 24) {
        acorn.collected = true;
        this.stats.acorns++;
        this.gainFever(FEVER_ENERGY.acorn);
        const points = this.addScore(SCORE_VALUES.acorn);
        this.events.push({ type: 'acorn', x: acorn.x, y: acorn.y, points });
      }
    }
  }

  private supportUnderPlayer(rowIndex: number): WaterSupportDef | null {
    for (const support of this.supports) {
      if (support.rowIndex === rowIndex && Math.abs(support.x - this.player.x) <= support.halfW + 2) {
        return support;
      }
    }
    return null;
  }

  private updateWaterState(dt: number): boolean {
    const player = this.player;
    const row = this.rowAtY(player.y);
    if (!row || row.type !== 'water') {
      player.standingSupportId = null;
      player.sinkTimer = 0;
      return false;
    }

    if (player.moving) {
      player.standingSupportId = null;
      return false;
    }

    const support = this.supportUnderPlayer(row.index);
    if (support) {
      player.standingSupportId = support.id;
      player.sinkTimer = 0;
      return false;
    }

    player.standingSupportId = null;
    player.sinkTimer += dt;
    if (player.sinkTimer >= WATER_GRACE) {
      player.sinkTimer = 0;
      this.handleSink();
      return true;
    }
    return false;
  }

  private handleSink(): void {
    const oldX = this.player.x;
    const oldY = this.player.y;
    const row = this.rowAtY(oldY);
    if (row) {
      const chunk = this.chunks.find((candidate) => candidate.id === row.chunkId);
      if (chunk && chunk.kind === 'stream') chunk.soaked = true;
    }
    const hit = this.player.invuln <= 0;
    this.events.push({ type: 'sink', x: oldX, y: oldY, hit });
    this.resetToSafe();
    if (hit) this.applyDamage('water', oldX, oldY);
    this.events.push({ type: 'respawn', x: this.player.x, y: this.player.y });
  }

  private resetToSafe(): void {
    const player = this.player;
    player.x = this.lastSafe.x;
    player.y = this.lastSafe.y;
    player.startX = player.x;
    player.startY = player.y;
    player.targetX = player.x;
    player.targetY = player.y;
    player.moving = false;
    player.hopT = 0;
    player.hopKind = null;
    player.hopDir = null;
    player.standingSupportId = null;
    player.sinkTimer = 0;
    player.celebrate = 0;
  }

  private applyDamage(source: DamageSource, x: number, y: number): void {
    if (this.status !== 'playing' || this.player.invuln > 0) return;
    this.hearts = Math.max(0, this.hearts - 1);
    this.stats.damageTaken++;
    this.player.invuln = HIT_INVULN;
    this.player.hitAnim = HIT_ANIM;
    this.player.celebrate = 0;
    this.events.push({ type: 'hit', x, y, source, hearts: this.hearts });
    if (this.hearts <= 0) {
      this.deathCause = source;
      this.finishRun();
    }
  }

  private finishRun(): void {
    if (this.status === 'gameover') return;
    this.stats.score = this.score;
    this.stats.durationSec = this.elapsed;
    this.stats.distanceM = this.distanceM;
    this.status = 'gameover';
    this.player.dead = true;
    this.player.moving = false;
    this.player.hopKind = null;
    this.player.hopDir = null;
    this.pendingMove = null;
    this.dodgeRequested = false;
    this.feverRequested = false;
    this.events.push({
      type: 'death',
      x: this.player.x,
      y: this.player.y,
      score: this.score,
      distanceM: this.distanceM,
    });
  }

  // ---------------------------------------------------------------- hunters & bullets

  private updateBullets(hzDt: number, playerPrevX: number, playerPrevY: number): void {
    const player = this.player;
    for (const bullet of this.bullets) {
      if (bullet.dead) continue;
      const prevX = bullet.x - playerPrevX;
      const prevY = bullet.y - playerPrevY;
      bullet.x += bullet.vx * hzDt;
      bullet.y += bullet.vy * hzDt;
      bullet.life += hzDt;
      const nextX = bullet.x - player.x;
      const nextY = bullet.y - player.y;
      const dx = nextX - prevX;
      const dy = nextY - prevY;
      const lengthSq = dx * dx + dy * dy;
      const nearest = lengthSq ? Math.max(0, Math.min(1, -(prevX * dx + prevY * dy) / lengthSq)) : 0;
      bullet.minDist = Math.min(bullet.minDist, Math.hypot(prevX + dx * nearest, prevY + dy * nearest));

      if (!bullet.resolved) {
        if (sweptBulletHit(prevX, prevY, dx, dy)) {
          bullet.resolved = true;
          bullet.scored = true;
          bullet.dead = true;
          if (player.invuln <= 0) {
            this.applyDamage('bullet', player.x, player.y);
            if (this.status !== 'playing') return;
          }
        } else if (!bullet.scored && ((prevY > 0 && nextY <= 0) || (prevY < 0 && nextY >= 0))) {
          bullet.scored = true;
          if (Math.abs(prevX - dx * prevY / dy) <= BULLET_DODGE_RADIUS) this.awardBulletDodge(bullet.x, bullet.y);
        }
      }

      const outside =
        bullet.x < -90 ||
        bullet.x > VIEW_W + 90 ||
        bullet.y < this.cameraY - 100 ||
        bullet.y > player.y + 900;
      if (!bullet.dead && (bullet.life >= bullet.maxLife || outside)) {
        if (!bullet.resolved && !bullet.scored) {
          bullet.scored = true;
          if (bullet.minDist <= BULLET_DODGE_RADIUS) this.awardBulletDodge(bullet.x, bullet.y);
        }
        bullet.dead = true;
      }
    }
    this.bullets = this.bullets.filter((bullet) => !bullet.dead);
  }

  private awardBulletDodge(x: number, y: number): void {
    this.stats.bulletsDodged++;
    this.gainFever(FEVER_ENERGY.bulletDodge);
    const points = this.addScore(SCORE_VALUES.bulletDodge);
    this.events.push({ type: 'bullet_dodge', x, y, points });
  }

  private updateHunters(hzDt: number): void {
    const player = this.player;
    const playerRow = this.rowAtY(player.y);
    const playerSafe = !playerRow || playerRow.type === 'rest';
    const fever = this.feverActive;
    let activeAimers = this.activeAimers;

    for (const hunter of this.hunters) {
      const profile = HUNTER_PROFILES[hunter.type];
      const tier = tierAt(hunter.chunkId);
      const dist = Math.hypot(player.x - hunter.x, player.y - hunter.y);
      const ahead = hunter.y - player.y;

      if (hunter.state === 'aiming') {
        if (playerSafe || ahead < 8 || dist > hunter.range * 1.35 || player.dead) {
          hunter.state = 'idle';
          hunter.locked = false;
          hunter.timer = 0.7;
          activeAimers = Math.max(0, activeAimers - 1);
          this.events.push({ type: 'hunter_cancel', hunterId: hunter.id, x: hunter.x, y: hunter.y });
          continue;
        }

        hunter.aimRemaining -= hzDt;
        const lockThreshold = hunter.aimDuration * profile.lockFraction;
        if (!hunter.locked && hunter.aimRemaining <= lockThreshold) {
          hunter.locked = true;
          const target = this.computeHunterTarget(hunter, dist, tier);
          hunter.targetX = target.x;
          hunter.targetY = target.y;
          this.events.push({
            type: 'hunter_lock',
            hunterId: hunter.id,
            hunterType: hunter.type,
            targetX: hunter.targetX,
            targetY: hunter.targetY,
          });
        }
        if (!hunter.locked) {
          // The warning line tracks the buck until the final lock window.
          hunter.targetX = player.x;
          hunter.targetY = player.y;
        }
        if (hunter.aimRemaining <= 0) {
          this.fireHunter(hunter, tier);
          activeAimers = Math.max(0, activeAimers - 1);
        }
        continue;
      }

      if (hunter.timer > 0) {
        hunter.timer = Math.max(0, hunter.timer - hzDt);
        if (hunter.state === 'reloading' && hunter.timer === 0) {
          hunter.state = 'idle';
        }
        continue;
      }

      if (hunter.state === 'idle') {
        const mayStart =
          !playerSafe &&
          ahead >= 8 &&
          dist <= hunter.range &&
          activeAimers < maxActiveAimers(hunter.chunkId) &&
          this.shotLockout <= 0 &&
          player.invuln <= 0.25 &&
          !player.dead;
        if (mayStart) {
          hunter.state = 'aiming';
          hunter.aimDuration = aimDuration(hunter.type, tier) * (fever ? 1.18 : 1);
          hunter.aimRemaining = hunter.aimDuration;
          hunter.locked = false;
          hunter.targetX = player.x;
          hunter.targetY = player.y;
          activeAimers++;
          this.events.push({
            type: 'hunter_aim',
            hunterId: hunter.id,
            hunterType: hunter.type,
            x: hunter.x,
            y: hunter.y,
          });
        }
      }
    }
  }

  private computeHunterTarget(hunter: Hunter, dist: number, tier: number): { x: number; y: number } {
    const profile = HUNTER_PROFILES[hunter.type];
    const travel = dist / Math.max(1, profile.bulletSpeed);
    const player = this.player;
    let leadX = 0;
    let leadY = 0;
    if (player.moving) {
      const vx = (player.targetX - player.startX) / player.hopDuration;
      const vy = (player.targetY - player.startY) / player.hopDuration;
      leadX = vx * travel * profile.predict;
      leadY = vy * travel * profile.predict;
    }
    const error = rollAimError(this.aiRng, hunter.type, tier);
    const angle = this.aiRng.range(0, TAU);
    return {
      x: Math.max(8, Math.min(VIEW_W - 8, player.x + leadX + Math.cos(angle) * error.radius)),
      y: player.y + leadY + Math.sin(angle) * error.radius,
    };
  }

  private fireHunter(hunter: Hunter, tier: number): void {
    const profile = HUNTER_PROFILES[hunter.type];
    let dx = hunter.targetX - hunter.x;
    let dy = hunter.targetY - hunter.y;
    let length = Math.hypot(dx, dy);
    if (length < 1) {
      dx = 0;
      dy = -1;
      length = 1;
    }
    const nx = dx / length;
    const ny = dy / length;
    const speed = profile.bulletSpeed * (1 + 0.1 * tier);
    const bullet: Bullet = {
      id: `b-${this.nextId++}`,
      x: hunter.x + nx * 17,
      y: hunter.y + ny * 17,
      vx: nx * speed,
      vy: ny * speed,
      radius: BULLET_HALF,
      life: 0,
      maxLife: 2.6,
      resolved: false,
      scored: false,
      dead: false,
      minDist: Infinity,
      hunterType: hunter.type,
    };
    this.bullets.push(bullet);
    hunter.state = 'reloading';
    hunter.timer = reloadDuration(hunter.type, tier);
    hunter.locked = false;
    this.shotLockout = 0.65;
    this.events.push({
      type: 'bullet_fire',
      hunterId: hunter.id,
      hunterType: hunter.type,
      x: bullet.x,
      y: bullet.y,
      vx: bullet.vx,
      vy: bullet.vy,
    });
  }

  // ---------------------------------------------------------------- world progress

  private updateChunkCrossings(): void {
    const player = this.player;
    for (const chunk of this.chunks) {
      if (chunk.crossed || player.y <= chunk.yEnd + 2) continue;
      chunk.crossed = true;
      const base = CHUNK_BASE_POINTS[chunk.kind] ?? 0;
      if (base <= 0) continue;

      let clean = true;
      if (chunk.kind === 'stream') {
        clean = !chunk.soaked;
        this.stats.streamsCrossed++;
        if (clean) this.stats.streamsClean++;
        this.gainFever(FEVER_ENERGY.streamCross);
      } else if (chunk.kind === 'highway') {
        this.stats.highwaysCrossed++;
        this.gainFever(FEVER_ENERGY.highwayCross);
      } else if (chunk.kind === 'road') {
        this.stats.roadsCrossed++;
        this.gainFever(FEVER_ENERGY.roadCross);
      } else if (chunk.kind === 'forest') {
        this.stats.forestsCrossed++;
        this.gainFever(FEVER_ENERGY.forestCross);
      } else if (chunk.kind === 'hunting') {
        this.stats.huntingCrossed++;
        this.gainFever(FEVER_ENERGY.huntingCross);
      }

      const multiplier = this.feverActive ? 2 : 1;
      const points = chunkPoints(chunk.kind, chunk.tier, multiplier);
      this.addScoreRaw(points);
      this.events.push({
        type: 'chunk_crossed',
        x: player.x,
        y: player.y,
        kind: chunk.kind,
        title: chunk.title,
        points,
        clean,
      });

      if (chunk.heavy) {
        player.celebrate = CELEBRATE_TIME;
        const title = chunk.kind === 'stream' && !clean ? `${chunk.title} (soaked!)` : chunk.title;
        this.events.push({ type: 'celebrate', x: player.x, y: player.y, title });
      }
    }
  }

  ensureGenerated(): void {
    const target = this.cameraY + VIEW_H + 8 * ROW_H;
    let guard = 0;
    while (this.generatedUntilY < target && guard < 8) {
      guard++;
      this.registerBundle(this.generator.next());
    }
  }

  private registerBundle(bundle: ChunkBundle): void {
    this.chunks.push(bundle.chunk);
    for (const row of bundle.rows) {
      this.rows.set(row.index, row);
      for (const obstacle of row.obstacles) this.obstacles.push(obstacle);
      if (row.type === 'road') {
        for (const seed of row.traffic) {
          const spec = VEHICLE_SPECS[seed.type];
          const x = laneXAt(seed.pos, row.dir, row.speed, this.hazardTime);
          this.vehicles.push({
            id: `v-${this.nextId++}`,
            rowIndex: row.index,
            type: seed.type,
            pos: seed.pos,
            width: spec.width,
            height: spec.height,
            halfW: spec.width * 0.42,
            halfH: Math.min(17, spec.height * 0.34),
            speed: row.speed,
            dir: row.dir,
            x,
            y: row.y,
            prevX: x,
            nearMissed: false,
          });
        }
      }
    }
    for (const acorn of bundle.acorns) {
      this.acorns.push({ ...acorn, collected: false });
    }
    for (const trap of bundle.traps) {
      this.traps.push({ ...trap, armed: true, respawn: 0 });
    }
    for (const support of bundle.supports) {
      this.supports.push({ ...support });
    }
    for (const seed of bundle.hunters) {
      const chunk = this.chunks.find((candidate) => candidate.id === bundle.chunk.id);
      void chunk;
      this.hunters.push({
        id: `h-${this.nextId++}`,
        rowIndex: seed.rowIndex,
        chunkId: bundle.chunk.id,
        type: seed.type,
        x: seed.x,
        y: seed.y,
        state: 'idle',
        timer: this.aiRng.range(0.35, 1.5),
        aimDuration: 0,
        aimRemaining: 0,
        targetX: seed.x,
        targetY: seed.y - 100,
        locked: false,
        range: detectionRange(seed.type, bundle.chunk.tier),
      });
    }
    this.generatedUntilY = Math.max(this.generatedUntilY, bundle.chunk.yEnd);
  }

  private pruneBehind(): void {
    const cutoff = this.cameraY - 5 * ROW_H;
    if (cutoff <= 0) {
      this.lastPruneY = this.cameraY;
      return;
    }
    for (const [index, row] of this.rows) {
      if (row.yEnd < cutoff) this.rows.delete(index);
    }
    if (cutoff > this.lastPruneY) {
      this.lastPruneY = this.cameraY;
    }
    this.vehicles = this.vehicles.filter((vehicle) => this.rows.has(vehicle.rowIndex));
    this.hunters = this.hunters.filter((hunter) => this.rows.has(hunter.rowIndex));
    this.obstacles = this.obstacles.filter((obstacle) => this.rows.has(obstacle.rowIndex));
    this.supports = this.supports.filter((support) => this.rows.has(support.rowIndex));
    this.traps = this.traps.filter((trap) => !trap.armed || this.rows.has(trap.rowIndex));
    this.acorns = this.acorns.filter((acorn) => !acorn.collected && this.rows.has(acorn.rowIndex));
  }
}
