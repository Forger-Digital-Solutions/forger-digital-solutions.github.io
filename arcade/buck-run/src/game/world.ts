import { ROW_H, VIEW_W, START_X, START_Y, type GameMode } from './constants';
import { clampTier, huntersPerChunk, chooseHunterType, type HunterArchetype } from './hunters';
import { tierAt, INTRO_KINDS, laneSpeed } from './difficulty';
import { Rng, forkSeed, type RandomSource } from './rng';
import { buildLaneTraffic, type LaneVehicleSeed } from './traffic';

export type RowType = 'rest' | 'meadow' | 'road' | 'forest' | 'hunting' | 'water';
export type ChunkKind = 'road' | 'highway' | 'forest' | 'hunting' | 'stream' | 'meadow' | 'rest';
export type ObstacleSprite = 'log_fallen' | 'rock_large' | 'stump' | 'thicket' | 'none';

export interface DecorDef {
  type: string;
  x: number;
  /** Absolute world Y of the decoration anchor. */
  y: number;
  scale: number;
  flip: boolean;
  anim?: 'sway' | 'float' | 'flutter';
  phase?: number;
}

export interface ObstacleDef {
  id: string;
  rowIndex: number;
  x: number;
  y: number;
  halfW: number;
  halfH: number;
  sprite: ObstacleSprite;
  scale: number;
}

export interface TrapDef {
  id: string;
  rowIndex: number;
  chunkId: number;
  x: number;
  y: number;
  armed: boolean;
  respawn: number;
}

export interface WaterSupportDef {
  id: string;
  rowIndex: number;
  kind: 'log' | 'rock';
  /** Current centre X (updated by the engine for moving logs). */
  x: number;
  baseX: number;
  amp: number;
  speed: number;
  phase: number;
  halfW: number;
  y: number;
  sprite: string;
  scale: number;
}

export interface AcornSeed {
  id: string;
  rowIndex: number;
  x: number;
  y: number;
}

export interface WorldRow {
  index: number;
  yStart: number;
  yEnd: number;
  /** Y coordinate of the band centre. */
  y: number;
  type: RowType;
  chunkId: number;
  chunkKind: ChunkKind;
  laneIndex: number;
  laneCount: number;
  dir: 1 | -1;
  speed: number;
  topLane: boolean;
  bottomLane: boolean;
  traffic: LaneVehicleSeed[];
  decor: DecorDef[];
  obstacles: ObstacleDef[];
  variant: number;
}

export interface HunterSeed {
  type: HunterArchetype;
  rowIndex: number;
  x: number;
  y: number;
  standSide: -1 | 1;
}

export interface ChunkDef {
  id: number;
  kind: ChunkKind;
  title: string;
  startRow: number;
  endRow: number;
  yStart: number;
  yEnd: number;
  tier: number;
  heavy: boolean;
  crossed: boolean;
  soaked: boolean;
}

export interface ChunkBundle {
  chunk: ChunkDef;
  rows: WorldRow[];
  acorns: AcornSeed[];
  traps: TrapDef[];
  supports: WaterSupportDef[];
  hunters: HunterSeed[];
}

export const CHUNK_TITLES: Record<ChunkKind, string> = {
  road: 'Country Road',
  highway: 'Interstate',
  forest: 'Whispering Pines',
  hunting: 'Hunting Grounds',
  stream: 'Cedar Creek',
  meadow: 'Clover Meadow',
  rest: 'Ranger Rest',
};

export const HEAVY_CHUNKS: ReadonlySet<ChunkKind> = new Set(['highway', 'stream', 'hunting']);

const TAU = Math.PI * 2;

function chunkRowCount(kind: ChunkKind, tier: number, rng: RandomSource): number {
  switch (kind) {
    case 'road':
      return 2 + (tier > 0.35 && rng.next() < 0.55 ? 1 : 0);
    case 'highway':
      return 4 + (tier > 0.5 && rng.next() < 0.5 ? 1 : 0);
    case 'stream':
      return 2 + (tier > 0.45 && rng.next() < 0.5 ? 1 : 0);
    case 'hunting':
      return 2 + (tier > 0.3 && rng.next() < 0.5 ? 1 : 0);
    case 'forest':
      return 2 + (tier > 0.25 && rng.next() < 0.5 ? 1 : 0);
    case 'meadow':
      return 1 + (rng.next() < 0.5 ? 1 : 0);
    case 'rest':
      return 1 + (rng.next() < 0.3 ? 1 : 0);
  }
}

