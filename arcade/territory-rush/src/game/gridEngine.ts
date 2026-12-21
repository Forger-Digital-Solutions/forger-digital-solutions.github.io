/**
 * Rebuilt Territory Rush Core Simulation — Qix × Volfied × Splix.io Flood-Fill Conquest.
 *
 * Pure deterministic fixed-timestep grid engine (zero Phaser dependency; runnable in Vitest).
 * Cell states:
 *   0 = UNCLAIMED (enemies roam here; stepping here exposes your gold trail)
 *   1 = CLAIMED   (permanent glowing safe territory; touching it snaps & flood-fills enclosed space)
 *   2 = TRAIL     (active exposed cut behind the player)
 */

import { SeededRng } from '@fds/arcade-sdk';
import {
  BASE_SPEED_CELLS,
  BOOST_SPEED_CELLS,
  BORDER_THICKNESS,
  CELL_SIZE,
  CHAIN_MULTIPLIERS,
  CHAIN_WINDOW_SEC,
  FREEZE_CORE_DURATION_SEC,
  GRID_COLS,
  GRID_ROWS,
  INITIAL_SHIELDS,
  INTERIOR_CELLS,
  INVULN_AFTER_HIT_SEC,
  sectorForLevel,
  type SectorSpec,
} from './constants';
import type { TerritoryRunSummary } from './achievements';

export type CardinalDir = 'up' | 'down' | 'left' | 'right';

export const CELL_UNCLAIMED = 0;
export const CELL_CLAIMED = 1;
export const CELL_TRAIL = 2;

export type EnemyKind = 'spark' | 'sentinel' | 'seeker' | 'pulser';

export interface GridEnemy {
  id: number;
  kind: EnemyKind;
  /** Position in grid coordinates [0..GRID_COLS, 0..GRID_ROWS]. */
  x: number;
  y: number;
  vx: number;
  vy: number;
  radiusCells: number;
  phase: number;
  /** For pulser: 0 = cruising, >0 = telegraphing charge, <0 = lunging */
  chargeTimer: number;
  lungeTimer: number;
  /** For seeker: locked trail point when hunting */
  lockTarget: { x: number; y: number } | null;
  /** For sentinel: perimeter walk direction (+1 CW, -1 CCW) */
  perimeterDir: 1 | -1;
}

export interface FreezeCore {
  id: number;
  gx: number;
  gy: number;
  pulse: number;
  collected: boolean;
}

export interface ClaimFlash {
  cells: number[];
  age: number;
  ttl: number;
  isMega: boolean;
  isTrap: boolean;
  isSquare: boolean;
}

export interface GridEvent {
  type: 'claim' | 'trap-kill' | 'freeze' | 'sector-clear' | 'hit' | 'death';
  x: number;
  y: number;
  points?: number;
  deltaPercent?: number;
  isSquare?: boolean;
  isMega?: boolean;
  trappedCount?: number;
  chain?: number;
  sector?: SectorSpec;
  reason?: string;
}

export interface GridSteerInput {
  /** Requested cardinal direction from held keys / swipe, or null if neutral. */
  dir: CardinalDir | null;
  /** Newly tapped direction for sharp turn buffering. */
  tapDir: CardinalDir | null;
  /** Hold Shift / Space / mobile Boost button for surge speed. */
  boost: boolean;
}

const OPPOSITE: Record<CardinalDir, CardinalDir> = {
  up: 'down',
  down: 'up',
  left: 'right',
  right: 'left',
};

const DIR_VEC: Record<CardinalDir, { dx: number; dy: number }> = {
  up: { dx: 0, dy: -1 },
  down: { dx: 0, dy: 1 },
  left: { dx: -1, dy: 0 },
  right: { dx: 1, dy: 0 },
};

export class TerritoryGridEngine {
  readonly mode: 'endless' | 'daily';
  readonly seed: string;
  private readonly rng: SeededRng;

  readonly grid = new Uint8Array(GRID_COLS * GRID_ROWS);
  private readonly visited = new Uint8Array(GRID_COLS * GRID_ROWS);
  private readonly bfsQueue = new Int32Array(GRID_COLS * GRID_ROWS);
  private readonly compId = new Int32Array(GRID_COLS * GRID_ROWS);

  sectorLevel = 1;
  sector: SectorSpec;
  highestTier = 1;
  sectorClearTimer = 0;

  /** Player continuous position in grid-cell coordinates (cell center = gx + 0.5). */
  px = Math.floor(GRID_COLS / 2);
  py = GRID_ROWS - BORDER_THICKNESS;
  gx = Math.floor(GRID_COLS / 2);
  gy = GRID_ROWS - BORDER_THICKNESS;
  moveDir: CardinalDir = 'up';
  moving = false;
  bufferedDir: CardinalDir | null = null;
  bufferTimer = 0;

  carving = false;
  anchorGx = Math.floor(GRID_COLS / 2);
  anchorGy = GRID_ROWS - BORDER_THICKNESS;
  trailCells: number[] = [];

  shields = INITIAL_SHIELDS;
  invulnTimer = 1.2;
  boostEnergy = 100;
  boosting = false;
  freezeTimer = 0;
  hitstopTimer = 0;

