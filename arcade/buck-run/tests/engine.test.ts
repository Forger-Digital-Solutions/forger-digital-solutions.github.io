import { describe, expect, it } from 'vitest';
import { evaluateAchievements } from '../src/game/achievements';
import {
  BULLET_DODGE_RADIUS,
  DODGE_COOLDOWN,
  FEVER_DODGE_COOLDOWN,
  FEVER_DURATION,
  FEVER_TIME_SCALE,
  HOP_DURATION,
  MAX_HEARTS,
  MIN_WARNING_SECONDS,
  PLAYER_HALF_H,
  PLAYER_HALF_W,
  PLAYER_MAX_X,
  PLAYER_MIN_X,
  START_X,
  START_Y,
  VIEW_W,
  type Direction,
} from '../src/game/constants';
import { dailySeed } from '../src/game/daily';
import { GameEngine, type Bullet, type GameEvent, type Hunter, type Vehicle } from '../src/game/engine';
import { HUNTER_PROFILES, aimDuration, detectionRange, type HunterArchetype } from '../src/game/hunters';
import { tierAt } from '../src/game/difficulty';
import { VEHICLE_SPECS, VEHICLE_TRACK, VEHICLE_TRACK_START } from '../src/game/traffic';

const DT = 1 / 60;

/** Step an engine with a fixed 60 Hz frame. */
function run(engine: GameEngine, seconds: number): void {
  const steps = Math.max(1, Math.round(seconds / DT));
  for (let i = 0; i < steps; i++) engine.update(DT);
}

function hop(engine: GameEngine, dir: Direction, settle = 0.3): GameEvent[] {
  engine.drainEvents();
  engine.queueMove(dir);
  run(engine, settle);
  return engine.drainEvents();
}

/** Remove everything hazardous so movement and scoring tests stay deterministic. */
function clearField(engine: GameEngine): void {
  engine.vehicles = [];
  engine.hunters = [];
  engine.bullets = [];
  engine.traps = [];
  engine.acorns = [];
  engine.obstacles = [];
}

function makeVehicle(x: number, y: number): Vehicle {
  const spec = VEHICLE_SPECS.sedan;
  const wrapped = ((x - VEHICLE_TRACK_START) % VEHICLE_TRACK + VEHICLE_TRACK) % VEHICLE_TRACK;
  return {
    id: 'test-vehicle',
    rowIndex: 1,
    type: 'sedan',
    pos: wrapped,
    width: spec.width,
    height: spec.height,
    halfW: spec.width * 0.42,
    halfH: Math.min(17, spec.height * 0.34),
    speed: 0,
    dir: 1,
    x,
    y,
    prevX: x,
    nearMissed: false,
  };
}

function makeBullet(engine: GameEngine, dx: number, dy: number, vy: number, id = 'test-bullet'): Bullet {
  return {
    id,
    x: engine.player.x + dx,
    y: engine.player.y + dy,
    vx: 0,
    vy,
    radius: 5,
    life: 0,
    maxLife: 2.6,
    resolved: false,
    scored: false,
    dead: false,
    minDist: Infinity,
    hunterType: 'experienced',
  };
}

function placePlayer(engine: GameEngine, x: number, y: number): void {
  const player = engine.player;
  player.x = x;
  player.y = y;
  player.startX = x;
  player.startY = y;
  player.targetX = x;
  player.targetY = y;
  player.moving = false;
  player.hopT = 0;
  player.hopDir = null;
  player.hopKind = null;
  player.standingSupportId = null;
  player.sinkTimer = 0;
}

/** Put one hunter and the buck in the same hunting row so aiming can start. */
function setupHunter(engine: GameEngine, type: HunterArchetype = 'experienced'): GameEngine['hunters'][number] {
  engine.vehicles = [];
  engine.traps = [];
  engine.bullets = [];
  engine.acorns = [];
  engine.obstacles = [];
  const hunter = engine.hunters.find((candidate) => candidate.chunkId === 2) ?? engine.hunters[0];
  if (!hunter) throw new Error('Expected a hunter in the generated intro world');
  engine.hunters = [hunter];
  hunter.type = type;
  hunter.state = 'idle';
  hunter.timer = 0;
  hunter.locked = false;
  hunter.aimDuration = 0;
  hunter.aimRemaining = 0;
  hunter.range = detectionRange(type, tierAt(hunter.chunkId));
  const px = Math.max(PLAYER_MIN_X, Math.min(PLAYER_MAX_X, hunter.x + 36));
  placePlayer(engine, px, hunter.y - 20);
  engine.player.invuln = 0;
  engine.player.dead = false;
  engine.player.facing = 'up';
  return hunter;
}

