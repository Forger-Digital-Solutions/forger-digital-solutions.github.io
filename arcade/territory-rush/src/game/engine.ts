/**
 * Deterministic fixed-timestep simulation engine for Territory Rush.
 * Strictly separates gameplay rules, geometry, hazards, and scoring from Phaser rendering.
 */

import { SeededRng } from '@fds/arcade-sdk';
import {
  BLAST_BONUS_PER_HAZARD,
  BLAST_SHIELD_SEC,
  CHAIN_MULTIPLIERS,
  CHAIN_WINDOW_SEC,
  CORRIDOR_MARGIN_X,
  MAX_TRAIL_POINTS,
  PLAYER_MAX_VIEW_Y,
  PLAYER_MIN_VIEW_Y,
  PLAYER_RADIUS,
  PLAYER_SPEED,
  SQUARE_MULTIPLIER,
  tierForScore,
  TRAIL_STEP_PX,
  VIEW_HEIGHT,
  WORLD_WIDTH,
  type DifficultyTier,
} from './constants';
import {
  circleInsideOrTouchedByPolygon,
  detectTrailClosure,
  pointToSegmentDistanceSq,
  segmentsIntersect,
  type Point,
  type PolygonMetrics,
} from './geometry';
import type { TerritoryRunSummary } from './achievements';

export type HazardKind = 'static' | 'drone' | 'laser';

export interface StaticHazard {
  id: number;
  kind: 'static';
  x: number;
  y: number;
  radius: number;
  rot: number;
  rotSpeed: number;
}

export interface DroneHazard {
  id: number;
  kind: 'drone';
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  patrolMinX: number;
  patrolMaxX: number;
  hunter: boolean;
  pulse: number;
}

export interface LaserHazard {
  id: number;
  kind: 'laser';
  x1: number;
  x2: number;
  y: number;
  /** Cycle: 'idle' -> 'charge' (1.05s telegraph) -> 'active' (1.35s) */
  phase: 'idle' | 'charge' | 'active';
  phaseTimer: number;
  radius: number;
}

export type Hazard = StaticHazard | DroneHazard | LaserHazard;

export interface CapturedZoneEffect {
  id: number;
  polygon: Point[];
  metrics: PolygonMetrics;
  isSquare: boolean;
  isBlast: boolean;
  chainCount: number;
  pointsAwarded: number;
  age: number;
  ttl: number;
}

export interface EngineEvent {
  type: 'capture' | 'blast' | 'tier-up' | 'death';
  points?: number;
  isSquare?: boolean;
  isBlast?: boolean;
  hazardsDestroyed?: number;
  chain?: number;
  tier?: DifficultyTier;
  reason?: string;
  x?: number;
  y?: number;
}

export interface SteerInput {
  /** Normalized directional vector from keyboard/touchstick, or {0,0} when idle. */
  moveX: number;
  moveY: number;
  /** Optional world-space pointer target (desktop mouse steering). */
  pointerActive?: boolean;
  pointerViewX?: number;
  pointerViewY?: number;
}

export class TerritoryRushEngine {
  readonly mode: 'endless' | 'daily';
  readonly seed: string;
  private readonly rng: SeededRng;

  tickCount = 0;
  elapsedSec = 0;
  scrollY = 0;
  score = 0;
  tier: DifficultyTier;
  highestTier = 1;

  playerX = WORLD_WIDTH * 0.5;
  playerY = 0;
  playerVx = 0;
  playerVy = 0;
  playerAngle = -Math.PI / 2;

  trail: Point[] = [];
  hazards: Hazard[] = [];
  capturedZones: CapturedZoneEffect[] = [];

  shieldTimer = 1.2; // Safe spawn grace
  chainCount = 0;
  chainTimer = 0;
  maxChain = 0;
  captures = 0;
  squareCaptures = 0;
  blastCaptures = 0;
  maxBlastBatch = 0;
  hazardsDestroyed = 0;
  largestArea = 0;

  alive = true;
  deathReason = '';

  private nextEntityId = 1;
  private spawnTimer = 0.8;
  private pendingEvents: EngineEvent[] = [];

