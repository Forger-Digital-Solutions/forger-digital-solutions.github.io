import { describe, expect, it } from 'vitest';
import { ROW_H, VIEW_W } from '../src/game/constants';
import { dailySeed } from '../src/game/daily';
import { INTRO_KINDS, tierAt } from '../src/game/difficulty';
import { HUNTER_PROFILES, type HunterArchetype } from '../src/game/hunters';
import { MIN_VEHICLE_GAP, VEHICLE_SPECS, VEHICLE_TRACK } from '../src/game/traffic';
import {
  CHUNK_TITLES,
  HEAVY_CHUNKS,
  WorldGenerator,
  generateWorldPreview,
  rowCenterForIndex,
  type ChunkBundle,
  type ChunkKind,
  type WorldRow,
} from '../src/game/world';

const SEEDS = ['backwoods-1', 'backwoods-2', dailySeed('2026-12-19'), 'alpha', 'omega'];
const ALL_KINDS: ChunkKind[] = ['road', 'highway', 'forest', 'hunting', 'stream', 'meadow', 'rest'];
const HUNTER_TYPES: HunterArchetype[] = ['rookie', 'experienced', 'sniper'];

function freeLaneWidth(row: WorldRow): number {
  const spans = row.obstacles
    .map((obstacle) => [obstacle.x - obstacle.halfW, obstacle.x + obstacle.halfW] as const)
    .sort((a, b) => a[0] - b[0]);
  let cursor = 0;
  let widest = 0;
  for (const [left, right] of spans) {
    if (left > cursor) widest = Math.max(widest, left - cursor);
    cursor = Math.max(cursor, right);
  }
  widest = Math.max(widest, VIEW_W - cursor);
  return widest;
}

/** Merge support intervals [x-halfW, x+halfW] at a moment in time. */
function supportCoverage(bundle: ChunkBundle, row: WorldRow, hazardTime: number): Array<[number, number]> {
  const intervals = bundle.supports
    .filter((support) => support.rowIndex === row.index)
    .map((support) => {
      const x = support.baseX + support.amp * Math.sin(support.phase + hazardTime * support.speed);
      return [x - support.halfW, x + support.halfW] as [number, number];
    })
    .sort((a, b) => a[0] - b[0]);
  const merged: Array<[number, number]> = [];
  for (const interval of intervals) {
    const last = merged[merged.length - 1];
    if (last && interval[0] <= last[1]) last[1] = Math.max(last[1], interval[1]);
    else merged.push([interval[0], interval[1]]);
  }
  return merged;
}

describe('world generation determinism', () => {
  it('produces identical layouts for the same seed', () => {
    const a = generateWorldPreview('determinism-seed', 25);
    const b = generateWorldPreview('determinism-seed', 25);
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    expect(a.length).toBe(25);
    // Requesting fewer chunks yields the same prefix.
    expect(generateWorldPreview('determinism-seed', 4)).toEqual(a.slice(0, 4));
  });

  it('produces different layouts for different seeds and daily dates', () => {
    const a = generateWorldPreview(dailySeed('2026-12-19'), 15);
    const sameDay = generateWorldPreview(dailySeed('2026-12-19'), 15);
    const nextDay = generateWorldPreview(dailySeed('2026-12-20'), 15);
    expect(JSON.stringify(a)).toBe(JSON.stringify(sameDay));
    expect(JSON.stringify(a)).not.toBe(JSON.stringify(nextDay));
    const first = generateWorldPreview('one-seed', 20);
    const second = generateWorldPreview('another-seed', 20);
    expect(JSON.stringify(first)).not.toBe(JSON.stringify(second));
  });

  it('always starts with the hand-authored intro sequence', () => {
    for (const seed of ['intro-a', 'intro-b', 'intro-c']) {
      const chunks = generateWorldPreview(seed, INTRO_KINDS.length);
      expect(chunks.map((bundle) => bundle.chunk.kind)).toEqual([...INTRO_KINDS]);
      for (let i = 0; i < chunks.length; i++) {
        expect(chunks[i].chunk.id).toBe(i);
        expect(chunks[i].chunk.tier).toBe(tierAt(i));
        expect(chunks[i].chunk.title).toBe(CHUNK_TITLES[chunks[i].chunk.kind]);
        expect(chunks[i].chunk.heavy).toBe(HEAVY_CHUNKS.has(chunks[i].chunk.kind));
      }
    }
  });
});