function emptyRow(index: number, chunkId: number, chunkKind: ChunkKind, type: RowType): WorldRow {
  const yStart = index * ROW_H;
  return {
    index,
    yStart,
    yEnd: yStart + ROW_H,
    y: yStart + ROW_H / 2,
    type,
    chunkId,
    chunkKind,
    laneIndex: 0,
    laneCount: 0,
    dir: 1,
    speed: 0,
    topLane: false,
    bottomLane: false,
    traffic: [],
    decor: [],
    obstacles: [],
    variant: index,
  };
}

function weightedKind(rng: RandomSource, tier: number): ChunkKind {
  const t = clampTier(tier);
  const options: Array<[ChunkKind, number]> = [
    ['road', 0.26],
    ['highway', 0.1 + 0.08 * t],
    ['forest', 0.2],
    ['hunting', 0.17],
    ['meadow', 0.1],
    ['stream', t > 0.06 ? 0.09 : 0],
    ['rest', 0.06],
  ];
  const total = options.reduce((sum, [, weight]) => sum + weight, 0);
  let roll = rng.next() * total;
  for (const [kind, weight] of options) {
    roll -= weight;
    if (roll <= 0) return kind;
  }
  return 'road';
}

function pickTree(rng: RandomSource, season: number): string {
  const roll = rng.next();
  if (roll < 0.42) return 'tree_pine';
  if (roll < 0.62) return 'tree_pine_snow';
  if (season === 0) return roll < 0.84 ? 'tree_oak_green' : 'tree_oak_gold';
  if (season === 1) return roll < 0.8 ? 'tree_oak_gold' : 'tree_oak_rust';
  return roll < 0.75 ? 'tree_oak_rust' : 'tree_oak_green';
}

function addEdgeTree(
  rng: RandomSource,
  decor: DecorDef[],
  rowY: number,
  season: number,
  side?: -1 | 1,
): void {
  const onRight = side === undefined ? rng.next() < 0.5 : side > 0;
  const x = onRight ? VIEW_W - rng.range(12, 54) : rng.range(12, 54);
  decor.push({
    type: pickTree(rng, season),
    x,
    y: rowY + rng.range(0, ROW_H + 4),
    scale: rng.range(0.9, 1.22),
    flip: rng.next() < 0.5,
    anim: 'sway',
    phase: rng.range(0, TAU),
  });
}

function addGroundDetails(
  rng: RandomSource,
  decor: DecorDef[],
  rowY: number,
  count: number,
  types: string[],
): void {
  for (let i = 0; i < count; i++) {
    decor.push({
      type: rng.pick(types),
      x: rng.range(46, VIEW_W - 46),
      y: rowY + rng.range(14, ROW_H - 4),
      scale: rng.range(0.8, 1.15),
      flip: rng.next() < 0.5,
      phase: rng.range(0, TAU),
    });
  }
}

function addEdgeBush(rng: RandomSource, decor: DecorDef[], rowY: number, side?: -1 | 1): void {
  const onRight = side === undefined ? rng.next() < 0.5 : side > 0;
  decor.push({
    type: rng.next() < 0.3 ? 'bush_berry' : 'bush',
    x: onRight ? VIEW_W - rng.range(60, 122) : rng.range(60, 122),
    y: rowY + rng.range(8, ROW_H),
    scale: rng.range(0.85, 1.1),
    flip: rng.next() < 0.5,
  });
}