  constructor(options: { mode: 'endless' | 'daily'; seed: string }) {
    this.mode = options.mode;
    this.seed = options.seed;
    this.rng = new SeededRng(options.seed);
    this.tier = tierForScore(0);
    // Start player in lower-center of initial viewport (world Y decreases upward)
    this.scrollY = 0;
    this.playerX = WORLD_WIDTH * 0.5;
    this.playerY = VIEW_HEIGHT * 0.68;
    this.trail.push({ x: this.playerX, y: this.playerY });
    this.seedInitialCorridor();
  }

  private seedInitialCorridor(): void {
    // Fair opening obstacles positioned cleanly ahead of the player
    for (let i = 0; i < 4; i++) {
      const wy = this.scrollY + 120 - i * 135;
      this.spawnRowAt(wy, true);
    }
  }

  consumeEvents(): EngineEvent[] {
    if (this.pendingEvents.length === 0) return [];
    const out = this.pendingEvents;
    this.pendingEvents = [];
    return out;
  }

  /** Convert world Y to viewport Y in [0, VIEW_HEIGHT]. */
  worldToViewY(wy: number): number {
    return wy - this.scrollY;
  }

  /** Convert viewport Y to world Y. */
  viewToWorldY(vy: number): number {
    return vy + this.scrollY;
  }

  getChainMultiplier(): number {
    const idx = Math.min(CHAIN_MULTIPLIERS.length - 1, Math.max(0, this.chainCount - 1));
    return this.chainCount > 0 ? CHAIN_MULTIPLIERS[idx]! : 1;
  }

  /**
   * Deterministic single fixed-timestep tick.
   * Explicit resolution order:
   * 1) Input & Steering -> 2) Scroll & Player Move -> 3) Trail Append & Off-Screen Trim ->
   * 4) Self-Closing Capture (Square/Blast/Chain + Hazard Destroy) ->
   * 5) Hazard Move & Spawn -> 6) Swept Collision & Trail-Cut Check -> 7) Tier & Timers.
   */
  step(dt: number, input: SteerInput): void {
    if (!this.alive) return;
    this.tickCount++;
    this.elapsedSec += dt;

    const prevX = this.playerX;
    const prevY = this.playerY;

    // 1. Scroll corridor upward (decreasing world Y)
    const scrollDelta = this.tier.scrollSpeed * dt;
    this.scrollY -= scrollDelta;

    // 2. Steering velocity
    let dirX = input.moveX;
    let dirY = input.moveY;
    const mag = Math.hypot(dirX, dirY);
    if (mag > 0.05) {
      dirX /= Math.max(1, mag);
      dirY /= Math.max(1, mag);
    } else if (input.pointerActive && input.pointerViewX !== undefined && input.pointerViewY !== undefined) {
      const targetWorldY = this.viewToWorldY(input.pointerViewY);
      const dx = input.pointerViewX - this.playerX;
      const dy = targetWorldY - this.playerY;
      const dist = Math.hypot(dx, dy);
      if (dist > 8) {
        const scale = Math.min(1, dist / 46);
        dirX = (dx / dist) * scale;
        dirY = (dy / dist) * scale;
      }
    }

    const targetVx = dirX * PLAYER_SPEED;
    const targetVy = dirY * PLAYER_SPEED - this.tier.scrollSpeed;
    const accel = Math.min(1, dt * 16);
    this.playerVx += (targetVx - this.playerVx) * accel;
    this.playerVy += (targetVy - this.playerVy) * accel;

    this.playerX += this.playerVx * dt;
    this.playerY += this.playerVy * dt;

    // Clamp player cleanly to corridor playfield bounds
    this.playerX = Math.max(CORRIDOR_MARGIN_X, Math.min(WORLD_WIDTH - CORRIDOR_MARGIN_X, this.playerX));
    const minWy = this.scrollY + PLAYER_MIN_VIEW_Y;
    const maxWy = this.scrollY + PLAYER_MAX_VIEW_Y;
    this.playerY = Math.max(minWy, Math.min(maxWy, this.playerY));

    const speed = Math.hypot(this.playerVx, this.playerVy);
    if (speed > 18) {
      this.playerAngle = Math.atan2(this.playerVy, this.playerVx);
    }

    // 3. Trail append & off-screen trimming (eliminates off-screen trail exploits)
    const nextPt: Point = { x: this.playerX, y: this.playerY };
    const lastPt = this.trail[this.trail.length - 1];
    const stepDist = lastPt ? Math.hypot(nextPt.x - lastPt.x, nextPt.y - lastPt.y) : Infinity;

    let closureFound = false;
    if (stepDist >= TRAIL_STEP_PX) {
      // 4. Self-closing capture check BEFORE appending nextPt
      const closure = detectTrailClosure(this.trail, nextPt);
      if (closure) {
        closureFound = true;
        this.applyCapture(closure);
        // Reset trail cleanly at the closure anchor so duplicate scoring is impossible
        this.trail = [closure.intersection, nextPt];
      } else {
        this.trail.push(nextPt);
      }
    }

    // Trim trail points scrolled past bottom horizon or exceeding max length
    const bottomCullY = this.scrollY + VIEW_HEIGHT + 28;
    while (this.trail.length > 2 && this.trail[0]!.y > bottomCullY) {
      this.trail.shift();
    }
    while (this.trail.length > MAX_TRAIL_POINTS) {
      this.trail.shift();
    }

    // 5. Update hazards & procedural spawns
    this.updateHazards(dt);
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      this.spawnRowAt(this.scrollY - 70, false);
      this.spawnTimer = this.tier.spawnIntervalSec * this.rng.range(0.84, 1.16);
    }