describe('world structure and progression', () => {
  it('keeps chunks and rows contiguous with unique ids for 80 chunks', () => {
    for (const seed of SEEDS) {
      const generator = new WorldGenerator(seed, 2);
      let expectedStartRow = 2;
      const chunkIds = new Set<number>();
      const obstacleIds = new Set<string>();
      const trapIds = new Set<string>();
      const supportIds = new Set<string>();
      const acornIds = new Set<string>();

      for (let i = 0; i < 80; i++) {
        const bundle = generator.next();
        const { chunk, rows } = bundle;
        expect(chunkIds.has(chunk.id)).toBe(false);
        chunkIds.add(chunk.id);
        expect(chunk.id).toBe(i);
        expect(chunk.startRow).toBe(expectedStartRow);
        expect(chunk.endRow).toBe(chunk.startRow + rows.length);
        expect(chunk.yStart).toBe(chunk.startRow * ROW_H);
        expect(chunk.yEnd).toBe(chunk.endRow * ROW_H);
        expect(rows.length).toBeGreaterThanOrEqual(1);
        expect(rows.length).toBeLessThanOrEqual(5);
        expectedStartRow = chunk.endRow;

        rows.forEach((row, index) => {
          expect(row.index).toBe(chunk.startRow + index);
          expect(row.chunkId).toBe(chunk.id);
          expect(row.chunkKind).toBe(chunk.kind);
          expect(row.yStart).toBe(row.index * ROW_H);
          expect(row.y).toBeCloseTo(rowCenterForIndex(row.index), 6);
          expect(rowCenterForIndex(row.index)).toBe((row.index + 0.5) * ROW_H);
        });

        for (const row of rows) {
          for (const obstacle of row.obstacles) {
            expect(obstacleIds.has(obstacle.id)).toBe(false);
            obstacleIds.add(obstacle.id);
            expect(obstacle.rowIndex).toBe(row.index);
            expect(obstacle.x).toBeGreaterThanOrEqual(0);
            expect(obstacle.x).toBeLessThanOrEqual(VIEW_W);
            expect(obstacle.scale).toBeGreaterThan(0.8);
            expect(obstacle.scale).toBeLessThanOrEqual(1.2);
          }
        }
        for (const trap of bundle.traps) {
          expect(trapIds.has(trap.id)).toBe(false);
          trapIds.add(trap.id);
          expect(trap.armed).toBe(true);
          expect(trap.chunkId).toBe(chunk.id);
        }
        for (const support of bundle.supports) {
          expect(supportIds.has(support.id)).toBe(false);
          supportIds.add(support.id);
        }
        for (const acorn of bundle.acorns) {
          expect(acornIds.has(acorn.id)).toBe(false);
          acornIds.add(acorn.id);
        }
      }
    }
  });

  it('never places two heavy chunks in a row and grants a rest after each heavy chunk', () => {
    for (const seed of SEEDS) {
      const chunks = generateWorldPreview(seed, 80);
      for (let i = 1; i < chunks.length; i++) {
        const previous = chunks[i - 1].chunk.kind;
        const current = chunks[i].chunk.kind;
        if (HEAVY_CHUNKS.has(previous)) expect(current).toBe('rest');
      }
      const streams = chunks.filter((bundle) => bundle.chunk.kind === 'stream');
      expect(streams.length).toBeGreaterThan(0);
      for (const stream of streams) {
        const before = chunks[stream.chunk.id - 1];
        expect(before?.chunk.kind).toBe('rest');
      }
    }
  });

  it('eventually generates every chunk kind in a long run', () => {
    const kinds = new Set(generateWorldPreview('variety-seed', 120).map((bundle) => bundle.chunk.kind));
    expect(ALL_KINDS.every((kind) => kinds.has(kind))).toBe(true);
  });
});

