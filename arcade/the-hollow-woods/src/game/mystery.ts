/**
 * Procedural Mystery, Obstacle-Attenuated Sound Propagation (ALG-0015),
 * Graded Alert Accumulator (ALG-0016), Stimulus Memory (ALG-0008), and
 * Light/Stealth Vision Perception (ALG-0006) for The Hollow Woods.
 * Pure deterministic fixed-timestep simulation runnable in Node/Vitest and browser.
 */

import { SeededRng } from '@fds/arcade-sdk';
import {
  ALL_THREAT_IDS,
  CAMP_X,
  CAMP_Y,
  DAY_DURATION_SEC,
  MAP_SIZE,
  NIGHT_DURATION_SEC,
  TARGET_NIGHTS,
  THREAT_SPECS,
  type AlertState,
  type CampfireState,
  type ThreatId,
  type WeatherId,
} from './constants';
import type { HollowRunSummary } from './achievements';

export interface WoodlandTree {
  x: number;
  y: number;
  trunkR: number;
  canopyR: number;
  kind: 'pine' | 'birch';
  swayPhase: number;
}

export interface AbandonedStructure {
  id: string;
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
  doorX: number;
  doorY: number;
}

export interface ResourcePickup {
  id: number;
  kind: 'wood' | 'oil' | 'rations';
  x: number;
  y: number;
  collected: boolean;
}

export interface ClueNode {
  id: number;
  threat: ThreatId;
  text: string;
  x: number;
  y: number;
  discovered: boolean;
}

export interface AcousticRipple {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  color: number;
  isDecoy: boolean;
  age: number;
  ttl: number;
}

export interface HollowVisualCue {
  text: string;
  direction: 'N' | 'NE' | 'E' | 'SE' | 'S' | 'SW' | 'W' | 'NW' | 'CENTER';
  severity: 'info' | 'warn' | 'danger';
  sourceX: number;
  sourceY: number;
}

export interface HollowEvent {
  type: 'pickup' | 'clue' | 'craft' | 'fire-toggle' | 'phase-change' | 'cue' | 'damage' | 'victory' | 'defeat';
  cue?: HollowVisualCue;
  message?: string;
}

export interface HollowInput {
  moveX: number;
  moveY: number;
  sprint: boolean;
  crouch: boolean;
  aimAngle: number;
  interactPressed: boolean;
  toggleLanternPressed: boolean;
  throwDecoyPressed: boolean;
}

export function compassDirection(fromX: number, fromY: number, toX: number, toY: number): HollowVisualCue['direction'] {
  const dx = toX - fromX;
  const dy = toY - fromY;
  if (Math.hypot(dx, dy) < 28) return 'CENTER';
  const deg = ((Math.atan2(dy, dx) * 180) / Math.PI + 360) % 360;
  const dirs: HollowVisualCue['direction'][] = ['E', 'SE', 'S', 'SW', 'W', 'NW', 'N', 'NE'];
  return dirs[Math.round(deg / 45) % 8]!;
}

/**
 * ALG-0015 adapted obstacle-attenuated sound propagation:
 * Computes effective audible loudness reaching listener after subtracting attenuation
 * from solid structures and dense woodland trunks intersecting the acoustic ray.
 */
export function computeAttenuatedSound(
  srcX: number,
  srcY: number,
  dstX: number,
  dstY: number,
  baseLoudness: number,
  structures: readonly AbandonedStructure[],
  trees: readonly WoodlandTree[],
): number {
  const dist = Math.hypot(dstX - srcX, dstY - srcY);
  if (dist > 640 || baseLoudness <= 0.01) return 0;
  let attenuation = dist / 520;
  // Structures strongly muffle sound through walls
  for (const s of structures) {
    const midX = (srcX + dstX) * 0.5;
    const midY = (srcY + dstY) * 0.5;
    if (Math.abs(midX - s.x) < s.w * 0.6 && Math.abs(midY - s.y) < s.h * 0.6) {
      attenuation += 0.42;
    }
  }
  // Dense trees add minor foliage damping
  let treeHits = 0;
  for (let i = 0; i < trees.length; i += 2) {
    const t = trees[i]!;
    const proj = ((t.x - srcX) * (dstX - srcX) + (t.y - srcY) * (dstY - srcY)) / Math.max(1, dist * dist);
    if (proj > 0.1 && proj < 0.9) {
      const px = srcX + proj * (dstX - srcX);
      const py = srcY + proj * (dstY - srcY);
      if (Math.hypot(t.x - px, t.y - py) < t.canopyR * 0.65) treeHits++;
    }
  }
  attenuation += Math.min(0.35, treeHits * 0.06);
  return Math.max(0, baseLoudness - attenuation);
}