describe('player movement', () => {
  it('starts centred on the bottom rest row with full hearts', () => {
    const engine = new GameEngine({ seed: 'engine-movement' });
    expect(engine.status).toBe('playing');
    expect(engine.player.x).toBe(START_X);
    expect(engine.player.y).toBe(START_Y);
    expect(engine.hearts).toBe(MAX_HEARTS);
    expect(engine.score).toBe(0);
    expect(engine.mode).toBe('classic');
  });

  it('hops one 48 px cell per input and emits move and land events', () => {
    const engine = new GameEngine({ seed: 'engine-movement' });
    clearField(engine);
    const leftEvents = hop(engine, 'left');
    expect(engine.player.x).toBe(START_X - 48);
    expect(engine.player.y).toBe(START_Y);
    expect(engine.player.facing).toBe('left');
    expect(engine.player.moving).toBe(false);
    expect(leftEvents.some((event) => event.type === 'move' && event.dir === 'left')).toBe(true);
    const land = leftEvents.find((event) => event.type === 'land');
    expect(land && land.type === 'land' ? land.rowType : null).toBe('rest');

    const rightEvents = hop(engine, 'right');
    expect(engine.player.x).toBe(START_X);
    expect(rightEvents.some((event) => event.type === 'land')).toBe(true);
  });

  it('takes several frames to complete a hop', () => {
    const engine = new GameEngine({ seed: 'engine-movement' });
    clearField(engine);
    engine.queueMove('left');
    engine.update(DT);
    expect(engine.player.moving).toBe(true);
    expect(engine.player.x).toBeGreaterThan(START_X - 48);
    expect(engine.player.x).toBeLessThan(START_X);
    run(engine, HOP_DURATION);
    expect(engine.player.moving).toBe(false);
    expect(engine.player.x).toBe(START_X - 48);
  });

  it('buffers one queued hop while airborne', () => {
    const engine = new GameEngine({ seed: 'engine-movement' });
    clearField(engine);
    engine.queueMove('up');
    run(engine, DT * 3);
    engine.queueMove('left');
    run(engine, 0.4);
    expect(engine.player.x).toBe(START_X - 48);
    expect(engine.player.y).toBe(START_Y + 48);
    expect(engine.player.moving).toBe(false);
  });

  it('scores forward progress and distance in metres', () => {
    const engine = new GameEngine({ seed: 'engine-movement' });
    clearField(engine);
    hop(engine, 'up');
    expect(engine.player.y).toBe(START_Y + 48);
    // 48 px of new forward progress -> four +2 points ticks in 10 px steps.
    expect(engine.score).toBe(8);
    expect(engine.distanceM).toBe(3);
    expect(engine.stats.distanceM).toBe(3);
    // Moving sideways does not add progress points.
    hop(engine, 'left');
    expect(engine.score).toBe(8);
  });

  it('clamps the buck inside the playfield and blocks impossible hops', () => {
    const engine = new GameEngine({ seed: 'engine-boundaries' });
    clearField(engine);
    for (let i = 0; i < 25; i++) hop(engine, 'left');
    // Hops land on the 48 px grid, so the leftmost reachable cell is x = 48.
    expect(engine.player.x).toBe(48);
    expect(engine.player.x).toBeGreaterThanOrEqual(PLAYER_MIN_X);
    const blockedLeft = hop(engine, 'left');
    expect(blockedLeft.some((event) => event.type === 'blocked')).toBe(true);
    expect(engine.player.x).toBe(48);

    for (let i = 0; i < 30; i++) hop(engine, 'right');
    expect(engine.player.x).toBeLessThanOrEqual(PLAYER_MAX_X);
    expect(engine.player.x).toBeGreaterThanOrEqual(VIEW_W - 48);
    const blockedRight = hop(engine, 'right');
    expect(blockedRight.some((event) => event.type === 'blocked')).toBe(true);
    expect(engine.player.x).toBeLessThanOrEqual(PLAYER_MAX_X);

    const engine2 = new GameEngine({ seed: 'engine-boundaries' });
    clearField(engine2);
    const blockedDown = hop(engine2, 'down');
    expect(blockedDown.some((event) => event.type === 'blocked')).toBe(true);
    expect(engine2.player.y).toBe(START_Y);
  });

  it('does not let the camera move backwards', () => {
    const engine = new GameEngine({ seed: 'engine-movement' });
    clearField(engine);
    hop(engine, 'up');
    const cameraAfterUp = engine.cameraY;
    expect(cameraAfterUp).toBe(0);
    for (let i = 0; i < 12; i++) hop(engine, 'up');
    const high = engine.cameraY;
    expect(high).toBeGreaterThan(0);
    for (let i = 0; i < 3; i++) hop(engine, 'down');
    expect(engine.cameraY).toBe(high);
  });
});