function generateLandDecor(
  rng: RandomSource,
  kind: ChunkKind,
  rowType: RowType,
  rowY: number,
  season: number,
  addSign: boolean,
  addStand: boolean,
  addButterfly: boolean,
): DecorDef[] {
  const decor: DecorDef[] = [];

  if (rowType === 'rest' || rowType === 'meadow') {
    const treeCount = rowType === 'rest' ? 2 : 1;
    for (let i = 0; i < treeCount; i++) addEdgeTree(rng, decor, rowY, season, i === 0 ? -1 : 1);
    addEdgeBush(rng, decor, rowY);
    addGroundDetails(rng, decor, rowY, 3, ['flowers_white', 'flowers_yellow', 'flowers_purple']);
    addGroundDetails(rng, decor, rowY, 2, ['grass_tuft', 'clover']);
    if (addButterfly) {
      decor.push({
        type: rng.next() < 0.5 ? 'butterfly' : 'butterfly_blue',
        x: rng.range(120, VIEW_W - 120),
        y: rowY + rng.range(12, ROW_H - 6),
        scale: rng.range(0.85, 1.05),
        flip: rng.next() < 0.5,
        anim: 'flutter',
        phase: rng.range(0, TAU),
      });
    }
    if (rng.next() < 0.35) {
      decor.push({
        type: 'bunny',
        x: rng.chance(0.5) ? rng.range(90, 170) : rng.range(VIEW_W - 170, VIEW_W - 90),
        y: rowY + rng.range(16, ROW_H - 6),
        scale: rng.range(0.85, 1),
        flip: rng.next() < 0.5,
      });
    }
  } else if (kind === 'forest') {
    addEdgeTree(rng, decor, rowY, season, -1);
    addEdgeTree(rng, decor, rowY, season, 1);
    if (rng.next() < 0.55) addEdgeTree(rng, decor, rowY, season);
    addEdgeBush(rng, decor, rowY);
    addGroundDetails(rng, decor, rowY, 2, ['fern', 'fern', 'mushroom']);
    addGroundDetails(rng, decor, rowY, 2, ['grass_tuft', 'flowers_purple']);
    if (rng.next() < 0.25) {
      decor.push({
        type: 'bird',
        x: rng.range(140, VIEW_W - 140),
        y: rowY + rng.range(2, 16),
        scale: 0.9,
        flip: rng.next() < 0.5,
        anim: 'flutter',
        phase: rng.range(0, TAU),
      });
    }
  } else if (kind === 'hunting') {
    addEdgeTree(rng, decor, rowY, season, -1);
    addEdgeTree(rng, decor, rowY, season, 1);
    addGroundDetails(rng, decor, rowY, 3, ['grass_tuft', 'tall_grass', 'fern']);
    addGroundDetails(rng, decor, rowY, 1, ['flowers_white', 'mushroom']);
    if (addStand) {
      decor.push({
        type: 'stand',
        x: rng.chance(0.5) ? 30 : VIEW_W - 30,
        y: rowY + 18,
        scale: 1,
        flip: false,
      });
    }
  }

  if (addSign) {
    decor.push({
      type: rng.chance(0.55) ? 'sign_deer' : 'sign_curve',
      x: rng.chance(0.5) ? 88 : VIEW_W - 88,
      y: rowY + 28,
      scale: 1,
      flip: false,
    });
  }
  return decor;
}

function generateWaterDecor(rng: RandomSource, rowY: number, rowIndex: number): DecorDef[] {
  const decor: DecorDef[] = [];
  decor.push({ type: 'reeds', x: 24, y: rowY + rng.range(12, ROW_H - 4), scale: rng.range(0.9, 1.1), flip: false });
  decor.push({ type: 'reeds', x: VIEW_W - 24, y: rowY + rng.range(12, ROW_H - 4), scale: rng.range(0.9, 1.1), flip: true });
  for (let i = 0; i < 3; i++) {
    const left = rng.chance(0.5);
    decor.push({
      type: rng.chance(0.6) ? 'lilypad' : 'lilypad_flower',
      x: left ? rng.range(60, 150) : rng.range(VIEW_W - 150, VIEW_W - 60),
      y: rowY + rng.range(8, ROW_H - 6),
      scale: rng.range(0.85, 1.1),
      flip: rng.next() < 0.5,
      anim: 'float',
      phase: rng.range(0, TAU) + rowIndex * 0.3,
    });
  }
  return decor;
}