export class HollowWoodsEngine {
  readonly seed: string;
  readonly threat: ThreatId;
  private readonly rng: SeededRng;

  dayNumber = 1;
  phase: 'day' | 'night' = 'day';
  phaseTimer = DAY_DURATION_SEC;
  weather: WeatherId;
  elapsedSec = 0;

  // Player state
  playerX = CAMP_X;
  playerY = CAMP_Y + 62;
  playerAngle = -Math.PI / 2;
  hp = 100;
  stamina = 100;
  warmth = 100;
  lanternOn = true;
  lanternOil = 100;
  crouching = false;
  sprinting = false;
  hidingInStructure = false;
  currentNoiseLevel = 0;

  // Campfire & Inventory
  fireState: CampfireState = 'banked';
  fireFuel = 65;
  wood = 3;
  oilCans = 1;
  rations = 1;
  decoys = 1;
  flares = 0;
  itemsCrafted = 0;

  // Deduction journal
  deducedThreat: ThreatId | null = null;
  clues: ClueNode[] = [];
  trees: WoodlandTree[] = [];
  structures: AbandonedStructure[] = [];
  pickups: ResourcePickup[] = [];
  ripples: AcousticRipple[] = [];

  // Supernatural Stalker (ALG-0006 + ALG-0008 + ALG-0015 + ALG-0016)
  entityX = CAMP_X + 460;
  entityY = CAMP_Y - 420;
  entityAlert = 0; // 0..25 graded alert accumulator (ALG-0016)
  entityState: AlertState = 'dormant';
  entityAlertHold = 0;
  entityLastKnownX = CAMP_X;
  entityLastKnownY = CAMP_Y;
  entityMemoryAge = 99;
  entityRecoilTimer = 0;
  entityCueCooldown = 2.5;
  entityAttackCooldown = 0;
  decoyTarget: { x: number; y: number; timer: number } | null = null;

  alive = true;
  victory = false;
  endReason = '';
  score = 0;
  contextualPrompt: string | null = null;

  private nextId = 1;
  private events: HollowEvent[] = [];
  private chillWarned = false;

  constructor(options: { seed: string; forcedThreat?: ThreatId }) {
    this.seed = options.seed;
    this.rng = new SeededRng(options.seed);
    this.threat = options.forcedThreat ?? this.rng.pick(ALL_THREAT_IDS);
    this.weather = this.rng.pick(['clear', 'mist', 'rain'] as const);
    this.generateWoodland();
    this.validateMysteryConsistency();
  }

  consumeEvents(): HollowEvent[] {
    if (this.events.length === 0) return [];
    const out = this.events;
    this.events = [];
    return out;
  }