  claimedInteriorCount = 0;
  claimedPercent = 0;
  bestSlicePercent = 0;

  score = 0;
  chainCount = 0;
  chainTimer = 0;
  maxChain = 0;
  captures = 0;
  squareCaptures = 0;
  blastCaptures = 0;
  maxBlastBatch = 0;
  hazardsDestroyed = 0;
  largestArea = 0;

  elapsedSec = 0;
  tickCount = 0;
  alive = true;
  deathReason = '';
  gridRevision = 1;

  enemies: GridEnemy[] = [];
  freezeCores: FreezeCore[] = [];
  claimFlashes: ClaimFlash[] = [];

  private nextId = 1;
  private events: GridEvent[] = [];

  constructor(options: { mode: 'endless' | 'daily'; seed: string; startSector?: number }) {
    this.mode = options.mode;
    this.seed = options.seed;
    this.rng = new SeededRng(options.seed);
    this.sectorLevel = options.startSector ?? 1;
    this.sector = sectorForLevel(this.sectorLevel);
    this.highestTier = this.sectorLevel;
    this.setupSector(this.sectorLevel);
  }

  consumeEvents(): GridEvent[] {
    if (this.events.length === 0) return [];
    const out = this.events;
    this.events = [];
    return out;
  }

  idx(x: number, y: number): number {
    return y * GRID_COLS + x;
  }

  cellAt(x: number, y: number): number {
    if (x < 0 || x >= GRID_COLS || y < 0 || y >= GRID_ROWS) return CELL_CLAIMED;
    return this.grid[y * GRID_COLS + x]!;
  }

  getChainMultiplier(): number {
    const i = Math.min(CHAIN_MULTIPLIERS.length - 1, Math.max(0, this.chainCount - 1));
    return this.chainCount > 0 ? CHAIN_MULTIPLIERS[i]! : 1;
  }

  private setupSector(level: number): void {
    this.sectorLevel = level;
    this.sector = sectorForLevel(level);
    this.highestTier = Math.max(this.highestTier, level);
    this.grid.fill(CELL_UNCLAIMED);

    // Fortified outer border starts permanently CLAIMED (instant unmistakable safe zone)
    for (let y = 0; y < GRID_ROWS; y++) {
      for (let x = 0; x < GRID_COLS; x++) {
        if (
          x < BORDER_THICKNESS ||
          x >= GRID_COLS - BORDER_THICKNESS ||
          y < BORDER_THICKNESS ||
          y >= GRID_ROWS - BORDER_THICKNESS
        ) {
          this.grid[this.idx(x, y)] = CELL_CLAIMED;
        }
      }
    }

    this.claimedInteriorCount = 0;
    this.claimedPercent = 0;
    this.carving = false;
    this.trailCells = [];
    this.gx = Math.floor(GRID_COLS / 2);
    this.gy = GRID_ROWS - BORDER_THICKNESS;
    this.px = this.gx;
    this.py = this.gy;
    this.anchorGx = this.gx;
    this.anchorGy = this.gy;
    this.moveDir = 'up';
    this.moving = false;
    this.bufferedDir = null;
    this.bufferTimer = 0;
    this.invulnTimer = 1.25;
    this.freezeTimer = 0;
    this.claimFlashes = [];
    this.enemies = [];
    this.freezeCores = [];

    const spd = this.sector.enemySpeedScale;
    const spawnInteriorPos = (): { x: number; y: number } => ({
      x: this.rng.range(BORDER_THICKNESS + 7, GRID_COLS - BORDER_THICKNESS - 7),
      y: this.rng.range(BORDER_THICKNESS + 5, GRID_ROWS - BORDER_THICKNESS - 10),
    });

    // 1. Ricochet Sparks (predictable 45-deg bouncers inside unclaimed void)
    for (let i = 0; i < this.sector.sparks; i++) {
      const p = spawnInteriorPos();
      const ang = (Math.PI / 4) + i * (Math.PI / 2) + this.rng.range(-0.18, 0.18);
      const speed = (9.6 + i * 0.9) * spd;
      this.enemies.push({
        id: this.nextId++,
        kind: 'spark',
        x: p.x,
        y: p.y,
        vx: Math.cos(ang) * speed,
        vy: Math.sin(ang) * speed,
        radiusCells: 0.72,
        phase: this.rng.range(0, Math.PI * 2),
        chargeTimer: 0,
        lungeTimer: 0,
        lockTarget: null,
        perimeterDir: 1,
      });
    }

    // 2. Border Sentinels (patrol top claimed edge so camping never stalls the game)
    for (let i = 0; i < this.sector.sentinels; i++) {
      this.enemies.push({
        id: this.nextId++,
        kind: 'sentinel',
        x: i === 0 ? BORDER_THICKNESS + 6.5 : GRID_COLS - BORDER_THICKNESS - 5.5,
        y: BORDER_THICKNESS - 0.5,
        vx: (i === 0 ? 1 : -1) * 7.5 * spd,
        vy: 0,
        radiusCells: 0.65,
        phase: 0,
        chargeTimer: 0,
        lungeTimer: 0,
        lockTarget: null,
        perimeterDir: i === 0 ? 1 : -1,
      });
    }

    // 3. Trail Seekers (cruise calmly until player carves a deep trail, then visibly lock on!)
    for (let i = 0; i < this.sector.seekers; i++) {
      const p = spawnInteriorPos();
      this.enemies.push({
        id: this.nextId++,
        kind: 'seeker',
        x: p.x,
        y: p.y,
        vx: 7.4 * spd,
        vy: -5.8 * spd,
        radiusCells: 0.76,
        phase: this.rng.range(0, Math.PI * 2),
        chargeTimer: 0,
        lungeTimer: 0,
        lockTarget: null,
        perimeterDir: 1,
      });
    }

    // 4. Pulse Cores (telegraph an expanding violet ring before dashing!)
    for (let i = 0; i < this.sector.pulsers; i++) {
      const p = spawnInteriorPos();
      this.enemies.push({
        id: this.nextId++,
        kind: 'pulser',
        x: p.x,
        y: p.y,
        vx: -6.5 * spd,
        vy: 6.5 * spd,
        radiusCells: 0.85,
        phase: 0,
        chargeTimer: 2.6,
        lungeTimer: 0,
        lockTarget: null,
        perimeterDir: 1,
      });
    }

    // 5. Golden Freeze Cores (enclose inside a capture to freeze enemies for 4.6s!)
    for (let i = 0; i < this.sector.freezeCores; i++) {
      const gx = Math.floor(this.rng.range(BORDER_THICKNESS + 8, GRID_COLS - BORDER_THICKNESS - 8));
      const gy = Math.floor(this.rng.range(BORDER_THICKNESS + 6, GRID_ROWS - BORDER_THICKNESS - 8));
      this.freezeCores.push({
        id: this.nextId++,
        gx,
        gy,
        pulse: i * Math.PI,
        collected: false,
      });
    }

    this.gridRevision++;
  }

