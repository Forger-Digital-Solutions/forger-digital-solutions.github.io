import { describe, expect, it } from 'vitest';
import {
  computePolygonMetrics,
  detectTrailClosure,
  pointInPolygon,
  pointToSegmentDistanceSq,
  polygonArea,
  segmentsIntersect,
} from '../src/game/geometry';
import { TerritoryRushEngine } from '../src/game/engine';
import { FIXED_DT } from '../src/game/constants';

describe('Territory Rush — Deterministic Geometry', () => {
  it('detects exact segment intersections and rejects parallel segments', () => {
    const hit = segmentsIntersect({ x: 0, y: 0 }, { x: 100, y: 100 }, { x: 0, y: 100 }, { x: 100, y: 0 });
    expect(hit).not.toBeNull();
    expect(hit!.x).toBeCloseTo(50, 4);
    expect(hit!.y).toBeCloseTo(50, 4);

    expect(segmentsIntersect({ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 0, y: 10 }, { x: 100, y: 10 })).toBeNull();
  });

  it('computes exact Shoelace area, bounding efficiency, and point-in-polygon', () => {
    const square = [
      { x: 0, y: 0 },
      { x: 100, y: 0 },
      { x: 100, y: 100 },
      { x: 0, y: 100 },
    ];
    expect(polygonArea(square)).toBeCloseTo(10000, 3);
    const m = computePolygonMetrics(square);
    expect(m.efficiency).toBeCloseTo(1, 3);
    expect(m.aspectRatio).toBeCloseTo(1, 3);
    expect(pointInPolygon({ x: 50, y: 50 }, square)).toBe(true);
    expect(pointInPolygon({ x: 150, y: 50 }, square)).toBe(false);
  });

  it('detects valid Square Capture loops while rejecting microscopic phantom loops', () => {
    const goodSquareTrail = [
      { x: 200, y: 200 },
      { x: 250, y: 200 },
      { x: 300, y: 200 },
      { x: 300, y: 250 },
      { x: 300, y: 300 },
      { x: 250, y: 300 },
      { x: 200, y: 300 },
      { x: 200, y: 250 },
    ];
    const closure = detectTrailClosure(goodSquareTrail, { x: 200, y: 192 });
    expect(closure).not.toBeNull();
    expect(closure!.isSquareCapture).toBe(true);
    expect(closure!.metrics.area).toBeGreaterThan(9000);

    // Tiny accidental micro-loop must be rejected
    const tiny = [
      { x: 100, y: 100 },
      { x: 105, y: 100 },
      { x: 105, y: 105 },
      { x: 100, y: 105 },
      { x: 100, y: 102 },
    ];
    expect(detectTrailClosure(tiny, { x: 102, y: 98 })).toBeNull();
  });

  it('prevents high-speed collision tunneling via swept segment distance', () => {
    const dSq = pointToSegmentDistanceSq({ x: 50, y: 50 }, { x: 0, y: 50 }, { x: 100, y: 50 });
    expect(dSq).toBeCloseTo(0, 6);
  });
});

describe('Territory Rush — Fixed-Timestep Simulation & Combos', () => {
  it('produces bit-identical replay scores and trajectories for equal seeds and inputs', () => {
    const runReplay = () => {
      const eng = new TerritoryRushEngine({ mode: 'daily', seed: 'fds:territory-rush:daily:v1.0:2026-12-20' });
      for (let i = 0; i < 360; i++) {
        const phase = Math.floor(i / 30) % 4;
        const moveX = phase === 0 ? 1 : phase === 2 ? -1 : 0;
        const moveY = phase === 1 ? -1 : phase === 3 ? 1 : 0;
        eng.step(FIXED_DT, { moveX, moveY });
      }
      return {
        score: eng.score,
        x: eng.playerX,
        y: eng.playerY,
        captures: eng.captures,
        alive: eng.alive,
      };
    };
    expect(runReplay()).toEqual(runReplay());
  });

  it('awards Square Capture, Blast Capture (destroying enclosed hazards + shield), and Chain Capture multipliers', () => {
    const eng = new TerritoryRushEngine({ mode: 'endless', seed: 'combo-test' });
    eng.hazards = [
      { id: 901, kind: 'static', x: 480, y: 310, radius: 18, rot: 0, rotSpeed: 0 },
    ];
    eng.shieldTimer = 0;
    // Construct a clean square around (480, 310)
    eng.trail = [
      { x: 420, y: 250 },
      { x: 480, y: 250 },
      { x: 540, y: 250 },
      { x: 540, y: 310 },
      { x: 540, y: 370 },
      { x: 480, y: 370 },
      { x: 420, y: 370 },
      { x: 420, y: 310 },
    ];
    eng.playerX = 420;
    eng.playerY = 262;
    eng.step(FIXED_DT, { moveX: 0, moveY: -1 });
    // Advance upward across y=250 to close the square
    for (let i = 0; i < 6 && eng.captures === 0; i++) {
      eng.step(FIXED_DT, { moveX: 0, moveY: -1 });
    }
    expect(eng.captures).toBe(1);
    expect(eng.squareCaptures).toBe(1);
    expect(eng.blastCaptures).toBe(1);
    expect(eng.hazardsDestroyed).toBe(1);
    expect(eng.hazards.length).toBe(0);
    expect(eng.shieldTimer).toBeGreaterThan(1.5);
    expect(eng.chainCount).toBe(1);
    expect(eng.score).toBeGreaterThan(1000);
  });

  it('kills player fairly when Patrol Drone severs an exposed trail', () => {
    const eng = new TerritoryRushEngine({ mode: 'endless', seed: 'trail-cut-test' });
    eng.shieldTimer = 0;
    eng.trail = [
      { x: 300, y: 350 },
      { x: 340, y: 350 },
      { x: 380, y: 350 },
      { x: 420, y: 350 },
      { x: 460, y: 350 },
      { x: 500, y: 350 },
    ];
    eng.playerX = 500;
    eng.playerY = 350;
    eng.hazards = [
      { id: 99, kind: 'drone', x: 340, y: 350, vx: 0, vy: 0, radius: 16, patrolMinX: 300, patrolMaxX: 400, hunter: false, pulse: 0 },
    ];
    eng.step(FIXED_DT, { moveX: 1, moveY: 0 });
    expect(eng.alive).toBe(false);
    expect(eng.deathReason).toContain('Trail Severed');
  });

  it('prevents high-speed tunneling across active Laser Gates via swept segment check (AUD-05)', () => {
    const eng = new TerritoryRushEngine({ mode: 'endless', seed: 'swept-laser-test' });
    eng.shieldTimer = 0;
    eng.playerX = 480;
    eng.playerY = 340;
    eng.playerVy = -2600; // extreme burst velocity across beam in 1 tick
    eng.hazards = [
      { id: 77, kind: 'laser', x1: 300, x2: 660, y: 318, phase: 'active', phaseTimer: 1.0, radius: 14 },
    ];
    eng.step(FIXED_DT, { moveX: 0, moveY: -1 });
    expect(eng.alive).toBe(false);
    expect(eng.deathReason).toBe('Laser Gate');
  });
});