function pickObstacle(rng: RandomSource): { sprite: Exclude<ObstacleSprite, 'none'>; halfW: number; halfH: number; scale: number } {
  const roll = rng.next();
  if (roll < 0.4) return { sprite: 'log_fallen', halfW: 37, halfH: 12, scale: rng.range(0.95, 1.08) };
  if (roll < 0.72) return { sprite: 'rock_large', halfW: 29, halfH: 12, scale: rng.range(0.95, 1.12) };
  if (roll < 0.9) return { sprite: 'thicket', halfW: 29, halfH: 13, scale: rng.range(0.95, 1.1) };
  return { sprite: 'stump', halfW: 22, halfH: 11, scale: rng.range(1, 1.15) };
}

function addObstacle(row: WorldRow, rng: RandomSource, x: number): void {
  const obstacle = pickObstacle(rng);
  row.obstacles.push({
    id: `r${row.index}-o${row.obstacles.length}`,
    rowIndex: row.index,
    x,
    y: row.y + rng.range(-2.5, 2.5),
    halfW: obstacle.halfW,
    halfH: obstacle.halfH,
    sprite: obstacle.sprite,
    scale: obstacle.scale,
  });
}

export function createStartRows(): WorldRow[] {
  return [0, 1].map((index) => {
    const row = emptyRow(index, -1, 'rest', 'rest');
    const rng = new Rng(`start-row-${index}`);
    row.decor.push({
      type: pickTree(rng, 1),
      x: 34,
      y: row.y + 14,
      scale: 1.05,
      flip: false,
      anim: 'sway',
      phase: 0.4 + index,
    });
    row.decor.push({
      type: pickTree(rng, 1),
      x: VIEW_W - 36,
      y: row.y + 16,
      scale: 1.05,
      flip: true,
      anim: 'sway',
      phase: 2 + index,
    });
    addEdgeBush(rng, row.decor, row.yStart, -1);
    addEdgeBush(rng, row.decor, row.yStart, 1);
    addGroundDetails(rng, row.decor, row.yStart, 4, ['flowers_white', 'flowers_yellow', 'flowers_purple', 'clover']);
    if (index === 0) {
      row.decor.push({ type: 'sign_deer', x: 96, y: row.y + 30, scale: 1, flip: false });
    } else {
      row.decor.push({
        type: 'butterfly',
        x: 250,
        y: row.y + 10,
        scale: 0.95,
        flip: false,
        anim: 'flutter',
        phase: 1,
      });
    }
    return row;
  });
}

export class WorldGenerator {
  private readonly seed: string;
  private rowCursor: number;
  private chunkIndex = 0;
  private lastKind: ChunkKind | null = 'rest';
  private pendingStream = false;

  constructor(seed: string, startRow = 2) {
    this.seed = seed;
    this.rowCursor = startRow;
  }

  private chooseKind(rng: RandomSource, index: number, tier: number): ChunkKind {
    if (index < INTRO_KINDS.length) {
      return INTRO_KINDS[index] as ChunkKind;
    }
    if (this.pendingStream) {
      this.pendingStream = false;
      return 'stream';
    }
    if (this.lastKind && HEAVY_CHUNKS.has(this.lastKind)) {
      return 'rest';
    }
    let kind = weightedKind(rng, tier);
    if (kind === 'stream' && this.lastKind !== 'rest') {
      this.pendingStream = true;
      kind = 'rest';
    }
    return kind;
  }