describe('dodge and cooldown', () => {
  it('dodges two cells and enforces the 2 second cooldown', () => {
    const engine = new GameEngine({ seed: 'engine-dodge' });
    clearField(engine);
    engine.drainEvents();
    engine.queueDodge('left');
    run(engine, 0.3);
    expect(engine.player.x).toBe(START_X - 96);
    expect(engine.stats.dodges).toBe(1);
    expect(engine.dodgeCooldown).toBeGreaterThan(1.5);
    expect(engine.drainEvents().some((event) => event.type === 'dodge')).toBe(true);

    engine.queueDodge('left');
    run(engine, 0.3);
    expect(engine.player.x).toBe(START_X - 96);
    expect(engine.stats.dodges).toBe(1);

    // Cooldown is 2.0 s from the start of the dash; 0.6 s has elapsed, so wait out the rest.
    run(engine, 1.5);
    engine.queueDodge('left');
    run(engine, 0.3);
    expect(engine.player.x).toBe(START_X - 192);
    expect(engine.stats.dodges).toBe(2);
  });

  it.each([{ cell: 1, dodges: 0, travel: 0 }, { cell: 2, dodges: 1, travel: 1 }])(
    'does not land on an obstacle at dodge cell $cell', ({ cell, dodges, travel }) => {
      const engine = new GameEngine({ seed: 'engine-dodge-obstacle' });
      clearField(engine);
      engine.obstacles.push({ id: 'dodge-wall', rowIndex: 1, x: START_X - 48 * cell, y: START_Y, halfW: 16, halfH: 13, sprite: 'none', scale: 1 });
      engine.queueDodge('left');
      run(engine, 0.3);
      expect(engine.player.x).toBe(START_X - 48 * travel);
      expect(engine.stats.dodges).toBe(dodges);
      if (!dodges) expect(engine.dodgeCooldown).toBe(0);
    },
  );

  it('uses the facing direction when no direction is supplied', () => {
    const engine = new GameEngine({ seed: 'engine-dodge' });
    clearField(engine);
    engine.player.facing = 'up';
    engine.queueDodge();
    run(engine, 0.3);
    expect(engine.player.x).toBe(START_X);
    expect(engine.player.y).toBe(START_Y + 96);
    expect(engine.dodgeCooldown).toBeGreaterThan(1.5);
  });

  it('shortens the dodge cooldown to 1.0 s during Buck Fever', () => {
    const engine = new GameEngine({ seed: 'engine-dodge' });
    clearField(engine);
    engine.feverMeter = 100;
    engine.queueFever();
    engine.update(DT);
    expect(engine.feverActive).toBe(true);
    engine.queueDodge('left');
    run(engine, 0.3);
    expect(engine.player.x).toBe(START_X - 96);
    expect(engine.dodgeCooldown).toBeGreaterThan(FEVER_DODGE_COOLDOWN - 0.4);
    expect(engine.dodgeCooldown).toBeLessThanOrEqual(FEVER_DODGE_COOLDOWN);
    expect(engine.dodgeCooldown).toBeLessThan(DODGE_COOLDOWN);
  });
});

describe('pause, resume, and restart', () => {
  it('freezes time, hazards, and queued input while paused and resumes cleanly', () => {
    const engine = new GameEngine({ seed: 'engine-pause' });
    clearField(engine);
    run(engine, 0.5);
    const timeBefore = engine.time;
    const hazardBefore = engine.hazardTime;
    const scoreBefore = engine.score;
    engine.pause();
    expect(engine.paused).toBe(true);
    engine.queueMove('up');
    engine.queueFever();
    engine.queueDodge('left');
    engine.update(1);
    expect(engine.time).toBe(timeBefore);
    expect(engine.hazardTime).toBe(hazardBefore);
    expect(engine.score).toBe(scoreBefore);
    expect(engine.player.y).toBe(START_Y);
    expect(engine.player.moving).toBe(false);
    engine.resume();
    expect(engine.paused).toBe(false);
    engine.queueMove('up');
    run(engine, 0.3);
    expect(engine.player.y).toBe(START_Y + 48);
    expect(engine.time).toBeGreaterThan(timeBefore);
  });

  it('pause() and resume() do nothing after game over', () => {
    const engine = new GameEngine({ seed: 'engine-pause' });
    clearField(engine);
    engine.hearts = 1;
    engine.vehicles = [makeVehicle(engine.player.x, engine.player.y)];
    run(engine, 0.1);
    expect(engine.status).toBe('gameover');
    engine.pause();
    expect(engine.paused).toBe(false);
    engine.resume();
    expect(engine.paused).toBe(false);
    engine.queueMove('up');
    const time = engine.time;
    engine.update(DT);
    expect(engine.time).toBe(time);
    expect(engine.player.moving).toBe(false);
  });

  it('clamps oversized delta times to 50 ms', () => {
    const engine = new GameEngine({ seed: 'engine-dt' });
    clearField(engine);
    engine.update(10);
    expect(engine.time).toBeLessThanOrEqual(0.05);
    expect(engine.elapsed).toBeLessThanOrEqual(0.05);
  });

  it('creates a completely fresh run when restarted with the same seed', () => {
    const first = new GameEngine({ seed: 'engine-restart' });
    clearField(first);
    hop(first, 'up');
    hop(first, 'up');
    first.hearts = 1;
    first.pause();
    expect(first.score).toBeGreaterThan(0);
    expect(first.time).toBeGreaterThan(0);

    const second = new GameEngine({ seed: 'engine-restart' });
    expect(second.player.x).toBe(START_X);
    expect(second.player.y).toBe(START_Y);
    expect(second.hearts).toBe(MAX_HEARTS);
    expect(second.score).toBe(0);
    expect(second.time).toBe(0);
    expect(second.elapsed).toBe(0);
    expect(second.status).toBe('playing');
    expect(second.paused).toBe(false);
    // The restarted run regenerates the same opening chunks (the first run has
    // simply generated more of the endless world by the time it is abandoned).
    expect(second.chunks.length).toBeGreaterThan(0);
    expect(second.chunks.map((chunk) => chunk.kind)).toEqual(first.chunks.slice(0, second.chunks.length).map((chunk) => chunk.kind));
    expect(second.chunks.every((chunk) => !chunk.crossed)).toBe(true);
    expect(second.stats.distanceM).toBe(0);
    expect(second.stats.roadsCrossed).toBe(0);
  });
});