  step(dt: number, input: GridSteerInput): void {
    if (!this.alive) return;
    this.tickCount++;
    this.elapsedSec += dt;

    // Update claim flashes even during micro-hitstop / sector celebration
    for (let i = this.claimFlashes.length - 1; i >= 0; i--) {
      const cf = this.claimFlashes[i]!;
      cf.age += dt;
      if (cf.age >= cf.ttl) this.claimFlashes.splice(i, 1);
    }

    if (this.sectorClearTimer > 0) {
      this.sectorClearTimer = Math.max(0, this.sectorClearTimer - dt);
      if (this.sectorClearTimer === 0) {
        this.shields = Math.min(INITIAL_SHIELDS, this.shields + 1);
        this.setupSector(this.sectorLevel + 1);
      }
      return;
    }

    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      return;
    }

    if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    if (this.freezeTimer > 0) this.freezeTimer = Math.max(0, this.freezeTimer - dt);
    if (this.chainTimer > 0) {
      this.chainTimer = Math.max(0, this.chainTimer - dt);
      if (this.chainTimer === 0) this.chainCount = 0;
    }

    // 1. Buffer sharp direction taps (150ms forgiveness window for effortless corner turns)
    const desired = input.tapDir ?? input.dir;
    if (desired) {
      this.bufferedDir = desired;
      this.bufferTimer = 0.16;
    } else if (this.bufferTimer > 0) {
      this.bufferTimer = Math.max(0, this.bufferTimer - dt);
      if (this.bufferTimer === 0) this.bufferedDir = null;
    }

    // 2. Boost gauge management
    this.boosting = input.boost && this.boostEnergy > 4 && (this.carving || input.dir !== null);
    if (this.boosting) {
      this.boostEnergy = Math.max(0, this.boostEnergy - 44 * dt);
    } else {
      this.boostEnergy = Math.min(100, this.boostEnergy + (this.carving ? 14 : 32) * dt);
    }

    // 3. Move player crisply along grid lanes
    this.stepPlayer(dt, input.dir);

    // 4. Update golden freeze core pulses
    for (const c of this.freezeCores) {
      if (!c.collected) c.pulse += dt * 4.2;
    }