    // Update fading capture effects
    for (let i = this.capturedZones.length - 1; i >= 0; i--) {
      const z = this.capturedZones[i]!;
      z.age += dt;
      if (z.age >= z.ttl) this.capturedZones.splice(i, 1);
    }

    // 6. Swept collisions & trail-cut checks (only if not shielded and did not just trigger Blast Shield)
    if (this.shieldTimer > 0) {
      this.shieldTimer = Math.max(0, this.shieldTimer - dt);
    } else if (!closureFound) {
      this.resolveCollisions(prevX, prevY);
    }

    // 7. Chain timer, passive survival trickle, and difficulty tier progression
    if (this.chainTimer > 0) {
      this.chainTimer = Math.max(0, this.chainTimer - dt);
      if (this.chainTimer === 0) this.chainCount = 0;
    }

    // Tiny steady progression reward for active survival (never dominates territory captures)
    if (this.tickCount % 12 === 0 && this.alive) {
      this.score += 1;
    }

    const nextTier = tierForScore(this.score);
    if (nextTier.level > this.tier.level) {
      this.tier = nextTier;
      this.highestTier = Math.max(this.highestTier, nextTier.level);
      this.pendingEvents.push({ type: 'tier-up', tier: nextTier });
    }
  }

  private applyCapture(closure: NonNullable<ReturnType<typeof detectTrailClosure>>): void {
    // Advance Chain Capture state
    if (this.chainTimer > 0) {
      this.chainCount = Math.min(CHAIN_MULTIPLIERS.length, this.chainCount + 1);
    } else {
      this.chainCount = 1;
    }
    this.chainTimer = CHAIN_WINDOW_SEC;
    this.maxChain = Math.max(this.maxChain, this.chainCount);
    const chainMult = this.getChainMultiplier();

    // Base area points (normalized for consistent scoring across devices)
    const basePoints = Math.max(40, Math.round(closure.metrics.area * 0.045));
    const squareMult = closure.isSquareCapture ? SQUARE_MULTIPLIER : 1;

    // Blast Capture: destroy all eligible hazards enclosed inside the polygon
    let destroyed = 0;
    for (let i = this.hazards.length - 1; i >= 0; i--) {
      const h = this.hazards[i]!;
      let enclosed = false;
      if (h.kind === 'laser') {
        const mid = { x: (h.x1 + h.x2) * 0.5, y: h.y };
        enclosed =
          circleInsideOrTouchedByPolygon({ x: h.x1, y: h.y }, h.radius, closure.polygon, closure.metrics) ||
          circleInsideOrTouchedByPolygon({ x: h.x2, y: h.y }, h.radius, closure.polygon, closure.metrics) ||
          circleInsideOrTouchedByPolygon(mid, h.radius, closure.polygon, closure.metrics);
      } else {
        enclosed = circleInsideOrTouchedByPolygon({ x: h.x, y: h.y }, h.radius, closure.polygon, closure.metrics);
      }
      if (enclosed) {
        this.hazards.splice(i, 1);
        destroyed++;
      }
    }

    const isBlast = destroyed > 0;
    const blastBonus = isBlast ? Math.round(destroyed * BLAST_BONUS_PER_HAZARD * chainMult) : 0;
    const totalAward = Math.round(basePoints * squareMult * chainMult) + blastBonus;

    this.score += totalAward;
    this.captures++;
    this.largestArea = Math.max(this.largestArea, Math.round(closure.metrics.area));
    if (closure.isSquareCapture) this.squareCaptures++;
    if (isBlast) {
      this.blastCaptures++;
      this.hazardsDestroyed += destroyed;
      this.maxBlastBatch = Math.max(this.maxBlastBatch, destroyed);
      this.shieldTimer = Math.max(this.shieldTimer, BLAST_SHIELD_SEC);
    }

    this.capturedZones.push({
      id: this.nextEntityId++,
      polygon: closure.polygon,
      metrics: closure.metrics,
      isSquare: closure.isSquareCapture,
      isBlast,
      chainCount: this.chainCount,
      pointsAwarded: totalAward,
      age: 0,
      ttl: 0.78,
    });

    this.pendingEvents.push({
      type: isBlast ? 'blast' : 'capture',
      points: totalAward,
      isSquare: closure.isSquareCapture,
      isBlast,
      hazardsDestroyed: destroyed,
      chain: this.chainCount,
      x: closure.metrics.centroid.x,
      y: closure.metrics.centroid.y,
    });
  }

  private spawnRowAt(wy: number, openingSafe: boolean): void {
    const roll = this.rng.next();
    if (!openingSafe && roll < this.tier.laserChance) {
      // Laser Gate with guaranteed navigable gap on at least one side
      const gateWidth = this.rng.range(160, 260);
      const x1 = this.rng.range(CORRIDOR_MARGIN_X + 24, WORLD_WIDTH - CORRIDOR_MARGIN_X - gateWidth - 24);
      this.hazards.push({
        id: this.nextEntityId++,
        kind: 'laser',
        x1,
        x2: x1 + gateWidth,
        y: wy,
        phase: 'idle',
        phaseTimer: this.rng.range(0.5, 1.3),
        radius: 14,
      });
      return;
    }

    if (roll < this.tier.laserChance + this.tier.droneChance) {
      const span = this.rng.range(140, 280);
      const center = this.rng.range(CORRIDOR_MARGIN_X + span * 0.5 + 10, WORLD_WIDTH - CORRIDOR_MARGIN_X - span * 0.5 - 10);
      const dir = this.rng.next() < 0.5 ? -1 : 1;
      this.hazards.push({
        id: this.nextEntityId++,
        kind: 'drone',
        x: center,
        y: wy,
        vx: dir * this.tier.droneSpeed,
        vy: 0,
        radius: 15,
        patrolMinX: center - span * 0.5,
        patrolMaxX: center + span * 0.5,
        hunter: this.tier.level >= 3 && this.rng.next() < 0.4,
        pulse: this.rng.range(0, Math.PI * 2),
      });
      return;
    }

    // 1–2 Static Geometric Obstacles with generous corridor spacing
    const count = this.tier.level >= 2 && this.rng.next() < 0.45 ? 2 : 1;
    const xs: number[] = [];
    for (let i = 0; i < count; i++) {
      let cx = this.rng.range(CORRIDOR_MARGIN_X + 36, WORLD_WIDTH - CORRIDOR_MARGIN_X - 36);
      if (openingSafe && Math.abs(cx - WORLD_WIDTH * 0.5) < 90) {
        cx = cx < WORLD_WIDTH * 0.5 ? CORRIDOR_MARGIN_X + 110 : WORLD_WIDTH - CORRIDOR_MARGIN_X - 110;
      }
      if (xs.some((ox) => Math.abs(ox - cx) < 110)) continue;
      xs.push(cx);
      this.hazards.push({
        id: this.nextEntityId++,
        kind: 'static',
        x: cx,
        y: wy + this.rng.range(-24, 24),
        radius: this.rng.range(18, 25),
        rot: this.rng.range(0, Math.PI * 2),
        rotSpeed: this.rng.range(-1.4, 1.4),
      });
    }
  }

  private updateHazards(dt: number): void {
    const cullBottom = this.scrollY + VIEW_HEIGHT + 90;
    for (let i = this.hazards.length - 1; i >= 0; i--) {
      const h = this.hazards[i]!;
      if (h.y > cullBottom) {
        this.hazards.splice(i, 1);
        continue;
      }

      if (h.kind === 'static') {
        h.rot += h.rotSpeed * dt;
      } else if (h.kind === 'laser') {
        h.phaseTimer -= dt;
        if (h.phaseTimer <= 0) {
          if (h.phase === 'idle') {
            h.phase = 'charge';
            h.phaseTimer = 1.05;
          } else if (h.phase === 'charge') {
            h.phase = 'active';
            h.phaseTimer = 1.35;
          } else {
            h.phase = 'idle';
            h.phaseTimer = 1.45;
          }
        }
      } else if (h.kind === 'drone') {
        h.pulse += dt * 5;
        // Hunter drones subtly drift toward exposed mid-trail while staying fair
        if (h.hunter && this.trail.length > 8 && Math.abs(h.y - this.playerY) < 220) {
          const target = this.trail[Math.floor(this.trail.length * 0.55)]!;
          const dx = target.x - h.x;
          const dy = target.y - h.y;
          const d = Math.hypot(dx, dy);
          if (d > 10) {
            h.vx += ((dx / d) * this.tier.droneSpeed - h.vx) * Math.min(1, dt * 2.4);
            h.vy += ((dy / d) * this.tier.droneSpeed * 0.45 - h.vy) * Math.min(1, dt * 2.0);
          }
        }
        h.x += h.vx * dt;
        h.y += h.vy * dt;
        if (h.x < h.patrolMinX) {
          h.x = h.patrolMinX;
          h.vx = Math.abs(h.vx);
        } else if (h.x > h.patrolMaxX) {
          h.x = h.patrolMaxX;
          h.vx = -Math.abs(h.vx);
        }
        h.x = Math.max(CORRIDOR_MARGIN_X + 12, Math.min(WORLD_WIDTH - CORRIDOR_MARGIN_X - 12, h.x));
      }
    }
  }

  private resolveCollisions(prevX: number, prevY: number): void {
    const segA: Point = { x: prevX, y: prevY };
    const segB: Point = { x: this.playerX, y: this.playerY };

    for (const h of this.hazards) {
      if (h.kind === 'static') {
        const hitR = h.radius + PLAYER_RADIUS - 3;
        if (pointToSegmentDistanceSq({ x: h.x, y: h.y }, segA, segB) <= hitR * hitR) {
          this.kill('Obstacle Impact');
          return;
        }
      } else if (h.kind === 'laser') {
        // Pylons are always solid; beam kills ONLY when phase === 'active'
        const pylonR = h.radius + PLAYER_RADIUS - 3;
        if (
          pointToSegmentDistanceSq({ x: h.x1, y: h.y }, segA, segB) <= pylonR * pylonR ||
          pointToSegmentDistanceSq({ x: h.x2, y: h.y }, segA, segB) <= pylonR * pylonR
        ) {
          this.kill('Laser Pylon Impact');
          return;
        }
        if (h.phase === 'active') {
          const beamHitR = PLAYER_RADIUS + 4;
          const beamA: Point = { x: h.x1, y: h.y };
          const beamB: Point = { x: h.x2, y: h.y };
          // Swept segment-segment intersection prevents high-speed tunneling across active Laser Gates (AUD-05)
          if (
            segmentsIntersect(segA, segB, beamA, beamB) !== null ||
            pointToSegmentDistanceSq(segB, beamA, beamB) <= beamHitR * beamHitR
          ) {
            this.kill('Laser Gate');
            return;
          }
        }
      } else if (h.kind === 'drone') {
        const bodyR = h.radius + PLAYER_RADIUS - 2;
        if (pointToSegmentDistanceSq({ x: h.x, y: h.y }, segA, segB) <= bodyR * bodyR) {
          this.kill('Patrol Drone');
          return;
        }
        // Patrol Drones cut exposed trail segments (skip last 3 vertices immediately behind ship for fairness)
        const cutR = h.radius + 3;
        const cutRSq = cutR * cutR;
        const limit = this.trail.length - 4;
        for (let i = 0; i < limit; i++) {
          if (pointToSegmentDistanceSq({ x: h.x, y: h.y }, this.trail[i]!, this.trail[i + 1]!) <= cutRSq) {
            this.kill('Trail Severed by Drone');
            return;
          }
        }
      }
    }
  }

  private kill(reason: string): void {
    if (!this.alive) return;
    this.alive = false;
    this.deathReason = reason;
    this.pendingEvents.push({ type: 'death', reason, x: this.playerX, y: this.playerY });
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