describe('collectibles and progress scoring', () => {
  it('awards acorn points and Fever energy once per acorn', () => {
    const engine = new GameEngine({ seed: 'engine-acorn' });
    clearField(engine);
    engine.acorns = [{ id: 'acorn-test', rowIndex: 1, x: engine.player.x, y: engine.player.y, collected: false }];
    engine.drainEvents();
    run(engine, DT * 2);
    expect(engine.stats.acorns).toBe(1);
    expect(engine.score).toBe(10);
    expect(engine.feverMeter).toBe(3);
    expect(engine.acorns[0].collected).toBe(true);
    const events = engine.drainEvents();
    expect(events.some((event) => event.type === 'acorn' && event.points === 10)).toBe(true);
    run(engine, 0.2);
    expect(engine.stats.acorns).toBe(1);
    expect(engine.score).toBe(10);
  });

  it('awards a road crossing bonus once and unlocks the First Crossing achievement', () => {
    const engine = new GameEngine({ seed: 'engine-crossing' });
    clearField(engine);
    const firstChunk = engine.chunks[0];
    expect(firstChunk.kind).toBe('road');
    expect(firstChunk.endRow - firstChunk.startRow).toBe(2);

    hop(engine, 'up');
    hop(engine, 'up');
    expect(firstChunk.crossed).toBe(false);
    expect(engine.stats.roadsCrossed).toBe(0);

    const events = hop(engine, 'up');
    expect(engine.player.y).toBe(216);
    expect(firstChunk.crossed).toBe(true);
    expect(engine.stats.roadsCrossed).toBe(1);
    // 28 progress points + 60 road crossing points.
    expect(engine.score).toBe(88);
    expect(engine.feverMeter).toBe(8);
    const crossing = events.find((event) => event.type === 'chunk_crossed');
    expect(crossing && crossing.type === 'chunk_crossed' ? { kind: crossing.kind, points: crossing.points, clean: crossing.clean } : null).toEqual({
      kind: 'road',
      points: 60,
      clean: true,
    });
    expect(evaluateAchievements(engine.stats)).toContain('first_crossing');

    run(engine, 0.5);
    expect(engine.stats.roadsCrossed).toBe(1);
  });

  it('tracks distance in whole metres and grants 100 m milestones', () => {
    const engine = new GameEngine({ seed: 'engine-milestone' });
    clearField(engine);
    placePlayer(engine, START_X, START_Y + 1604);
    engine.player.y = START_Y + 1604;
    engine.drainEvents();
    engine.update(DT);
    const events = engine.drainEvents();
    expect(engine.distanceM).toBe(100);
    const milestone = events.find((event) => event.type === 'milestone');
    expect(milestone && milestone.type === 'milestone' ? { meters: milestone.meters, points: milestone.points } : null).toEqual({ meters: 100, points: 100 });
    expect(engine.feverMeter).toBeGreaterThanOrEqual(6);
    expect(engine.score).toBeGreaterThanOrEqual(100);
  });
});

describe('vehicle hazards', () => {
  it('awards 25 points and 12 Fever for a near miss, once per vehicle', () => {
    const engine = new GameEngine({ seed: 'engine-traffic' });
    clearField(engine);
    const vehicle = makeVehicle(0, START_Y);
    const gap = vehicle.halfW + PLAYER_HALF_W + 6;
    vehicle.x = engine.player.x - gap;
    vehicle.prevX = vehicle.x;
    // Keep the circular-track position consistent with the custom x.
    vehicle.pos = ((vehicle.x - VEHICLE_TRACK_START) % VEHICLE_TRACK + VEHICLE_TRACK) % VEHICLE_TRACK;
    engine.vehicles = [vehicle];
    engine.drainEvents();
    engine.update(DT);
    expect(engine.hearts).toBe(MAX_HEARTS);
    expect(engine.stats.nearMisses).toBe(1);
    expect(engine.score).toBe(25);
    expect(engine.feverMeter).toBe(12);
    const events = engine.drainEvents();
    const nearMiss = events.find((event) => event.type === 'near_miss');
    expect(nearMiss && nearMiss.type === 'near_miss' ? nearMiss.points : null).toBe(25);

    run(engine, 0.2);
    expect(engine.stats.nearMisses).toBe(1);
    expect(engine.score).toBe(25);
    expect(engine.hearts).toBe(MAX_HEARTS);
  });

  it('deals one heart of damage per overlap and grants brief invulnerability', () => {
    const engine = new GameEngine({ seed: 'engine-collision' });
    clearField(engine);
    const vehicle = makeVehicle(engine.player.x, START_Y);
    engine.vehicles = [vehicle];
    engine.drainEvents();
    engine.update(DT);
    expect(engine.hearts).toBe(2);
    expect(engine.stats.damageTaken).toBe(1);
    expect(engine.player.invuln).toBeGreaterThan(1.5);
    expect(engine.status).toBe('playing');
    const hit = engine.drainEvents().find((event) => event.type === 'hit');
    expect(hit && hit.type === 'hit' ? { source: hit.source, hearts: hit.hearts } : null).toEqual({ source: 'vehicle', hearts: 2 });

    run(engine, 0.2);
    expect(engine.hearts).toBe(2);
    expect(engine.status).toBe('playing');
    expect(engine.vehicles[0].nearMissed).toBe(true);
  });

  it('ends the run after the third hit and ignores later input', () => {
    const engine = new GameEngine({ seed: 'engine-gameover' });
    clearField(engine);
    const vehicle = makeVehicle(engine.player.x, START_Y);
    engine.vehicles = [vehicle];
    engine.update(DT);
    expect(engine.hearts).toBe(2);
    engine.player.invuln = 0;
    engine.update(DT);
    expect(engine.hearts).toBe(1);
    engine.player.invuln = 0;
    engine.drainEvents();
    engine.update(DT);
    expect(engine.hearts).toBe(0);
    expect(engine.status).toBe('gameover');
    expect(engine.deathCause).toBe('vehicle');
    expect(engine.player.dead).toBe(true);
    const events = engine.drainEvents();
    expect(events.some((event) => event.type === 'death' && event.score === engine.score)).toBe(true);

    engine.queueMove('up');
    engine.queueDodge('left');
    engine.queueFever();
    const time = engine.time;
    const y = engine.player.y;
    run(engine, 0.5);
    expect(engine.time).toBe(time);
    expect(engine.player.y).toBe(y);
    expect(engine.player.moving).toBe(false);
  });
});