describe('road and highway chunks', () => {
  it('match lane counts, alternate directions, and give every lane traffic', () => {
    for (const seed of SEEDS) {
      const chunks = generateWorldPreview(seed, 60);
      for (const bundle of chunks) {
        const { chunk, rows } = bundle;
        if (chunk.kind !== 'road' && chunk.kind !== 'highway') {
          if (chunk.kind !== 'stream') expect(bundle.supports.length).toBe(0);
          continue;
        }
        expect([2, 3, 4, 5]).toContain(rows.length);
        if (chunk.kind === 'road') expect([2, 3]).toContain(rows.length);
        if (chunk.kind === 'highway') expect([4, 5]).toContain(rows.length);
        rows.forEach((row, index) => {
          expect(row.type).toBe('road');
          expect(row.laneIndex).toBe(index);
          expect(row.laneCount).toBe(rows.length);
          expect(row.topLane).toBe(index === 0);
          expect(row.bottomLane).toBe(index === rows.length - 1);
          if (index > 0) expect(row.dir).toBe(-rows[index - 1].dir as 1 | -1);
          expect(row.speed).toBeGreaterThan(0);
          expect(row.traffic.length).toBeGreaterThanOrEqual(2);
          expect(row.traffic.length).toBeLessThanOrEqual(5);

          const entries = row.traffic
            .map((entry) => ({ ...entry, width: VEHICLE_SPECS[entry.type].width }))
            .sort((a, b) => a.pos - b.pos);
          for (let i = 0; i < entries.length; i++) {
            const current = entries[i];
            const next = entries[(i + 1) % entries.length];
            const nextPos = i === entries.length - 1 ? next.pos + VEHICLE_TRACK : next.pos;
            expect(nextPos - current.pos - (current.width + next.width) / 2).toBeGreaterThanOrEqual(MIN_VEHICLE_GAP - 1e-6);
            expect(current.pos).toBeGreaterThanOrEqual(0);
            expect(current.pos).toBeLessThan(VEHICLE_TRACK);
          }
        });
      }
    }
  });
});

describe('streams and water supports', () => {
  it('always provides logs and stepping stones that cover a continuous crossing corridor', () => {
    for (const seed of SEEDS) {
      const chunks = generateWorldPreview(seed, 60);
      for (const bundle of chunks) {
        if (bundle.chunk.kind !== 'stream') {
          expect(bundle.supports.length).toBe(0);
          continue;
        }
        expect(bundle.rows.length).toBeGreaterThanOrEqual(2);
        expect(bundle.rows.length).toBeLessThanOrEqual(3);
        for (const row of bundle.rows) {
          expect(row.type).toBe('water');
          expect(row.obstacles.length).toBe(0);
          const rowSupports = bundle.supports.filter((support) => support.rowIndex === row.index);
          expect(rowSupports.length).toBe(5);
          expect(rowSupports.filter((support) => support.kind === 'log').length).toBe(3);
          expect(rowSupports.filter((support) => support.kind === 'rock').length).toBe(2);
          for (const support of rowSupports) {
            expect(support.halfW).toBeGreaterThan(30);
            if (support.kind === 'log') {
              expect(support.amp).toBeGreaterThan(40);
              expect(support.speed).toBeGreaterThan(0);
            } else {
              expect(support.amp).toBe(0);
            }
            expect(support.y).toBeGreaterThan(row.yStart);
            expect(support.y).toBeLessThan(row.yEnd);
          }
          // At every moment there is a support in the middle corridor; over a
          // full drift cycle every point of the playable corridor is reachable
          // by some log or stone, so the stream is always crossable with timing.
          const corridorStart = 120;
          const corridorEnd = VIEW_W - 120;
          const step = 20;
          const tolerance = 14;
          const everCovered = new Array(Math.floor((corridorEnd - corridorStart) / step) + 1).fill(false);
          for (let sample = 0; sample <= 600; sample++) {
            const hazardTime = sample * 0.05;
            const merged = supportCoverage(bundle, row, hazardTime);
            const middle = merged.filter(([left, right]) => left <= 540 && right >= 420);
            expect(middle.length).toBeGreaterThan(0);
            expect(merged.length).toBeGreaterThanOrEqual(2);
            for (let bucket = 0; bucket < everCovered.length; bucket++) {
              const x = corridorStart + bucket * step;
              // A buck can land anywhere within a support footprint; allow a small
              // tolerance so hairline cracks between a stone edge and a log cannot fail the check.
              if (merged.some(([left, right]) => x >= left - tolerance && x <= right + tolerance)) everCovered[bucket] = true;
            }
          }
          expect(everCovered.every(Boolean)).toBe(true);
        }
        expect(bundle.traps.length).toBe(0);
        expect(bundle.acorns.length).toBe(0);
      }
    }
  });
});