    // 5. Update enemies & check fair collisions
    this.stepEnemies(dt);
  }

  private tryApplyTurn(cand: CardinalDir | null): boolean {
    if (!cand) return false;
    // Zero accidental 180-degree reverse suicide while carving an active trail!
    if (this.carving && cand === OPPOSITE[this.moveDir]) return false;
    const { dx, dy } = DIR_VEC[cand];
    const nx = this.gx + dx;
    const ny = this.gy + dy;
    if (nx < 0 || nx >= GRID_COLS || ny < 0 || ny >= GRID_ROWS) return false;
    // Prevent steering straight into our own exposed trail cell
    if (this.carving && this.cellAt(nx, ny) === CELL_TRAIL) return false;
    this.moveDir = cand;
    return true;
  }

  private stepPlayer(dt: number, heldDir: CardinalDir | null): void {
    const speed = this.boosting ? BOOST_SPEED_CELLS : BASE_SPEED_CELLS;
    let remaining = speed * dt;

    // Immediate mid-cell 90-degree corner snap when near cell center (feels razor-responsive!)
    const distFromCenter = Math.abs(this.px - this.gx) + Math.abs(this.py - this.gy);
    if (this.bufferedDir && this.bufferedDir !== this.moveDir && distFromCenter < 0.32) {
      if (this.tryApplyTurn(this.bufferedDir)) {
        this.px = this.gx;
        this.py = this.gy;
        this.bufferedDir = null;
        this.bufferTimer = 0;
        this.moving = true;
      }
    }

    while (remaining > 0.0001) {
      const atCenter = Math.abs(this.px - this.gx) < 0.001 && Math.abs(this.py - this.gy) < 0.001;
      if (atCenter) {
        this.px = this.gx;
        this.py = this.gy;

        // Pick direction at cell intersection
        if (this.bufferedDir) {
          if (this.tryApplyTurn(this.bufferedDir)) {
            this.bufferedDir = null;
            this.bufferTimer = 0;
          }
        } else if (heldDir) {
          this.tryApplyTurn(heldDir);
        }

        // On safe territory, stop cleanly when keys are released so player can plan next slice!
        if (!this.carving && !heldDir && !this.bufferedDir) {
          this.moving = false;
          return;
        }

        const { dx, dy } = DIR_VEC[this.moveDir];
        let nx = this.gx + dx;
        let ny = this.gy + dy;

        // Keep strictly inside arena bounds
        if (nx < 0 || nx >= GRID_COLS || ny < 0 || ny >= GRID_ROWS) {
          this.moving = false;
          return;
        }

        // If moving straight while carving would touch our own trail, smartly auto-turn perpendicular instead of awkward self-trap!
        if (this.carving && this.cellAt(nx, ny) === CELL_TRAIL) {
          const perps: CardinalDir[] = this.moveDir === 'left' || this.moveDir === 'right' ? ['up', 'down'] : ['left', 'right'];
          const safePerp = perps.find((d) => {
            const v = DIR_VEC[d];
            const tx = this.gx + v.dx;
            const ty = this.gy + v.dy;
            return tx >= 0 && tx < GRID_COLS && ty >= 0 && ty < GRID_ROWS && this.cellAt(tx, ty) !== CELL_TRAIL;
          });
          if (safePerp) {
            this.moveDir = safePerp;
            nx = this.gx + DIR_VEC[safePerp].dx;
            ny = this.gy + DIR_VEC[safePerp].dy;
          } else {
            // Completely boxed into own trail — snap back cleanly without cheap silent freeze
            this.handlePlayerHit('Trail Tangle');
            return;
          }
        }

        // Remember last safe claimed border cell right before departing into unclaimed void
        if (!this.carving && this.cellAt(nx, ny) === CELL_UNCLAIMED) {
          this.carving = true;
          this.anchorGx = this.gx;
          this.anchorGy = this.gy;
          this.trailCells = [];
        }

        this.moving = true;
      }

      // Advance smoothly toward the next grid cell center
      const { dx, dy } = DIR_VEC[this.moveDir];
      const nextGx = this.gx + dx;
      const nextGy = this.gy + dy;
      const distToNext = Math.abs(nextGx - this.px) + Math.abs(nextGy - this.py);

      if (remaining < distToNext) {
        this.px += dx * remaining;
        this.py += dy * remaining;
        remaining = 0;
      } else {
        remaining -= distToNext;
        this.gx = nextGx;
        this.gy = nextGy;
        this.px = nextGx;
        this.py = nextGy;

        const entered = this.cellAt(this.gx, this.gy);
        if (this.carving) {
          if (entered === CELL_UNCLAIMED) {
            const cIdx = this.idx(this.gx, this.gy);
            this.grid[cIdx] = CELL_TRAIL;
            this.trailCells.push(cIdx);
          } else if (entered === CELL_CLAIMED) {
            // SNAP CLOSED & FLOOD-FILL CONQUEST!
            this.completeTerritoryCapture();
            if (this.sectorClearTimer > 0) return;
          }
        }
      }
    }
  }

  private completeTerritoryCapture(): void {
    const newlyClaimed: number[] = [];

    // 1. Solidify all trail cells into claimed territory
    for (const cIdx of this.trailCells) {
      if (this.grid[cIdx] !== CELL_CLAIMED) {
        this.grid[cIdx] = CELL_CLAIMED;
        newlyClaimed.push(cIdx);
      }
    }
    this.trailCells = [];
    this.carving = false;
    this.anchorGx = this.gx;
    this.anchorGy = this.gy;

    // 2. Partition remaining UNCLAIMED cells into connected components via flat BFS (zero heap churn)
    this.visited.fill(0);
    this.compId.fill(-1);
    const compSizes: number[] = [];
    let largestComp = -1;
    let largestSize = -1;

    for (let y = BORDER_THICKNESS; y < GRID_ROWS - BORDER_THICKNESS; y++) {
      for (let x = BORDER_THICKNESS; x < GRID_COLS - BORDER_THICKNESS; x++) {
        const start = y * GRID_COLS + x;
        if (this.grid[start] !== CELL_UNCLAIMED || this.visited[start]) continue;

        const cid = compSizes.length;
        let head = 0;
        let tail = 0;
        this.bfsQueue[tail++] = start;
        this.visited[start] = 1;
        this.compId[start] = cid;

        while (head < tail) {
          const cur = this.bfsQueue[head++]!;
          const cx = cur % GRID_COLS;
          const cy = (cur - cx) / GRID_COLS;
          // 4-neighbors
          if (cx > 0) {
            const n = cur - 1;
            if (!this.visited[n] && this.grid[n] === CELL_UNCLAIMED) {
              this.visited[n] = 1; this.compId[n] = cid; this.bfsQueue[tail++] = n;
            }
          }
          if (cx < GRID_COLS - 1) {
            const n = cur + 1;
            if (!this.visited[n] && this.grid[n] === CELL_UNCLAIMED) {
              this.visited[n] = 1; this.compId[n] = cid; this.bfsQueue[tail++] = n;
            }
          }
          if (cy > 0) {
            const n = cur - GRID_COLS;
            if (!this.visited[n] && this.grid[n] === CELL_UNCLAIMED) {
              this.visited[n] = 1; this.compId[n] = cid; this.bfsQueue[tail++] = n;
            }
          }
          if (cy < GRID_ROWS - 1) {
            const n = cur + GRID_COLS;
            if (!this.visited[n] && this.grid[n] === CELL_UNCLAIMED) {
              this.visited[n] = 1; this.compId[n] = cid; this.bfsQueue[tail++] = n;
            }
          }
        }

        compSizes.push(tail);
        if (tail > largestSize) {
          largestSize = tail;
          largestComp = cid;
        }
      }
    }

    // 3. Convert every smaller enclosed component into permanent CLAIMED territory!
    if (compSizes.length > 1) {
      for (let y = BORDER_THICKNESS; y < GRID_ROWS - BORDER_THICKNESS; y++) {
        for (let x = BORDER_THICKNESS; x < GRID_COLS - BORDER_THICKNESS; x++) {
          const i = y * GRID_COLS + x;
          if (this.grid[i] === CELL_UNCLAIMED && this.compId[i] !== largestComp) {
            this.grid[i] = CELL_CLAIMED;
            newlyClaimed.push(i);
          }
        }
      }
    }

    if (newlyClaimed.length === 0) return;

    // 4. Compute exact claimed interior count, bounding-box square precision, and centroid
    let minX = GRID_COLS;
    let maxX = 0;
    let minY = GRID_ROWS;
    let maxY = 0;
    let sumX = 0;
    let sumY = 0;
    for (const i of newlyClaimed) {
      const cx = i % GRID_COLS;
      const cy = (i - cx) / GRID_COLS;
      if (cx < minX) minX = cx;
      if (cx > maxX) maxX = cx;
      if (cy < minY) minY = cy;
      if (cy > maxY) maxY = cy;
      sumX += cx;
      sumY += cy;
    }

    const bw = maxX - minX + 1;
    const bh = maxY - minY + 1;
    const fillRatio = newlyClaimed.length / Math.max(1, bw * bh);
    const aspect = Math.min(bw, bh) / Math.max(1, Math.max(bw, bh));
    const isSquare = newlyClaimed.length >= 20 && fillRatio >= 0.72 && aspect >= 0.48;

    // 5. Check trapped interior enemies (TRAP SHATTER!) and enclosed Golden Freeze Cores!
    let trappedCount = 0;
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i]!;
      if (e.kind === 'sentinel') continue;
      const ex = Math.max(0, Math.min(GRID_COLS - 1, Math.floor(e.x)));
      const ey = Math.max(0, Math.min(GRID_ROWS - 1, Math.floor(e.y)));
      if (this.grid[this.idx(ex, ey)] === CELL_CLAIMED) {
        this.enemies.splice(i, 1);
        trappedCount++;
        this.hazardsDestroyed++;
        this.events.push({
          type: 'trap-kill',
          x: e.x * CELL_SIZE,
          y: e.y * CELL_SIZE,
          points: 500,
        });
      }
    }

    for (const core of this.freezeCores) {
      if (!core.collected && this.grid[this.idx(core.gx, core.gy)] === CELL_CLAIMED) {
        core.collected = true;
        this.freezeTimer = FREEZE_CORE_DURATION_SEC;
        this.score += 300;
        this.events.push({
          type: 'freeze',
          x: (core.gx + 0.5) * CELL_SIZE,
          y: (core.gy + 0.5) * CELL_SIZE,
          points: 300,
        });
      }
    }

    // Recompute exact interior claimed total
    let totalClaimed = 0;
    for (let y = BORDER_THICKNESS; y < GRID_ROWS - BORDER_THICKNESS; y++) {
      for (let x = BORDER_THICKNESS; x < GRID_COLS - BORDER_THICKNESS; x++) {
        if (this.grid[y * GRID_COLS + x] === CELL_CLAIMED) totalClaimed++;
      }
    }
    const prevPct = this.claimedPercent;
    this.claimedInteriorCount = totalClaimed;
    this.claimedPercent = (totalClaimed / INTERIOR_CELLS) * 100;
    const deltaPercent = Math.max(0.1, this.claimedPercent - prevPct);
    this.bestSlicePercent = Math.max(this.bestSlicePercent, deltaPercent);
    this.largestArea = Math.max(this.largestArea, newlyClaimed.length * CELL_SIZE * CELL_SIZE);

    // 6. Scoring, Chain Combo, Mega Slice & Micro-Hitstop Juice
    if (this.chainTimer > 0) {
      this.chainCount = Math.min(CHAIN_MULTIPLIERS.length, this.chainCount + 1);
    } else {
      this.chainCount = 1;
    }
    this.chainTimer = CHAIN_WINDOW_SEC;
    this.maxChain = Math.max(this.maxChain, this.chainCount);
    const chainMult = this.getChainMultiplier();

    const isMega = deltaPercent >= 10;
    const basePts = Math.max(30, Math.round(newlyClaimed.length * 4));
    const bonusMult = (isSquare ? 1.5 : 1) * (isMega ? 1.5 : 1);
    const trapPts = trappedCount * Math.round(500 * chainMult);
    const totalPts = Math.round(basePts * bonusMult * chainMult) + trapPts;

    this.score += totalPts;
    this.captures++;
    if (isSquare) this.squareCaptures++;
    if (trappedCount > 0) {
      this.blastCaptures++;
      this.maxBlastBatch = Math.max(this.maxBlastBatch, trappedCount);
    }

    if (isMega || trappedCount > 0) {
      this.hitstopTimer = Math.max(this.hitstopTimer, trappedCount > 0 ? 0.06 : 0.035);
    }

    this.claimFlashes.push({
      cells: newlyClaimed,
      age: 0,
      ttl: 0.48,
      isMega,
      isTrap: trappedCount > 0,
      isSquare,
    });
    this.gridRevision++;

    const cxWorld = ((sumX / newlyClaimed.length) + 0.5) * CELL_SIZE;
    const cyWorld = ((sumY / newlyClaimed.length) + 0.5) * CELL_SIZE;
    this.events.push({
      type: 'claim',
      x: cxWorld,
      y: cyWorld,
      points: totalPts,
      deltaPercent: Math.round(deltaPercent * 10) / 10,
      isSquare,
      isMega,
      trappedCount,
      chain: this.chainCount,
    });

    // 7. Sector Clear check! (Or if ALL interior enemies were trapped!)
    const remainingInteriorEnemies = this.enemies.filter((e) => e.kind !== 'sentinel').length;
    if (this.claimedPercent >= this.sector.targetPercent || (remainingInteriorEnemies === 0 && this.claimedPercent >= 20)) {
      const overBonus = Math.max(0, Math.round((this.claimedPercent - this.sector.targetPercent) * 60));
      const clearPts = 1000 * this.sectorLevel + overBonus;
      this.score += clearPts;
      this.sectorClearTimer = 1.45;
      this.events.push({
        type: 'sector-clear',
        x: (GRID_COLS * CELL_SIZE) * 0.5,
        y: (GRID_ROWS * CELL_SIZE) * 0.5,
        points: clearPts,
        sector: this.sector,
      });
    }
  }

  private stepEnemies(dt: number): void {
    const frozen = this.freezeTimer > 0;
    const spdScale = frozen ? 0.08 : 1.0;

    for (const e of this.enemies) {
      e.phase += dt * (frozen ? 0.8 : 5.2);
      e.lockTarget = null;

      if (e.kind === 'sentinel') {
        this.stepBorderSentinel(e, dt * spdScale);
      } else {
        // Seeker hunts active exposed trail once trail >= 10 cells
        if (e.kind === 'seeker' && !frozen && this.carving && this.trailCells.length >= 10) {
          const midCell = this.trailCells[Math.floor(this.trailCells.length * 0.65)]!;
          const tx = (midCell % GRID_COLS) + 0.5;
          const ty = Math.floor(midCell / GRID_COLS) + 0.5;
          e.lockTarget = { x: tx, y: ty };
          const dx = tx - e.x;
          const dy = ty - e.y;
          const d = Math.max(0.1, Math.hypot(dx, dy));
          const maxSpd = 10.6 * this.sector.enemySpeedScale;
          e.vx += ((dx / d) * maxSpd - e.vx) * Math.min(1, dt * 3.5);
          e.vy += ((dy / d) * maxSpd - e.vy) * Math.min(1, dt * 3.5);
        }

        // Pulser telegraphs a 0.85s expanding ring before lunging across unclaimed space
        if (e.kind === 'pulser' && !frozen) {
          if (e.lungeTimer > 0) {
            e.lungeTimer = Math.max(0, e.lungeTimer - dt);
            if (e.lungeTimer === 0) {
              const sp = Math.max(0.1, Math.hypot(e.vx, e.vy));
              const norm = 8.4 * this.sector.enemySpeedScale;
              e.vx = (e.vx / sp) * norm;
              e.vy = (e.vy / sp) * norm;
              e.chargeTimer = 2.8;
            }
          } else {
            e.chargeTimer -= dt;
            if (e.chargeTimer <= 0) {
              const targetX = this.carving ? this.px + 0.5 : (GRID_COLS * 0.5);
              const targetY = this.carving ? this.py + 0.5 : (GRID_ROWS * 0.5);
              const dx = targetX - e.x;
              const dy = targetY - e.y;
              const d = Math.max(0.1, Math.hypot(dx, dy));
              const dashSpd = 18.5 * this.sector.enemySpeedScale;
              e.vx = (dx / d) * dashSpd;
              e.vy = (dy / d) * dashSpd;
              e.lungeTimer = 0.52;
            }
          }
        }

        const moveMul = e.kind === 'pulser' && e.chargeTimer > 0 && e.chargeTimer < 0.85 ? 0.25 : 1.0;
        const totalStepX = e.vx * dt * spdScale * moveMul;
        const totalStepY = e.vy * dt * spdScale * moveMul;
        const substeps = Math.max(1, Math.ceil(Math.max(Math.abs(totalStepX), Math.abs(totalStepY)) / 0.3));
        const subDt = (dt * spdScale * moveMul) / substeps;
        const probeSpan = e.radiusCells * 0.68;

        for (let stepIdx = 0; stepIdx < substeps; stepIdx++) {
          const sx = e.vx * subDt;
          if (Math.abs(sx) > 1e-6) {
            const nextX = e.x + sx;
            const edgeX = nextX + Math.sign(sx) * e.radiusCells;
            const cxTest = Math.floor(edgeX);
            const centerHitX = this.cellAt(cxTest, Math.floor(e.y)) === CELL_CLAIMED;
            const topFlankHitX =
              this.cellAt(cxTest, Math.floor(e.y - probeSpan)) === CELL_CLAIMED &&
              this.cellAt(Math.floor(e.x), Math.floor(e.y - probeSpan)) !== CELL_CLAIMED;
            const botFlankHitX =
              this.cellAt(cxTest, Math.floor(e.y + probeSpan)) === CELL_CLAIMED &&
              this.cellAt(Math.floor(e.x), Math.floor(e.y + probeSpan)) !== CELL_CLAIMED;
            const hitX = centerHitX || topFlankHitX || botFlankHitX;
            if (hitX) {
              e.vx = -e.vx;
            } else {
              e.x = Math.max(BORDER_THICKNESS + e.radiusCells, Math.min(GRID_COLS - BORDER_THICKNESS - e.radiusCells, nextX));
            }
          }

          const sy = e.vy * subDt;
          if (Math.abs(sy) > 1e-6) {
            const nextY = e.y + sy;
            const edgeY = nextY + Math.sign(sy) * e.radiusCells;
            const cyTest = Math.floor(edgeY);
            const centerHitY = this.cellAt(Math.floor(e.x), cyTest) === CELL_CLAIMED;
            const leftFlankHitY =
              this.cellAt(Math.floor(e.x - probeSpan), cyTest) === CELL_CLAIMED &&
              this.cellAt(Math.floor(e.x - probeSpan), Math.floor(e.y)) !== CELL_CLAIMED;
            const rightFlankHitY =
              this.cellAt(Math.floor(e.x + probeSpan), cyTest) === CELL_CLAIMED &&
              this.cellAt(Math.floor(e.x + probeSpan), Math.floor(e.y)) !== CELL_CLAIMED;
            const hitY = centerHitY || leftFlankHitY || rightFlankHitY;
            if (hitY) {
              e.vy = -e.vy;
            } else {
              e.y = Math.max(BORDER_THICKNESS + e.radiusCells, Math.min(GRID_ROWS - BORDER_THICKNESS - e.radiusCells, nextY));
            }
          }
        }

        // Depenetration guard: keep surviving interior enemies clear of newly claimed concave L-corners
        const curCx = Math.floor(e.x);
        const curCy = Math.floor(e.y);
        if (this.cellAt(curCx, curCy) === CELL_CLAIMED) {
          const offsets = [
            [1, 0], [-1, 0], [0, 1], [0, -1],
            [1, 1], [-1, 1], [1, -1], [-1, -1],
          ];
          for (const [ox, oy] of offsets) {
            if (this.cellAt(curCx + ox!, curCy + oy!) === CELL_UNCLAIMED) {
              e.x = curCx + ox! + 0.5;
              e.y = curCy + oy! + 0.5;
              break;
            }
          }
        } else {
          // Gently push away from overlapping adjacent claimed edges so concave corners never pin enemies
          if (this.cellAt(curCx - 1, curCy) === CELL_CLAIMED && e.x - curCx < e.radiusCells) {
            e.x = Math.min(curCx + 0.98, curCx + e.radiusCells);
            if (e.vx < 0) e.vx = Math.abs(e.vx);
          } else if (this.cellAt(curCx + 1, curCy) === CELL_CLAIMED && (curCx + 1) - e.x < e.radiusCells) {
            e.x = Math.max(curCx + 0.02, curCx + 1 - e.radiusCells);
            if (e.vx > 0) e.vx = -Math.abs(e.vx);
          }
          if (this.cellAt(curCx, curCy - 1) === CELL_CLAIMED && e.y - curCy < e.radiusCells) {
            e.y = Math.min(curCy + 0.98, curCy + e.radiusCells);
            if (e.vy < 0) e.vy = Math.abs(e.vy);
          } else if (this.cellAt(curCx, curCy + 1) === CELL_CLAIMED && (curCy + 1) - e.y < e.radiusCells) {
            e.y = Math.max(curCy + 0.02, curCy + 1 - e.radiusCells);
            if (e.vy > 0) e.vy = -Math.abs(e.vy);
          }
        }
      }

      if (this.invulnTimer > 0) continue;

      // Check direct player body hit (Sentinel can hit player on safe border; interior enemies hit while carving)
      const pDist = Math.hypot(e.x - (this.px + 0.5), e.y - (this.py + 0.5));
      if (pDist < e.radiusCells + 0.42 && (this.carving || e.kind === 'sentinel')) {
        this.handlePlayerHit(e.kind === 'sentinel' ? 'Border Sentinel' : e.kind === 'pulser' ? 'Pulse Core' : 'Spark Impact');
        return;
      }

      // Interior enemies cut exposed gold trail segments
      if (this.carving && e.kind !== 'sentinel' && this.trailCells.length > 0) {
        const ex = Math.floor(e.x);
        const ey = Math.floor(e.y);
        let hitTrail = false;
        for (let oy = -1; oy <= 1 && !hitTrail; oy++) {
          for (let ox = -1; ox <= 1; ox++) {
            const tx = ex + ox;
            const ty = ey + oy;
            if (this.cellAt(tx, ty) === CELL_TRAIL) {
              if (Math.hypot(e.x - (tx + 0.5), e.y - (ty + 0.5)) < e.radiusCells + 0.34) {
                hitTrail = true;
                break;
              }
            }
          }
        }
        if (hitTrail) {
          this.handlePlayerHit(e.kind === 'seeker' ? 'Trail Severed by Seeker' : 'Trail Severed');
          return;
        }
      }
    }
  }

  private stepBorderSentinel(e: GridEnemy, dt: number): void {
    // Smooth patrol centered along the inner safe border rail (aligned with player cell centers!)
    const minX = BORDER_THICKNESS - 0.5;
    const maxX = GRID_COLS - BORDER_THICKNESS + 0.5;
    const minY = BORDER_THICKNESS - 0.5;
    const maxY = GRID_ROWS - BORDER_THICKNESS + 0.5;
    const speed = 8.4 * this.sector.enemySpeedScale * dt;
    const dir = e.perimeterDir;

    if (e.y <= minY + 0.05 && (dir > 0 ? e.x < maxX : e.x > minX)) {
      e.x += dir * speed;
      e.y = minY;
    } else if (e.x >= maxX - 0.05 && (dir > 0 ? e.y < maxY : e.y > minY)) {
      e.y += dir * speed;
      e.x = maxX;
    } else if (e.y >= maxY - 0.05 && (dir > 0 ? e.x > minX : e.x < maxX)) {
      e.x -= dir * speed;
      e.y = maxY;
    } else {
      e.y -= dir * speed;
      e.x = minX;
    }
    e.x = Math.max(minX, Math.min(maxX, e.x));
    e.y = Math.max(minY, Math.min(maxY, e.y));
  }

  private handlePlayerHit(reason: string): void {
    // Clear exposed trail cleanly
    for (const cIdx of this.trailCells) {
      if (this.grid[cIdx] === CELL_TRAIL) this.grid[cIdx] = CELL_UNCLAIMED;
    }
    this.trailCells = [];
    this.carving = false;
    this.chainCount = 0;
    this.chainTimer = 0;
    this.shields = Math.max(0, this.shields - 1);
    this.gridRevision++;

    const hitX = (this.px + 0.5) * CELL_SIZE;
    const hitY = (this.py + 0.5) * CELL_SIZE;

    if (this.shields <= 0) {
      this.alive = false;
      this.deathReason = reason;
      this.events.push({ type: 'death', x: hitX, y: hitY, reason });
      return;
    }

    // Snap safely back to departure anchor on claimed territory with generous invulnerability
    this.gx = this.anchorGx;
    this.gy = this.anchorGy;
    this.px = this.anchorGx;
    this.py = this.anchorGy;
    this.moving = false;
    this.bufferedDir = null;
    this.invulnTimer = INVULN_AFTER_HIT_SEC;
    this.hitstopTimer = 0.07;
    this.events.push({ type: 'hit', x: hitX, y: hitY, reason });
  }

  getSummary(): TerritoryRunSummary {
    return {
      score: this.score,
      mode: this.mode,
      captures: this.captures,
      squareCaptures: this.squareCaptures,
      blastCaptures: this.blastCaptures,
      maxBlastBatch: this.maxBlastBatch,
      maxChain: this.maxChain,
      largestArea: this.largestArea,
      highestTier: this.highestTier,
      hazardsDestroyed: this.hazardsDestroyed,
      durationSec: Math.round(this.elapsedSec * 10) / 10,
    };
  }
}