describe('water and traps', () => {
  it('soaks a buck that stands on open water, then returns it to the last rest spot', () => {
    const engine = new GameEngine({ seed: 'engine-water' });
    clearField(engine);
    const stream = engine.chunks.find((chunk) => chunk.kind === 'stream');
    expect(stream).toBeDefined();
    const row = engine.rows.get(stream!.startRow)!;
    expect(row.type).toBe('water');
    // Remove supports only on this row so there is nothing underfoot.
    engine.supports = engine.supports.filter((support) => support.rowIndex !== row.index);
    engine.lastSafe = { x: START_X, y: START_Y };
    placePlayer(engine, START_X, row.y);
    engine.drainEvents();
    run(engine, 0.5);
    expect(engine.hearts).toBe(MAX_HEARTS);
    expect(engine.stats.damageTaken).toBe(0);
    run(engine, 0.15);
    expect(engine.hearts).toBe(2);
    expect(engine.stats.damageTaken).toBe(1);
    expect(engine.player.x).toBe(START_X);
    expect(engine.player.y).toBe(START_Y);
    expect(stream!.soaked).toBe(true);
    const events = engine.drainEvents();
    expect(events.some((event) => event.type === 'sink' && event.hit)).toBe(true);
    expect(events.some((event) => event.type === 'respawn')).toBe(true);
  });

  it('can move after dodging over the creek bank and sinking', () => {
    const engine = new GameEngine({ mode: 'daily', dailyDate: '2026-01-12' });
    engine.cameraY = 700;
    engine.ensureGenerated();
    const stream = engine.chunks.filter((chunk) => chunk.kind === 'stream')[1];
    expect(engine.rows.get(stream.startRow)?.y).toBe(1272);
    clearField(engine);
    engine.supports = [];
    engine.lastSafe = { x: START_X, y: START_Y };
    const bankApproach = engine.rows.get(stream.startRow - 2)!;
    placePlayer(engine, START_X, bankApproach.y);
    engine.drainEvents();
    engine.queueDodge('up');
    run(engine, 1);
    expect(engine.drainEvents().some(event => event.type === 'respawn')).toBe(true);
    expect(engine.status).toBe('playing');
    expect(engine.rowAtY(engine.player.y)?.type).toBe('rest');
    expect(engine.player.y).toBeGreaterThanOrEqual(engine.cameraY + 28);
    const before = engine.player.y;
    hop(engine, 'up');
    expect(engine.player.y).toBeGreaterThan(before);
  });

  it('keeps a buck dry while it stands on a log or stepping stone', () => {
    const engine = new GameEngine({ seed: 'engine-water' });
    clearField(engine);
    const stream = engine.chunks.find((chunk) => chunk.kind === 'stream')!;
    const row = engine.rows.get(stream.startRow)!;
    const support = engine.supports.find((candidate) => candidate.rowIndex === row.index && candidate.kind === 'rock');
    expect(support).toBeDefined();
    engine.lastSafe = { x: START_X, y: START_Y };
    placePlayer(engine, support!.x, row.y);
    run(engine, 1.5);
    expect(engine.hearts).toBe(MAX_HEARTS);
    expect(engine.player.y).toBe(row.y);
    expect(stream.soaked).toBe(false);
  });

  it('snaps a trap once, ignores the buck during invulnerability, and re-arms after 2.6 s', () => {
    const engine = new GameEngine({ seed: 'engine-trap' });
    engine.vehicles = [];
    engine.hunters = [];
    engine.bullets = [];
    engine.acorns = [];
    const trap = engine.traps[0];
    expect(trap).toBeDefined();
    engine.traps = [trap];
    engine.lastSafe = { x: START_X, y: START_Y };
    placePlayer(engine, trap.x, trap.y);
    engine.player.invuln = 0;
    engine.drainEvents();
    engine.update(DT);
    expect(engine.hearts).toBe(2);
    expect(engine.stats.trapsTriggered).toBe(1);
    expect(trap.armed).toBe(false);
    expect(trap.respawn).toBeGreaterThan(2.4);
    const firstEvents = engine.drainEvents();
    expect(firstEvents.some((event) => event.type === 'trap' && event.hit)).toBe(true);

    // Reset invulnerability and move to safety before the trap re-arms.
    placePlayer(engine, START_X, START_Y);
    engine.player.invuln = 0;
    run(engine, 0.5);
    expect(trap.armed).toBe(false);
    expect(engine.hearts).toBe(2);
    run(engine, 2.3);
    expect(trap.armed).toBe(true);
    expect(engine.drainEvents().some((event) => event.type === 'trap_rearm')).toBe(true);
    expect(engine.hearts).toBe(2);
  });
});

