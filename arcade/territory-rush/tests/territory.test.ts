import { describe, expect, it } from 'vitest';
import {
  CELL_CLAIMED,
  CELL_TRAIL,
  CELL_UNCLAIMED,
  TerritoryGridEngine,
  type CardinalDir,
} from '../src/game/gridEngine';
import { BORDER_THICKNESS, FIXED_DT, GRID_COLS, GRID_ROWS } from '../src/game/constants';

function drive(eng: TerritoryGridEngine, dir: CardinalDir | null, steps: number, boost = false) {
  for (let i = 0; i < steps; i++) {
    eng.step(FIXED_DT, { dir, tapDir: i === 0 ? dir : null, boost });
  }
}

describe('Territory Rush v2 Prototype — Flood-Fill Territory Conquest', () => {
  it('starts on a fortified safe cyan border with 0% interior claimed and stops cleanly when neutral', () => {
    const eng = new TerritoryGridEngine({ mode: 'endless', seed: 'tr-v2-init' });
    expect(eng.claimedPercent).toBe(0);
    expect(eng.carving).toBe(false);
    expect(eng.cellAt(eng.gx, eng.gy)).toBe(CELL_CLAIMED);
    expect(eng.cellAt(BORDER_THICKNESS + 5, BORDER_THICKNESS + 5)).toBe(CELL_UNCLAIMED);

    const startX = eng.px;
    const startY = eng.py;
    drive(eng, null, 30);
    expect(eng.px).toBe(startX);
    expect(eng.py).toBe(startY);
  });

  it('prevents accidental 180-degree reverse suicide while carving an active trail', () => {
    const eng = new TerritoryGridEngine({ mode: 'endless', seed: 'tr-v2-noreverse' });
    eng.enemies = []; // isolate player movement
    drive(eng, 'up', 20);
    expect(eng.carving).toBe(true);
    expect(eng.moveDir).toBe('up');
    // Tap opposite ('down') — must be ignored so player never self-kills!
    drive(eng, 'down', 6);
    expect(eng.moveDir).toBe('up');
    expect(eng.alive).toBe(true);
    expect(eng.shields).toBe(3);
  });

  it('executes exact flood-fill conquest upon returning to safe territory and awards score & claimed %', () => {
    const eng = new TerritoryGridEngine({ mode: 'endless', seed: 'tr-v2-capture' });
    eng.enemies = [];
    // Carve an 8x8 rectangle out of the bottom border and snap back to bottom safe edge
    drive(eng, 'up', 35);
    expect(eng.carving).toBe(true);
    expect(eng.trailCells.length).toBeGreaterThan(4);
    drive(eng, 'right', 35);
    drive(eng, 'down', 55);

    expect(eng.carving).toBe(false);
    expect(eng.captures).toBe(1);
    expect(eng.claimedPercent).toBeGreaterThan(2);
    expect(eng.score).toBeGreaterThan(0);
    // Verify interior pocket is permanently CLAIMED (not just a transient visual flash!)
    expect(eng.cellAt(Math.floor(GRID_COLS / 2) + 3, GRID_ROWS - BORDER_THICKNESS - 3)).toBe(CELL_CLAIMED);
  });

  it('traps and shatters enemies + Golden Freeze Cores enclosed inside a conquered pocket', () => {
    const eng = new TerritoryGridEngine({ mode: 'endless', seed: 'tr-v2-trap' });
    // Place one spark and one freeze core right inside the bottom-right slice we are about to carve
    const cx = Math.floor(GRID_COLS / 2) + 4;
    const cy = GRID_ROWS - BORDER_THICKNESS - 4;
    eng.enemies = [
      {
        id: 99, kind: 'spark', x: cx + 0.5, y: cy + 0.5, vx: 0, vy: 0,
        radiusCells: 0.7, phase: 0, chargeTimer: 0, lungeTimer: 0, lockTarget: null, perimeterDir: 1,
      },
      {
        id: 100, kind: 'spark', x: 10, y: 10, vx: 0, vy: 0,
        radiusCells: 0.7, phase: 0, chargeTimer: 0, lungeTimer: 0, lockTarget: null, perimeterDir: 1,
      },
    ];
    eng.freezeCores = [{ id: 101, gx: cx + 1, gy: cy, pulse: 0, collected: false }];

    drive(eng, 'up', 38);
    drive(eng, 'right', 42);
    drive(eng, 'down', 60);

    expect(eng.hazardsDestroyed).toBe(1);
    expect(eng.enemies.length).toBe(1); // Only the far enemy at (10,10) survives!
    expect(eng.freezeTimer).toBeGreaterThan(3);
  });

  it('deducts 1 shield and snaps player safely back to departure anchor when an enemy severs the trail', () => {
    const eng = new TerritoryGridEngine({ mode: 'endless', seed: 'tr-v2-shield' });
    eng.invulnTimer = 0;
    eng.enemies = [];
    drive(eng, 'up', 26);
    expect(eng.carving).toBe(true);
    const trailIdx = eng.trailCells[Math.floor(eng.trailCells.length / 2)]!;
    const tx = trailIdx % GRID_COLS;
    const ty = Math.floor(trailIdx / GRID_COLS);
    expect(eng.cellAt(tx, ty)).toBe(CELL_TRAIL);

    // Drop a spark directly on the exposed trail cell
    eng.enemies.push({
      id: 77, kind: 'spark', x: tx + 0.5, y: ty + 0.5, vx: 0, vy: 0,
      radiusCells: 0.7, phase: 0, chargeTimer: 0, lungeTimer: 0, lockTarget: null, perimeterDir: 1,
    });
    eng.step(FIXED_DT, { dir: 'up', tapDir: null, boost: false });

    expect(eng.alive).toBe(true);
    expect(eng.shields).toBe(2);
    expect(eng.carving).toBe(false);
    expect(eng.gx).toBe(eng.anchorGx);
    expect(eng.gy).toBe(eng.anchorGy);
    expect(eng.cellAt(tx, ty)).toBe(CELL_UNCLAIMED);
  });

  it('advances cleanly from Sector 1 to Sector 2 (with Border Sentinel & Trail Seeker) on clearing 75%', () => {
    const eng = new TerritoryGridEngine({ mode: 'endless', seed: 'tr-v2-sector' });
    eng.enemies = [];
    // Claim > 75% by filling left three-quarters of interior then closing a small cut
    for (let y = BORDER_THICKNESS; y < GRID_ROWS - BORDER_THICKNESS; y++) {
      for (let x = BORDER_THICKNESS; x < GRID_COLS - BORDER_THICKNESS - 12; x++) {
        eng.grid[eng.idx(x, y)] = CELL_CLAIMED;
      }
    }
    eng.gx = GRID_COLS - BORDER_THICKNESS - 13;
    eng.gy = GRID_ROWS - BORDER_THICKNESS;
    eng.px = eng.gx;
    eng.py = eng.gy;
    drive(eng, 'right', 14);
    drive(eng, 'up', 22);
    drive(eng, 'left', 22);

    expect(eng.sectorClearTimer).toBeGreaterThan(0);
    // Advance past 1.45s celebration fanfare
    drive(eng, null, 100);
    expect(eng.sectorLevel).toBe(2);
    expect(eng.enemies.some((e) => e.kind === 'sentinel')).toBe(true);
    expect(eng.enemies.some((e) => e.kind === 'seeker')).toBe(true);
  });

  it('prevents high-speed Pulser dashes from tunneling through thin 1-cell claimed walls', () => {
    const eng = new TerritoryGridEngine({ mode: 'endless', seed: 'tr-v2-antitunnel' });
    // Build a vertical 1-cell claimed barrier at x = 25 across the arena
    for (let y = BORDER_THICKNESS; y < GRID_ROWS - BORDER_THICKNESS; y++) {
      eng.grid[eng.idx(25, y)] = CELL_CLAIMED;
    }
    eng.enemies = [
      {
        id: 201,
        kind: 'pulser',
        x: 23.8,
        y: 18.5,
        vx: 38, // Extreme dash speed that previously skipped >0.6 cells/tick
        vy: 0,
        radiusCells: 0.85,
        phase: 0,
        chargeTimer: 0,
        lungeTimer: 0.5,
        lockTarget: null,
        perimeterDir: 1,
      },
    ];
    for (let i = 0; i < 15; i++) {
      eng.step(FIXED_DT, { dir: null, tapDir: null, boost: false });
    }
    // Enemy must bounce off the x = 25 barrier and remain strictly left of x = 25
    expect(eng.enemies[0]!.x).toBeLessThan(25);
    expect(eng.cellAt(Math.floor(eng.enemies[0]!.x), Math.floor(eng.enemies[0]!.y))).not.toBe(CELL_CLAIMED);
  });

  it('aligns Border Sentinel patrol rail to inner safe border cell centers', () => {
    const eng = new TerritoryGridEngine({ mode: 'endless', seed: 'tr-v2-sentinel-rail', startSector: 2 });
    const sentinel = eng.enemies.find((e) => e.kind === 'sentinel')!;
    expect(sentinel).toBeDefined();
    expect(sentinel.y).toBeCloseTo(BORDER_THICKNESS - 0.5, 4);
    for (let i = 0; i < 60; i++) {
      eng.step(FIXED_DT, { dir: null, tapDir: null, boost: false });
    }
    expect(sentinel.x).toBeGreaterThanOrEqual(BORDER_THICKNESS - 0.5 - 1e-4);
    expect(sentinel.x).toBeLessThanOrEqual(GRID_COLS - BORDER_THICKNESS + 0.5 + 1e-4);
  });

  it('escapes concave claimed L-corners without vibrating in place and avoids gridRevision churn while carving', () => {
    const eng = new TerritoryGridEngine({ mode: 'endless', seed: 'tr-v6-corner-escape' });
    // Build an L-shaped claimed corner at (25, 10) and (24, 9) beside enemy at (24.75, 10.25)
    eng.grid[eng.idx(25, 10)] = CELL_CLAIMED;
    eng.grid[eng.idx(24, 9)] = CELL_CLAIMED;
    eng.grid[eng.idx(25, 9)] = CELL_CLAIMED;
    eng.enemies = [
      {
        id: 301,
        kind: 'spark',
        x: 24.75,
        y: 10.25,
        vx: 8,
        vy: -8,
        radiusCells: 0.85,
        phase: 0,
        chargeTimer: 0,
        lungeTimer: 0,
        lockTarget: null,
        perimeterDir: 1,
      },
    ];
    for (let i = 0; i < 30; i++) {
      eng.step(FIXED_DT, { dir: null, tapDir: null, boost: false });
    }
    const distMoved = Math.hypot(eng.enemies[0]!.x - 24.75, eng.enemies[0]!.y - 10.25);
    expect(distMoved).toBeGreaterThan(1.2);

    // Carving trail cells should not bump gridRevision before territory capture closes
    const revBeforeCarve = eng.gridRevision;
    const inward = eng.gy < GRID_ROWS / 2 ? 'down' : 'up';
    for (let i = 0; i < 20; i++) {
      eng.step(FIXED_DT, { dir: inward, tapDir: i === 0 ? inward : null, boost: false });
    }
    expect(eng.carving).toBe(true);
    expect(eng.gridRevision).toBe(revBeforeCarve);
  });
});