describe('land hazards, fair lanes, pickups and decoration', () => {
  it('leaves an open lane at least 90 px wide on every land row', () => {
    for (const seed of SEEDS) {
      for (const bundle of generateWorldPreview(seed, 60)) {
        for (const row of bundle.rows) {
          if (row.type === 'road' || row.type === 'water' || row.type === 'rest') continue;
          expect(freeLaneWidth(row)).toBeGreaterThanOrEqual(90);
        }
      }
    }
  });

  it('keeps traps and acorns clear of blockers and inside the playable width', () => {
    for (const seed of SEEDS) {
      for (const bundle of generateWorldPreview(seed, 60)) {
        const trapsByRow = new Map<number, typeof bundle.traps>();
        for (const trap of bundle.traps) {
          expect(trap.x).toBeGreaterThanOrEqual(105);
          expect(trap.x).toBeLessThanOrEqual(VIEW_W - 105);
          const row = bundle.rows.find((candidate) => candidate.index === trap.rowIndex);
          expect(row).toBeDefined();
          expect(row?.type === 'forest' || row?.type === 'hunting').toBe(true);
          for (const obstacle of row?.obstacles ?? []) {
            const blocked = Math.abs(obstacle.x - trap.x) < obstacle.halfW + 46 && Math.abs(obstacle.y - trap.y) < 28;
            expect(blocked).toBe(false);
          }
          const rowTraps = trapsByRow.get(trap.rowIndex) ?? [];
          for (const other of rowTraps) expect(Math.abs(other.x - trap.x)).toBeGreaterThanOrEqual(86);
          rowTraps.push(trap);
          trapsByRow.set(trap.rowIndex, rowTraps);
        }
        for (const acorn of bundle.acorns) {
          expect(acorn.x).toBeGreaterThanOrEqual(56);
          expect(acorn.x).toBeLessThanOrEqual(VIEW_W - 56);
          const row = bundle.rows.find((candidate) => candidate.index === acorn.rowIndex);
          expect(row).toBeDefined();
          // Water rows never hold acorns; road and rest rows may.
          expect(row?.type === 'water').toBe(false);
          expect(Math.abs((row?.y ?? acorn.y) - acorn.y)).toBeLessThan(1e-6);
          for (const obstacle of row?.obstacles ?? []) {
            const near = Math.abs(obstacle.x - acorn.x) < obstacle.halfW + 44 && Math.abs(obstacle.y - acorn.y) < 30;
            expect(near).toBe(false);
          }
          for (const trap of bundle.traps.filter((candidate) => candidate.rowIndex === acorn.rowIndex)) {
            expect(Math.abs(trap.x - acorn.x)).toBeGreaterThanOrEqual(48);
          }
        }
      }
    }
  });

  it('spawns hunters only in hunting chunks, near the edges and within their rows', () => {
    const seenTypes = new Set<HunterArchetype>();
    for (const seed of SEEDS) {
      for (const bundle of generateWorldPreview(seed, 70)) {
        const { chunk, rows, hunters } = bundle;
        if (chunk.kind !== 'hunting') {
          expect(hunters.length).toBe(0);
          continue;
        }
        expect(hunters.length).toBeGreaterThanOrEqual(1);
        expect(hunters.length).toBeLessThanOrEqual(rows.length);
        const rowIndexes = new Set<number>();
        for (const hunter of hunters) {
          expect(HUNTER_TYPES).toContain(hunter.type);
          seenTypes.add(hunter.type);
          expect(rowIndexes.has(hunter.rowIndex)).toBe(false);
          rowIndexes.add(hunter.rowIndex);
          const row = rows.find((candidate) => candidate.index === hunter.rowIndex);
          expect(row).toBeDefined();
          expect(hunter.y).toBeGreaterThan((row?.y ?? 0) - 5);
          expect(hunter.y).toBeLessThan((row?.y ?? 0) + 5);
          expect(hunter.standSide === -1 ? hunter.x >= 48 && hunter.x <= 72 : hunter.x <= VIEW_W - 48 && hunter.x >= VIEW_W - 72).toBe(true);
          // The hunter has a matching blocking obstacle footprint recorded for that row.
          expect(row?.obstacles.some((obstacle) => obstacle.x === hunter.x && obstacle.y === hunter.y && obstacle.sprite === 'none')).toBe(true);
        }
      }
    }
    expect(seenTypes.size).toBeGreaterThanOrEqual(2);
  });

  it('decorates rows with valid sprite names and avoids blocking the start area', () => {
    const start = generateWorldPreview('decor-seed', 20);
    const firstRow = start[0].rows[0];
    expect(firstRow.type).toBe('road');
    for (const bundle of start) {
      for (const row of bundle.rows) {
        for (const decor of row.decor) {
          expect(typeof decor.type).toBe('string');
          expect(decor.x).toBeGreaterThanOrEqual(0);
          expect(decor.x).toBeLessThanOrEqual(VIEW_W);
          expect(decor.scale).toBeGreaterThan(0.6);
          expect(decor.scale).toBeLessThanOrEqual(1.4);
        }
      }
      // Rest areas must remain free of blocking hazards.
      if (bundle.chunk.kind === 'rest') {
        for (const row of bundle.rows) expect(row.obstacles.length).toBe(0);
      }
    }
  });
});