describe('hunters and projectiles', () => {
  it('detects the buck, warns clearly, locks, fires, and reloads', () => {
    const engine = new GameEngine({ seed: 'engine-hunter' });
    const hunter = setupHunter(engine, 'experienced');
    const startAim = aimDuration('experienced', tierAt(hunter.chunkId));
    expect(startAim).toBeGreaterThanOrEqual(MIN_WARNING_SECONDS);

    engine.drainEvents();
    engine.update(DT);
    expect(hunter.state).toBe('aiming');
    expect(hunter.aimDuration).toBeCloseTo(startAim, 5);
    expect(hunter.locked).toBe(false);
    expect(hunter.targetX).toBeCloseTo(engine.player.x, 5);
    expect(hunter.targetY).toBeCloseTo(engine.player.y, 5);
    let events = engine.drainEvents();
    expect(events.some((event) => event.type === 'hunter_aim' && event.hunterType === 'experienced')).toBe(true);

    let elapsed = DT;
    let lockedAt: number | null = null;
    let firedAt: number | null = null;
    for (let i = 0; i < 240 && firedAt === null; i++) {
      engine.update(DT);
      elapsed += DT;
      events = engine.drainEvents();
      if (events.some((event) => event.type === 'hunter_lock')) {
        lockedAt = elapsed;
        expect(hunter.locked).toBe(true);
        // The final target includes aim error, so it must still be within the archetype's spread.
        const distance = Math.hypot(hunter.targetX - engine.player.x, hunter.targetY - engine.player.y);
        expect(distance).toBeLessThanOrEqual(HUNTER_PROFILES.experienced.errorRadius * 1.15 + 1);
      }
      if (events.some((event) => event.type === 'bullet_fire')) firedAt = elapsed;
    }
    expect(lockedAt).not.toBeNull();
    expect(firedAt).not.toBeNull();
    expect(firedAt!).toBeGreaterThanOrEqual(MIN_WARNING_SECONDS);
    const lockWindow = (HUNTER_PROFILES.experienced.lockFraction * startAim);
    expect(firedAt! - lockedAt!).toBeGreaterThanOrEqual(lockWindow - DT * 2);
    expect(hunter.state).toBe('reloading');
    expect(hunter.locked).toBe(false);
    expect(engine.bullets.length).toBe(1);
    const bullet = engine.bullets[0];
    const profile = HUNTER_PROFILES.experienced;
    expect(Math.hypot(bullet.vx, bullet.vy)).toBeGreaterThan(profile.bulletSpeed * 0.9);
    // The shot is aimed from the hunter's muzzle toward the locked target point.
    expect(Number.isFinite(bullet.vx) && Number.isFinite(bullet.vy)).toBe(true);
    expect(engine.hearts).toBe(MAX_HEARTS);

    // A reloading hunter must not fire again immediately.
    engine.update(DT);
    expect(engine.bullets.length).toBeLessThanOrEqual(1);
  });

  it('cancels an aim when the buck reaches a safe rest row', () => {
    const engine = new GameEngine({ seed: 'engine-hunter' });
    const hunter = setupHunter(engine, 'rookie');
    engine.update(DT);
    expect(hunter.state).toBe('aiming');
    engine.drainEvents();
    placePlayer(engine, START_X, START_Y);
    engine.update(DT);
    expect(hunter.state).toBe('idle');
    expect(hunter.locked).toBe(false);
    expect(engine.drainEvents().some((event) => event.type === 'hunter_cancel')).toBe(true);
  });

  it('never starts aiming while the buck stands on a rest row', () => {
    const engine = new GameEngine({ seed: 'engine-hunter' });
    const hunter = setupHunter(engine, 'sniper');
    // Move the hunter in front of the rest row, within range, but leave the buck safe.
    engine.player.x = START_X;
    engine.player.y = START_Y;
    hunter.x = START_X;
    hunter.y = START_Y + 60;
    hunter.timer = 0;
    hunter.state = 'idle';
    engine.drainEvents();
    run(engine, 2.5);
    const events = engine.drainEvents();
    expect(hunter.state).toBe('idle');
    expect(events.some((event) => event.type === 'hunter_aim')).toBe(false);
    expect(events.some((event) => event.type === 'bullet_fire')).toBe(false);
    expect(engine.bullets.length).toBe(0);
    expect(engine.hearts).toBe(MAX_HEARTS);
  });

  it('allows at most two hunters to aim at the same time', () => {
    const engine = new GameEngine({ seed: 'engine-hunter' });
    const base = setupHunter(engine, 'rookie');
    const hunters: Hunter[] = [0, 1, 2].map((index) => ({
      ...base,
      id: `h-multi-${index}`,
      chunkId: 10,
      type: 'rookie' as HunterArchetype,
      state: 'idle' as const,
      timer: 0,
      locked: false,
      aimDuration: 0,
      aimRemaining: 0,
      x: engine.player.x + (index - 1) * 50,
      y: engine.player.y + 70,
      range: detectionRange('rookie', tierAt(10)),
    }));
    engine.hunters = hunters;
    engine.drainEvents();
    engine.update(DT);
    expect(hunters.filter((hunter) => hunter.state === 'aiming').length).toBe(2);
    expect(engine.activeAimers).toBe(2);
  });

  it('awards 30 points and 16 Fever when a bullet passes close without hitting', () => {
    const engine = new GameEngine({ seed: 'engine-bullet' });
    clearField(engine);
    engine.bullets = [makeBullet(engine, BULLET_DODGE_RADIUS - 37, -40, 600)];
    engine.drainEvents();
    run(engine, 0.25);
    expect(engine.hearts).toBe(MAX_HEARTS);
    expect(engine.stats.bulletsDodged).toBe(1);
    expect(engine.score).toBe(30);
    expect(engine.feverMeter).toBe(16);
    const events = engine.drainEvents();
    expect(events.some((event) => event.type === 'bullet_dodge' && event.points === 30)).toBe(true);
    // The bullet keeps flying until it leaves the screen below the buck.
    expect(engine.bullets.length).toBe(1);
    run(engine, 3);
    expect(engine.bullets.length).toBe(0);
    expect(engine.stats.bulletsDodged).toBe(1);
  });

  it('ignores bullets that pass far away or expire', () => {
    const engine = new GameEngine({ seed: 'engine-bullet' });
    clearField(engine);
    engine.bullets = [makeBullet(engine, 130, -40, 600)];
    run(engine, 0.25);
    expect(engine.hearts).toBe(MAX_HEARTS);
    expect(engine.stats.bulletsDodged).toBe(0);
    expect(engine.score).toBe(0);
    expect(engine.feverMeter).toBe(0);
    expect(engine.bullets.length).toBe(1);
    run(engine, 3);
    expect(engine.bullets.length).toBe(0);
    expect(engine.stats.bulletsDodged).toBe(0);
  });

  it.each([1 / 120, 1 / 60, 1 / 30, 0.05])('hits a fast crossing projectile at dt=%s without scoring a dodge', (dt) => {
    const engine = new GameEngine({ seed: 'engine-swept-projectile' });
    clearField(engine);
    engine.bullets = [makeBullet(engine, 0, -19.5, 780)];
    for (let time = 0; time < 0.1; time += dt) engine.update(dt);
    expect(engine.hearts).toBe(MAX_HEARTS - 1);
    expect(engine.stats.bulletsDodged).toBe(0);
    expect(engine.bullets).toHaveLength(0);
  });

  it('damages the buck on a direct bullet hit, but not while invulnerable', () => {
    const engine = new GameEngine({ seed: 'engine-bullet' });
    clearField(engine);
    engine.bullets = [makeBullet(engine, 0, -40, 600)];
    engine.drainEvents();
    run(engine, 0.2);
    expect(engine.hearts).toBe(2);
    expect(engine.stats.damageTaken).toBe(1);
    expect(engine.stats.bulletsDodged).toBe(0);
    const events = engine.drainEvents();
    expect(events.some((event) => event.type === 'hit' && event.source === 'bullet')).toBe(true);
    expect(engine.bullets.length).toBe(0);

    engine.player.invuln = 1;
    const heartsBefore = engine.hearts;
    engine.bullets = [makeBullet(engine, 1, -40, 600, 'test-bullet-invuln')];
    run(engine, 0.2);
    expect(engine.hearts).toBe(heartsBefore);
    expect(engine.stats.damageTaken).toBe(1);
    expect(engine.bullets.length).toBe(0);
  });
});