  private generateWoodland(): void {
    // 3 distinct abandoned structures positioned well clear of central camp
    this.structures = [
      { id: 'cabin-nw', name: 'Ranger Cabin', x: 340, y: 360, w: 120, h: 86, doorX: 340, doorY: 412 },
      { id: 'tower-ne', name: 'Fire Watchtower', x: 1110, y: 350, w: 94, h: 94, doorX: 1110, doorY: 406 },
      { id: 'shrine-s', name: 'Old Stone Shelter', x: 1060, y: 1110, w: 112, h: 82, doorX: 1060, doorY: 1060 },
    ];

    // Seed 3 logically consistent clues strictly matching `this.threat` (zero contradictory clues!)
    const spec = THREAT_SPECS[this.threat];
    const clueAnchors = [
      { x: 385, y: 450 },
      { x: 1085, y: 445 },
      { x: 1015, y: 1045 },
    ];
    for (let i = 0; i < 3; i++) {
      const a = clueAnchors[i]!;
      this.clues.push({
        id: this.nextId++,
        threat: this.threat,
        text: spec.clues[i]!,
        x: a.x + this.rng.range(-45, 45),
        y: a.y + this.rng.range(-45, 45),
        discovered: false,
      });
    }

    // Seed survival supplies around woodland clearings
    const kinds: Array<'wood' | 'oil' | 'rations'> = ['wood', 'wood', 'wood', 'wood', 'oil', 'oil', 'rations', 'rations', 'wood', 'oil'];
    for (const kind of kinds) {
      let px = this.rng.range(160, MAP_SIZE - 160);
      let py = this.rng.range(160, MAP_SIZE - 160);
      if (Math.hypot(px - CAMP_X, py - CAMP_Y) < 150) px += 200;
      this.pickups.push({ id: this.nextId++, kind, x: px, y: py, collected: false });
    }

    // Seed dense organic forest trees avoiding camp clearing, structures, and clue nodes
    for (let i = 0; i < 115; i++) {
      const tx = this.rng.range(70, MAP_SIZE - 70);
      const ty = this.rng.range(70, MAP_SIZE - 70);
      if (Math.hypot(tx - CAMP_X, ty - CAMP_Y) < 155) continue;
      if (this.structures.some((s) => Math.abs(tx - s.x) < s.w * 0.9 && Math.abs(ty - s.y) < s.h * 0.9)) continue;
      if (this.clues.some((c) => Math.hypot(tx - c.x, ty - c.y) < 55)) continue;
      if (this.trees.some((o) => Math.hypot(tx - o.x, ty - o.y) < 52)) continue;
      this.trees.push({
        x: tx,
        y: ty,
        trunkR: this.rng.range(10, 15),
        canopyR: this.rng.range(30, 46),
        kind: this.rng.next() < 0.72 ? 'pine' : 'birch',
        swayPhase: this.rng.range(0, Math.PI * 2),
      });
    }
  }

  /** Guarantees procedural generation never creates contradictory evidence or zero-clue runs. */
  validateMysteryConsistency(): void {
    if (this.clues.length !== 3) throw new Error('Mystery invariant violated: must spawn exactly 3 clues.');
    for (const c of this.clues) {
      if (c.threat !== this.threat) throw new Error('Mystery invariant violated: contradictory clue detected.');
    }
  }

  cycleCampfire(): void {
    if (this.fireState === 'extinguished') {
      if (this.wood > 0 || this.fireFuel > 10) {
        if (this.fireFuel < 20 && this.wood > 0) {
          this.wood--;
          this.fireFuel = Math.min(100, this.fireFuel + 42);
        }
        this.fireState = 'banked';
      } else {
        this.events.push({ type: 'cue', message: 'Need firewood to relight campfire' });
        return;
      }
    } else if (this.fireState === 'banked') {
      if (this.wood > 0) {
        this.wood--;
        this.fireFuel = Math.min(100, this.fireFuel + 38);
      }
      this.fireState = 'stoked';
      this.emitRipple(CAMP_X, CAMP_Y, 210, 0xff9c3b, false);
    } else {
      this.fireState = 'extinguished';
    }
    this.events.push({ type: 'fire-toggle', message: `Campfire: ${this.fireState.toUpperCase()}` });
  }

  craftItem(kind: 'decoy' | 'flare' | 'eat'): boolean {
    if (kind === 'decoy' && this.wood >= 2) {
      this.wood -= 2;
      this.decoys++;
      this.itemsCrafted++;
      this.events.push({ type: 'craft', message: 'Crafted Noise Decoy' });
      return true;
    }
    if (kind === 'flare' && this.wood >= 1 && this.oilCans >= 1) {
      this.wood -= 1;
      this.oilCans -= 1;
      this.flares++;
      this.itemsCrafted++;
      this.events.push({ type: 'craft', message: 'Crafted Bright Flare' });
      return true;
    }
    if (kind === 'eat' && this.rations >= 1) {
      this.rations--;
      this.hp = Math.min(100, this.hp + 30);
      this.stamina = 100;
      this.events.push({ type: 'craft', message: 'Ate Rations (+30 HP)' });
      return true;
    }
    return false;
  }