  next(): ChunkBundle {
    const chunkIndex = this.chunkIndex++;
    const rng = new Rng(forkSeed(this.seed, `chunk:${chunkIndex}`));
    const tier = tierAt(chunkIndex);
    const kind = this.chooseKind(rng, chunkIndex, tier);
    this.lastKind = kind;
    const season = chunkIndex % 3;

    const rowCount = chunkRowCount(kind, tier, rng);
    const startRow = this.rowCursor;
    const endRow = startRow + rowCount;
    this.rowCursor = endRow;
    const yStart = startRow * ROW_H;
    const yEnd = endRow * ROW_H;

    const chunk: ChunkDef = {
      id: chunkIndex,
      kind,
      title: CHUNK_TITLES[kind],
      startRow,
      endRow,
      yStart,
      yEnd,
      tier,
      heavy: HEAVY_CHUNKS.has(kind),
      crossed: false,
      soaked: false,
    };

    const rows: WorldRow[] = [];
    const acorns: AcornSeed[] = [];
    const traps: TrapDef[] = [];
    const supports: WaterSupportDef[] = [];
    const hunters: HunterSeed[] = [];

    // Lane count always matches the chunk's row count so every lane is fully described.
    const laneCount = kind === 'road' || kind === 'highway' ? rowCount : 0;
    const startDir: 1 | -1 = rng.next() < 0.5 ? -1 : 1;
    const hunterTotal = kind === 'hunting' ? Math.min(rowCount, huntersPerChunk(chunkIndex, tier)) : 0;

    for (let j = 0; j < rowCount; j++) {
      const rowIndex = startRow + j;
      const rowY = (rowIndex + 0.5) * ROW_H;

      if (kind === 'road' || kind === 'highway') {
        const row = emptyRow(rowIndex, chunkIndex, kind, 'road');
        row.laneIndex = j;
        row.laneCount = laneCount;
        row.topLane = j === 0;
        row.bottomLane = j === laneCount - 1;
        // Alternating directions by lane. A count offset keeps the first lane varied.
        row.dir = (j % 2 === 0 ? startDir : -startDir) as 1 | -1;
        row.speed = laneSpeed(rng.next(), kind, chunkIndex, tier);
        row.traffic = buildLaneTraffic(rng, kind, tier);
        rows.push(row);

        if (rng.next() < 0.2 + 0.1 * tier) {
          acorns.push({ id: `a-${chunkIndex}-${j}-0`, rowIndex, x: rng.range(70, VIEW_W - 70), y: row.y });
        }
        continue;
      }

      if (kind === 'stream') {
        const row = emptyRow(rowIndex, chunkIndex, kind, 'water');
        rows.push(row);
        row.decor = generateWaterDecor(rng, row.yStart, rowIndex);
        const laneSpecs: Array<{ kind: 'log' | 'rock'; baseX: number; amp: number; speed: number; halfW: number; phase: number }> = [];
        const logBases = [188, 480, 772];
        for (let l = 0; l < 3; l++) {
          laneSpecs.push({
            kind: 'log',
            baseX: logBases[l] + rng.range(-12, 12),
            amp: rng.range(55, 68),
            speed: rng.range(0.5, 0.82),
            halfW: rng.range(76, 84),
            phase: rng.range(0, TAU) + l * 2.1,
          });
        }
        const rockBases = [330, 630];
        for (let r = 0; r < 2; r++) {
          laneSpecs.push({
            kind: 'rock',
            baseX: rockBases[r] + rng.range(-22, 22),
            amp: 0,
            speed: 0,
            halfW: rng.range(32, 38),
            phase: 0,
          });
        }
        laneSpecs.forEach((spec, i) => {
          supports.push({
            id: `s-${chunkIndex}-${j}-${i}`,
            rowIndex,
            kind: spec.kind,
            x: spec.baseX + spec.amp * Math.sin(spec.phase),
            baseX: spec.baseX,
            amp: spec.amp,
            speed: spec.speed,
            phase: spec.phase,
            halfW: spec.halfW,
            y: row.y + (spec.kind === 'rock' ? rng.range(-4, 4) : 0),
            sprite: spec.kind === 'log' ? `river_log_${1 + (i % 3)}` : `river_rock_${1 + ((i + j) % 3)}`,
            scale: spec.kind === 'log' ? (spec.halfW * 2 + 30) / 180 : 1,
          });
        });
        continue;
      }

      const rowType: RowType = kind === 'rest' ? 'rest' : kind === 'meadow' ? 'meadow' : kind === 'forest' ? 'forest' : 'hunting';
      const row = emptyRow(rowIndex, chunkIndex, kind, rowType);
      rows.push(row);

      const hunterHere = j < hunterTotal;
      if (hunterHere) {
        const side: -1 | 1 = rng.next() < 0.5 ? -1 : 1;
        const hx = side < 0 ? rng.range(48, 72) : VIEW_W - rng.range(48, 72);
        const hy = row.y + rng.range(-4, 4);
        const type = chooseHunterType(rng, chunkIndex, tier);
        hunters.push({ type, rowIndex, x: hx, y: hy, standSide: side });
        row.obstacles.push({
          id: `h-${chunkIndex}-${j}`,
          rowIndex,
          x: hx,
          y: hy,
          halfW: 16,
          halfH: 13,
          sprite: 'none',
          scale: 1,
        });
      }

      // Blocking environmental obstacles. Each row keeps an open lane at least 90 px wide.
      let obstacleXs: number[] = [];
      if (rowType === 'meadow') {
        if (rng.next() < 0.62) obstacleXs = [rng.range(230, 720)];
      } else if (rowType === 'forest') {
        obstacleXs = rng.next() < 0.72 ? [rng.range(160, 310), rng.range(VIEW_W - 310, VIEW_W - 160)] : [rng.range(230, 720)];
      } else if (rowType === 'hunting') {
        obstacleXs = [rng.range(190, 330)];
        if (rng.next() < 0.42) obstacleXs.push(rng.range(VIEW_W - 330, VIEW_W - 190));
      }
      for (const x of obstacleXs) addObstacle(row, rng, x);

      // Bear traps.
      const trapCount = rowType === 'hunting' ? 1 + (tier > 0.45 && rng.next() < 0.5 ? 1 : 0) : rowType === 'forest' && tier > 0.25 && rng.next() < 0.3 ? 1 : 0;
      for (let t = 0; t < trapCount; t++) {
        let placed = false;
        for (let attempt = 0; attempt < 5 && !placed; attempt++) {
          const tx = rng.range(105, VIEW_W - 105);
          const ty = row.y + rng.range(-6, 6);
          const hitsObstacle = row.obstacles.some((o) => Math.abs(o.x - tx) < o.halfW + 46 && Math.abs(o.y - ty) < 28);
          const nearTrap = traps.some((trap) => trap.rowIndex === rowIndex && Math.abs(trap.x - tx) < 86);
          if (!hitsObstacle && !nearTrap) {
            traps.push({
              id: `t-${chunkIndex}-${j}-${t}`,
              rowIndex,
              chunkId: chunkIndex,
              x: tx,
              y: ty,
              armed: true,
              respawn: 0,
            });
            placed = true;
          }
        }
      }

      // Acorns are tempting pickups, sometimes close to risk.
      const acornProb = rowType === 'rest' ? 0.55 : rowType === 'meadow' ? 0.62 : 0.52;
      if (rng.next() < acornProb) {
        let count = 1 + (rng.next() < 0.34 ? 1 : 0);
        for (let a = 0; a < count; a++) {
          for (let attempt = 0; attempt < 4; attempt++) {
            const ax = rng.range(56, VIEW_W - 56);
            const ay = row.y;
            const nearObstacle = row.obstacles.some((o) => Math.abs(o.x - ax) < o.halfW + 44 && Math.abs(o.y - ay) < 30);
            const nearTrap = traps.some((trap) => trap.rowIndex === rowIndex && Math.abs(trap.x - ax) < 48);
            if (!nearObstacle && !nearTrap) {
              acorns.push({ id: `a-${chunkIndex}-${j}-${a}`, rowIndex, x: ax, y: ay });
              break;
            }
          }
        }
      }

      const addSign = kind === 'rest' && j === 0 && chunkIndex >= 1;
      const addStand = kind === 'hunting' && j === 0 && rng.next() < 0.8;
      row.decor = generateLandDecor(rng, kind, rowType, row.yStart, season, addSign, addStand, rng.next() < 0.5);
    }

    return { chunk, rows, acorns, traps, supports, hunters };
  }
}

/** Deterministic full-world preview used by tests and documentation. */
export function generateWorldPreview(seed: string, chunkCount: number, startRow = 2): ChunkBundle[] {
  const generator = new WorldGenerator(seed, startRow);
  const bundles: ChunkBundle[] = [];
  for (let i = 0; i < chunkCount; i++) bundles.push(generator.next());
  return bundles;
}

export function rowCenterForIndex(index: number): number {
  return (index + 0.5) * ROW_H;
}

export function buildEngineSeed(mode: GameMode, dailyDate?: string): string {
  if (mode === 'daily' && dailyDate) return dailyDate;
  return `classic:${Date.now().toString(36)}:${Math.random().toString(36).slice(2, 10)}`;
}

export { START_X, START_Y };