describe('Buck Fever', () => {
  it('activates only from a full meter, then slows hazards and doubles points', () => {
    const engine = new GameEngine({ seed: 'engine-fever' });
    clearField(engine);

    engine.feverMeter = 99;
    engine.queueFever();
    engine.update(DT);
    expect(engine.feverActive).toBe(false);
    expect(engine.score).toBe(0);
    expect(engine.feverMeter).toBe(99);

    engine.feverMeter = 100;
    engine.queueFever();
    engine.drainEvents();
    engine.update(DT);
    expect(engine.feverActive).toBe(true);
    expect(engine.feverMeter).toBe(0);
    expect(engine.score).toBe(50);
    expect(engine.stats.feverActivations).toBe(1);
    expect(engine.feverRemaining).toBeGreaterThan(FEVER_DURATION - 0.05);
    expect(engine.feverRemaining).toBeLessThanOrEqual(FEVER_DURATION);
    const startEvents = engine.drainEvents();
    expect(startEvents.some((event) => event.type === 'fever_start' && event.points === 50)).toBe(true);
    expect(evaluateAchievements(engine.stats)).toContain('buck_fever');

    // Hazard clock runs at 52% speed while the real-time clock runs normally.
    const realBefore = engine.time;
    const hazardBefore = engine.hazardTime;
    engine.update(0.05);
    expect(engine.time - realBefore).toBeCloseTo(0.05, 6);
    expect(engine.hazardTime - hazardBefore).toBeCloseTo(0.05 * FEVER_TIME_SCALE, 6);

    // Acorn points double and Fever energy gain pauses while active.
    engine.acorns = [{ id: 'fever-acorn', rowIndex: 1, x: engine.player.x, y: engine.player.y, collected: false }];
    engine.drainEvents();
    engine.update(DT);
    expect(engine.stats.acorns).toBe(1);
    expect(engine.score).toBe(70);
    expect(engine.feverMeter).toBe(0);
    engine.drainEvents();
  });

  it('ends after its duration and then restores normal scoring and energy gain', () => {
    const engine = new GameEngine({ seed: 'engine-fever-end' });
    clearField(engine);
    engine.feverMeter = 100;
    engine.queueFever();
    engine.update(DT);
    expect(engine.feverActive).toBe(true);
    engine.drainEvents();
    run(engine, FEVER_DURATION + 0.2);
    expect(engine.feverActive).toBe(false);
    expect(engine.feverRemaining).toBe(0);
    expect(engine.drainEvents().some((event) => event.type === 'fever_end')).toBe(true);

    const scoreBefore = engine.score;
    engine.acorns = [{ id: 'after-fever-acorn', rowIndex: 1, x: engine.player.x, y: engine.player.y, collected: false }];
    engine.update(DT);
    expect(engine.score - scoreBefore).toBe(10);
    expect(engine.feverMeter).toBe(3);
  });

  it('cannot be activated again while active', () => {
    const engine = new GameEngine({ seed: 'engine-fever' });
    clearField(engine);
    engine.feverMeter = 100;
    engine.queueFever();
    engine.update(DT);
    expect(engine.stats.feverActivations).toBe(1);
    engine.feverMeter = 100;
    engine.queueFever();
    engine.update(DT);
    expect(engine.stats.feverActivations).toBe(1);
    expect(engine.feverMeter).toBe(100);
  });
});