  setDeduction(guess: ThreatId): void {
    this.deducedThreat = guess;
  }

  getCampfireLightRadius(): number {
    if (this.fireState === 'extinguished' || this.fireFuel <= 0) return 0;
    return this.fireState === 'stoked' ? 255 : 135;
  }

  private emitRipple(x: number, y: number, maxRadius: number, color: number, isDecoy: boolean): void {
    if (this.ripples.length >= 24) this.ripples.shift();
    this.ripples.push({ x, y, radius: 10, maxRadius, color, isDecoy, age: 0, ttl: 0.95 });
  }

  step(dt: number, input: HollowInput): void {
    if (!this.alive || this.victory) return;
    this.elapsedSec += dt;

    // 1. Day/Night Cycle progression
    this.phaseTimer -= dt;
    if (this.phaseTimer <= 0) {
      if (this.phase === 'day') {
        this.phase = 'night';
        this.phaseTimer = NIGHT_DURATION_SEC;
        this.entityAlert = Math.max(this.entityAlert, 2.5);
        this.events.push({
          type: 'phase-change',
          message: `NIGHT ${this.dayNumber} FALLS`,
          cue: { text: `NIGHT ${this.dayNumber} — LISTEN & WATCH`, direction: 'CENTER', severity: 'warn', sourceX: this.playerX, sourceY: this.playerY },
        });
      } else {
        // Survived a full night!
        this.score += 500 * this.dayNumber;
        if (this.dayNumber >= TARGET_NIGHTS || (this.dayNumber >= 1 && this.deducedThreat === this.threat && this.clues.filter((c) => c.discovered).length >= 2)) {
          this.victory = true;
          const correct = this.deducedThreat === this.threat;
          if (correct) this.score += 1200;
          this.endReason = correct
            ? `Dawn breaks! Correctly deduced ${THREAT_SPECS[this.threat].name}.`
            : `Survived ${this.dayNumber} nights, though ${THREAT_SPECS[this.threat].name} remained unidentified.`;
          this.events.push({ type: 'victory', message: this.endReason });
          return;
        }
        this.dayNumber++;
        this.phase = 'day';
        this.phaseTimer = DAY_DURATION_SEC;
        this.weather = this.rng.pick(['clear', 'mist', 'rain'] as const);
        this.entityAlert = 0;
        this.entityState = 'dormant';
        this.events.push({
          type: 'phase-change',
          message: `DAY ${this.dayNumber} — DAWN BREAKS`,
          cue: { text: `DAY ${this.dayNumber} — GATHER & INVESTIGATE`, direction: 'CENTER', severity: 'info', sourceX: this.playerX, sourceY: this.playerY },
        });
      }
    }

    // 2. Player movement, stamina, crouch/sprint, lantern, and acoustic emission
    this.crouching = input.crouch;
    this.sprinting = input.sprint && !input.crouch && this.stamina > 6;
    const mag = Math.hypot(input.moveX, input.moveY);
    const speed = this.crouching ? 74 : this.sprinting ? 198 : 132;
    const staminaRegen = this.warmth < 15 ? 7 : 14;
    if (mag > 0.08) {
      const nx = input.moveX / Math.max(1, mag);
      const ny = input.moveY / Math.max(1, mag);
      this.movePlayerWithCollisions(nx * speed * dt, ny * speed * dt);
      if (this.sprinting) this.stamina = Math.max(0, this.stamina - 24 * dt);
      else this.stamina = Math.min(100, this.stamina + staminaRegen * dt);
    } else {
      this.stamina = Math.min(100, this.stamina + (staminaRegen + 8) * dt);
    }
    this.playerAngle = input.aimAngle;

    if (input.toggleLanternPressed) {
      this.lanternOn = !this.lanternOn;
    }
    if (this.lanternOn) {
      this.lanternOil = Math.max(0, this.lanternOil - (this.phase === 'night' ? 1.8 : 0.6) * dt);
      if (this.lanternOil <= 0) {
        if (this.oilCans > 0) {
          this.oilCans--;
          this.lanternOil = 100;
        } else {
          this.lanternOn = false;
        }
      }
    }

    // Noise loudness generated this tick (feeds ALG-0015 & Hollow One!)
    this.currentNoiseLevel = mag < 0.08 ? 0.02 : this.crouching ? 0.09 : this.sprinting ? 0.98 : 0.44;
    if (this.sprinting && Math.floor(this.elapsedSec * 3) !== Math.floor((this.elapsedSec - dt) * 3)) {
      this.emitRipple(this.playerX, this.playerY, 130, 0x9bd6ff, false);
    }

    // Throw Noise Decoy or Bright Flare
    if (input.throwDecoyPressed) {
      if (this.decoys > 0) {
        this.decoys--;
        const dx = Math.max(80, Math.min(MAP_SIZE - 80, this.playerX + Math.cos(this.playerAngle) * 240));
        const dy = Math.max(80, Math.min(MAP_SIZE - 80, this.playerY + Math.sin(this.playerAngle) * 240));
        this.decoyTarget = { x: dx, y: dy, timer: 6.5 };
        this.emitRipple(dx, dy, 260, 0x7ef0a8, false);
        this.events.push({
          type: 'cue',
          cue: { text: 'NOISE DECOY ACTIVE', direction: compassDirection(this.playerX, this.playerY, dx, dy), severity: 'info', sourceX: dx, sourceY: dy },
        });
      } else if (this.flares > 0) {
        this.flares--;
        this.entityRecoilTimer = 4.5;
        this.entityAlert = Math.max(0, this.entityAlert - 12);
        this.emitRipple(this.playerX, this.playerY, 240, 0xffd166, false);
        this.events.push({
          type: 'cue',
          cue: { text: 'BRIGHT FLARE — DARKNESS RECOILS', direction: 'CENTER', severity: 'info', sourceX: this.playerX, sourceY: this.playerY },
        });
      }
    }

    // 3. Campfire fuel burn & warmth
    if (this.fireState !== 'extinguished') {
      const burn = this.fireState === 'stoked' ? 2.1 : 0.85;
      this.fireFuel = Math.max(0, this.fireFuel - burn * dt);
      if (this.fireFuel <= 0) this.fireState = 'extinguished';
    }
    const distCamp = Math.hypot(this.playerX - CAMP_X, this.playerY - CAMP_Y);
    if (distCamp < this.getCampfireLightRadius() + 20) {
      this.warmth = Math.min(100, this.warmth + 14 * dt);
      if (this.warmth > 35) this.chillWarned = false;
    } else if (this.phase === 'night') {
      this.warmth = Math.max(0, this.warmth - (this.weather === 'rain' ? 2.4 : 1.3) * dt);
      if (this.warmth < 15 && !this.chillWarned) {
        this.chillWarned = true;
        this.events.push({
          type: 'cue',
          cue: { text: 'BITING COLD — SEEK FIRE OR SHELTER', direction: compassDirection(this.playerX, this.playerY, CAMP_X, CAMP_Y), severity: 'warn', sourceX: CAMP_X, sourceY: CAMP_Y },
        });
      }
    }

    // Check hiding inside structure doorway proximity
    this.hidingInStructure = this.structures.some((s) => Math.hypot(this.playerX - s.doorX, this.playerY - s.doorY) < 42);

    // 4. Contextual interactions (Campfire / Clue / Pickup)
    this.updateInteractions(input.interactPressed);

    // 5. Update Supernatural Entity AI (Night active, Day dormant at woodland edge)
    this.updateThreatAI(dt);

    // 6. Update acoustic ripples
    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const r = this.ripples[i]!;
      r.age += dt;
      if (r.age >= r.ttl) {
        this.ripples.splice(i, 1);
        continue;
      }
      r.radius = 12 + (r.maxRadius - 12) * (r.age / r.ttl);
    }
  }

  private movePlayerWithCollisions(dx: number, dy: number): void {
    let nx = Math.max(46, Math.min(MAP_SIZE - 46, this.playerX + dx));
    let ny = Math.max(46, Math.min(MAP_SIZE - 46, this.playerY + dy));
    for (const t of this.trees) {
      const d = Math.hypot(nx - t.x, ny - t.y);
      const minD = t.trunkR + 14;
      if (d < minD && d > 0.001) {
        nx = t.x + ((nx - t.x) / d) * minD;
        ny = t.y + ((ny - t.y) / d) * minD;
      }
    }
    for (const s of this.structures) {
      const hw = s.w * 0.5 + 12;
      const hh = s.h * 0.5 + 12;
      if (Math.abs(nx - s.x) < hw && Math.abs(ny - s.y) < hh) {
        const ox = hw - Math.abs(nx - s.x);
        const oy = hh - Math.abs(ny - s.y);
        if (ox < oy) nx += nx < s.x ? -ox : ox;
        else ny += ny < s.y ? -oy : oy;
      }
    }
    this.playerX = nx;
    this.playerY = ny;
  }

  private updateInteractions(interactPressed: boolean): void {
    this.contextualPrompt = null;
    if (Math.hypot(this.playerX - CAMP_X, this.playerY - CAMP_Y) < 76) {
      const nextLabel = this.fireState === 'extinguished' ? 'LIGHT FIRE [E]' : this.fireState === 'banked' ? 'STOKE FIRE [E]' : 'EXTINGUISH FIRE [E]';
      this.contextualPrompt = nextLabel;
      if (interactPressed) {
        this.cycleCampfire();
        return;
      }
    }
    for (const c of this.clues) {
      if (!c.discovered && Math.hypot(this.playerX - c.x, this.playerY - c.y) < 62) {
        this.contextualPrompt = 'INSPECT CLUE [E]';
        if (interactPressed) {
          c.discovered = true;
          this.score += 300;
          this.events.push({
            type: 'clue',
            message: c.text,
            cue: { text: `CLUE LOGGED (${this.clues.filter((x) => x.discovered).length}/3)`, direction: 'CENTER', severity: 'info', sourceX: c.x, sourceY: c.y },
          });
          return;
        }
      }
    }
    for (const p of this.pickups) {
      if (!p.collected && Math.hypot(this.playerX - p.x, this.playerY - p.y) < 52) {
        this.contextualPrompt = `GATHER ${p.kind.toUpperCase()} [E]`;
        if (interactPressed) {
          p.collected = true;
          if (p.kind === 'wood') this.wood += 2;
          else if (p.kind === 'oil') this.oilCans += 1;
          else this.rations += 1;
          this.score += 60;
          this.events.push({ type: 'pickup', message: `Collected ${p.kind}` });
          return;
        }
      }
    }
  }

  private updateThreatAI(dt: number): void {
    if (this.entityAttackCooldown > 0) this.entityAttackCooldown = Math.max(0, this.entityAttackCooldown - dt);
    if (this.decoyTarget) {
      this.decoyTarget.timer -= dt;
      if (this.decoyTarget.timer <= 0) this.decoyTarget = null;
    }

    // Daytime: creature retreats into outer forest shadows
    if (this.phase === 'day') {
      const awayX = this.entityX < CAMP_X ? 90 : MAP_SIZE - 90;
      const awayY = this.entityY < CAMP_Y ? 90 : MAP_SIZE - 90;
      const dx = awayX - this.entityX;
      const dy = awayY - this.entityY;
      const d = Math.hypot(dx, dy);
      if (d > 20) {
        this.entityX += (dx / d) * 140 * dt;
        this.entityY += (dy / d) * 140 * dt;
      }
      this.entityState = 'dormant';
      return;
    }

    const dxP = this.playerX - this.entityX;
    const dyP = this.playerY - this.entityY;
    const distP = Math.hypot(dxP, dyP);
    const campR = this.getCampfireLightRadius();
    const playerInCampLight = Math.hypot(this.playerX - CAMP_X, this.playerY - CAMP_Y) < campR;

    // Check if player's lantern cone directly illuminates the entity
    const angleToEntity = Math.atan2(this.entityY - this.playerY, this.entityX - this.playerX);
    let angDiff = Math.abs(angleToEntity - this.playerAngle);
    if (angDiff > Math.PI) angDiff = Math.PI * 2 - angDiff;
    const inLanternBeam = this.lanternOn && this.lanternOil > 0 && distP < 270 && angDiff < 0.42;

    // ALG-0016 Graded Alert Accumulation tailored per threat's unique survival rules!
    let stimulus = 0;

    if (this.threat === 'watcher') {
      // Watcher recoils from strong light, stalks aggressively when player is in darkness
      if (inLanternBeam || (Math.hypot(this.entityX - CAMP_X, this.entityY - CAMP_Y) < campR && this.fireState === 'stoked')) {
        this.entityRecoilTimer = Math.max(this.entityRecoilTimer, 1.8);
        this.entityAlert = Math.max(0, this.entityAlert - 14 * dt);
      } else {
        const darknessFactor = playerInCampLight && this.fireState === 'stoked' ? 0.15 : this.lanternOn ? 0.5 : 1.65;
        if (distP < 480) stimulus = (1 - distP / 480) * 6.5 * darknessFactor;
      }
    } else if (this.threat === 'mimic') {
      // Mimic is drawn to bright stoked campfires & lantern beacons; loses track when dark & hiding
      if (this.fireState === 'stoked') {
        this.entityLastKnownX = CAMP_X;
        this.entityLastKnownY = CAMP_Y;
        this.entityMemoryAge = 0;
        stimulus = 4.6;
      } else if (this.lanternOn && distP < 360) {
        stimulus = 3.8;
      } else if (this.hidingInStructure || this.crouching) {
        stimulus = 0;
      }
    } else {
      // The Hollow One: ALG-0015 obstacle-attenuated acoustic hunting!
      if (this.decoyTarget) {
        this.entityLastKnownX = this.decoyTarget.x;
        this.entityLastKnownY = this.decoyTarget.y;
        this.entityMemoryAge = 0;
        stimulus = 3.5;
      } else {
        const heard = computeAttenuatedSound(
          this.playerX,
          this.playerY,
          this.entityX,
          this.entityY,
          this.currentNoiseLevel * 1.4,
          this.structures,
          this.trees,
        );
        if (heard > 0.14) {
          stimulus = heard * 12;
          this.entityLastKnownX = this.playerX;
          this.entityLastKnownY = this.playerY;
          this.entityMemoryAge = 0;
        }
      }
    }

    if (stimulus > 0.25) {
      this.entityAlert = Math.min(25, this.entityAlert + stimulus * dt);
      this.entityAlertHold = 2.6;
      const lureAnchored =
        (this.threat === 'hollow-one' && Boolean(this.decoyTarget)) ||
        (this.threat === 'mimic' && this.fireState === 'stoked');
      if (!lureAnchored) {
        this.entityLastKnownX = this.playerX;
        this.entityLastKnownY = this.playerY;
        this.entityMemoryAge = 0;
      }
    } else {
      this.entityMemoryAge += dt;
      if (this.entityAlertHold > 0) this.entityAlertHold -= dt;
      else this.entityAlert = Math.max(1.5, this.entityAlert - 3.6 * dt);
    }

    this.entityState =
      this.entityAlert >= 18
        ? 'hunting'
        : this.entityAlert >= 10
          ? 'searching'
          : this.entityAlert >= 5
            ? 'suspicious'
            : 'observant';

    // Movement
    if (this.entityRecoilTimer > 0) {
      this.entityRecoilTimer = Math.max(0, this.entityRecoilTimer - dt);
      const away = Math.max(1, distP);
      this.entityX = Math.max(60, Math.min(MAP_SIZE - 60, this.entityX - (dxP / away) * 175 * dt));
      this.entityY = Math.max(60, Math.min(MAP_SIZE - 60, this.entityY - (dyP / away) * 175 * dt));
    } else {
      const targetX = this.decoyTarget ? this.decoyTarget.x : this.entityMemoryAge < 7 ? this.entityLastKnownX : CAMP_X + Math.cos(this.elapsedSec * 0.4) * 320;
      const targetY = this.decoyTarget ? this.decoyTarget.y : this.entityMemoryAge < 7 ? this.entityLastKnownY : CAMP_Y + Math.sin(this.elapsedSec * 0.4) * 320;
      const tdx = targetX - this.entityX;
      const tdy = targetY - this.entityY;
      const td = Math.hypot(tdx, tdy);
      const spd = this.entityState === 'hunting' ? 148 : this.entityState === 'searching' ? 105 : 68;
      if (td > 14) {
        this.entityX += (tdx / td) * spd * dt;
        this.entityY += (tdy / td) * spd * dt;
      }
    }

    // Muted-Play Accessible Visual + Audio Cue Emissions (Section 25)
    this.entityCueCooldown -= dt;
    if (this.entityCueCooldown <= 0 && distP < 540) {
      this.entityCueCooldown = this.entityState === 'hunting' ? 1.8 : 3.2;
      if (this.threat === 'mimic' && this.rng.next() < 0.55) {
        // Mimic emits a DECEPTIVE opposite-bearing echo ripple!
        const fakeX = this.playerX - dxP * 0.7;
        const fakeY = this.playerY - dyP * 0.7;
        this.emitRipple(fakeX, fakeY, 160, 0xffb84d, true);
        this.events.push({
          type: 'cue',
          cue: {
            text: `DISTORTED ECHO — ${compassDirection(this.playerX, this.playerY, fakeX, fakeY)} (SUSPICIOUS)`,
            direction: compassDirection(this.playerX, this.playerY, fakeX, fakeY),
            severity: 'warn',
            sourceX: fakeX,
            sourceY: fakeY,
          },
        });
      } else {
        const dir = compassDirection(this.playerX, this.playerY, this.entityX, this.entityY);
        const label =
          this.threat === 'watcher'
            ? `PALE EYES IN SHADOW — ${dir}`
            : this.threat === 'hollow-one'
              ? `BRANCHES CRACKING — ${dir}`
              : `HEAVY FOOTSTEPS — ${dir}`;
        this.emitRipple(this.entityX, this.entityY, 150, THREAT_SPECS[this.threat].eyeColor, false);
        this.events.push({
          type: 'cue',
          cue: {
            text: label,
            direction: dir,
            severity: distP < 180 ? 'danger' : 'warn',
            sourceX: this.entityX,
            sourceY: this.entityY,
          },
        });
      }
    }

    // Fair damage resolution with post-hit knockback recoil so player can react/escape
    if (distP < 34 && this.entityAttackCooldown <= 0 && this.entityRecoilTimer <= 0) {
      this.hp = Math.max(0, this.hp - 34);
      this.entityAttackCooldown = 2.2;
      this.entityRecoilTimer = 1.6;
      this.events.push({
        type: 'damage',
        message: 'STRUCK FROM THE DARKNESS!',
        cue: { text: 'STRUCK! CREATE DISTANCE', direction: 'CENTER', severity: 'danger', sourceX: this.entityX, sourceY: this.entityY },
      });
      if (this.hp <= 0) {
        this.alive = false;
        this.endReason = `Claimed on Night ${this.dayNumber} by ${THREAT_SPECS[this.threat].name}.`;
        this.events.push({ type: 'defeat', message: this.endReason });
      }
    }
  }

  getSummary(mutedPlay: boolean): HollowRunSummary {
    return {
      score: this.score,
      survivedNights: this.victory ? this.dayNumber : Math.max(0, this.dayNumber - (this.phase === 'day' ? 1 : 1)),
      cluesFound: this.clues.filter((c) => c.discovered).length,
      correctDeduction: this.deducedThreat === this.threat,
      victory: this.victory,
      threat: this.threat,
      itemsCrafted: this.itemsCrafted,
      mutedPlay,
      durationSec: Math.round(this.elapsedSec * 10) / 10,
    };
  }
}
