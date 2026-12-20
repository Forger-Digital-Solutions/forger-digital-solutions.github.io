import { expect, it } from 'vitest';
import {
  MIN_WARNING_SECONDS,
  PLAYER_HALF_H,
  PLAYER_HALF_W,
  PLAYER_MAX_X,
  PLAYER_MIN_X,
  ROW_H,
  START_X,
  START_Y,
  VIEW_W,
} from '../src/game/constants';
import { dailySeed } from '../src/game/daily';
import { aimDuration, reloadDuration } from '../src/game/hunters';
import { MIN_VEHICLE_GAP, VEHICLE_SPECS, VEHICLE_TRACK } from '../src/game/traffic';
import { createStartRows, WorldGenerator, type ChunkKind, type RowType } from '../src/game/world';

const TERRAIN: Record<ChunkKind, RowType> = {
  road: 'road', highway: 'road', stream: 'water', hunting: 'hunting',
  forest: 'forest', meadow: 'meadow', rest: 'rest',
};
const GRID: number[] = [];
for (let x = START_X - Math.floor((START_X - PLAYER_MIN_X) / ROW_H) * ROW_H; x <= PLAYER_MAX_X; x += ROW_H) {
  GRID.push(x);
}
const FULL_GRID = (1 << GRID.length) - 1;
const SEEDS = 10_000;
const CHUNKS = 32;

function check(condition: boolean, seed: string, chunk: number, property: string): void {
  if (!condition) throw new Error(`${property}; reproduce with seed=${seed}, chunk=${chunk}`);
}

it('sweeps 10,000 seeds for bounded hazards, terrain transitions and static landing routes', () => {
  const start = createStartRows().find((row) => row.y === START_Y);
  expect(start?.type).toBe('rest');
  expect(start?.obstacles).toHaveLength(0);
  expect(start?.traffic).toHaveLength(0);
  expect(GRID).toContain(START_X);

  for (let sample = 0; sample < SEEDS; sample++) {
    const seed = `buck-run-rc:${sample}`;
    const generator = new WorldGenerator(seed, 2);
    let oldKind: ChunkKind = 'rest';
    let oldHeavy = false;
    let tier = 0;
    let index = 2;
    let reachable = FULL_GRID; // Every spawn-row grid cell is reachable horizontally.
    for (let i = 0; i < CHUNKS; i++) {
      const { chunk, rows, hunters, traps, supports } = generator.next();
      check(chunk.id === i && rows.length > 0 && chunk.startRow === index, seed, i, 'chunk continuity');
      check(chunk.tier >= tier && chunk.tier <= 1, seed, i, 'difficulty tier');
      check(!oldHeavy || chunk.kind === 'rest', seed, i, 'missing rest after heavy chunk');
      check(chunk.kind !== 'stream' || oldKind === 'rest', seed, i, 'missing rest before stream');
      oldKind = chunk.kind;
      oldHeavy = chunk.heavy;
      tier = chunk.tier;

      for (const hunter of hunters) {
        check(hunter.x > 0 && hunter.x < VIEW_W && rows.some((row) => row.index === hunter.rowIndex && row.type === 'hunting'),
          seed, i, 'hunter outside its terrain');
        check(aimDuration(hunter.type, tier) >= MIN_WARNING_SECONDS && reloadDuration(hunter.type, tier) > 0,
          seed, i, 'hunter aim/reload timing');
      }

      for (const row of rows) {
        check(row.index === index++ && row.type === TERRAIN[chunk.kind], seed, i, 'row continuity/terrain');
        if (row.type === 'road') {
          check((row.dir === 1 || row.dir === -1) && row.speed > 0 && Number.isFinite(row.speed),
            seed, i, 'invalid lane direction/speed');
          if (row.laneIndex > 0) {
            check(row.dir === -rows[row.laneIndex - 1].dir, seed, i, 'road lanes do not alternate');
          }
          const lane = [...row.traffic].sort((a, b) => a.pos - b.pos);
          check(lane.length >= 2, seed, i, 'empty or undersupplied traffic lane');
          for (let v = 0; v < lane.length; v++) {
            const current = lane[v];
            const next = lane[(v + 1) % lane.length];
            const gap = next.pos + (v === lane.length - 1 ? VEHICLE_TRACK : 0) - current.pos;
            const width = VEHICLE_SPECS[current.type].width;
            const nextWidth = VEHICLE_SPECS[next.type].width;
            check(current.pos >= 0 && current.pos < VEHICLE_TRACK, seed, i, 'traffic outside track');
            check(gap - (width + nextWidth) / 2 >= MIN_VEHICLE_GAP - 1e-6,
              seed, i, 'physical vehicle spacing below 96 px, including the wrap');
          }
        }

        if (row.type === 'water') {
          const rowSupports = supports.filter((support) => support.rowIndex === row.index);
          check(row.obstacles.length === 0 && rowSupports.length === 5, seed, i, 'river geometry');
          for (const t of [0, 0.6, 1.2, 2.4, 4.8, 9.6]) {
            check(rowSupports.some((support) => GRID.some((x) => x >= 384 && x <= 576 &&
              Math.abs(x - (support.baseX + support.amp * Math.sin(support.phase + t * support.speed))) <= support.halfW + 2)),
            seed, i, `no centre-corridor water landing at t=${t}`);
          }
        }

        // Forward and lateral hops on an obstacle/trap grid. Moving traffic,
        // water supports, projectiles and camera pressure are not in this model.
        const rowTraps = traps.filter((trap) => trap.rowIndex === row.index);
        let open = 0;
        for (const [col, x] of GRID.entries()) {
          const blocked = row.obstacles.some((o) => Math.abs(x - o.x) < o.halfW + PLAYER_HALF_W - 4 &&
            Math.abs(row.y - o.y) < o.halfH + PLAYER_HALF_H - 3);
          const trapped = rowTraps.some((trap) => Math.abs(x - trap.x) < 19 + PLAYER_HALF_W - 4 &&
            Math.abs(row.y - trap.y) < 13 + PLAYER_HALF_H - 2);
          if (!blocked && !trapped) open |= 1 << col;
        }
        reachable &= open;
        check(reachable !== 0, seed, i, `no static forward landing at row ${row.index}`);
        for (;;) {
          const expanded = (reachable | (reachable << 1) | (reachable >>> 1)) & open;
          if (expanded === reachable) break;
          reachable = expanded;
        }
      }
      check(chunk.endRow === index, seed, i, 'chunk endpoint');
    }
  }
}, 90_000);

it('reproduces sampled UTC daily courses on both sides of midnight', () => {
  const day = '2026-12-19';
  const start = dailySeed(new Date(`${day}T00:00:00.000Z`));
  const end = dailySeed(new Date(`${day}T23:59:59.999Z`));
  const next = dailySeed(new Date('2026-12-20T00:00:00.000Z'));
  expect(start).toBe(dailySeed(day));
  expect(start).toBe(end);
  expect(next).not.toBe(end);
  const a = new WorldGenerator(start, 2);
  const b = new WorldGenerator(end, 2);
  for (let i = 0; i < CHUNKS; i++) expect(a.next()).toEqual(b.next());
});