describe('daily challenge mode', () => {
  it('gives every player the same world for the same UTC date and version', () => {
    const date = '2026-12-19';
    const a = new GameEngine({ mode: 'daily', dailyDate: date });
    const b = new GameEngine({ mode: 'daily', dailyDate: date });
    expect(a.mode).toBe('daily');
    expect(a.stats.mode).toBe('daily');
    expect(a.dailyDate).toBe(date);
    expect(a.seed).toBe(dailySeed(date));
    expect(b.seed).toBe(a.seed);
    expect(a.chunks.map((chunk) => `${chunk.kind}:${chunk.startRow}-${chunk.endRow}`)).toEqual(
      b.chunks.map((chunk) => `${chunk.kind}:${chunk.startRow}-${chunk.endRow}`),
    );
    const rowsA = Array.from(a.rows.values()).map((row) => ({
      index: row.index,
      type: row.type,
      traffic: row.traffic,
      obstacles: row.obstacles,
      decor: row.decor,
    }));
    const rowsB = Array.from(b.rows.values()).map((row) => ({
      index: row.index,
      type: row.type,
      traffic: row.traffic,
      obstacles: row.obstacles,
      decor: row.decor,
    }));
    expect(rowsA).toEqual(rowsB);
    expect(a.vehicles.map((vehicle) => `${vehicle.rowIndex}:${vehicle.type}:${vehicle.pos.toFixed(2)}`)).toEqual(
      b.vehicles.map((vehicle) => `${vehicle.rowIndex}:${vehicle.type}:${vehicle.pos.toFixed(2)}`),
    );

    const nextDay = new GameEngine({ mode: 'daily', dailyDate: '2026-12-20' });
    expect(nextDay.seed).not.toBe(a.seed);
    const kindsA = a.chunks.map((chunk) => chunk.kind).join(',');
    const kindsNext = nextDay.chunks.map((chunk) => chunk.kind).join(',');
    const trafficA = a.vehicles.map((vehicle) => `${vehicle.rowIndex}:${vehicle.type}:${vehicle.pos}`).join(',');
    const trafficNext = nextDay.vehicles.map((vehicle) => `${vehicle.rowIndex}:${vehicle.type}:${vehicle.pos}`).join(',');
    expect(kindsA !== kindsNext || trafficA !== trafficNext).toBe(true);
  });

  it('accepts an explicit seed override and keeps classic runs independent of the daily schedule', () => {
    const seeded = new GameEngine({ mode: 'daily', dailyDate: '2026-12-19', seed: 'custom-daily' });
    expect(seeded.seed).toBe('custom-daily');
    const classic = new GameEngine({ mode: 'classic', seed: 'classic-fixed' });
    expect(classic.seed).toBe('classic-fixed');
    expect(classic.mode).toBe('classic');
    expect(classic.dailyDate).toBeUndefined();
    expect(classic.stats.mode).toBe('classic');
  });
});
